// Bill history storage: Neon Postgres (free tier).
// Enable: set DATABASE_URL in Vercel env vars to the Neon connection string
// (Neon dashboard -> project -> Connection string, pooled is fine).
// Without it, returns 501 and the app works fully on-device (localStorage).
// Table is created automatically on first request.
export default async function handler(req, res) {
  const url = process.env.DATABASE_URL;
  if (!url) return res.status(501).json({ configured: false, error: 'DATABASE_URL not set' });

  const { neon } = await import('@neondatabase/serverless');
  const sql = neon(url);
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
    const b = req.body;
    if (!b || !b.id || !b.invoiceNo) return res.status(400).json({ error: 'invalid bill' });
    await sql`INSERT INTO bills (id, invoice_no, data) VALUES (${b.id}, ${b.invoiceNo}, ${JSON.stringify(b)})
      ON CONFLICT (invoice_no) DO UPDATE SET id = EXCLUDED.id, data = EXCLUDED.data`;
    return res.status(200).json({ ok: true });
  }
  if (req.method === 'PUT') {
    // Update an edited bill in place (same id; invoice_no may have changed).
    const b = req.body;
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
    if (!req.query.id) return res.status(400).json({ error: 'id required' });
    await sql`DELETE FROM bills WHERE id = ${req.query.id}`;
    return res.status(200).json({ ok: true });
  }
  return res.status(405).json({ error: 'method not allowed' });
}
