// Bill history storage: Neon Postgres (free tier).
// Enable: set DATABASE_URL in Vercel env vars to the Neon connection string
// (Neon dashboard -> project -> Connection string, pooled is fine).
// Without it, returns 501 and the app works fully on-device (localStorage).
// Table is created automatically on first request.
import { neon } from '@neondatabase/serverless';

// The Neon HTTP driver rejects some libpq-only params (e.g.
// channel_binding=require, which Neon now appends to connection strings).
// Strip those before handing the URL to the driver; keep sslmode.
export function sanitizeDatabaseUrl(raw) {
  if (!raw) return raw;
  let value = String(raw).trim();
  // Tolerate a value pasted with surrounding quotes.
  if ((value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))) {
    value = value.slice(1, -1).trim();
  }
  try {
    const parsed = new URL(value);
    parsed.searchParams.delete('channel_binding');
    return parsed.toString();
  } catch {
    // Unparseable: hand back the trimmed value and let the driver
    // surface the real error through the handler's JSON 500 path.
    return value;
  }
}

function safeErrorMessage(err) {
  let msg = String((err && err.message) || err || 'unknown error');
  const raw = process.env.DATABASE_URL;
  if (raw) msg = msg.split(raw).join('[redacted]');
  // Redact any postgres connection string that leaks into an error.
  msg = msg.replace(/postgres(?:ql)?:\/\/[^\s'"]+/gi, '[redacted]');
  return msg;
}

function parseBody(req) {
  if (typeof req.body === 'string') {
    try { return JSON.parse(req.body); } catch { return null; }
  }
  return req.body;
}

export function createHandler(neonFn) {
  return async function handler(req, res) {
    try {
      const url = process.env.DATABASE_URL;
      if (!url) return res.status(501).json({ configured: false, error: 'DATABASE_URL not set' });

      const sql = neonFn(sanitizeDatabaseUrl(url));
      await sql`CREATE TABLE IF NOT EXISTS bills (
        id TEXT PRIMARY KEY,
        invoice_no INT UNIQUE NOT NULL,
        data JSONB NOT NULL,
        created_at TIMESTAMPTZ DEFAULT now()
      )`;

      if (req.method === 'GET') {
        const rows = await sql`SELECT data FROM bills ORDER BY invoice_no DESC LIMIT 500`;
        return res.status(200).json(rows.map((r) => r.data));
      }
      if (req.method === 'POST') {
        const b = parseBody(req);
        if (!b || !b.id || !b.invoiceNo) return res.status(400).json({ error: 'invalid bill' });
        await sql`INSERT INTO bills (id, invoice_no, data) VALUES (${b.id}, ${b.invoiceNo}, ${JSON.stringify(b)})
          ON CONFLICT (invoice_no) DO UPDATE SET id = EXCLUDED.id, data = EXCLUDED.data`;
        return res.status(200).json({ ok: true });
      }
      if (req.method === 'PUT') {
        // Update an edited bill in place (same id; invoice_no may have changed).
        const b = parseBody(req);
        if (!b || !b.id || !b.invoiceNo) return res.status(400).json({ error: 'invalid bill' });
        await sql`DELETE FROM bills WHERE invoice_no = ${b.invoiceNo} AND id <> ${b.id}`;
        const updated = await sql`UPDATE bills SET invoice_no = ${b.invoiceNo}, data = ${JSON.stringify(b)}
          WHERE id = ${b.id} RETURNING id`;
        if (!updated.length) {
          await sql`INSERT INTO bills (id, invoice_no, data) VALUES (${b.id}, ${b.invoiceNo}, ${JSON.stringify(b)})
            ON CONFLICT (invoice_no) DO UPDATE SET id = EXCLUDED.id, data = EXCLUDED.data`;
        }
        return res.status(200).json({ ok: true });
      }
      if (req.method === 'DELETE') {
        const id = req.query && req.query.id;
        if (!id) return res.status(400).json({ error: 'id required' });
        await sql`DELETE FROM bills WHERE id = ${id}`;
        return res.status(200).json({ ok: true });
      }
      return res.status(405).json({ error: 'method not allowed' });
    } catch (err) {
      console.error('api/bills error:', safeErrorMessage(err));
      return res.status(500).json({ ok: false, error: safeErrorMessage(err) });
    }
  };
}

export default createHandler(neon);
