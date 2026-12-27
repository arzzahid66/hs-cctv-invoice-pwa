'use strict';
/* H & S CCTV Invoice PWA
   Storage: localStorage now; optional Neon sync via /api/bills when
   DATABASE_URL is set on Vercel. */
const LS_KEY = 'hs-cctv-bills-v1';
const MAX_ITEMS = 15;
const $ = (id) => document.getElementById(id);
const fmt = (n) => Number(n || 0).toLocaleString('en-PK', { maximumFractionDigits: 2 });
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

let bills = loadBills();
let currentDetailId = null;
let editingId = null; // id of saved bill being edited, null = new bill
let editingCreatedAt = null;

function loadBills() {
  try { return JSON.parse(localStorage.getItem(LS_KEY)) || []; } catch { return []; }
}
function persist() { localStorage.setItem(LS_KEY, JSON.stringify(bills)); }
function nextInvoiceNo() {
  return bills.reduce((m, b) => Math.max(m, Number(b.invoiceNo) || 0), 0) + 1;
}
function todayStr() {
  const d = new Date();
  return d.toISOString().slice(0, 10);
}
function status(msg) { $('statusMsg').textContent = msg; }

/* ---------- Items (card per item: name full width, then qty/rate/amount) ---------- */
function itemCards() { return [...$('itemsBody').querySelectorAll('.item-card')]; }
function addItemRow(item = {}) {
  const body = $('itemsBody');
  if (itemCards().length >= MAX_ITEMS) { status('Maximum 15 items ek bill mein.'); return; }
  const card = document.createElement('div');
  card.className = 'item-card';
  card.innerHTML = `
    <div class="item-top">
      <span class="sr" aria-hidden="true"></span>
      <label class="item-name-label">Item Name
        <input class="it-name" type="text" placeholder="Item name likhen" autocomplete="off" value="${esc(item.name || '')}">
      </label>
      <button class="row-del" title="Remove item" aria-label="Remove item">✕</button>
    </div>
    <div class="item-nums">
      <label>Qty
        <input class="it-qty num" type="number" inputmode="decimal" min="0" placeholder="0" value="${item.qty ?? ''}">
      </label>
      <label>Rate (Rs.)
        <input class="it-rate num" type="number" inputmode="decimal" min="0" placeholder="0" value="${item.rate ?? ''}">
      </label>
      <div class="amt-wrap"><span>Amount (Rs.)</span><strong class="amt">0</strong></div>
    </div>`;
  card.querySelector('.row-del').onclick = () => { card.remove(); renumber(); recalc(); };
  card.querySelectorAll('input').forEach((i) => i.addEventListener('input', recalc));
  body.appendChild(card);
  renumber(); recalc();
}
function renumber() {
  itemCards().forEach((r, i) => { r.querySelector('.sr').textContent = i + 1; });
}
function readItems() {
  return itemCards().map((r) => {
    const name = r.querySelector('.it-name').value.trim();
    const qty = parseFloat(r.querySelector('.it-qty').value) || 0;
    const rate = parseFloat(r.querySelector('.it-rate').value) || 0;
    return { name, qty, rate, amount: qty * rate };
  }).filter((i) => i.name || i.qty || i.rate);
}
function recalc() {
  let total = 0;
  itemCards().forEach((r) => {
    const qty = parseFloat(r.querySelector('.it-qty').value) || 0;
    const rate = parseFloat(r.querySelector('.it-rate').value) || 0;
    const amt = qty * rate;
    total += amt;
    r.querySelector('.amt').textContent = fmt(amt);
  });
  $('grandTotal').textContent = fmt(total);
  return total;
}

/* ---------- Bill form ---------- */
function setEditMode(bill) {
  editingId = bill ? bill.id : null;
  editingCreatedAt = bill ? (bill.createdAt || null) : null;
  $('editBanner').hidden = !bill;
  if (bill) $('editBannerText').textContent = `✏️ Editing Invoice #${bill.invoiceNo} — changes save karne par yehi bill update hoga.`;
  $('saveBtn').textContent = bill ? 'Update Bill' : 'Save Bill';
  $('tabNew').textContent = bill ? '✏️ Edit Bill' : '＋ New Bill';
}
function newBill() {
  setEditMode(null);
  $('proprietor').value = 'Muhammad Tayyab Mahmood';
  $('customerName').value = '';
  $('customerPhone').value = '';
  $('invoiceNo').value = nextInvoiceNo();
  $('billDate').value = todayStr();
  $('itemsBody').innerHTML = '';
  for (let i = 0; i < 5; i++) addItemRow();
  status('');
  showView('bill');
}
function editBill(id) {
  const b = bills.find((x) => x.id === id);
  if (!b) return;
  setEditMode(b);
  $('proprietor').value = b.proprietor || 'Muhammad Tayyab Mahmood';
  $('customerName').value = b.customerName || '';
  $('customerPhone').value = b.customerPhone || '';
  $('invoiceNo').value = b.invoiceNo;
  $('billDate').value = b.date || todayStr();
  $('itemsBody').innerHTML = '';
  (b.items.length ? b.items : [{}]).forEach((it) => addItemRow(it));
  recalc();
  status(`Invoice #${b.invoiceNo} edit ke liye khul gaya hai.`);
  showView('bill');
}
function cancelEdit() {
  newBill();
  status('Edit cancel ho gaya — purana bill waisa hi hai.');
}
function collectBill() {
  const items = readItems();
  return {
    id: editingId || ('b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)),
    invoiceNo: Number($('invoiceNo').value) || nextInvoiceNo(),
    date: $('billDate').value || todayStr(),
    proprietor: $('proprietor').value.trim(),
    customerName: $('customerName').value.trim(),
    customerPhone: $('customerPhone').value.trim(),
    items,
    total: items.reduce((s, i) => s + i.amount, 0),
    createdAt: editingCreatedAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}
async function saveBill() {
  const bill = collectBill();
  if (!bill.items.length) { status('Pehle kam az kam ek item likhen.'); return null; }
  const wasEditing = !!editingId;
  // Collision only if invoice number belongs to a DIFFERENT saved bill
  const clash = bills.find((b) => b.invoiceNo === bill.invoiceNo && b.id !== bill.id);
  if (clash && !confirm(`Invoice No. ${bill.invoiceNo} pehle se history mein hai. Usay replace kar dun?`)) return null;
  bills = bills.filter((b) => b.id !== bill.id && b.invoiceNo !== bill.invoiceNo);
  bills.unshift(bill);
  bills.sort((a, b) => b.invoiceNo - a.invoiceNo);
  persist();
  setEditMode(null);
  status(wasEditing
    ? `Bill No. ${bill.invoiceNo} update ho gaya — Total Rs. ${fmt(bill.total)}`
    : `Bill No. ${bill.invoiceNo} save ho gaya — Total Rs. ${fmt(bill.total)}`);
  syncToCloud(bill, wasEditing);
  return bill;
}

/* ---------- Optional Neon cloud sync ---------- */
async function syncToCloud(bill, isUpdate = false) {
  try {
    const r = await fetch('/api/bills', {
      method: isUpdate ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(bill),
    });
    if (r.ok) status(`Bill No. ${bill.invoiceNo} save + cloud sync ho gaya.`);
  } catch { /* offline / not configured — local copy is safe */ }
}
async function pullFromCloud() {
  try {
    const r = await fetch('/api/bills');
    if (!r.ok) return;
    const cloud = await r.json();
    if (!Array.isArray(cloud)) return;
    const stamp = (b) => Date.parse(b.updatedAt || b.createdAt || 0) || 0;
    const byNo = new Map(bills.map((b) => [b.invoiceNo, b]));
    cloud.forEach((b) => {
      const local = byNo.get(b.invoiceNo);
      if (!local || stamp(b) > stamp(local)) byNo.set(b.invoiceNo, b);
    });
    bills = [...byNo.values()].sort((a, b) => b.invoiceNo - a.invoiceNo);
    persist();
  } catch { /* local only */ }
}

/* ---------- History ---------- */
function renderHistory() {
  const q = $('searchBox').value.trim().toLowerCase();
  const list = bills.filter((b) => !q ||
    (b.customerName || '').toLowerCase().includes(q) ||
    String(b.invoiceNo).includes(q) ||
    (b.customerPhone || '').includes(q));
  $('historyMeta').textContent = bills.length
    ? `Kul ${bills.length} bill(s) history mein hain.`
    : '';
  $('historyList').innerHTML = list.length ? list.map((b) => `
    <div class="bill-row" data-id="${b.id}">
      <div class="row-main">
        <div class="who">${esc(b.customerName || '(No name)')} · Bill #${b.invoiceNo}</div>
        <div class="sub">${esc(b.date)}${b.customerPhone ? ' · ' + esc(b.customerPhone) : ''} · ${b.items.length} item(s)</div>
      </div>
      <div class="row-side">
        <div class="total">Rs. ${fmt(b.total)}</div>
        <div class="row-actions">
          <button class="btn edit-btn" data-edit="${b.id}">✏️ Edit</button>
          <button class="btn delete-btn" data-delete="${b.id}">🗑️ Delete</button>
        </div>
      </div>
    </div>`).join('')
    : '<div class="empty">Abhi koi bill history mein nahi hai.<br>New Bill bana kar Save karen.</div>';
  document.querySelectorAll('.bill-row').forEach((el) => {
    el.onclick = () => showDetail(el.dataset.id);
  });
  document.querySelectorAll('[data-edit]').forEach((el) => {
    el.onclick = (e) => { e.stopPropagation(); editBill(el.dataset.edit); };
  });
  document.querySelectorAll('[data-delete]').forEach((el) => {
    el.onclick = (e) => { e.stopPropagation(); deleteBillFromHistory(el.dataset.delete); };
  });
}
async function deleteBillFromHistory(id) {
  const b = bills.find((x) => x.id === id);
  if (!b) return;
  bills = bills.filter((x) => x.id !== b.id);
  persist();
  renderHistory();
  const msg = `Bill #${b.invoiceNo} delete ho gaya.`;
  status(msg);
  $('historyMeta').textContent = bills.length ? `${msg} Kul ${bills.length} bill(s) history mein hain.` : msg;
  try { await fetch(`/api/bills?id=${encodeURIComponent(b.id)}`, { method: 'DELETE' }); } catch {}
}
function billDetailHTML(b) {
  const rows = b.items.map((i, idx) => `
    <tr><td class="c">${idx + 1}</td><td>${esc(i.name)}</td>
    <td class="c">${fmt(i.qty)}</td><td class="r">${fmt(i.rate)}</td><td class="r">${fmt(i.amount)}</td></tr>`).join('');
  return `
    <div class="detail-head">
      <img src="logo.png" alt="">
      <h2>H &amp; S CCTV IP Camera &amp; Computer Mobile</h2>
      <p>Chak No. 66/JB Dhandra | Phone: 0316-7429717, 0302-7154547</p>
    </div>
    <div class="kv"><span>Proprietor</span><b>${esc(b.proprietor)}</b></div>
    <div class="kv"><span>Customer</span><b>${esc(b.customerName || '-')}</b></div>
    <div class="kv"><span>Phone</span><b>${esc(b.customerPhone || '-')}</b></div>
    <div class="kv"><span>Invoice No.</span><b>${b.invoiceNo}</b></div>
    <div class="kv"><span>Date</span><b>${esc(b.date)}</b></div>
    <table class="items" style="margin-top:12px">
      <thead><tr><th>Sr.</th><th>Item Name</th><th>Qty</th><th>Rate</th><th>Amount</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <div class="grand"><span>GRAND TOTAL (Rs.)</span><strong>${fmt(b.total)}</strong></div>`;
}
function showDetail(id) {
  const b = bills.find((x) => x.id === id);
  if (!b) return;
  currentDetailId = id;
  $('detailBody').innerHTML = billDetailHTML(b);
  showView('detail');
}

/* ---------- Print / Share ---------- */
function printBill(b) {
  const rows = [];
  for (let i = 0; i < 15; i++) {
    const it = b.items[i];
    rows.push(it
      ? `<tr><td class="c">${i + 1}</td><td>${esc(it.name)}</td><td class="c">${fmt(it.qty)}</td><td class="r">${fmt(it.rate)}</td><td class="r">${fmt(it.amount)}</td></tr>`
      : `<tr><td class="c">${i + 1}</td><td></td><td></td><td></td><td></td></tr>`);
  }
  $('printArea').innerHTML = `
    <div class="p-head"><img src="logo.png" alt="">
      <h1>H &amp; S CCTV IP Camera &amp; Computer Mobile</h1>
      <p>Chak No. 66/JB Dhandra &nbsp;|&nbsp; Phone: 0316-7429717, 0302-7154547</p>
    </div>
    <div class="p-meta">
      <div>Proprietor: <b>${esc(b.proprietor)}</b><br>
      Customer Name: <b>${esc(b.customerName || '')}</b><br>
      Phone Number: <b>${esc(b.customerPhone || '')}</b></div>
      <div style="text-align:right">Invoice No: <b>${b.invoiceNo}</b><br>Date: <b>${esc(b.date)}</b></div>
    </div>
    <div style="position:relative">
      <img class="p-wm" src="logo.png" alt="">
      <table class="p-table">
        <thead><tr><th style="width:44px">Sr. No.</th><th>Item Name</th><th style="width:80px">Quantity</th><th style="width:110px">Rate (Rs.)</th><th style="width:120px">Amount (Rs.)</th></tr></thead>
        <tbody>${rows.join('')}</tbody>
      </table>
    </div>
    <div class="p-total"><span>GRAND TOTAL (Rs.)</span><span>${fmt(b.total)}</span></div>
    <div class="p-sign">
      <div>Customer Signature: ___________________</div>
      <div>For H &amp; S CCTV IP Camera &amp; Computer Mobile:<br><br>___________________</div>
    </div>
    <div class="p-dev">Developed by Abdul Rehman Zahid | 0348-7356993</div>`;
  window.print();
}
async function shareBill(b) {
  const lines = [
    'H & S CCTV IP Camera & Computer Mobile',
    `Bill #${b.invoiceNo} · ${b.date}`,
    b.customerName ? `Customer: ${b.customerName}` : '',
    ...b.items.map((i, idx) => `${idx + 1}. ${i.name} — ${fmt(i.qty)} x Rs. ${fmt(i.rate)} = Rs. ${fmt(i.amount)}`),
    `GRAND TOTAL: Rs. ${fmt(b.total)}`,
    'Chak No. 66/JB Dhandra | 0316-7429717, 0302-7154547',
  ].filter(Boolean).join('\n');
  if (navigator.share) {
    try { await navigator.share({ title: `Bill #${b.invoiceNo}`, text: lines }); return; } catch { /* cancelled */ }
  }
  try { await navigator.clipboard.writeText(lines); status('Bill copy ho gaya — WhatsApp par paste kar dein.'); }
  catch { status('Share nahi ho saka is browser mein.'); }
}

/* ---------- Save as Image (PNG for WhatsApp) ---------- */
function loadLogo() {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = 'logo.png';
  });
}
async function renderBillCanvas(b) {
  const W = 1080, M = 56, rowH = 58;
  const items = b.items || [];
  const tableTop = 356;
  const H = tableTop + 64 + Math.max(items.length, 1) * rowH + 254;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  const logo = await loadLogo();
  // Background
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
  // Header (indigo, compact — title on ONE line, auto-fit font)
  const headerH = 158;
  ctx.fillStyle = '#312e81'; ctx.fillRect(0, 0, W, headerH);
  ctx.fillStyle = '#f59e0b'; ctx.fillRect(0, headerH, W, 6);
  if (logo) ctx.drawImage(logo, M, 19, 110, 110);
  const titleX = M + 128, titleMaxW = W - M - titleX;
  const titleCx = titleX + titleMaxW / 2;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  const title = 'H & S CCTV IP Camera & Computer Mobile';
  let titleSize = 42;
  ctx.font = `bold ${titleSize}px Arial, sans-serif`;
  while (ctx.measureText(title).width > titleMaxW && titleSize > 20) {
    titleSize -= 1;
    ctx.font = `bold ${titleSize}px Arial, sans-serif`;
  }
  ctx.fillText(title, titleCx, 68);
  ctx.font = '25px Arial, sans-serif';
  ctx.fillStyle = '#e0e7ff';
  ctx.fillText('Chak No. 66/JB Dhandra', titleCx, 106);
  ctx.font = 'bold 25px Arial, sans-serif';
  ctx.fillStyle = '#fbbf24';
  ctx.fillText('Phone: 0316-7429717, 0302-7154547', titleCx, 140);
  // Meta
  ctx.textAlign = 'left'; ctx.fillStyle = '#111827';
  ctx.font = '32px Arial, sans-serif';
  const metaL = [
    ['Proprietor:', b.proprietor || ''],
    ['Customer Name:', b.customerName || ''],
    ['Phone Number:', b.customerPhone || ''],
  ];
  metaL.forEach(([k, v], i) => {
    const y = 216 + i * 48;
    ctx.fillText(k, M, y);
    ctx.font = 'bold 32px Arial, sans-serif';
    ctx.fillText(String(v), M + 268, y);
    ctx.font = '32px Arial, sans-serif';
  });
  ctx.textAlign = 'right';
  ctx.fillText('Invoice No:', W - M - 190, 264);
  ctx.fillText('Date:', W - M - 190, 312);
  ctx.font = 'bold 32px Arial, sans-serif';
  ctx.fillText(String(b.invoiceNo), W - M, 264);
  ctx.fillText(String(b.date || ''), W - M, 312);
  // Faint watermark behind table
  if (logo) {
    ctx.save();
    ctx.globalAlpha = 0.05;
    const wm = 560;
    ctx.drawImage(logo, (W - wm) / 2, tableTop + 30, wm, wm);
    ctx.restore();
  }
  // Table
  const cols = [M, M + 78, W - M - 400, W - M - 260, W - M - 150, W - M];
  const heads = ['Sr.', 'Item Name', 'Qty', 'Rate', 'Amount'];
  ctx.fillStyle = '#312e81';
  ctx.fillRect(M, tableTop, W - 2 * M, 64);
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 30px Arial, sans-serif';
  heads.forEach((h, i) => {
    ctx.textAlign = i === 1 ? 'left' : (i >= 3 ? 'right' : 'center');
    const x = i === 1 ? cols[i] + 14 : (i >= 3 ? cols[i + 1] - 14 : (cols[i] + cols[i + 1]) / 2);
    ctx.fillText(h, x, tableTop + 43);
  });
  ctx.font = '31px Arial, sans-serif';
  items.forEach((it, idx) => {
    const y = tableTop + 64 + idx * rowH;
    if (idx % 2 === 1) { ctx.fillStyle = 'rgba(49,46,129,0.06)'; ctx.fillRect(M, y, W - 2 * M, rowH); }
    ctx.strokeStyle = '#d1d5db'; ctx.lineWidth = 1;
    ctx.strokeRect(M, y, W - 2 * M, rowH);
    cols.slice(1, -1).forEach((x) => { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + rowH); ctx.stroke(); });
    ctx.fillStyle = '#111827';
    const ty = y + 40;
    ctx.textAlign = 'center'; ctx.fillText(String(idx + 1), (cols[0] + cols[1]) / 2, ty);
    ctx.textAlign = 'left';
    let name = String(it.name || '');
    while (ctx.measureText(name).width > cols[2] - cols[1] - 24 && name.length > 3) name = name.slice(0, -2);
    if (name !== String(it.name || '')) name += '…';
    ctx.fillText(name, cols[1] + 14, ty);
    ctx.textAlign = 'center'; ctx.fillText(fmt(it.qty), (cols[2] + cols[3]) / 2, ty);
    ctx.textAlign = 'right';
    ctx.fillText(fmt(it.rate), cols[4] - 14, ty);
    ctx.fillText(fmt(it.amount), cols[5] - 14, ty);
  });
  // Grand total
  const gy = tableTop + 64 + Math.max(items.length, 1) * rowH + 26;
  ctx.fillStyle = '#312e81'; ctx.fillRect(M, gy, W - 2 * M, 76);
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 36px Arial, sans-serif';
  ctx.textAlign = 'left'; ctx.fillText('GRAND TOTAL (Rs.)', M + 24, gy + 51);
  ctx.textAlign = 'right'; ctx.fillText(fmt(b.total), W - M - 24, gy + 51);
  // Thanks greeting for the customer (no customer signature on saved image)
  ctx.fillStyle = '#312e81'; ctx.font = 'bold 29px Arial, sans-serif';
  ctx.textAlign = 'left';
  let custName = String(b.customerName || '').trim();
  let thanks = custName ? `Thanks, ${custName}!` : 'Thank you for your business!';
  while (ctx.measureText(thanks).width > W / 2 - M - 16 && custName.length > 3) {
    custName = custName.slice(0, -1);
    thanks = `Thanks, ${custName}…!`;
  }
  ctx.fillText(thanks, M, gy + 150);
  // Proprietor signature only
  ctx.fillStyle = '#374151'; ctx.font = '28px Arial, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('For H & S CCTV: ______________', W - M, gy + 150);
  // Developer watermark (small, subtle — marketing line at the very bottom)
  ctx.fillStyle = 'rgba(107,114,128,0.55)'; ctx.font = '20px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Developed by Abdul Rehman Zahid | 0348-7356993', W / 2, gy + 202);
  return canvas;
}
function billImageBlob(b) {
  return renderBillCanvas(b).then((canvas) => new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('PNG nahi ban saka'))), 'image/png');
  }));
}
async function downloadBillImage(b) {
  const blob = await billImageBlob(b);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `HS-Bill-${b.invoiceNo}.png`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  status(`Bill #${b.invoiceNo} ki image download ho gayi — WhatsApp par bhej dein.`);
}
async function shareBillImage(b) {
  const blob = await billImageBlob(b);
  const file = new File([blob], `HS-Bill-${b.invoiceNo}.png`, { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: `Bill #${b.invoiceNo}`, text: `H & S CCTV — Bill #${b.invoiceNo}, Total Rs. ${fmt(b.total)}` });
      return;
    } catch { /* cancelled — fall through to download */ }
  }
  await downloadBillImage(b);
}
function canShareImage() {
  try {
    const f = new File(['x'], 'x.png', { type: 'image/png' });
    return !!(navigator.canShare && navigator.canShare({ files: [f] }));
  } catch { return false; }
}

/* ---------- Views / wiring ---------- */
function showView(v) {
  $('viewBill').hidden = v !== 'bill';
  $('viewHistory').hidden = v !== 'history';
  $('viewDetail').hidden = v !== 'detail';
  $('tabNew').classList.toggle('active', v === 'bill');
  $('tabHistory').classList.toggle('active', v !== 'bill');
  if (v === 'history') renderHistory();
  window.scrollTo(0, 0);
}
$('tabNew').onclick = () => showView('bill');
$('tabHistory').onclick = () => showView('history');
$('addItemBtn').onclick = () => addItemRow();
$('newBtn').onclick = () => { if (confirm('Naya bill shuru karun? Unsaved changes khatam ho jayenge.')) newBill(); };
$('saveBtn').onclick = async () => { const wasEditing = !!editingId; const b = await saveBill(); if (b && wasEditing) showView('history'); };
$('cancelEditBtn').onclick = cancelEdit;
$('imageBtn').onclick = async () => { const b = await saveBill(); if (b) downloadBillImage(b); };
$('shareImageBtn').onclick = async () => { const b = await saveBill(); if (b) shareBillImage(b); };
$('printBtn').onclick = async () => { const b = await saveBill(); if (b) printBill(b); };
$('shareBtn').onclick = async () => { const b = await saveBill(); if (b) shareBill(b); };
$('searchBox').addEventListener('input', renderHistory);
$('backBtn').onclick = () => showView('history');
$('detailEditBtn').onclick = () => { if (currentDetailId) editBill(currentDetailId); };
$('detailImageBtn').onclick = () => { const b = bills.find((x) => x.id === currentDetailId); if (b) downloadBillImage(b); };
$('detailShareImageBtn').onclick = () => { const b = bills.find((x) => x.id === currentDetailId); if (b) shareBillImage(b); };
$('detailPrintBtn').onclick = () => { const b = bills.find((x) => x.id === currentDetailId); if (b) printBill(b); };
$('detailShareBtn').onclick = () => { const b = bills.find((x) => x.id === currentDetailId); if (b) shareBill(b); };
$('detailDeleteBtn').onclick = async () => {
  const b = bills.find((x) => x.id === currentDetailId);
  if (!b || !confirm(`Bill #${b.invoiceNo} history se delete kar dun?`)) return;
  bills = bills.filter((x) => x.id !== b.id);
  persist();
  try { await fetch(`/api/bills?id=${encodeURIComponent(b.id)}`, { method: 'DELETE' }); } catch {}
  showView('history');
};

/* ---------- PWA ---------- */
let deferredPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  $('installBtn').hidden = false;
});
$('installBtn').onclick = async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice;
  deferredPrompt = null;
  $('installBtn').hidden = true;
};
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

if (canShareImage()) { $('shareImageBtn').hidden = false; $('detailShareImageBtn').hidden = false; }
window.__hsTest = { renderBillCanvas, billImageBlob, collectBill, saveBill, loadBills, editBill, cancelEdit, get bills() { return bills; }, get editingId() { return editingId; } };

/* ---------- Init ---------- */
newBill();
pullFromCloud().then(() => { $('invoiceNo').value = nextInvoiceNo(); });
