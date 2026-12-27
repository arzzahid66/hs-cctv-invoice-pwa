# H & S CCTV Invoice PWA

Mobile invoice app for **H & S CCTV IP Camera & Computer Mobile**
(Chak No. 66/JB Dhandra · 0316-7429717, 0302-7154547 ·
Proprietor: Muhammad Tayyab Mahmood).

Excel invoice ka PWA version — bill banao, save karo, history dekho,
print/share karo. Phone par install ho jata hai (Add to Home Screen),
offline bhi bill banta hai.

Spec: [SPEC.md](SPEC.md)

## Features
- New Bill: customer name/phone, auto invoice number, aaj ki date (editable)
- Items max 15: Item Name, Quantity, Rate → Amount auto (Qty × Rate),
  Grand Total auto sum
- Save → History: purane bills list, search, tap karke full detail,
  dobara print/share, delete with confirm
- Print: ek A4 page, Excel jaisa layout, halka monogram watermark
- Share: WhatsApp waghera par bill text share / copy

## Storage
- Default: **localStorage** — history usi phone/browser mein rehti hai.
- Cloud database: **Neon Postgres** (free). Vercel project mein
  `DATABASE_URL` env var (Neon connection string) set kar dein, phir
  `/api/bills` bills ko Neon mein save/pull karega. `bills` table khud
  ban jati hai. Connection string kabhi code/chat mein na likhen —
  sirf Vercel env vars mein.

## Deploy (Vercel)
1. Vercel dashboard → Add New → Project → is GitHub repo ko import karen.
2. Framework Preset: **Other**. Build/output settings `vercel.json` se
   khud aa jayengi.
3. Settings → Environment Variables → `DATABASE_URL` add karen (Neon connection string).
4. Deploy → live link mil jayega. Mobile par khol kar "Install" /
   Add to Home Screen karen.

## Local run
```bash
node scripts/build-assets.mjs   # logo/icons generate
npx serve .                     # ya koi bhi static server
```

- Save as Image: bill ko PNG image download karke WhatsApp par customer ko bheja ja sakta hai (Share Image button jahan Web Share files support ho).
