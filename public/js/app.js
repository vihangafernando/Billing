// ── STATE ──────────────────────────────────────────────────────────────────────
let hotelSuggestions = [];
let fishSuggestions = [];
let customerSuggestions = [];
let currentPage = 'dashboard';
let editingBill = null;
let editingShopSale = null;
let editingPurchaseOrder = null;
let editingMaintenance = null;
let itemCounter = 0;
let dropCounter = 0;

// ── UTILS ──────────────────────────────────────────────────────────────────────
function fmt(n) { return 'Rs. ' + Number(n || 0).toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function fmtDate(d) { if (!d) return ''; const [y, m, day] = d.split('-'); return `${day}/${m}/${y}`; }
function safeHtml(value) { return String(value || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
function today() { return new Date().toISOString().slice(0, 10); }

function showToast(msg, type = 'success') {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = `toast toast-${type} show`;
  setTimeout(() => t.classList.remove('show'), 3200);
}

function openModal(title, html) {
  document.getElementById('modal-title').textContent = title;
  document.getElementById('modal-body').innerHTML = html;
  document.getElementById('modal-overlay').classList.add('show');
}
function closeModal() { document.getElementById('modal-overlay').classList.remove('show'); }

function navigate(page) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  document.getElementById(`page-${page}`).classList.add('active');
  document.querySelector(`[data-page="${page}"]`).classList.add('active');
  currentPage = page;
  loadPage(page);
}

async function loadPage(page) {
  switch (page) {
    case 'dashboard':  await renderDashboard(); break;
    case 'add-bill':   renderAddBill(); break;
    case 'bills':      await renderBills(); break;
    case 'payments':   await renderPayments(); break;
    case 'shop-sale':  await renderShopSale(); break;
    case 'purchase-orders': await renderPurchaseOrders(); break;
    case 'lorry-maintenance': await renderLorryMaintenance(); break;
    case 'reports':    renderReports(); break;
  }
}

async function loadSuggestions() {
  try {
    hotelSuggestions    = await API.get('/suggestions/hotels');
    fishSuggestions     = await API.get('/suggestions/fish');
    customerSuggestions = await API.get('/suggestions/customers');
  } catch(e) {}
}

function autocomplete(inputEl, suggestions) {
  if (!inputEl) return;
  const wrapper = inputEl.closest('.autocomplete-wrapper');
  if (!wrapper) return;
  let list = wrapper.querySelector('.autocomplete-list');
  if (!list) { list = document.createElement('div'); list.className = 'autocomplete-list'; wrapper.appendChild(list); }
  inputEl.addEventListener('input', () => {
    const val = inputEl.value.toLowerCase();
    if (!val) { list.classList.remove('show'); return; }
    const matches = suggestions.filter(s => s.toLowerCase().includes(val));
    if (!matches.length) { list.classList.remove('show'); return; }
    list.innerHTML = matches.map(m => `<div class="autocomplete-item">${m}</div>`).join('');
    list.querySelectorAll('.autocomplete-item').forEach(item => {
      item.addEventListener('click', () => { inputEl.value = item.textContent; list.classList.remove('show'); inputEl.dispatchEvent(new Event('change')); });
    });
    list.classList.add('show');
  });
  document.addEventListener('click', e => { if (!wrapper.contains(e.target)) list.classList.remove('show'); });
}

// ── DASHBOARD ─────────────────────────────────────────────────────────────────
async function renderDashboard() {
  const el = document.getElementById('page-dashboard');
  el.innerHTML = `
    <div class="page-header">
      <div><div class="page-title">Dashboard</div><div class="page-subtitle">Overview of Suranga Sea Food operations</div></div>
      <button class="btn btn-primary" onclick="navigate('add-bill')">➕ Add Hotel Bill</button>
    </div>
    <div id="dash-content"><div class="empty-state"><div class="empty-state-icon">⏳</div><p>Loading…</p></div></div>`;
  try {
    const d = await API.get('/dashboard');
    document.getElementById('dash-content').innerHTML = `
      <div class="stat-grid">
        <div class="stat-card stat-card-ocean"><div class="stat-icon">📋</div><div class="stat-label">Hotel Bills</div><div class="stat-value">${d.totalBills}</div><div class="stat-sub">Total hotel deliveries</div></div>
        <div class="stat-card" style="background:linear-gradient(135deg,#1e3a5f,#2563eb)"><div class="stat-icon">🛒</div><div class="stat-label">Shop Sales</div><div class="stat-value">${d.totalShopSales}</div><div class="stat-sub">Walk-in customers</div></div>
        <div class="stat-card stat-card-gold"><div class="stat-icon">💵</div><div class="stat-label">Total Revenue</div><div class="stat-value">Rs.${Number(d.totalSales).toLocaleString()}</div><div class="stat-sub">Hotel + Shop combined</div></div>
        <div class="stat-card stat-card-danger"><div class="stat-icon">⚠️</div><div class="stat-label">Outstanding</div><div class="stat-value">Rs.${Number(d.totalOutstanding).toLocaleString()}</div><div class="stat-sub">${d.unpaidCount} unpaid</div></div>
        <div class="stat-card stat-card-success"><div class="stat-icon">📅</div><div class="stat-label">This Month</div><div class="stat-value">Rs.${Number(d.monthSales).toLocaleString()}</div><div class="stat-sub">Today: Rs.${Number(d.todaySales).toLocaleString()}</div></div>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:20px;">
        <div class="card">
          <div class="card-header"><span class="card-title">🏨 Recent Hotel Bills</span><button class="btn btn-sm btn-primary" onclick="navigate('add-bill')">➕ Add</button></div>
          <div class="table-wrapper">
            ${d.recentBills.length ? `<table class="data-table">
              <thead><tr><th>Date</th><th>Bill No</th><th>Hotel</th><th>Total</th><th>Status</th></tr></thead>
              <tbody>${d.recentBills.map(b => `<tr><td>${fmtDate(b.date)}</td><td><strong>${b.billNumber}</strong></td><td>${b.hotelName}</td><td>${fmt(b.totalAmount)}</td><td><span class="badge badge-${b.paymentStatus==='Paid'?'paid':'unpaid'}">${b.paymentStatus}</span></td></tr>`).join('')}</tbody>
            </table>` : `<div class="empty-state"><div class="empty-state-icon">📭</div><p>No bills yet</p></div>`}
          </div>
        </div>
        <div class="card">
          <div class="card-header"><span class="card-title">🛒 Recent Shop Sales</span><button class="btn btn-sm btn-primary" onclick="navigate('shop-sale')">➕ Add</button></div>
          <div class="table-wrapper">
            ${d.recentShopSales.length ? `<table class="data-table">
              <thead><tr><th>Date</th><th>Sale ID</th><th>Customer</th><th>Total</th><th>Status</th></tr></thead>
              <tbody>${d.recentShopSales.map(s => `<tr><td>${fmtDate(s.date)}</td><td><strong>${s.saleId}</strong></td><td>${s.customerName}</td><td>${fmt(s.totalAmount)}</td><td><span class="badge badge-${s.paymentStatus==='Paid'?'paid':'unpaid'}">${s.paymentStatus}</span></td></tr>`).join('')}</tbody>
            </table>` : `<div class="empty-state"><div class="empty-state-icon">📭</div><p>No shop sales yet</p></div>`}
          </div>
        </div>
      </div>`;
  } catch(e) { document.getElementById('dash-content').innerHTML = `<div class="empty-state"><p>❌ Error loading dashboard</p></div>`; }
}

// ── SHARED: BILL/SALE FORM HELPERS ────────────────────────────────────────────
// itemRow now has: Fish Name | Qty | Rate | Total (auto)
function itemRow(i, item = {}) {
  return `<tr id="item-row-${i}">
    <td>
      <div class="autocomplete-wrapper">
        <input class="input fish-input" placeholder="Fish name" value="${item.fishName || ''}" oninput="updateTotal()" id="fish-${i}">
      </div>
    </td>
    <td><input class="input" type="number" step="0.01" min="0" placeholder="0.00" value="${item.quantity || ''}" oninput="autoCalcRow(${i})" id="qty-${i}"></td>
    <td><input class="input" type="number" step="0.01" min="0" placeholder="0.00" value="${item.rate || ''}" oninput="autoCalcRow(${i})" id="rate-${i}"></td>
    <td><input class="input" type="number" step="0.01" min="0" placeholder="0.00" value="${item.total || ''}" oninput="updateTotal()" id="tot-${i}" style="background:#f8fafd;"></td>
    <td><button class="remove-item-btn" onclick="removeItemRow(${i})" title="Remove">🗑</button></td>
  </tr>`;
}

function autoCalcRow(i) {
  const qty  = parseFloat(document.getElementById(`qty-${i}`)?.value) || 0;
  const rate = parseFloat(document.getElementById(`rate-${i}`)?.value) || 0;
  const totEl = document.getElementById(`tot-${i}`);
  if (totEl && qty > 0 && rate > 0) totEl.value = (qty * rate).toFixed(2);
  updateTotal();
}

function dropRow(i, drop = {}) {
  return `<tr id="drop-row-${i}">
    <td><input class="input" placeholder="Drop location" value="${drop.locationName || ''}" id="location-${i}"></td>
    <td><input class="input" type="number" step="0.01" min="0" placeholder="0.00" value="${drop.quantityDropped || ''}" id="dropqty-${i}"></td>
    <td><button class="remove-item-btn" onclick="removeDropRow(${i})" title="Remove">🗑</button></td>
  </tr>`;
}

function addDropRow() {
  const tbody = document.getElementById('drops-body');
  const idx = ++dropCounter;
  tbody.insertAdjacentHTML('beforeend', dropRow(idx));
}

function removeDropRow(i) {
  const row = document.getElementById(`drop-row-${i}`);
  if (row) row.remove();
}

function getDropsFromForm() {
  const rows = document.querySelectorAll('#drops-body tr');
  const drops = [];
  rows.forEach(row => {
    const locationInput = row.querySelector('input[id^="location-"]');
    const qtyInput = row.querySelector('input[id^="dropqty-"]');
    if (locationInput && locationInput.value.trim()) {
      drops.push({
        locationName: locationInput.value.trim(),
        quantityDropped: parseFloat(qtyInput?.value) || 0
      });
    }
  });
  return drops;
}

function dropsTableHTML(drops) {
  return `
    <div class="items-section">
      <div class="items-section-header">
        <span class="items-section-title">📍 Drops / Lost Stock</span>
        <button class="btn btn-sm btn-outline" onclick="addDropRow()">+ Add Drop</button>
      </div>
      <table class="items-table">
        <thead><tr>
          <th style="width:60%">Drop Location</th>
          <th style="width:30%">Qty Dropped (kg)</th>
          <th style="width:10%"></th>
        </tr></thead>
        <tbody id="drops-body">
          ${drops.map((drop, i) => dropRow(i, drop)).join('')}
        </tbody>
      </table>
    </div>`;
}

// Your corrected version — sums only the Total column inputs
function updateTotal() {
  const rows = document.querySelectorAll('#items-body tr');
  let total = 0;
  rows.forEach(row => {
    const totalInput = row.querySelector('input[id^="tot-"]');
    if (totalInput) total += parseFloat(totalInput.value) || 0;
  });
  const el = document.getElementById('bill-total');
  if (el) el.textContent = fmt(total);
}

function addItemRow() {
  const tbody = document.getElementById('items-body');
  const idx = ++itemCounter;
  tbody.insertAdjacentHTML('beforeend', itemRow(idx));
  const newFishInput = document.getElementById(`fish-${idx}`);
  if (newFishInput) autocomplete(newFishInput, fishSuggestions);
}

function removeItemRow(i) {
  const row = document.getElementById(`item-row-${i}`);
  if (row) { row.remove(); updateTotal(); }
}

function getItemsFromForm() {
  const rows = document.querySelectorAll('#items-body tr');
  const items = [];
  rows.forEach(row => {
    const fishInput = row.querySelector('input[id^="fish-"]');
    const qtyInput  = row.querySelector('input[id^="qty-"]');
    const rateInput = row.querySelector('input[id^="rate-"]');
    const totInput  = row.querySelector('input[id^="tot-"]');
    if (fishInput && fishInput.value.trim()) {
      items.push({
        fishName: fishInput.value.trim(),
        quantity: parseFloat(qtyInput?.value) || 0,
        rate:     parseFloat(rateInput?.value) || 0,
        total:    parseFloat(totInput?.value) || 0
      });
    }
  });
  return items;
}

function itemsTableHTML(items) {
  return `
    <div class="items-section">
      <div class="items-section-header">
        <span class="items-section-title">🐟 Fish Items</span>
        <button class="btn btn-sm btn-outline" onclick="addItemRow()">+ Add Item</button>
      </div>
      <table class="items-table">
        <thead><tr>
          <th style="width:34%">Fish Name</th>
          <th style="width:16%">Qty (kg)</th>
          <th style="width:18%">Rate (Rs/kg)</th>
          <th style="width:22%">Total (Rs.)</th>
          <th style="width:8%"></th>
        </tr></thead>
        <tbody id="items-body">
          ${items.map((item, i) => itemRow(i, item)).join('')}
        </tbody>
      </table>
      <div class="bill-total-bar">
        <span class="bill-total-label">TOTAL BILL AMOUNT:</span>
        <span class="bill-total-value" id="bill-total">${fmt(items.reduce((s, i) => s + (parseFloat(i.total) || 0), 0))}</span>
      </div>
    </div>`;
}

// ── ADD HOTEL BILL ─────────────────────────────────────────────────────────────
function renderAddBill(bill) {
  editingBill = bill || null;
  const isEdit = !!bill;
  itemCounter = isEdit ? bill.items.length - 1 : 0;
  const items = isEdit ? bill.items : [{ fishName: '', quantity: '', rate: '', total: '' }];
  const el = document.getElementById('page-add-bill');

  el.innerHTML = `
    <div class="page-header">
      <div>
        <div class="page-title">${isEdit ? 'Edit Hotel Bill' : 'Add Hotel Bill'}</div>
        <div class="page-subtitle">${isEdit ? `Editing Bill #${bill.billNumber}` : 'Create a new hotel delivery bill'}</div>
      </div>
    </div>
    <div class="card">
      <div class="card-header"><span class="card-title">📄 Bill Details</span></div>
      <div class="card-body">
        <div class="form-grid">
          <div class="form-group">
            <label class="label">Bill Number *</label>
            <input class="input" id="f-billNumber" placeholder="e.g. SSF-001" value="${isEdit ? bill.billNumber : ''}" ${isEdit ? 'readonly' : ''}>
          </div>
          <div class="form-group">
            <label class="label">Date *</label>
            <input class="input" type="date" id="f-date" value="${isEdit ? bill.date : today()}">
          </div>
          <div class="form-group">
            <label class="label">Hotel Name *</label>
            <div class="autocomplete-wrapper">
              <input class="input" id="f-hotelName" placeholder="Enter hotel name" value="${isEdit ? bill.hotelName : ''}">
            </div>
          </div>
        </div>
        ${itemsTableHTML(items)}
        <hr class="section-divider">
        <div class="form-grid-2">
          <div class="form-group">
            <label class="label">Payment Status</label>
            <select class="select" id="f-status">
              <option value="Unpaid" ${!isEdit || bill.paymentStatus === 'Unpaid' ? 'selected' : ''}>Unpaid</option>
              <option value="Paid" ${isEdit && bill.paymentStatus === 'Paid' ? 'selected' : ''}>Paid</option>
            </select>
          </div>
        </div>
        <div style="margin-top:24px;display:flex;gap:12px;justify-content:flex-end;">
          <button class="btn btn-secondary" onclick="navigate('bills')">Cancel</button>
          <button class="btn btn-primary" onclick="${isEdit ? 'submitEditBill()' : 'submitBill()'}">
            ${isEdit ? '💾 Save Changes' : '✅ Create Bill'}
          </button>
        </div>
      </div>
    </div>`;

  autocomplete(document.getElementById('f-hotelName'), hotelSuggestions);
  items.forEach((_, i) => autocomplete(document.getElementById(`fish-${i}`), fishSuggestions));
}

async function submitBill() {
  const billNumber  = document.getElementById('f-billNumber').value.trim();
  const date        = document.getElementById('f-date').value;
  const hotelName   = document.getElementById('f-hotelName').value.trim();
  const paymentStatus = document.getElementById('f-status').value;
  const items = getItemsFromForm();

  if (!billNumber) return showToast('Bill number is required', 'error');
  if (!date)       return showToast('Date is required', 'error');
  if (!hotelName)  return showToast('Hotel name is required', 'error');
  if (!items.length) return showToast('Add at least one fish item', 'error');

  try {
    await API.post('/bills', { billNumber, date, hotelName, items, paymentStatus });
    showToast('✅ Bill created successfully!');
    await loadSuggestions();
    navigate('bills');
  } catch(e) { showToast(e.error || 'Error creating bill', 'error'); }
}

async function submitEditBill() {
  const billNumber = editingBill.billNumber;
  const date       = document.getElementById('f-date').value;
  const hotelName  = document.getElementById('f-hotelName').value.trim();
  const paymentStatus = document.getElementById('f-status').value;
  const items = getItemsFromForm();

  if (!date || !hotelName || !items.length) return showToast('Please fill all required fields', 'error');
  try {
    await API.put(`/bills/${billNumber}`, { date, hotelName, items, paymentStatus });
    showToast('✅ Bill updated!');
    await loadSuggestions();
    navigate('bills');
  } catch(e) { showToast(e.error || 'Error updating bill', 'error'); }
}

// ── HOTEL BILLS PAGE ──────────────────────────────────────────────────────────
async function renderBills() {
  const el = document.getElementById('page-bills');
  el.innerHTML = `
    <div class="page-header">
      <div><div class="page-title">Hotel Bills</div><div class="page-subtitle">All hotel delivery bills</div></div>
      <button class="btn btn-primary" onclick="navigate('add-bill')">➕ Add Bill</button>
    </div>
    <div class="card" style="margin-bottom:16px;">
      <div class="card-body" style="padding-bottom:16px;">
        <div class="filter-bar" style="gap:12px;align-items:flex-end;flex-wrap:wrap;">
          <div class="form-group" style="flex:1;min-width:200px;max-width:260px;">
            <label class="label">Hotel Name</label>
            <input class="input" id="s-hotel" placeholder="Search hotel name" oninput="loadBills()">
          </div>
          <div class="form-group" style="flex:1;min-width:200px;max-width:260px;">
            <label class="label">Bill No</label>
            <input class="input" id="s-bill" placeholder="Search bill number" oninput="loadBills()">
          </div>
          <div class="form-group" style="width:170px;min-width:140px;">
            <label class="label">Date</label>
            <input class="input" type="date" id="s-date" onchange="loadBills()">
          </div>
          <div class="form-group" style="width:170px;min-width:140px;">
            <label class="label">Sort</label>
            <select class="select" id="s-sort" onchange="loadBills()">
              <option value="desc">Latest first</option>
              <option value="asc">Oldest first</option>
            </select>
          </div>
          <button class="btn btn-gold" onclick="exportFiltered()" style="margin-left:auto;">📥 Export Excel</button>
        </div>
      </div>
    </div>
    <div class="card">
      <div class="table-wrapper">
        <table class="data-table">
          <thead><tr><th>Date</th><th>Bill No</th><th>Hotel</th><th>Items</th><th>Total</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody id="bills-table-body"><tr><td colspan="7" style="text-align:center;padding:32px;color:#64748b;">Loading…</td></tr></tbody>
        </table>
      </div>
    </div>`;
  await loadBills();
}

async function loadBills() {
  try {
    const hotel = document.getElementById('s-hotel')?.value || '';
    const billNumber = document.getElementById('s-bill')?.value || '';
    const date = document.getElementById('s-date')?.value || '';
    const sort = document.getElementById('s-sort')?.value || 'desc';
    const params = new URLSearchParams();
    if (hotel) params.append('hotel', hotel);
    if (billNumber) params.append('billNumber', billNumber);
    if (date) {
      params.append('startDate', date);
      params.append('endDate', date);
    }
    const url = params.toString() ? `/bills?${params.toString()}` : '/bills';
    const bills = await API.get(url);
    const tbody = document.getElementById('bills-table-body');
    const sorted = bills.sort((a, b) => {
      if (!a.date || !b.date) return 0;
      if (sort === 'asc') return a.date.localeCompare(b.date);
      return b.date.localeCompare(a.date);
    });
    if (!sorted.length) {
      tbody.innerHTML = `<tr><td colspan="7"><div class="empty-state"><div class="empty-state-icon">📭</div><p>No bills found</p></div></td></tr>`;
      return;
    }
    tbody.innerHTML = sorted.map(b => `
      <tr>
        <td>${fmtDate(b.date)}</td>
        <td><strong>${b.billNumber}</strong></td>
        <td>${b.hotelName}</td>
        <td>${(b.items||[]).length} item(s)</td>
        <td><strong>${fmt(b.totalAmount)}</strong></td>
        <td>
          <select class="status-select" onchange="quickStatus('${b.billNumber}', this.value)">
            <option value="Paid" ${b.paymentStatus==='Paid'?'selected':''}>✅ Paid</option>
            <option value="Unpaid" ${b.paymentStatus==='Unpaid'?'selected':''}>🔴 Unpaid</option>
          </select>
        </td>
        <td>
          <button class="btn btn-sm btn-secondary" onclick="viewBill('${b.billNumber}')">👁</button>
          <button class="btn btn-sm btn-outline" onclick="editBill('${b.billNumber}')">✏️</button>
          <button class="btn btn-sm btn-danger" onclick="deleteBill('${b.billNumber}')">🗑</button>
        </td>
      </tr>`).join('');
    if (!bills.length) {
      tbody.innerHTML = `<tr><td colspan="7"><div class="empty-state"><div class="empty-state-icon">📭</div><p>No bills found</p></div></td></tr>`;
      return;
    }
    tbody.innerHTML = bills.map(b => `
      <tr>
        <td>${fmtDate(b.date)}</td>
        <td><strong>${b.billNumber}</strong></td>
        <td>${b.hotelName}</td>
        <td>${(b.items||[]).length} item(s)</td>
        <td><strong>${fmt(b.totalAmount)}</strong></td>
        <td>
          <select class="status-select" onchange="quickStatus('${b.billNumber}', this.value)">
            <option value="Paid" ${b.paymentStatus==='Paid'?'selected':''}>✅ Paid</option>
            <option value="Unpaid" ${b.paymentStatus==='Unpaid'?'selected':''}>🔴 Unpaid</option>
          </select>
        </td>
        <td>
          <button class="btn btn-sm btn-secondary" onclick="viewBill('${b.billNumber}')">👁</button>
          <button class="btn btn-sm btn-outline" onclick="editBill('${b.billNumber}')">✏️</button>
          <button class="btn btn-sm btn-danger" onclick="deleteBill('${b.billNumber}')">🗑</button>
        </td>
      </tr>`).join('');
  } catch (e) {
    const tbody = document.getElementById('bills-table-body');
    if (tbody) {
      tbody.innerHTML = `<tr><td colspan="7"><div class="empty-state"><div class="empty-state-icon">⚠️</div><p>Error loading bills. Please refresh.</p></div></td></tr>`;
    }
    showToast(e.error || 'Unable to load hotel bills', 'error');
  }
}

async function quickStatus(billNumber, status) {
  try { await API.patch(`/bills/${billNumber}/status`, { paymentStatus: status }); showToast(`Status → ${status}`); }
  catch(e) { showToast('Error', 'error'); }
}

async function viewBill(billNumber) {
  try {
    const b = await API.get(`/bills/${billNumber}`);
    openModal(`Bill #${b.billNumber}`, `
      <div class="bill-detail-header">
        <div class="bill-detail-field"><div class="bill-detail-label">Bill Number</div><div class="bill-detail-value">${b.billNumber}</div></div>
        <div class="bill-detail-field"><div class="bill-detail-label">Date</div><div class="bill-detail-value">${fmtDate(b.date)}</div></div>
        <div class="bill-detail-field"><div class="bill-detail-label">Hotel</div><div class="bill-detail-value">${b.hotelName}</div></div>
      </div>
      <div class="bill-items-mini">
        <table>
          <thead><tr><th>Fish Name</th><th>Qty (kg)</th><th>Rate (Rs/kg)</th><th>Total (Rs.)</th></tr></thead>
          <tbody>${(b.items||[]).map(i => `<tr><td>${i.fishName}</td><td>${i.quantity}</td><td>${i.rate ? fmt(i.rate) : '—'}</td><td>${fmt(i.total)}</td></tr>`).join('')}</tbody>
        </table>
      </div>
      <div class="total-row" style="border-radius:10px;margin-top:12px;">
        <div><div class="total-row-label">TOTAL</div><div class="total-row-value">${fmt(b.totalAmount)}</div></div>
        <span class="badge badge-${b.paymentStatus==='Paid'?'paid':'unpaid'}" style="font-size:0.9rem;padding:8px 16px;">${b.paymentStatus}</span>
      </div>
      <div style="margin-top:16px;display:flex;gap:10px;justify-content:flex-end;">
        <button class="btn btn-outline" onclick="editBill('${b.billNumber}');closeModal()">✏️ Edit</button>
        <button class="btn btn-primary" onclick="closeModal()">Close</button>
      </div>`);
  } catch(e) { showToast('Error loading bill', 'error'); }
}

async function editBill(billNumber) {
  try {
    const bill = await API.get(`/bills/${billNumber}`);
    navigate('add-bill');
    renderAddBill(bill);
  } catch(e) { showToast('Error loading bill', 'error'); }
}

async function deleteBill(billNumber) {
  if (!confirm(`Delete Bill #${billNumber}? This cannot be undone.`)) return;
  try { await API.del(`/bills/${billNumber}`); showToast('Bill deleted'); loadBills(); }
  catch(e) { showToast('Error deleting bill', 'error'); }
}

function exportFiltered() {
  const hotel = document.getElementById('s-hotel')?.value || '';
  const billNumber = document.getElementById('s-bill')?.value || '';
  const date = document.getElementById('s-date')?.value || '';
  const params = new URLSearchParams();
  if (hotel) params.append('hotel', hotel);
  if (billNumber) params.append('billNumber', billNumber);
  if (date) {
    params.append('startDate', date);
    params.append('endDate', date);
  }
  window.location.href = API.exportUrl(`/export/filtered?${params.toString()}`);
}

// ── PAYMENTS PAGE ─────────────────────────────────────────────────────────────
async function renderPayments() {
  const el = document.getElementById('page-payments');
  el.innerHTML = `
    <div class="page-header">
      <div><div class="page-title">Payment Management</div><div class="page-subtitle">Manage hotel bill payments</div></div>
      <button class="btn btn-gold" onclick="window.location.href=API.exportUrl('/export/outstanding')">📥 Export Outstanding</button>
    </div>
    <div class="tabs">
      <button class="tab active" onclick="switchPayTab('all',this)">All Bills</button>
      <button class="tab" onclick="switchPayTab('Unpaid',this)">Unpaid</button>
      <button class="tab" onclick="switchPayTab('Paid',this)">Paid</button>
    </div>
    <div id="pay-content"></div>`;
  loadPaymentTab('all');
}

async function switchPayTab(status, btn) {
  document.querySelectorAll('#page-payments .tab').forEach(t => t.classList.remove('active'));
  btn.classList.add('active');
  loadPaymentTab(status);
}

async function loadPaymentTab(status) {
  const el = document.getElementById('pay-content');
  if (!el) return;
  try {
    const url = status === 'all' ? '/bills' : `/bills?status=${encodeURIComponent(status)}`;
    const bills = await API.get(url);
    const totalAmt = bills.reduce((s, b) => s + b.totalAmount, 0);
    el.innerHTML = `
      <div class="card">
        <div class="table-wrapper">
          <table class="data-table">
            <thead><tr><th>Date</th><th>Bill No</th><th>Hotel</th><th>Amount</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              ${bills.length ? bills.map(b => `
                <tr>
                  <td>${fmtDate(b.date)}</td><td><strong>${b.billNumber}</strong></td><td>${b.hotelName}</td>
                  <td><strong>${fmt(b.totalAmount)}</strong></td>
                  <td><span class="badge badge-${b.paymentStatus==='Paid'?'paid':'unpaid'}">${b.paymentStatus}</span></td>
                  <td>${b.paymentStatus==='Unpaid'
                    ? `<button class="btn btn-sm btn-success" onclick="markPaid('${b.billNumber}')">✅ Mark Paid</button>`
                    : `<button class="btn btn-sm btn-secondary" onclick="markUnpaid('${b.billNumber}')">↩ Mark Unpaid</button>`}</td>
                </tr>`).join('')
                : `<tr><td colspan="6"><div class="empty-state"><div class="empty-state-icon">🎉</div><p>No bills here</p></div></td></tr>`}
            </tbody>
          </table>
        </div>
        ${bills.length ? `<div class="total-row"><div><div class="total-row-label">TOTAL</div><div class="total-row-value">${fmt(totalAmt)}</div></div><div style="opacity:.7;font-size:.85rem;">${bills.length} bills</div></div>` : ''}
      </div>`;
  } catch(e) {}
}

async function markPaid(billNumber) {
  try {
    await API.patch(`/bills/${billNumber}/status`, { paymentStatus: 'Paid' });
    showToast(`Bill #${billNumber} marked Paid ✅`);
    const activeTab = document.querySelector('#page-payments .tab.active')?.textContent || '';
    loadPaymentTab(activeTab === 'Unpaid' ? 'Unpaid' : activeTab === 'Paid' ? 'Paid' : 'all');
  } catch(e) { showToast('Error', 'error'); }
}

async function markUnpaid(billNumber) {
  try {
    await API.patch(`/bills/${billNumber}/status`, { paymentStatus: 'Unpaid' });
    showToast(`Bill #${billNumber} marked Unpaid`);
    const activeTab = document.querySelector('#page-payments .tab.active')?.textContent || '';
    loadPaymentTab(activeTab === 'Unpaid' ? 'Unpaid' : activeTab === 'Paid' ? 'Paid' : 'all');
  } catch(e) { showToast('Error', 'error'); }
}

// ── SHOP SALE PAGE ────────────────────────────────────────────────────────────
async function renderShopSale() {
  const el = document.getElementById('page-shop-sale');
  el.innerHTML = `
    <div class="page-header">
      <div><div class="page-title">Shop Sales</div><div class="page-subtitle">Walk-in customer sales management</div></div>
      <button class="btn btn-primary" onclick="showAddShopSaleForm()">➕ New Shop Sale</button>
    </div>
    <div id="shop-sale-form-area"></div>
    <div class="card" style="margin-bottom:16px;margin-top:16px;">
      <div class="card-body" style="padding-bottom:16px;">
        <div class="filter-bar">
          <div class="form-group"><label class="label">Search</label><input class="input" id="ss-search" placeholder="Sale ID / Customer / Date" oninput="filterShopSales()"></div>
          <div class="form-group"><label class="label">Status</label>
            <select class="select" id="ss-status" onchange="filterShopSales()">
              <option value="">All</option><option value="Paid">Paid</option><option value="Unpaid">Unpaid</option>
            </select>
          </div>
          <button class="btn btn-gold" onclick="exportShopFiltered()" style="margin-left:auto;">📥 Export Excel</button>
        </div>
      </div>
    </div>
    <div class="card">
      <div class="table-wrapper">
        <table class="data-table">
          <thead><tr><th>Date</th><th>Sale ID</th><th>Customer</th><th>Items</th><th>Total</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody id="shop-sales-body"><tr><td colspan="7" style="text-align:center;padding:32px;color:#64748b;">Loading…</td></tr></tbody>
        </table>
      </div>
    </div>`;
  filterShopSales();
}

function showAddShopSaleForm(sale) {
  editingShopSale = sale || null;
  const isEdit = !!sale;
  itemCounter = isEdit ? sale.items.length - 1 : 0;
  const items = isEdit ? sale.items : [{ fishName: '', quantity: '', rate: '', total: '' }];
  const formArea = document.getElementById('shop-sale-form-area');

  formArea.innerHTML = `
    <div class="card" style="margin-bottom:16px;border:2px solid var(--aqua);">
      <div class="card-header" style="background:linear-gradient(135deg,var(--deep),var(--ocean));color:white;border-radius:11px 11px 0 0;">
        <span class="card-title" style="color:white;">🛒 ${isEdit ? `Edit Sale #${sale.saleId}` : 'New Shop Sale'}</span>
        <button class="btn btn-sm btn-secondary" onclick="cancelShopSaleForm()">✕ Cancel</button>
      </div>
      <div class="card-body">
        <div class="form-grid">
          <div class="form-group">
            <label class="label">Sale ID *</label>
            <input class="input" id="ss-saleId" placeholder="e.g. SHP-001" value="${isEdit ? sale.saleId : ''}" ${isEdit ? 'readonly' : ''}>
          </div>
          <div class="form-group">
            <label class="label">Date *</label>
            <input class="input" type="date" id="ss-date" value="${isEdit ? sale.date : today()}">
          </div>
          <div class="form-group">
            <label class="label">Customer Name *</label>
            <div class="autocomplete-wrapper">
              <input class="input" id="ss-customer" placeholder="Customer name" value="${isEdit ? sale.customerName : ''}">
            </div>
          </div>
        </div>
        ${itemsTableHTML(items)}
        <hr class="section-divider">
        <div class="form-grid-2">
          <div class="form-group">
            <label class="label">Payment Status</label>
            <select class="select" id="ss-status-form">
              <option value="Unpaid" ${!isEdit || sale.paymentStatus === 'Unpaid' ? 'selected' : ''}>Unpaid</option>
              <option value="Paid" ${isEdit && sale.paymentStatus === 'Paid' ? 'selected' : ''}>Paid</option>
            </select>
          </div>
        </div>
        <div style="margin-top:20px;display:flex;gap:12px;justify-content:flex-end;">
          <button class="btn btn-secondary" onclick="cancelShopSaleForm()">Cancel</button>
          <button class="btn btn-primary" onclick="${isEdit ? 'submitEditShopSale()' : 'submitShopSale()'}">
            ${isEdit ? '💾 Save Changes' : '✅ Create Sale'}
          </button>
        </div>
      </div>
    </div>`;

  autocomplete(document.getElementById('ss-customer'), customerSuggestions);
  items.forEach((_, i) => autocomplete(document.getElementById(`fish-${i}`), fishSuggestions));
  formArea.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function cancelShopSaleForm() {
  document.getElementById('shop-sale-form-area').innerHTML = '';
  editingShopSale = null;
}

async function submitShopSale() {
  const saleId       = document.getElementById('ss-saleId').value.trim();
  const date         = document.getElementById('ss-date').value;
  const customerName = document.getElementById('ss-customer').value.trim();
  const paymentStatus = document.getElementById('ss-status-form').value;
  const items = getItemsFromForm();

  if (!saleId)        return showToast('Sale ID is required', 'error');
  if (!date)          return showToast('Date is required', 'error');
  if (!customerName)  return showToast('Customer name is required', 'error');
  if (!items.length)  return showToast('Add at least one fish item', 'error');

  try {
    await API.post('/shop-sales', { saleId, date, customerName, items, paymentStatus });
    showToast('✅ Shop sale created!');
    await loadSuggestions();
    cancelShopSaleForm();
    filterShopSales();
  } catch(e) { showToast(e.error || 'Error creating sale', 'error'); }
}

async function submitEditShopSale() {
  const saleId       = editingShopSale.saleId;
  const date         = document.getElementById('ss-date').value;
  const customerName = document.getElementById('ss-customer').value.trim();
  const paymentStatus = document.getElementById('ss-status-form').value;
  const items = getItemsFromForm();

  if (!date || !customerName || !items.length) return showToast('Please fill all required fields', 'error');
  try {
    await API.put(`/shop-sales/${saleId}`, { date, customerName, items, paymentStatus });
    showToast('✅ Sale updated!');
    await loadSuggestions();
    cancelShopSaleForm();
    filterShopSales();
  } catch(e) { showToast(e.error || 'Error updating sale', 'error'); }
}

async function filterShopSales() {
  const search = document.getElementById('ss-search')?.value || '';
  const status = document.getElementById('ss-status')?.value || '';
  try {
    const sales = await API.get(`/shop-sales?search=${encodeURIComponent(search)}&status=${encodeURIComponent(status)}`);
    const tbody = document.getElementById('shop-sales-body');
    if (!sales.length) { tbody.innerHTML = `<tr><td colspan="7"><div class="empty-state"><div class="empty-state-icon">📭</div><p>No shop sales found</p></div></td></tr>`; return; }
    tbody.innerHTML = sales.map(s => `
      <tr>
        <td>${fmtDate(s.date)}</td>
        <td><strong>${s.saleId}</strong></td>
        <td>${s.customerName}</td>
        <td>${(s.items||[]).length} item(s)</td>
        <td><strong>${fmt(s.totalAmount)}</strong></td>
        <td>
          <select class="status-select" onchange="quickShopStatus('${s.saleId}', this.value)">
            <option value="Paid" ${s.paymentStatus==='Paid'?'selected':''}>✅ Paid</option>
            <option value="Unpaid" ${s.paymentStatus==='Unpaid'?'selected':''}>🔴 Unpaid</option>
          </select>
        </td>
        <td>
          <button class="btn btn-sm btn-secondary" onclick="viewShopSale('${s.saleId}')">👁</button>
          <button class="btn btn-sm btn-outline" onclick="editShopSale('${s.saleId}')">✏️</button>
          <button class="btn btn-sm btn-danger" onclick="deleteShopSale('${s.saleId}')">🗑</button>
        </td>    
      </tr>`).join('');
  } catch(e) {}
}

async function quickShopStatus(saleId, status) {
  try { await API.patch(`/shop-sales/${saleId}/status`, { paymentStatus: status }); showToast(`Status → ${status}`); }
  catch(e) { showToast('Error', 'error'); }
}

async function viewShopSale(saleId) {
  try {
    const s = await API.get(`/shop-sales/${saleId}`);
    openModal(`Shop Sale #${s.saleId}`, `
      <div class="bill-detail-header">
        <div class="bill-detail-field"><div class="bill-detail-label">Sale ID</div><div class="bill-detail-value">${s.saleId}</div></div>
        <div class="bill-detail-field"><div class="bill-detail-label">Date</div><div class="bill-detail-value">${fmtDate(s.date)}</div></div>
        <div class="bill-detail-field"><div class="bill-detail-label">Customer</div><div class="bill-detail-value">${s.customerName}</div></div>
      </div>
      <div class="bill-items-mini">
        <table>
          <thead><tr><th>Fish Name</th><th>Qty (kg)</th><th>Rate (Rs/kg)</th><th>Total (Rs.)</th></tr></thead>
          <tbody>${(s.items||[]).map(i => `<tr><td>${i.fishName}</td><td>${i.quantity}</td><td>${i.rate ? fmt(i.rate) : '—'}</td><td>${fmt(i.total)}</td></tr>`).join('')}</tbody>
        </table>
      </div>
      <div class="total-row" style="border-radius:10px;margin-top:12px;">
        <div><div class="total-row-label">TOTAL</div><div class="total-row-value">${fmt(s.totalAmount)}</div></div>
        <span class="badge badge-${s.paymentStatus==='Paid'?'paid':'unpaid'}" style="font-size:.9rem;padding:8px 16px;">${s.paymentStatus}</span>
      </div>
      <div style="margin-top:16px;display:flex;gap:10px;justify-content:flex-end;">
        <button class="btn btn-outline" onclick="editShopSale('${s.saleId}');closeModal()">✏️ Edit</button>
        <button class="btn btn-primary" onclick="closeModal()">Close</button>
      </div>`);
  } catch(e) { showToast('Error loading sale', 'error'); }
}

async function editShopSale(saleId) {
  try {
    const sale = await API.get(`/shop-sales/${saleId}`);
    showAddShopSaleForm(sale);
  } catch(e) { showToast('Error', 'error'); }
}

async function deleteShopSale(saleId) {
  if (!confirm(`Delete Sale #${saleId}? This cannot be undone.`)) return;
  try { await API.del(`/shop-sales/${saleId}`); showToast('Sale deleted'); filterShopSales(); }
  catch(e) { showToast('Error', 'error'); }
}

function exportShopFiltered() {
  const search = document.getElementById('ss-search')?.value || '';
  const status = document.getElementById('ss-status')?.value || '';
  window.location.href = API.exportUrl(`/export/shop-filtered?search=${encodeURIComponent(search)}&status=${encodeURIComponent(status)}`);
}

// ── REPORTS PAGE ──────────────────────────────────────────────────────────────
function renderReports() {
  const el = document.getElementById('page-reports');
  el.innerHTML = `
    <div class="page-header">
      <div><div class="page-title">Reports & Analytics</div><div class="page-subtitle">Generate detailed business reports</div></div>
    </div>
    <div class="tabs">
      <button class="tab active" onclick="switchReportTab('range',this)">📅 Date Range</button>
      <button class="tab" onclick="switchReportTab('monthly',this)">📆 Monthly</button>
      <button class="tab" onclick="switchReportTab('outstanding',this)">💸 Outstanding</button>
      <button class="tab" onclick="switchReportTab('export',this)">📥 Export</button>
    </div>
    <div id="report-tab-range"  class="tab-content active">${renderDateRangeTab()}</div>
    <div id="report-tab-monthly" class="tab-content">${renderMonthlyTab()}</div>
    <div id="report-tab-outstanding" class="tab-content">${renderOutstandingTab()}</div>
    <div id="report-tab-export" class="tab-content">${renderExportTab()}</div>`;
}

function switchReportTab(name, btn) {
  document.querySelectorAll('#page-reports .tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('#page-reports .tab-content').forEach(t => t.classList.remove('active'));
  btn.classList.add('active');
  document.getElementById(`report-tab-${name}`).classList.add('active');
}

function renderDateRangeTab() {
  return `
    <div class="card">
      <div class="card-header"><span class="card-title">📅 Hotel Bills — Date Range Report</span></div>
      <div class="card-body">
        <div class="form-grid">
          <div class="form-group"><label class="label">Hotel Name</label><div class="autocomplete-wrapper"><input class="input" id="rdr-hotel" placeholder="All hotels (leave blank)"></div></div>
          <div class="form-group"><label class="label">Start Date</label><input class="input" type="date" id="rdr-start"></div>
          <div class="form-group"><label class="label">End Date</label><input class="input" type="date" id="rdr-end" value="${today()}"></div>
        </div>
        <div style="margin-top:16px;display:flex;gap:12px;">
          <button class="btn btn-primary" onclick="runDateRange()">🔍 Generate</button>
          <button class="btn btn-gold" onclick="exportDateRange()">📥 Export Excel</button>
        </div>
      </div>
    </div>
    <div id="rdr-result"></div>`;
}

async function runDateRange() {
  const hotel = document.getElementById('rdr-hotel').value.trim();
  const startDate = document.getElementById('rdr-start').value;
  const endDate   = document.getElementById('rdr-end').value;
  try {
    const r = await API.get(`/reports/date-range?hotel=${encodeURIComponent(hotel)}&startDate=${startDate}&endDate=${endDate}`);
    const el = document.getElementById('rdr-result');
    if (!r.bills.length) { el.innerHTML = `<div class="empty-state" style="margin-top:16px;"><div class="empty-state-icon">📭</div><p>No bills found for this range</p></div>`; return; }
    el.innerHTML = `
      <div class="summary-box" style="margin-top:16px;">
        <h4>Date Range Summary</h4>
        <div class="summary-grid">
          <div><div class="summary-item-label">Total Bills</div><div class="summary-item-value">${r.count}</div></div>
          <div><div class="summary-item-label">Total Amount</div><div class="summary-item-value">Rs.${Number(r.totalAmount).toLocaleString()}</div></div>
          <div><div class="summary-item-label">Hotel</div><div class="summary-item-value">${hotel || 'All'}</div></div>
          <div><div class="summary-item-label">Period</div><div class="summary-item-value">${startDate ? fmtDate(startDate) : '—'} → ${endDate ? fmtDate(endDate) : '—'}</div></div>
        </div>
      </div>
      <div class="card" style="margin-top:16px;">
        <div class="table-wrapper">
          <table class="data-table">
            <thead><tr><th>Date</th><th>Bill No</th><th>Hotel</th><th>Items</th><th>Total</th><th>Status</th></tr></thead>
            <tbody>${r.bills.map(b => `<tr><td>${fmtDate(b.date)}</td><td><strong>${b.billNumber}</strong></td><td>${b.hotelName}</td><td>${(b.items||[]).length}</td><td>${fmt(b.totalAmount)}</td><td><span class="badge badge-${b.paymentStatus==='Paid'?'paid':'unpaid'}">${b.paymentStatus}</span></td></tr>`).join('')}</tbody>
          </table>
        </div>
        <div class="total-row"><div><div class="total-row-label">TOTAL</div><div class="total-row-value">${fmt(r.totalAmount)}</div></div></div>
      </div>`;
  } catch(e) { showToast('Error', 'error'); }
}

function exportDateRange() {
  const hotel = document.getElementById('rdr-hotel').value.trim();
  const startDate = document.getElementById('rdr-start').value;
  const endDate = document.getElementById('rdr-end').value;
  window.location.href = API.exportUrl(`/export/filtered?hotel=${encodeURIComponent(hotel)}&startDate=${startDate}&endDate=${endDate}`);
}

function renderMonthlyTab() {
  const thisMonth = today().slice(0, 7);
  return `
    <div class="card">
      <div class="card-header"><span class="card-title">📆 Monthly Summary</span></div>
      <div class="card-body">
        <div class="form-grid-2">
          <div class="form-group"><label class="label">Hotel Name</label><div class="autocomplete-wrapper"><input class="input" id="rm-hotel" placeholder="All hotels (leave blank)"></div></div>
          <div class="form-group"><label class="label">Month</label><input class="input" type="month" id="rm-month" value="${thisMonth}"></div>
        </div>
        <div style="margin-top:16px;display:flex;gap:12px;flex-wrap:wrap;">
          <button class="btn btn-primary" onclick="runMonthly()">🔍 Generate</button>
          <button class="btn btn-gold" onclick="exportMonthly()">📥 Export Excel</button>
          <button class="btn btn-secondary" onclick="exportMonthlyWord()">📄 Export Word</button>
        </div>
      </div>
    </div>
    <div id="rm-result"></div>`;
}

async function runMonthly() {
  const hotel = document.getElementById('rm-hotel').value.trim();
  const month = document.getElementById('rm-month').value;
  try {
    const r = await API.get(`/reports/monthly?hotel=${encodeURIComponent(hotel)}&month=${month}`);
    const el = document.getElementById('rm-result');
    const summary = Array.isArray(r.summary) ? r.summary : [];
    el.innerHTML = `
      <div class="summary-box" style="margin-top:16px;">
        <h4>Monthly Summary — ${month}</h4>
        <div class="summary-grid">
          <div><div class="summary-item-label">Total Hotels</div><div class="summary-item-value">${r.hotelCount || summary.length}</div></div>
          <div><div class="summary-item-label">Total Bills</div><div class="summary-item-value">${r.billCount || 0}</div></div>
          <div><div class="summary-item-label">Total Amount</div><div class="summary-item-value">Rs.${Number(r.totalAmount || 0).toLocaleString()}</div></div>
          <div><div class="summary-item-label">Paid</div><div class="summary-item-value">${r.paidCount || 0}</div></div>
          <div><div class="summary-item-label">Unpaid</div><div class="summary-item-value">${r.unpaidCount || 0}</div></div>
        </div>
      </div>
      ${summary.length ? `<div class="card" style="margin-top:16px;"><div class="table-wrapper"><table class="data-table"><thead><tr><th>Hotel</th><th>Bills</th><th>Paid</th><th>Unpaid</th><th>Total</th></tr></thead><tbody>${summary.map(h => `<tr><td><strong>${h.hotelName}</strong></td><td>${h.billCount}</td><td>${h.paidCount}</td><td>${h.unpaidCount}</td><td>${fmt(h.totalAmount)}</td></tr>`).join('')}</tbody></table></div></div>` : `<div class="empty-state" style="margin-top:16px;"><div class="empty-state-icon">📭</div><p>No hotel sales for this month</p></div>`}
    `;
  } catch(e) { showToast('Error', 'error'); }
}

function exportMonthly() {
  const hotel = document.getElementById('rm-hotel').value.trim();
  const month = document.getElementById('rm-month').value;
  window.location.href = API.exportUrl(`/export/monthly?hotel=${encodeURIComponent(hotel)}&month=${month}`);
}

async function exportMonthlyWord() {
  const hotel = document.getElementById('rm-hotel').value.trim();
  const month = document.getElementById('rm-month').value;
  const filename = `SurangaSeaFood_Monthly_${month || 'All'}.doc`;
  const url = API.exportUrl(`/export/monthly-word?hotel=${encodeURIComponent(hotel)}&month=${month}`);

  try {
    const response = await fetch(url);
    if (!response.ok) {
      showToast('Failed to export Word report.', 'error');
      return;
    }

    const blob = await response.blob();
    const downloadUrl = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = downloadUrl;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(downloadUrl);
  } catch (error) {
    console.error(error);
    showToast('Error exporting Word report.', 'error');
  }
}

function renderOutstandingTab() {
  return `
    <div class="tabs" style="margin-bottom:16px;border-bottom:2px solid var(--border);">
      <button class="tab active" onclick="switchOutstandingTab('hotel',this)">🏨 Hotel Outstanding</button>
      <button class="tab" onclick="switchOutstandingTab('shop',this)">🛒 Shop Outstanding</button>
    </div>
    <div id="out-tab-hotel" class="tab-content active">
      <div class="card">
        <div class="card-header"><span class="card-title">💸 Hotel Bills Outstanding</span></div>
        <div class="card-body">
          <div class="form-grid-2">
            <div class="form-group"><label class="label">Hotel Name</label><div class="autocomplete-wrapper"><input class="input" id="ro-hotel" placeholder="All hotels (leave blank)"></div></div>
          </div>
          <div style="margin-top:16px;display:flex;gap:12px;">
            <button class="btn btn-primary" onclick="runOutstanding()">🔍 Generate</button>
            <button class="btn btn-gold" onclick="exportOutstanding()">📥 Export Excel</button>
          </div>
        </div>
      </div>
      <div id="ro-result"></div>
    </div>
    <div id="out-tab-shop" class="tab-content">
      <div class="card">
        <div class="card-header"><span class="card-title">💸 Shop Sales Outstanding</span></div>
        <div class="card-body">
          <div class="form-grid-2">
            <div class="form-group"><label class="label">Customer Name</label><div class="autocomplete-wrapper"><input class="input" id="ro-customer" placeholder="All customers (leave blank)"></div></div>
          </div>
          <div style="margin-top:16px;">
            <button class="btn btn-primary" onclick="runShopOutstanding()">🔍 Generate</button>
          </div>
        </div>
      </div>
      <div id="ro-shop-result"></div>
    </div>`;
}

function switchOutstandingTab(name, btn) {
  document.querySelectorAll('#report-tab-outstanding .tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('#report-tab-outstanding .tab-content').forEach(t => t.classList.remove('active'));
  btn.classList.add('active');
  document.getElementById(`out-tab-${name}`).classList.add('active');
}

async function runOutstanding() {
  const hotel = document.getElementById('ro-hotel').value.trim();
  try {
    const r = await API.get(`/reports/outstanding?hotel=${encodeURIComponent(hotel)}`);
    const el = document.getElementById('ro-result');
    el.innerHTML = `
      <div class="summary-box" style="margin-top:16px;background:linear-gradient(135deg,#7f1d1d,#ef4444);">
        <h4>Hotel Outstanding${hotel ? ` — ${hotel}` : ''}</h4>
        <div class="summary-grid">
          <div><div class="summary-item-label">Unpaid Bills</div><div class="summary-item-value">${r.count}</div></div>
          <div><div class="summary-item-label">Total Outstanding</div><div class="summary-item-value">Rs.${Number(r.totalOutstanding).toLocaleString()}</div></div>
        </div>
      </div>
      ${r.bills.length ? `<div class="card" style="margin-top:16px;"><div class="table-wrapper"><table class="data-table"><thead><tr><th>Date</th><th>Bill No</th><th>Hotel</th><th>Amount Due</th><th>Action</th></tr></thead><tbody>${r.bills.map(b => `<tr><td>${fmtDate(b.date)}</td><td><strong>${b.billNumber}</strong></td><td>${b.hotelName}</td><td><strong style="color:#ef4444">${fmt(b.totalAmount)}</strong></td><td><button class="btn btn-sm btn-success" onclick="markPaid('${b.billNumber}');setTimeout(runOutstanding,300)">✅ Mark Paid</button></td></tr>`).join('')}</tbody></table></div><div class="total-row" style="background:linear-gradient(135deg,#7f1d1d,#991b1b)"><div><div class="total-row-label">TOTAL OUTSTANDING</div><div class="total-row-value">${fmt(r.totalOutstanding)}</div></div></div></div>`
      : `<div class="empty-state" style="margin-top:16px;"><div class="empty-state-icon">🎉</div><p>No outstanding!</p></div>`}`;
  } catch(e) { showToast('Error', 'error'); }
}

async function runShopOutstanding() {
  const customer = document.getElementById('ro-customer').value.trim();
  try {
    const r = await API.get(`/reports/shop-outstanding?customer=${encodeURIComponent(customer)}`);
    const el = document.getElementById('ro-shop-result');
    el.innerHTML = `
      <div class="summary-box" style="margin-top:16px;background:linear-gradient(135deg,#7f1d1d,#ef4444);">
        <h4>Shop Outstanding${customer ? ` — ${customer}` : ''}</h4>
        <div class="summary-grid">
          <div><div class="summary-item-label">Unpaid Sales</div><div class="summary-item-value">${r.count}</div></div>
          <div><div class="summary-item-label">Total Outstanding</div><div class="summary-item-value">Rs.${Number(r.totalOutstanding).toLocaleString()}</div></div>
        </div>
      </div>
      ${r.sales.length ? `<div class="card" style="margin-top:16px;"><div class="table-wrapper"><table class="data-table"><thead><tr><th>Date</th><th>Sale ID</th><th>Customer</th><th>Amount Due</th><th>Action</th></tr></thead><tbody>${r.sales.map(s => `<tr><td>${fmtDate(s.date)}</td><td><strong>${s.saleId}</strong></td><td>${s.customerName}</td><td><strong style="color:#ef4444">${fmt(s.totalAmount)}</strong></td><td><button class="btn btn-sm btn-success" onclick="quickShopStatus('${s.saleId}','Paid');setTimeout(runShopOutstanding,300)">✅ Mark Paid</button></td></tr>`).join('')}</tbody></table></div><div class="total-row" style="background:linear-gradient(135deg,#7f1d1d,#991b1b)"><div><div class="total-row-label">TOTAL OUTSTANDING</div><div class="total-row-value">${fmt(r.totalOutstanding)}</div></div></div></div>`
      : `<div class="empty-state" style="margin-top:16px;"><div class="empty-state-icon">🎉</div><p>No outstanding!</p></div>`}`;
  } catch(e) { showToast('Error', 'error'); }
}

function exportOutstanding() {
  const hotel = document.getElementById('ro-hotel').value.trim();
  window.location.href = API.exportUrl(`/export/outstanding?hotel=${encodeURIComponent(hotel)}`);
}

function renderExportTab() {
  return `
    <div class="card">
      <div class="card-header"><span class="card-title">📥 Export to Excel</span></div>
      <div class="card-body">
        <p style="color:var(--text-muted);margin-bottom:20px;font-size:.9rem;">Download as Excel (.xlsx). Rate per kg column is included in all exports.</p>
        <div class="export-grid">
          <div class="export-card" onclick="window.location.href=API.exportUrl('/export/all')">
            <div class="export-card-icon">📊</div>
            <div class="export-card-title">All Records</div>
            <div class="export-card-sub">Hotel bills + Shop sales</div>
          </div>
          <div class="export-card" onclick="navigate('bills')">
            <div class="export-card-icon">🏨</div>
            <div class="export-card-title">Hotel Bills</div>
            <div class="export-card-sub">Filter on Bills page, then export</div>
          </div>
          <div class="export-card" onclick="navigate('shop-sale')">
            <div class="export-card-icon">🛒</div>
            <div class="export-card-title">Shop Sales</div>
            <div class="export-card-sub">Filter on Shop Sales page, then export</div>
          </div>
          <div class="export-card" onclick="switchReportTab('monthly',document.querySelectorAll('#page-reports .tab')[1])">
            <div class="export-card-icon">📆</div>
            <div class="export-card-title">Monthly</div>
            <div class="export-card-sub">Select hotel & month</div>
          </div>
          <div class="export-card" onclick="switchReportTab('outstanding',document.querySelectorAll('#page-reports .tab')[2])">
            <div class="export-card-icon">💸</div>
            <div class="export-card-title">Outstanding</div>
            <div class="export-card-sub">All unpaid bills/sales</div>
          </div>
        </div>
        <div style="margin-top:24px;padding:16px;background:var(--surface);border-radius:10px;border:1px solid var(--border);">
          <strong style="font-size:.85rem;">📝 Export Columns:</strong>
          <p style="font-size:.82rem;color:var(--text-muted);margin-top:6px;">Date | Bill/Sale No | Hotel/Customer | Fish Name | Qty (kg) | <strong>Rate (Rs/kg)</strong> | Item Total | Bill Total | Status</p>
        </div>
      </div>
    </div>`;
}

// ── PURCHASE ORDERS PAGE ──────────────────────────────────────────────────────
async function renderPurchaseOrders() {
  const el = document.getElementById('page-purchase-orders');
  el.innerHTML = `
    <div class="page-header">
      <div><div class="page-title">Purchase Orders</div><div class="page-subtitle">Manage supplier purchases and deliveries</div></div>
      <button class="btn btn-primary" onclick="showAddPurchaseOrderForm()">➕ New Purchase Order</button>
    </div>
    <div id="po-form-area"></div>
    <div class="card" style="margin-bottom:16px;margin-top:16px;">
      <div class="card-body" style="padding-bottom:16px;">
        <div class="filter-bar">
          <div class="form-group"><label class="label">Search</label><input class="input" id="po-search" placeholder="PO ID / Supplier / Date" oninput="filterPurchaseOrders()"></div>
          <div class="form-group"><label class="label">Status</label>
            <select class="select" id="po-status" onchange="filterPurchaseOrders()">
              <option value="">All</option><option value="Pending">Pending</option><option value="Received">Received</option><option value="Cancelled">Cancelled</option>
            </select>
          </div>
          <button class="btn btn-gold" onclick="exportPurchaseOrders()" style="margin-left:auto;">📥 Export Excel</button>
        </div>
      </div>
    </div>
    <div class="card">
      <div class="table-wrapper">
        <table class="data-table">
          <thead><tr><th>Date</th><th>PO ID</th><th>Supplier</th><th>Items</th><th>Total</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody id="purchase-orders-body"><tr><td colspan="7" style="text-align:center;padding:32px;color:#64748b;">Loading…</td></tr></tbody>
        </table>
      </div>
    </div>`;
  filterPurchaseOrders();
}

function showAddPurchaseOrderForm(po) {
  editingPurchaseOrder = po || null;
  const isEdit = !!po;
  itemCounter = isEdit ? (po.items?.length || 1) - 1 : 0;
  dropCounter = isEdit ? (po.drops?.length || 1) - 1 : 0;
  const items = isEdit ? po.items : [{ fishName: '', quantity: '', rate: '', total: '' }];
  const drops = isEdit ? po.drops || [] : [{ locationName: '', quantityDropped: '' }];
  const formArea = document.getElementById('po-form-area');

  formArea.innerHTML = `
    <div class="card" style="margin-bottom:16px;border:2px solid var(--aqua);">
      <div class="card-header" style="background:linear-gradient(135deg,var(--deep),var(--ocean));color:white;border-radius:11px 11px 0 0;">
        <span class="card-title" style="color:white;">📦 ${isEdit ? `Edit PO #${po.poId}` : 'New Purchase Order'}</span>
        <button class="btn btn-sm btn-secondary" onclick="cancelPurchaseOrderForm()">✕ Cancel</button>
      </div>
      <div class="card-body">
        <div class="form-grid">
          <div class="form-group">
            <label class="label">PO ID *</label>
            <input class="input" id="po-poId" placeholder="e.g. PO-001" value="${isEdit ? po.poId : ''}" ${isEdit ? 'readonly' : ''}>
          </div>
          <div class="form-group">
            <label class="label">Date *</label>
            <input class="input" type="date" id="po-date" value="${isEdit ? po.date : today()}">
          </div>
          <div class="form-group">
            <label class="label">Supplier Name *</label>
            <div class="autocomplete-wrapper">
              <input class="input" id="po-supplier" placeholder="Supplier name" value="${isEdit ? po.supplierName : ''}">
            </div>
          </div>
        </div>
        ${itemsTableHTML(items)}
        ${dropsTableHTML(drops)}
        <hr class="section-divider">
        <div class="form-grid">
          <div class="form-group">
            <label class="label">Expected Delivery Date</label>
            <input class="input" type="date" id="po-deliveryDate" value="${isEdit ? po.expectedDeliveryDate : ''}">
          </div>
          <div class="form-group">
            <label class="label">Cool Room Qty (kg)</label>
            <input class="input" type="number" step="0.01" min="0" id="po-coolRoomQuantity" value="${isEdit ? po.coolRoomQuantity || '' : ''}">
          </div>
          <div class="form-group">
            <label class="label">Status</label>
            <select class="select" id="po-status-form">
              <option value="Pending" ${!isEdit || po.status === 'Pending' ? 'selected' : ''}>Pending</option>
              <option value="Received" ${isEdit && po.status === 'Received' ? 'selected' : ''}>Received</option>
              <option value="Cancelled" ${isEdit && po.status === 'Cancelled' ? 'selected' : ''}>Cancelled</option>
            </select>
          </div>
          <div class="form-group">
            <label class="label">Bill Attachment</label>
            <input class="input" type="file" id="po-bill" accept=".pdf,.jpg,.jpeg,.png">
            ${isEdit && po.billFile ? `<div style="margin-top:8px;"><a href="/uploads/${po.billFile}" target="_blank" class="btn btn-sm btn-outline">📎 View Bill</a></div>` : ''}
          </div>
        </div>
        <div style="margin-top:20px;display:flex;gap:12px;justify-content:flex-end;">
          <button class="btn btn-secondary" onclick="cancelPurchaseOrderForm()">Cancel</button>
          <button class="btn btn-primary" onclick="${isEdit ? 'submitEditPurchaseOrder()' : 'submitPurchaseOrder()'}">
            ${isEdit ? '💾 Save Changes' : '✅ Create PO'}
          </button>
        </div>
      </div>
    </div>`;

  autocomplete(document.getElementById('po-supplier'), hotelSuggestions); // Reuse hotel suggestions for suppliers
  items.forEach((_, i) => autocomplete(document.getElementById(`fish-${i}`), fishSuggestions));
  formArea.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function cancelPurchaseOrderForm() {
  document.getElementById('po-form-area').innerHTML = '';
  editingPurchaseOrder = null;
}

async function submitPurchaseOrder() {
  const poId = document.getElementById('po-poId').value.trim();
  const date = document.getElementById('po-date').value;
  const supplierName = document.getElementById('po-supplier').value.trim();
  const expectedDeliveryDate = document.getElementById('po-deliveryDate').value;
  const coolRoomQuantity = parseFloat(document.getElementById('po-coolRoomQuantity').value) || 0;
  const status = document.getElementById('po-status-form').value;
  const items = getItemsFromForm();
  const drops = getDropsFromForm();
  const billFile = document.getElementById('po-bill').files[0];

  if (!poId) return showToast('PO ID is required', 'error');
  if (!date) return showToast('Date is required', 'error');
  if (!supplierName) return showToast('Supplier name is required', 'error');
  if (!items.length) return showToast('Add at least one fish item', 'error');

  const formData = new FormData();
  formData.append('poId', poId);
  formData.append('date', date);
  formData.append('supplierName', supplierName);
  formData.append('expectedDeliveryDate', expectedDeliveryDate);
  formData.append('coolRoomQuantity', coolRoomQuantity);
  formData.append('status', status);
  formData.append('items', JSON.stringify(items));
  formData.append('drops', JSON.stringify(drops));
  if (billFile) formData.append('bill', billFile);

  try {
    await API.postForm('/purchase-orders', formData);
    showToast('✅ Purchase order created!');
    await loadSuggestions();
    cancelPurchaseOrderForm();
    filterPurchaseOrders();
  } catch(e) { showToast(e.error || 'Error creating PO', 'error'); }
}

async function submitEditPurchaseOrder() {
  const poId = editingPurchaseOrder.poId;
  const date = document.getElementById('po-date').value;
  const supplierName = document.getElementById('po-supplier').value.trim();
  const expectedDeliveryDate = document.getElementById('po-deliveryDate').value;
  const coolRoomQuantity = parseFloat(document.getElementById('po-coolRoomQuantity').value) || 0;
  const status = document.getElementById('po-status-form').value;
  const items = getItemsFromForm();
  const drops = getDropsFromForm();
  const billFile = document.getElementById('po-bill').files[0];

  if (!date || !supplierName || !items.length) return showToast('Please fill all required fields', 'error');

  const formData = new FormData();
  formData.append('date', date);
  formData.append('supplierName', supplierName);
  formData.append('expectedDeliveryDate', expectedDeliveryDate);
  formData.append('coolRoomQuantity', coolRoomQuantity);
  formData.append('status', status);
  formData.append('items', JSON.stringify(items));
  formData.append('drops', JSON.stringify(drops));
  if (billFile) formData.append('bill', billFile);

  try {
    await API.putForm(`/purchase-orders/${poId}`, formData);
    showToast('✅ Purchase order updated!');
    await loadSuggestions();
    cancelPurchaseOrderForm();
    filterPurchaseOrders();
  } catch(e) { showToast(e.error || 'Error updating PO', 'error'); }
}

async function filterPurchaseOrders() {
  const search = document.getElementById('po-search')?.value || '';
  const status = document.getElementById('po-status')?.value || '';
  try {
    const pos = await API.get(`/purchase-orders?search=${encodeURIComponent(search)}&status=${encodeURIComponent(status)}`);
    const tbody = document.getElementById('purchase-orders-body');
    if (!pos.length) { tbody.innerHTML = `<tr><td colspan="7"><div class="empty-state"><div class="empty-state-icon">📭</div><p>No purchase orders found</p></div></td></tr>`; return; }
    tbody.innerHTML = pos.map(po => `
      <tr>
        <td>${fmtDate(po.date)}</td>
        <td><strong>${po.poId}</strong></td>
        <td>${po.supplierName}</td>
        <td>${(po.items||[]).length} item(s)</td>
        <td><strong>${fmt(po.totalAmount)}</strong></td>
        <td>
          <select class="status-select" onchange="quickPOStatus('${po.poId}', this.value)">
            <option value="Pending" ${po.status==='Pending'?'selected':''}>⏳ Pending</option>
            <option value="Received" ${po.status==='Received'?'selected':''}>✅ Received</option>
            <option value="Cancelled" ${po.status==='Cancelled'?'selected':''}>❌ Cancelled</option>
          </select>
        </td>
        <td>
          <button class="btn btn-sm btn-secondary" onclick="viewPurchaseOrder('${po.poId}')">👁</button>
          <button class="btn btn-sm btn-outline" onclick="editPurchaseOrder('${po.poId}')">✏️</button>
          <button class="btn btn-sm btn-danger" onclick="deletePurchaseOrder('${po.poId}')">🗑</button>
        </td>
      </tr>`).join('');
  } catch(e) {}
}

async function quickPOStatus(poId, status) {
  try { await API.patch(`/purchase-orders/${poId}/status`, { status }); showToast(`Status → ${status}`); }
  catch(e) { showToast('Error', 'error'); }
}

async function viewPurchaseOrder(poId) {
  try {
    const po = await API.get(`/purchase-orders/${poId}`);
    openModal(`Purchase Order #${po.poId}`, `
      <div class="bill-detail-header">
        <div class="bill-detail-field"><div class="bill-detail-label">PO ID</div><div class="bill-detail-value">${po.poId}</div></div>
        <div class="bill-detail-field"><div class="bill-detail-label">Date</div><div class="bill-detail-value">${fmtDate(po.date)}</div></div>
        <div class="bill-detail-field"><div class="bill-detail-label">Supplier</div><div class="bill-detail-value">${po.supplierName}</div></div>
        <div class="bill-detail-field"><div class="bill-detail-label">Expected Delivery</div><div class="bill-detail-value">${po.expectedDeliveryDate ? fmtDate(po.expectedDeliveryDate) : '—'}</div></div>
        <div class="bill-detail-field"><div class="bill-detail-label">Cool Room Qty</div><div class="bill-detail-value">${po.coolRoomQuantity ? po.coolRoomQuantity + ' kg' : '0 kg'}</div></div>
      </div>
      <div class="bill-items-mini">
        <table>
          <thead><tr><th>Fish Name</th><th>Qty (kg)</th><th>Rate (Rs/kg)</th><th>Total (Rs.)</th></tr></thead>
          <tbody>${(po.items||[]).map(i => `<tr><td>${i.fishName}</td><td>${i.quantity}</td><td>${i.rate ? fmt(i.rate) : '—'}</td><td>${fmt(i.total)}</td></tr>`).join('')}</tbody>
        </table>
      </div>
      ${po.drops && po.drops.length ? `<div class="bill-items-mini" style="margin-top:18px;">
        <div class="bill-items-mini-title">📍 Dropped Stock</div>
        <table>
          <thead><tr><th>Location</th><th>Qty Dropped (kg)</th></tr></thead>
          <tbody>${po.drops.map(d => `<tr><td>${d.locationName}</td><td>${d.quantityDropped}</td></tr>`).join('')}</tbody>
        </table>
      </div>` : ''}
      <div class="total-row" style="border-radius:10px;margin-top:12px;">
        <div><div class="total-row-label">TOTAL</div><div class="total-row-value">${fmt(po.totalAmount)}</div></div>
        <span class="badge badge-${po.status==='Received'?'paid':'unpaid'}" style="font-size:0.9rem;padding:8px 16px;">${po.status}</span>
      </div>
      ${po.billFile ? `<div style="margin-top:16px;text-align:center;"><a href="/uploads/${po.billFile}" target="_blank" class="btn btn-outline">📎 View Bill</a></div>` : ''}
      <div style="margin-top:16px;display:flex;gap:10px;justify-content:flex-end;">
        <button class="btn btn-outline" onclick="editPurchaseOrder('${po.poId}');closeModal()">✏️ Edit</button>
        <button class="btn btn-primary" onclick="closeModal()">Close</button>
      </div>`);
  } catch(e) { showToast('Error loading PO', 'error'); }
}

async function editPurchaseOrder(poId) {
  try {
    const po = await API.get(`/purchase-orders/${poId}`);
    showAddPurchaseOrderForm(po);
  } catch(e) { showToast('Error', 'error'); }
}

async function deletePurchaseOrder(poId) {
  if (!confirm(`Delete Purchase Order #${poId}? This cannot be undone.`)) return;
  try { await API.del(`/purchase-orders/${poId}`); showToast('Purchase order deleted'); filterPurchaseOrders(); }
  catch(e) { showToast('Error', 'error'); }
}

function exportPurchaseOrders() {
  const search = document.getElementById('po-search')?.value || '';
  const status = document.getElementById('po-status')?.value || '';
  window.location.href = API.exportUrl(`/export/purchase-orders?search=${encodeURIComponent(search)}&status=${encodeURIComponent(status)}`);
}

// ── LORRY MAINTENANCE PAGE ─────────────────────────────────────────────────────
async function renderLorryMaintenance() {
  const el = document.getElementById('page-lorry-maintenance');
  el.innerHTML = `
    <div class="page-header">
      <div><div class="page-title">Lorry Maintenance</div><div class="page-subtitle">Track vehicle maintenance and repairs</div></div>
      <button class="btn btn-primary" onclick="showAddMaintenanceForm()">➕ New Maintenance Record</button>
    </div>
    <div id="maintenance-form-area"></div>
    <div class="card" style="margin-bottom:16px;margin-top:16px;">
      <div class="card-body" style="padding-bottom:16px;">
        <div class="filter-bar">
          <div class="form-group"><label class="label">Search</label><input class="input" id="lm-search" placeholder="Record ID / Lorry No / Date" oninput="filterMaintenance()"></div>
          <div class="form-group"><label class="label">Type</label>
            <select class="select" id="lm-type" onchange="filterMaintenance()">
              <option value="">All</option><option value="Repair">Repair</option><option value="Service">Service</option><option value="Fuel">Fuel</option><option value="Other">Other</option>
            </select>
          </div>
          <button class="btn btn-gold" onclick="exportMaintenance()" style="margin-left:auto;">📥 Export Excel</button>
        </div>
      </div>
    </div>
    <div class="card">
      <div class="table-wrapper">
        <table class="data-table">
          <thead><tr><th>Date</th><th>Record ID</th><th>Lorry No</th><th>Mileage</th><th>Type</th><th>Description</th><th>Cost</th><th>Actions</th></tr></thead>
          <tbody id="maintenance-body"><tr><td colspan="8" style="text-align:center;padding:32px;color:#64748b;">Loading…</td></tr></tbody>
        </table>
      </div>
    </div>`;
  filterMaintenance();
}

function showAddMaintenanceForm(record) {
  editingMaintenance = record || null;
  const isEdit = !!record;
  const formArea = document.getElementById('maintenance-form-area');

  formArea.innerHTML = `
    <div class="card" style="margin-bottom:16px;border:2px solid var(--aqua);">
      <div class="card-header" style="background:linear-gradient(135deg,var(--deep),var(--ocean));color:white;border-radius:11px 11px 0 0;">
        <span class="card-title" style="color:white;">🚛 ${isEdit ? `Edit Record #${record.recordId}` : 'New Maintenance Record'}</span>
        <button class="btn btn-sm btn-secondary" onclick="cancelMaintenanceForm()">✕ Cancel</button>
      </div>
      <div class="card-body">
        <div class="form-grid">
          <div class="form-group">
            <label class="label">Record ID *</label>
            <input class="input" id="lm-recordId" placeholder="e.g. MNT-001" value="${isEdit ? record.recordId : ''}" ${isEdit ? 'readonly' : ''}>
          </div>
          <div class="form-group">
            <label class="label">Date *</label>
            <input class="input" type="date" id="lm-date" value="${isEdit ? record.date : today()}">
          </div>
          <div class="form-group">
            <label class="label">Lorry Number *</label>
            <input class="input" id="lm-lorryNo" placeholder="e.g. ABC-1234" value="${isEdit ? record.lorryNumber : ''}">
          </div>
          <div class="form-group">
            <label class="label">Mileage (km)</label>
            <input class="input" type="number" step="0.1" min="0" id="lm-mileage" placeholder="0" value="${isEdit ? record.mileage || '' : ''}">
          </div>
          <div class="form-group">
            <label class="label">Type *</label>
            <select class="select" id="lm-type-form">
              <option value="Repair" ${!isEdit || record.maintenanceType === 'Repair' ? 'selected' : ''}>Repair</option>
              <option value="Service" ${isEdit && record.maintenanceType === 'Service' ? 'selected' : ''}>Service</option>
              <option value="Fuel" ${isEdit && record.maintenanceType === 'Fuel' ? 'selected' : ''}>Fuel</option>
              <option value="Other" ${isEdit && record.maintenanceType === 'Other' ? 'selected' : ''}>Other</option>
            </select>
          </div>
        </div>
        <div class="form-grid">
          <div class="form-group">
            <label class="label">Description *</label>
            <textarea class="input" id="lm-description" rows="3" placeholder="Maintenance details">${isEdit ? record.description : ''}</textarea>
          </div>
          <div class="form-group">
            <label class="label">Cost (Rs.) *</label>
            <input class="input" type="number" step="0.01" min="0" id="lm-cost" placeholder="0.00" value="${isEdit ? record.cost : ''}">
          </div>
          <div class="form-group">
            <label class="label">Receipt/Invoice</label>
            <input class="input" type="file" id="lm-receipt" accept=".pdf,.jpg,.jpeg,.png">
            ${isEdit && record.receiptFile ? `<div style="margin-top:8px;"><a href="/uploads/${record.receiptFile}" target="_blank" class="btn btn-sm btn-outline">📎 View Receipt</a></div>` : ''}
          </div>
        </div>
        <div style="margin-top:20px;display:flex;gap:12px;justify-content:flex-end;">
          <button class="btn btn-secondary" onclick="cancelMaintenanceForm()">Cancel</button>
          <button class="btn btn-primary" onclick="${isEdit ? 'submitEditMaintenance()' : 'submitMaintenance()'}">
            ${isEdit ? '💾 Save Changes' : '✅ Create Record'}
          </button>
        </div>
      </div>
    </div>`;

  formArea.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function cancelMaintenanceForm() {
  document.getElementById('maintenance-form-area').innerHTML = '';
  editingMaintenance = null;
}

async function submitMaintenance() {
  const recordId = document.getElementById('lm-recordId').value.trim();
  const date = document.getElementById('lm-date').value;
  const lorryNumber = document.getElementById('lm-lorryNo').value.trim();
  const maintenanceType = document.getElementById('lm-type-form').value;
  const description = document.getElementById('lm-description').value.trim();
  const cost = parseFloat(document.getElementById('lm-cost').value) || 0;
  const mileage = parseFloat(document.getElementById('lm-mileage').value) || 0;
  const receiptFile = document.getElementById('lm-receipt').files[0];

  if (!recordId) return showToast('Record ID is required', 'error');
  if (!date) return showToast('Date is required', 'error');
  if (!lorryNumber) return showToast('Lorry number is required', 'error');
  if (!description) return showToast('Description is required', 'error');
  if (cost <= 0) return showToast('Cost must be greater than 0', 'error');

  const formData = new FormData();
  formData.append('recordId', recordId);
  formData.append('date', date);
  formData.append('lorryNumber', lorryNumber);
  formData.append('maintenanceType', maintenanceType);
  formData.append('description', description);
  formData.append('mileage', mileage);
  formData.append('cost', cost);
  if (receiptFile) formData.append('receipt', receiptFile);

  try {
    await API.postForm('/lorry-maintenance', formData);
    showToast('✅ Maintenance record created!');
    cancelMaintenanceForm();
    filterMaintenance();
  } catch(e) { showToast(e.error || 'Error creating record', 'error'); }
}

async function submitEditMaintenance() {
  const recordId = editingMaintenance.recordId;
  const date = document.getElementById('lm-date').value;
  const lorryNumber = document.getElementById('lm-lorryNo').value.trim();
  const maintenanceType = document.getElementById('lm-type-form').value;
  const description = document.getElementById('lm-description').value.trim();
  const mileage = parseFloat(document.getElementById('lm-mileage').value) || 0;
  const cost = parseFloat(document.getElementById('lm-cost').value) || 0;
  const receiptFile = document.getElementById('lm-receipt').files[0];

  if (!date || !lorryNumber || !description || cost <= 0) return showToast('Please fill all required fields', 'error');

  const formData = new FormData();
  formData.append('date', date);
  formData.append('lorryNumber', lorryNumber);
  formData.append('maintenanceType', maintenanceType);
  formData.append('description', description);
  formData.append('mileage', mileage);
  formData.append('cost', cost);
  if (receiptFile) formData.append('receipt', receiptFile);

  try {
    await API.putForm(`/lorry-maintenance/${recordId}`, formData);
    showToast('✅ Maintenance record updated!');
    cancelMaintenanceForm();
    filterMaintenance();
  } catch(e) { showToast(e.error || 'Error updating record', 'error'); }
}

async function filterMaintenance() {
  const search = document.getElementById('lm-search')?.value || '';
  const type = document.getElementById('lm-type')?.value || '';
  try {
    const records = await API.get(`/lorry-maintenance?search=${encodeURIComponent(search)}&type=${encodeURIComponent(type)}`);
    const tbody = document.getElementById('maintenance-body');
    if (!records.length) { tbody.innerHTML = `<tr><td colspan="8"><div class="empty-state"><div class="empty-state-icon">📭</div><p>No maintenance records found</p></div></td></tr>`; return; }
    tbody.innerHTML = records.map(r => `
      <tr>
        <td>${fmtDate(r.date)}</td>
        <td><strong>${r.recordId}</strong></td>
        <td>${r.lorryNumber}</td>
        <td>${typeof r.mileage !== 'undefined' ? fmt(r.mileage) : '—'}</td>
        <td><span class="badge">${r.maintenanceType}</span></td>
        <td>${r.description.length > 50 ? r.description.substring(0, 50) + '...' : r.description}</td>
        <td><strong>${fmt(r.cost)}</strong></td>
        <td>
          <button class="btn btn-sm btn-secondary" onclick="viewMaintenance('${r.recordId}')">👁</button>
          <button class="btn btn-sm btn-outline" onclick="editMaintenance('${r.recordId}')">✏️</button>
          <button class="btn btn-sm btn-danger" onclick="deleteMaintenance('${r.recordId}')">🗑</button>
        </td>
      </tr>`).join('');
  } catch(e) {}
}

async function viewMaintenance(recordId) {
  try {
    const r = await API.get(`/lorry-maintenance/${recordId}`);
    openModal(`Maintenance Record #${r.recordId}`, `
      <div class="bill-detail-header">
        <div class="bill-detail-field"><div class="bill-detail-label">Record ID</div><div class="bill-detail-value">${r.recordId}</div></div>
        <div class="bill-detail-field"><div class="bill-detail-label">Date</div><div class="bill-detail-value">${fmtDate(r.date)}</div></div>
        <div class="bill-detail-field"><div class="bill-detail-label">Lorry Number</div><div class="bill-detail-value">${r.lorryNumber}</div></div>
        <div class="bill-detail-field"><div class="bill-detail-label">Mileage</div><div class="bill-detail-value">${typeof r.mileage !== 'undefined' ? fmt(r.mileage) + ' km' : '—'}</div></div>
        <div class="bill-detail-field"><div class="bill-detail-label">Type</div><div class="bill-detail-value">${r.maintenanceType}</div></div>
      </div>
      <div class="bill-detail-field" style="margin-top:16px;">
        <div class="bill-detail-label">Description</div>
        <div class="bill-detail-value" style="white-space:pre-wrap;">${r.description}</div>
      </div>
      <div class="total-row" style="border-radius:10px;margin-top:12px;">
        <div><div class="total-row-label">COST</div><div class="total-row-value">${fmt(r.cost)}</div></div>
      </div>
      ${r.receiptFile ? `<div style="margin-top:16px;text-align:center;"><a href="/uploads/${r.receiptFile}" target="_blank" class="btn btn-outline">📎 View Receipt</a></div>` : ''}
      <div style="margin-top:16px;display:flex;gap:10px;justify-content:flex-end;">
        <button class="btn btn-outline" onclick="editMaintenance('${r.recordId}');closeModal()">✏️ Edit</button>
        <button class="btn btn-primary" onclick="closeModal()">Close</button>
      </div>`);
  } catch(e) { showToast('Error loading record', 'error'); }
}

async function editMaintenance(recordId) {
  try {
    const record = await API.get(`/lorry-maintenance/${recordId}`);
    showAddMaintenanceForm(record);
  } catch(e) { showToast('Error', 'error'); }
}

async function deleteMaintenance(recordId) {
  if (!confirm(`Delete Maintenance Record #${recordId}? This cannot be undone.`)) return;
  try { await API.del(`/lorry-maintenance/${recordId}`); showToast('Record deleted'); filterMaintenance(); }
  catch(e) { showToast('Error', 'error'); }
}

function exportMaintenance() {
  const search = document.getElementById('lm-search')?.value || '';
  const type = document.getElementById('lm-type')?.value || '';
  window.location.href = API.exportUrl(`/export/lorry-maintenance?search=${encodeURIComponent(search)}&type=${encodeURIComponent(type)}`);
}

// ── INIT ───────────────────────────────────────────────────────────────────────
(async function init() {
  await loadSuggestions();
  navigate('dashboard');

  document.addEventListener('click', () => {
    ['rdr-hotel','rm-hotel','ro-hotel','ro-customer'].forEach(id => {
      const el = document.getElementById(id);
      if (el && !el.dataset.acApplied) {
        autocomplete(el, id === 'ro-customer' ? customerSuggestions : hotelSuggestions);
        el.dataset.acApplied = '1';
      }
    });
  });
})();
