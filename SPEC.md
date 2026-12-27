# H & S CCTV Invoice PWA — One-Page Spec

## What
Excel invoice ka mobile PWA version: bill banana, save karna, purane bills
history mein dekhna, print/share karna. Installable on mobile (Add to Home
Screen), offline bill creation.

## Who
- Shop: **H & S CCTV IP Camera & Computer Mobile**, Chak No. 66/JB Dhandra
- Phones: 0316-7429717, 0302-7154547
- Proprietor: Muhammad Tayyab Mahmood (prefilled)
- User: shop owner/staff on mobile; customers ko printed/shared bill milta hai

## Steps
1. App khule — indigo header, centered title + address/phones, H&S monogram.
2. "New Bill": Customer Name, Customer Phone, Invoice No (auto-increment),
   Date (aaj ki auto, editable).
3. Items (max 15): Sr No | Item Name (wide) | Quantity | Rate | Amount
   auto = Qty × Rate. Grand Total auto sum.
4. Save → bill history mein store. Print/Share → one A4 page invoice.
5. "History": purane bills list (date, customer, total), search, tap →
   full bill detail, print dobara, delete with confirm.
6. "New" button → fresh bill, next invoice number.

## Storage
- Abhi: localStorage (phone par history, offline kaam karta hai).
- Cloud database: Neon Postgres via `DATABASE_URL` env var on Vercel
  (`/api/bills`, table auto-create). Connection string chat/code mein
  kabhi nahi — sirf Vercel env vars mein.

## Done Criteria
- [x] PWA manifest + service worker, offline shell
- [x] Bill create → amount/total auto calculate
- [x] Save → history mein nazar aaye, reopen full detail
- [x] Print stylesheet: ek A4 page, Excel jaisa layout, halka watermark
- [x] GitHub repo mein code
- [ ] Vercel live link (Vercel account connect hone par)
- [ ] Neon cloud history (DATABASE_URL set hone par)

- Save as Image: bill ko PNG image download karke WhatsApp par customer ko bheja ja sakta hai (Share Image button jahan Web Share files support ho).
