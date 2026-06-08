const express = require('express');
const cors = require('cors');
const path = require('path');
const XLSX = require('xlsx');
const fs = require('fs');
const multer = require('multer');
const Database = require('better-sqlite3');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const dbDir = path.join(__dirname, 'database');
const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(dbDir)) fs.mkdirSync(dbDir, { recursive: true });
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
app.use('/uploads', express.static(uploadDir));

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const timestamp = Date.now();
    const safeName = file.originalname.replace(/[^a-zA-Z0-9_.-]/g, '_');
    cb(null, `${timestamp}-${safeName}`);
  }
});

const fileFilter = (req, file, cb) => {
  const allowed = ['application/pdf', 'image/png', 'image/jpeg', 'image/jpg'];
  cb(null, allowed.includes(file.mimetype));
};

const upload = multer({ storage, fileFilter });

const dbPath = path.join(dbDir, 'data.sqlite');
const db = new Database(dbPath);

db.pragma('foreign_keys = ON');
db.exec(`
  CREATE TABLE IF NOT EXISTS bills (
    billNumber TEXT PRIMARY KEY,
    date TEXT NOT NULL,
    hotelName TEXT NOT NULL,
    totalAmount REAL NOT NULL,
    paymentStatus TEXT NOT NULL,
    createdAt TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS billItems (
    id TEXT PRIMARY KEY,
    billNumber TEXT NOT NULL,
    fishName TEXT NOT NULL,
    quantity REAL NOT NULL,
    rate REAL NOT NULL,
    total REAL NOT NULL,
    FOREIGN KEY (billNumber) REFERENCES bills(billNumber) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS shopSales (
    saleId TEXT PRIMARY KEY,
    date TEXT NOT NULL,
    customerName TEXT NOT NULL,
    totalAmount REAL NOT NULL,
    paymentStatus TEXT NOT NULL,
    createdAt TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS shopSaleItems (
    id TEXT PRIMARY KEY,
    saleId TEXT NOT NULL,
    fishName TEXT NOT NULL,
    quantity REAL NOT NULL,
    rate REAL NOT NULL,
    total REAL NOT NULL,
    FOREIGN KEY (saleId) REFERENCES shopSales(saleId) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS hotelNames (name TEXT PRIMARY KEY);
  CREATE TABLE IF NOT EXISTS fishNames (name TEXT PRIMARY KEY);
  CREATE TABLE IF NOT EXISTS customerNames (name TEXT PRIMARY KEY);
  CREATE TABLE IF NOT EXISTS purchaseOrders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    poId TEXT UNIQUE NOT NULL,
    date TEXT NOT NULL,
    supplierName TEXT NOT NULL,
    totalAmount REAL NOT NULL,
    billFile TEXT,
    expectedDeliveryDate TEXT,
    status TEXT NOT NULL DEFAULT 'Pending',
    coolRoomQuantity REAL NOT NULL DEFAULT 0,
    createdAt TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS purchaseItems (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    purchaseId INTEGER NOT NULL,
    fishName TEXT NOT NULL,
    quantity REAL NOT NULL,
    rate REAL NOT NULL,
    total REAL NOT NULL,
    FOREIGN KEY (purchaseId) REFERENCES purchaseOrders(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS purchaseDrops (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    purchaseId INTEGER NOT NULL,
    locationName TEXT NOT NULL,
    quantityDropped REAL NOT NULL,
    FOREIGN KEY (purchaseId) REFERENCES purchaseOrders(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS lorryMaintenance (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    recordId TEXT UNIQUE NOT NULL,
    date TEXT NOT NULL,
    lorryNumber TEXT NOT NULL,
    maintenanceType TEXT NOT NULL,
    description TEXT NOT NULL,
    mileage REAL NOT NULL DEFAULT 0,
    cost REAL NOT NULL,
    receiptFile TEXT,
    status TEXT NOT NULL DEFAULT 'Open',
    createdAt TEXT NOT NULL
  );
`);

function ensureColumnExists(table, column, definition) {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all().map(c => c.name);
  if (!columns.includes(column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

ensureColumnExists('purchaseOrders', 'poId', 'TEXT');
ensureColumnExists('purchaseOrders', 'date', 'TEXT NOT NULL DEFAULT ""');
ensureColumnExists('purchaseOrders', 'supplierName', 'TEXT NOT NULL DEFAULT ""');
ensureColumnExists('purchaseOrders', 'totalAmount', 'REAL NOT NULL DEFAULT 0');
ensureColumnExists('purchaseOrders', 'billFile', 'TEXT');
ensureColumnExists('purchaseOrders', 'expectedDeliveryDate', 'TEXT');
ensureColumnExists('purchaseOrders', 'status', "TEXT NOT NULL DEFAULT 'Pending'");
ensureColumnExists('purchaseOrders', 'coolRoomQuantity', 'REAL NOT NULL DEFAULT 0');
ensureColumnExists('purchaseOrders', 'createdAt', 'TEXT NOT NULL DEFAULT ""');
ensureColumnExists('lorryMaintenance', 'recordId', 'TEXT');
ensureColumnExists('lorryMaintenance', 'date', 'TEXT NOT NULL DEFAULT ""');
ensureColumnExists('lorryMaintenance', 'lorryNumber', 'TEXT NOT NULL DEFAULT ""');
ensureColumnExists('lorryMaintenance', 'maintenanceType', 'TEXT NOT NULL DEFAULT ""');
ensureColumnExists('lorryMaintenance', 'description', 'TEXT NOT NULL DEFAULT ""');
ensureColumnExists('lorryMaintenance', 'cost', 'REAL NOT NULL DEFAULT 0');
ensureColumnExists('lorryMaintenance', 'receiptFile', 'TEXT');
ensureColumnExists('lorryMaintenance', 'status', "TEXT NOT NULL DEFAULT 'Open'");
ensureColumnExists('lorryMaintenance', 'mileage', 'REAL NOT NULL DEFAULT 0');
ensureColumnExists('lorryMaintenance', 'createdAt', 'TEXT NOT NULL DEFAULT ""');

const insertFishName = db.prepare('INSERT OR IGNORE INTO fishNames(name) VALUES (?)');
['Tuna', 'Salmon', 'Seer Fish', 'Snapper', 'Grouper', 'Pomfret', 'Mackerel', 'Prawns', 'Crab', 'Squid', 'Anchovy', 'Barramundi', 'Mullet', 'Tilapia', 'Catfish'].forEach(name => insertFishName.run(name));

function getBillWithItems(bill) {
  const items = db.prepare('SELECT * FROM billItems WHERE billNumber = ? ORDER BY id').all(bill.billNumber);
  return { ...bill, items };
}
function getShopSaleWithItems(sale) {
  const items = db.prepare('SELECT * FROM shopSaleItems WHERE saleId = ? ORDER BY id').all(sale.saleId);
  return { ...sale, items };
}
function normalizeDateValue(date) {
  if (!date) return null;
  if (date instanceof Date && !isNaN(date)) return date.toISOString().slice(0, 10);
  const value = String(date).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const slashMatch = value.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (slashMatch) {
    const [, d, m, y] = slashMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  const parsed = new Date(value);
  if (!isNaN(parsed)) return parsed.toISOString().slice(0, 10);
  return null;
}
function getMonthKey(date) {
  const normalized = normalizeDateValue(date);
  return normalized ? normalized.slice(0, 7) : null;
}
function addSuggestion(table, value) {
  if (!value) return;
  const stmt = db.prepare(`INSERT OR IGNORE INTO ${table}(name) VALUES (?)`);
  stmt.run(value);
}

const getAllBills = () => db.prepare('SELECT * FROM bills ORDER BY date, billNumber').all();
const getBillByNumber = billNumber => db.prepare('SELECT * FROM bills WHERE billNumber = ?').get(billNumber);
const getAllShopSales = () => db.prepare('SELECT * FROM shopSales ORDER BY date, saleId').all();
const getShopSaleById = saleId => db.prepare('SELECT * FROM shopSales WHERE saleId = ?').get(saleId);
const insertBillItem = db.prepare('INSERT INTO billItems (id, billNumber, fishName, quantity, rate, total) VALUES (?, ?, ?, ?, ?, ?)');
const insertBillRecord = db.prepare('INSERT INTO bills (billNumber, date, hotelName, totalAmount, paymentStatus, createdAt) VALUES (?, ?, ?, ?, ?, ?)');
const updateBillRecord = db.prepare('UPDATE bills SET date = ?, hotelName = ?, totalAmount = ?, paymentStatus = ? WHERE billNumber = ?');
const deleteBillItemsByBillNumber = db.prepare('DELETE FROM billItems WHERE billNumber = ?');
const deleteBillRecord = db.prepare('DELETE FROM bills WHERE billNumber = ?');
const insertShopSaleItem = db.prepare('INSERT INTO shopSaleItems (id, saleId, fishName, quantity, rate, total) VALUES (?, ?, ?, ?, ?, ?)');
const insertShopSaleRecord = db.prepare('INSERT INTO shopSales (saleId, date, customerName, totalAmount, paymentStatus, createdAt) VALUES (?, ?, ?, ?, ?, ?)');
const updateShopSaleRecord = db.prepare('UPDATE shopSales SET date = ?, customerName = ?, totalAmount = ?, paymentStatus = ? WHERE saleId = ?');
const deleteShopSaleItemsBySaleId = db.prepare('DELETE FROM shopSaleItems WHERE saleId = ?');
const deleteShopSaleRecord = db.prepare('DELETE FROM shopSales WHERE saleId = ?');
const updateBillStatus = db.prepare('UPDATE bills SET paymentStatus = ? WHERE billNumber = ?');
const updateShopSaleStatus = db.prepare('UPDATE shopSales SET paymentStatus = ? WHERE saleId = ?');
const selectAllHotelNames = () => db.prepare('SELECT name FROM hotelNames ORDER BY name').all().map(row => row.name);
const selectAllFishNames = () => db.prepare('SELECT name FROM fishNames ORDER BY name').all().map(row => row.name);
const selectAllCustomerNames = () => db.prepare('SELECT name FROM customerNames ORDER BY name').all().map(row => row.name);

const getAllPurchaseOrders = () => db.prepare('SELECT * FROM purchaseOrders ORDER BY date DESC, id DESC').all();
const getPurchaseOrderById = id => db.prepare('SELECT * FROM purchaseOrders WHERE id = ?').get(id);
const getPurchaseOrderByPoId = poId => db.prepare('SELECT * FROM purchaseOrders WHERE poId = ?').get(poId);
const getPurchaseItemsByPurchaseId = purchaseId => db.prepare('SELECT * FROM purchaseItems WHERE purchaseId = ? ORDER BY id').all(purchaseId);
const getPurchaseDropsByPurchaseId = purchaseId => db.prepare('SELECT * FROM purchaseDrops WHERE purchaseId = ? ORDER BY id').all(purchaseId);
const insertPurchaseOrderRecord = db.prepare('INSERT INTO purchaseOrders (poId, date, supplierName, totalAmount, billFile, expectedDeliveryDate, status, coolRoomQuantity, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
const insertPurchaseItem = db.prepare('INSERT INTO purchaseItems (purchaseId, fishName, quantity, rate, total) VALUES (?, ?, ?, ?, ?)');
const insertPurchaseDrop = db.prepare('INSERT INTO purchaseDrops (purchaseId, locationName, quantityDropped) VALUES (?, ?, ?)');
const deletePurchaseItemsByPurchaseId = db.prepare('DELETE FROM purchaseItems WHERE purchaseId = ?');
const deletePurchaseDropsByPurchaseId = db.prepare('DELETE FROM purchaseDrops WHERE purchaseId = ?');
const deletePurchaseOrderRecord = db.prepare('DELETE FROM purchaseOrders WHERE poId = ?');
const updatePurchaseOrderRecord = db.prepare('UPDATE purchaseOrders SET date = ?, supplierName = ?, totalAmount = ?, billFile = ?, expectedDeliveryDate = ?, status = ?, coolRoomQuantity = ? WHERE poId = ?');
const updatePurchaseOrderStatus = db.prepare('UPDATE purchaseOrders SET status = ? WHERE poId = ?');

const getAllLorryMaintenance = () => db.prepare('SELECT * FROM lorryMaintenance ORDER BY date DESC, id DESC').all();
const getLorryMaintenanceById = id => db.prepare('SELECT * FROM lorryMaintenance WHERE id = ?').get(id);
const getLorryMaintenanceByRecordId = recordId => db.prepare('SELECT * FROM lorryMaintenance WHERE recordId = ?').get(recordId);
const insertLorryMaintenanceRecord = db.prepare('INSERT INTO lorryMaintenance (recordId, date, lorryNumber, maintenanceType, description, mileage, cost, receiptFile, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
const updateLorryMaintenanceRecord = db.prepare('UPDATE lorryMaintenance SET date = ?, lorryNumber = ?, maintenanceType = ?, description = ?, mileage = ?, cost = ?, receiptFile = ? WHERE recordId = ?');
const deleteLorryMaintenanceRecord = db.prepare('DELETE FROM lorryMaintenance WHERE recordId = ?');
const updateLorryMaintenanceStatus = db.prepare('UPDATE lorryMaintenance SET status = ? WHERE recordId = ?');

function getPurchaseOrderWithDetails(order) {
  if (!order) return null;
  const items = getPurchaseItemsByPurchaseId(order.id);
  const drops = getPurchaseDropsByPurchaseId(order.id);
  return { ...order, items, drops };
}

function getLorryMaintenanceRecord(order) {
  if (!order) return null;
  return { ...order };
}

const getDistinctBillHotels = () => db.prepare('SELECT DISTINCT hotelName FROM bills ORDER BY hotelName').all().map(row => row.hotelName);

// ─── HOTEL BILLS ───────────────────────────────────────────────────────────────
app.get('/api/bills', (req, res) => {
  const { status, hotel, billNumber, search, startDate, endDate } = req.query;
  let bills = getAllBills();
  if (status) bills = bills.filter(b => b.paymentStatus === status);
  if (hotel) bills = bills.filter(b => b.hotelName.toLowerCase().includes(hotel.toLowerCase()));
  if (billNumber) bills = bills.filter(b => b.billNumber.toLowerCase().includes(billNumber.toLowerCase()));
  if (startDate) bills = bills.filter(b => b.date >= startDate);
  if (endDate) bills = bills.filter(b => b.date <= endDate);
  if (search) {
    const s = search.toLowerCase();
    bills = bills.filter(b => b.billNumber.toLowerCase().includes(s) || b.hotelName.toLowerCase().includes(s) || b.date.includes(s));
  }
  res.json(bills.map(getBillWithItems));
});

app.get('/api/bills/:billNumber', (req, res) => {
  const bill = getBillByNumber(req.params.billNumber);
  if (!bill) return res.status(404).json({ error: 'Bill not found' });
  res.json(getBillWithItems(bill));
});

app.post('/api/bills', (req, res) => {
  const { billNumber, date, hotelName, items, paymentStatus } = req.body;
  if (!billNumber || !date || !hotelName || !items || !items.length)
    return res.status(400).json({ error: 'Missing required fields' });
  if (getBillByNumber(billNumber))
    return res.status(409).json({ error: 'Bill number already exists' });

  const totalAmount = parseFloat(items.reduce((s, i) => s + (parseFloat(i.total) || 0), 0).toFixed(2));
  const billCreatedAt = new Date().toISOString();
  const bill = { billNumber, date, hotelName, totalAmount, paymentStatus: paymentStatus || 'Unpaid', createdAt: billCreatedAt };

  const saveBill = db.transaction(() => {
    insertBillRecord.run(billNumber, date, hotelName, totalAmount, bill.paymentStatus, billCreatedAt);
    items.forEach((item, idx) => {
      insertBillItem.run(`${billNumber}-${idx}`, billNumber, item.fishName, parseFloat(item.quantity), parseFloat(item.rate) || 0, parseFloat(item.total));
      addSuggestion('fishNames', item.fishName);
    });
    addSuggestion('hotelNames', hotelName);
  });

  saveBill();
  res.status(201).json(getBillWithItems(bill));
});

app.put('/api/bills/:billNumber', (req, res) => {
  const { billNumber } = req.params;
  const { date, hotelName, items, paymentStatus } = req.body;
  const bill = getBillByNumber(billNumber);
  if (!bill) return res.status(404).json({ error: 'Bill not found' });

  const updates = {
    date: date ?? bill.date,
    hotelName: hotelName ?? bill.hotelName,
    totalAmount: bill.totalAmount,
    paymentStatus: paymentStatus ?? bill.paymentStatus
  };

  const saveBill = db.transaction(() => {
    if (hotelName) addSuggestion('hotelNames', hotelName);
    if (items && items.length) {
      deleteBillItemsByBillNumber.run(billNumber);
      items.forEach((item, idx) => {
        insertBillItem.run(`${billNumber}-${idx}`, billNumber, item.fishName, parseFloat(item.quantity), parseFloat(item.rate) || 0, parseFloat(item.total));
        addSuggestion('fishNames', item.fishName);
      });
      updates.totalAmount = parseFloat(items.reduce((s, i) => s + parseFloat(i.total || 0), 0).toFixed(2));
    }
    updateBillRecord.run(updates.date, updates.hotelName, updates.totalAmount, updates.paymentStatus, billNumber);
  });

  saveBill();
  res.json(getBillWithItems(getBillByNumber(billNumber)));
});

app.patch('/api/bills/:billNumber/status', (req, res) => {
  const { billNumber } = req.params;
  if (!getBillByNumber(billNumber)) return res.status(404).json({ error: 'Not found' });
  updateBillStatus.run(req.body.paymentStatus, billNumber);
  res.json({ success: true });
});

app.delete('/api/bills/:billNumber', (req, res) => {
  const { billNumber } = req.params;
  deleteBillItemsByBillNumber.run(billNumber);
  deleteBillRecord.run(billNumber);
  res.json({ success: true });
});

// ─── SHOP SALES ────────────────────────────────────────────────────────────────
app.get('/api/shop-sales', (req, res) => {
  const { status, customer, search } = req.query;
  let sales = getAllShopSales();
  if (status) sales = sales.filter(s => s.paymentStatus === status);
  if (customer) sales = sales.filter(s => s.customerName.toLowerCase().includes(customer.toLowerCase()));
  if (search) {
    const q = search.toLowerCase();
    sales = sales.filter(s => s.saleId.toLowerCase().includes(q) || s.customerName.toLowerCase().includes(q) || s.date.includes(q));
  }
  res.json(sales.map(getShopSaleWithItems));
});

app.get('/api/shop-sales/:saleId', (req, res) => {
  const sale = getShopSaleById(req.params.saleId);
  if (!sale) return res.status(404).json({ error: 'Sale not found' });
  res.json(getShopSaleWithItems(sale));
});

app.post('/api/shop-sales', (req, res) => {
  const { saleId, date, customerName, items, paymentStatus } = req.body;
  if (!saleId || !date || !customerName || !items || !items.length)
    return res.status(400).json({ error: 'Missing required fields' });
  if (getShopSaleById(saleId))
    return res.status(409).json({ error: 'Sale ID already exists' });

  const totalAmount = parseFloat(items.reduce((s, i) => s + (parseFloat(i.total) || 0), 0).toFixed(2));
  const saleCreatedAt = new Date().toISOString();
  const sale = { saleId, date, customerName, totalAmount, paymentStatus: paymentStatus || 'Unpaid', createdAt: saleCreatedAt };

  const saveSale = db.transaction(() => {
    insertShopSaleRecord.run(saleId, date, customerName, totalAmount, sale.paymentStatus, saleCreatedAt);
    items.forEach((item, idx) => {
      insertShopSaleItem.run(`${saleId}-${idx}`, saleId, item.fishName, parseFloat(item.quantity), parseFloat(item.rate) || 0, parseFloat(item.total));
      addSuggestion('fishNames', item.fishName);
    });
    addSuggestion('customerNames', customerName);
  });

  saveSale();
  res.status(201).json(getShopSaleWithItems(sale));
});

app.put('/api/shop-sales/:saleId', (req, res) => {
  const { saleId } = req.params;
  const { date, customerName, items, paymentStatus } = req.body;
  const sale = getShopSaleById(saleId);
  if (!sale) return res.status(404).json({ error: 'Not found' });

  const updates = {
    date: date ?? sale.date,
    customerName: customerName ?? sale.customerName,
    totalAmount: sale.totalAmount,
    paymentStatus: paymentStatus ?? sale.paymentStatus
  };

  const saveSale = db.transaction(() => {
    if (customerName) addSuggestion('customerNames', customerName);
    if (items && items.length) {
      deleteShopSaleItemsBySaleId.run(saleId);
      items.forEach((item, idx) => {
        insertShopSaleItem.run(`${saleId}-${idx}`, saleId, item.fishName, parseFloat(item.quantity), parseFloat(item.rate) || 0, parseFloat(item.total));
        addSuggestion('fishNames', item.fishName);
      });
      updates.totalAmount = parseFloat(items.reduce((s, i) => s + parseFloat(i.total || 0), 0).toFixed(2));
    }
    updateShopSaleRecord.run(updates.date, updates.customerName, updates.totalAmount, updates.paymentStatus, saleId);
  });

  saveSale();
  res.json(getShopSaleWithItems(getShopSaleById(saleId)));
});

app.patch('/api/shop-sales/:saleId/status', (req, res) => {
  const { saleId } = req.params;
  if (!getShopSaleById(saleId)) return res.status(404).json({ error: 'Not found' });
  updateShopSaleStatus.run(req.body.paymentStatus, saleId);
  res.json({ success: true });
});

app.delete('/api/shop-sales/:saleId', (req, res) => {
  const { saleId } = req.params;
  deleteShopSaleItemsBySaleId.run(saleId);
  deleteShopSaleRecord.run(saleId);
  res.json({ success: true });
});

// ─── PURCHASE ORDERS ───────────────────────────────────────────────────────────
app.get('/api/purchase-orders', async (req, res) => {
  const { supplier, search, status } = req.query;
  let orders = getAllPurchaseOrders();
  if (supplier) orders = orders.filter(o => o.supplierName.toLowerCase().includes(supplier.toLowerCase()));
  if (search) {
    const q = search.toLowerCase();
    orders = orders.filter(o => o.poId.toLowerCase().includes(q) || o.supplierName.toLowerCase().includes(q) || o.date.includes(q));
  }
  if (status) orders = orders.filter(o => o.status === status);
  res.json(orders.map(getPurchaseOrderWithDetails));
});

app.get('/api/purchase-orders/:poId', async (req, res) => {
  const order = getPurchaseOrderByPoId(req.params.poId);
  if (!order) return res.status(404).json({ error: 'Purchase order not found' });
  res.json(getPurchaseOrderWithDetails(order));
});

app.post('/api/purchase-orders', upload.single('bill'), async (req, res) => {
  const { poId, date, supplierName, expectedDeliveryDate, status } = req.body;
  let items = req.body.items;
  let drops = req.body.drops;
  const coolRoomQuantity = typeof req.body.coolRoomQuantity !== 'undefined' ? parseFloat(req.body.coolRoomQuantity) || 0 : 0;

  if (!poId || !date || !supplierName) return res.status(400).json({ error: 'Missing required fields' });

  if (typeof items === 'string') items = items ? JSON.parse(items) : [];
  if (typeof drops === 'string') drops = drops ? JSON.parse(drops) : [];
  if (!Array.isArray(items) || !items.length) return res.status(400).json({ error: 'Purchase items are required' });
  if (!Array.isArray(drops)) drops = [];

  const totalAmount = parseFloat(items.reduce((sum, item) => sum + (parseFloat(item.total) || 0), 0).toFixed(2));
  const billFile = req.file ? req.file.filename : null;
  const createdAt = new Date().toISOString();
  const poStatus = status || 'Pending';

  insertPurchaseOrderRecord.run(poId, date, supplierName, totalAmount, billFile, expectedDeliveryDate || null, poStatus, coolRoomQuantity, createdAt);
  const order = getPurchaseOrderByPoId(poId);

  const savePurchase = db.transaction(() => {
    items.forEach(item => {
      insertPurchaseItem.run(order.id, item.fishName, parseFloat(item.quantity), parseFloat(item.rate) || 0, parseFloat(item.total) || 0);
      addSuggestion('fishNames', item.fishName);
    });
    drops.forEach(drop => {
      if (drop.locationName && drop.quantityDropped) {
        insertPurchaseDrop.run(order.id, drop.locationName, parseFloat(drop.quantityDropped) || 0);
      }
    });
    addSuggestion('hotelNames', supplierName);
  });

  savePurchase();
  res.status(201).json(getPurchaseOrderWithDetails(order));
});

app.put('/api/purchase-orders/:poId', upload.single('bill'), async (req, res) => {
  const { poId } = req.params;
  const order = getPurchaseOrderByPoId(poId);
  if (!order) return res.status(404).json({ error: 'Purchase order not found' });

  const { date, supplierName, expectedDeliveryDate, status } = req.body;
  let items = req.body.items;
  let drops = req.body.drops;
  const coolRoomQuantity = typeof req.body.coolRoomQuantity !== 'undefined' ? parseFloat(req.body.coolRoomQuantity) || 0 : order.coolRoomQuantity;

  if (typeof items === 'string') items = items ? JSON.parse(items) : undefined;
  if (typeof drops === 'string') drops = drops ? JSON.parse(drops) : undefined;

  const updatedItems = items !== undefined ? items : getPurchaseItemsByPurchaseId(order.id);
  const updatedDrops = drops !== undefined ? drops : getPurchaseDropsByPurchaseId(order.id);
  if (!Array.isArray(updatedItems) || !updatedItems.length) return res.status(400).json({ error: 'Purchase items are required' });
  if (!Array.isArray(updatedDrops)) return res.status(400).json({ error: 'Purchase drops data must be valid' });

  const totalAmount = parseFloat(updatedItems.reduce((sum, item) => sum + (parseFloat(item.total) || 0), 0).toFixed(2));
  const billFile = req.file ? req.file.filename : order.billFile;
  const newDate = date ?? order.date;
  const newSupplier = supplierName ?? order.supplierName;
  const newStatus = status ?? order.status;
  const newExpectedDate = expectedDeliveryDate ?? order.expectedDeliveryDate;

  const savePurchase = db.transaction(() => {
    deletePurchaseItemsByPurchaseId.run(order.id);
    deletePurchaseDropsByPurchaseId.run(order.id);
    updatedItems.forEach(item => {
      insertPurchaseItem.run(order.id, item.fishName, parseFloat(item.quantity), parseFloat(item.rate) || 0, parseFloat(item.total) || 0);
      addSuggestion('fishNames', item.fishName);
    });
    updatedDrops.forEach(drop => {
      if (drop.locationName && drop.quantityDropped) {
        insertPurchaseDrop.run(order.id, drop.locationName, parseFloat(drop.quantityDropped) || 0);
      }
    });
    updatePurchaseOrderRecord.run(newDate, newSupplier, totalAmount, billFile, newExpectedDate || null, newStatus, coolRoomQuantity, poId);
  });

  savePurchase();
  res.json(getPurchaseOrderWithDetails(getPurchaseOrderByPoId(poId)));
});

app.patch('/api/purchase-orders/:poId/status', async (req, res) => {
  const { poId } = req.params;
  const { status } = req.body;
  if (!status) return res.status(400).json({ error: 'Status is required' });

  const order = getPurchaseOrderByPoId(poId);
  if (!order) return res.status(404).json({ error: 'Purchase order not found' });

  updatePurchaseOrderStatus.run(status, poId);
  res.json({ success: true });
});

app.delete('/api/purchase-orders/:poId', async (req, res) => {
  const { poId } = req.params;
  const order = getPurchaseOrderByPoId(poId);
  if (!order) return res.status(404).json({ error: 'Purchase order not found' });
  deletePurchaseItemsByPurchaseId.run(order.id);
  deletePurchaseDropsByPurchaseId.run(order.id);
  deletePurchaseOrderRecord.run(poId);
  res.json({ success: true });
});

// ─── LORRY MAINTENANCE ──────────────────────────────────────────────────────────
app.get('/api/lorry-maintenance', async (req, res) => {
  const { search, type } = req.query;
  let records = getAllLorryMaintenance();
  if (search) {
    const q = search.toLowerCase();
    records = records.filter(r => r.recordId.toLowerCase().includes(q) || r.lorryNumber.toLowerCase().includes(q) || r.description.toLowerCase().includes(q) || r.date.includes(q));
  }
  if (type) {
    records = records.filter(r => r.maintenanceType === type);
  }
  res.json(records);
});

app.get('/api/lorry-maintenance/:recordId', async (req, res) => {
  const record = getLorryMaintenanceByRecordId(req.params.recordId);
  if (!record) return res.status(404).json({ error: 'Record not found' });
  res.json(record);
});

app.post('/api/lorry-maintenance', upload.single('receipt'), async (req, res) => {
  const { recordId, date, lorryNumber, maintenanceType, description, mileage, cost } = req.body;
  if (!recordId || !date || !lorryNumber || !maintenanceType || !description || typeof cost === 'undefined') return res.status(400).json({ error: 'Missing required fields' });

  const mileageValue = typeof mileage !== 'undefined' && mileage !== null && mileage !== '' ? parseFloat(mileage) : 0;
  const receiptFile = req.file ? req.file.filename : null;
  const createdAt = new Date().toISOString();

  insertLorryMaintenanceRecord.run(recordId, date, lorryNumber, maintenanceType, description, mileageValue, parseFloat(cost), receiptFile, createdAt);

  res.status(201).json(getLorryMaintenanceByRecordId(recordId));
});

app.put('/api/lorry-maintenance/:recordId', upload.single('receipt'), async (req, res) => {
  const { recordId } = req.params;
  const record = getLorryMaintenanceByRecordId(recordId);
  if (!record) return res.status(404).json({ error: 'Record not found' });

  const { date, lorryNumber, maintenanceType, description, mileage, cost } = req.body;
  const receiptFile = req.file ? req.file.filename : record.receiptFile;
  const updatedCost = typeof cost !== 'undefined' && cost !== null && cost !== '' ? parseFloat(cost) : record.cost;
  const updatedMileage = typeof mileage !== 'undefined' && mileage !== null && mileage !== '' ? parseFloat(mileage) : record.mileage || 0;

  updateLorryMaintenanceRecord.run(
    date ?? record.date,
    lorryNumber ?? record.lorryNumber,
    maintenanceType ?? record.maintenanceType,
    description ?? record.description,
    isNaN(updatedMileage) ? record.mileage || 0 : updatedMileage,
    isNaN(updatedCost) ? record.cost : updatedCost,
    receiptFile,
    recordId
  );

  res.json(getLorryMaintenanceByRecordId(recordId));
});

app.patch('/api/lorry-maintenance/:recordId/status', async (req, res) => {
  const { recordId } = req.params;
  const { status } = req.body;
  if (!status) return res.status(400).json({ error: 'Status is required' });

  const record = getLorryMaintenanceByRecordId(recordId);
  if (!record) return res.status(404).json({ error: 'Record not found' });

  updateLorryMaintenanceStatus.run(status, recordId);
  res.json({ success: true });
});

app.delete('/api/lorry-maintenance/:recordId', async (req, res) => {
  const { recordId } = req.params;
  const record = getLorryMaintenanceByRecordId(recordId);
  if (!record) return res.status(404).json({ error: 'Record not found' });
  deleteLorryMaintenanceRecord.run(recordId);
  res.json({ success: true });
});

// ─── SUGGESTIONS ───────────────────────────────────────────────────────────────
app.get('/api/suggestions/hotels', (req, res) => res.json(selectAllHotelNames()));
app.get('/api/bill-hotels', (req, res) => res.json(getDistinctBillHotels()));
app.get('/api/suggestions/fish', (req, res) => res.json(selectAllFishNames()));
app.get('/api/suggestions/customers', (req, res) => res.json(selectAllCustomerNames()));

// ─── DASHBOARD ─────────────────────────────────────────────────────────────────
app.get('/api/dashboard', (req, res) => {
  const bills = getAllBills();
  const shopSales = getAllShopSales();
  const allSales = [...bills, ...shopSales];
  const today = new Date().toISOString().slice(0, 10);
  const thisMonth = today.slice(0, 7);

  const totalSales = parseFloat(allSales.reduce((s, b) => s + b.totalAmount, 0).toFixed(2));
  const unpaid = allSales.filter(b => b.paymentStatus === 'Unpaid');
  const totalOutstanding = parseFloat(unpaid.reduce((s, b) => s + b.totalAmount, 0).toFixed(2));

  res.json({
    totalBills: bills.length,
    totalShopSales: shopSales.length,
    totalSales,
    totalOutstanding,
    unpaidCount: unpaid.length,
    todaySales: parseFloat(allSales.filter(b => normalizeDateValue(b.date) === today).reduce((s, b) => s + b.totalAmount, 0).toFixed(2)),
    monthSales: parseFloat(allSales.filter(b => getMonthKey(b.date) === thisMonth).reduce((s, b) => s + b.totalAmount, 0).toFixed(2)),
    hotelSales: parseFloat(bills.reduce((s, b) => s + b.totalAmount, 0).toFixed(2)),
    shopSalesTotal: parseFloat(shopSales.reduce((s, b) => s + b.totalAmount, 0).toFixed(2)),
    recentBills: bills.slice(-5).reverse().map(getBillWithItems),
    recentShopSales: shopSales.slice(-5).reverse().map(getShopSaleWithItems)
  });
});

// ─── REPORTS ───────────────────────────────────────────────────────────────────
app.get('/api/reports/date-range', (req, res) => {
  const { hotel, startDate, endDate } = req.query;
  let bills = getAllBills();
  if (hotel) bills = bills.filter(b => b.hotelName.toLowerCase() === hotel.toLowerCase());
  if (startDate) bills = bills.filter(b => {
    const normalized = normalizeDateValue(b.date);
    return normalized && normalized >= startDate;
  });
  if (endDate) bills = bills.filter(b => {
    const normalized = normalizeDateValue(b.date);
    return normalized && normalized <= endDate;
  });
  res.json({ bills: bills.map(getBillWithItems), totalAmount: parseFloat(bills.reduce((s, b) => s + b.totalAmount, 0).toFixed(2)), count: bills.length });
});

app.get('/api/reports/monthly', (req, res) => {
  const { hotel, month } = req.query;
  let bills = getAllBills();
  if (hotel) bills = bills.filter(b => b.hotelName.toLowerCase().includes(hotel.toLowerCase()));
  if (month) bills = bills.filter(b => getMonthKey(b.date) === month);

  const grouped = {};
  bills.forEach(bill => {
    const hotelName = bill.hotelName || 'Unknown';
    if (!grouped[hotelName]) grouped[hotelName] = { hotelName, totalAmount: 0, billCount: 0, paidCount: 0, unpaidCount: 0 };
    grouped[hotelName].totalAmount += Number(bill.totalAmount || 0);
    grouped[hotelName].billCount += 1;
    if (bill.paymentStatus === 'Paid') grouped[hotelName].paidCount += 1;
    else grouped[hotelName].unpaidCount += 1;
  });

  const summary = Object.values(grouped)
    .map(g => ({ ...g, totalAmount: parseFloat(g.totalAmount.toFixed(2)) }))
    .sort((a, b) => b.totalAmount - a.totalAmount);

  const totalAmount = parseFloat(summary.reduce((sum, g) => sum + g.totalAmount, 0).toFixed(2));
  const paidCount = bills.filter(b => b.paymentStatus === 'Paid').length;
  const unpaidCount = bills.filter(b => b.paymentStatus !== 'Paid').length;

  res.json({ summary, totalAmount, hotelCount: summary.length, billCount: bills.length, paidCount, unpaidCount });
});

app.get('/api/reports/outstanding', (req, res) => {
  const { hotel } = req.query;
  let bills = getAllBills().filter(b => b.paymentStatus === 'Unpaid');
  if (hotel) bills = bills.filter(b => b.hotelName.toLowerCase() === hotel.toLowerCase());
  res.json({ bills: bills.map(getBillWithItems), totalOutstanding: parseFloat(bills.reduce((s, b) => s + b.totalAmount, 0).toFixed(2)), count: bills.length });
});

app.get('/api/reports/shop-outstanding', (req, res) => {
  const { customer } = req.query;
  let sales = getAllShopSales().filter(s => s.paymentStatus === 'Unpaid');
  if (customer) sales = sales.filter(s => s.customerName.toLowerCase() === customer.toLowerCase());
  res.json({ sales: sales.map(getShopSaleWithItems), totalOutstanding: parseFloat(sales.reduce((s, b) => s + b.totalAmount, 0).toFixed(2)), count: sales.length });
});

// ─── EXCEL EXPORT ──────────────────────────────────────────────────────────────
function buildBillRows(bills) {
  const rows = [];
  bills.forEach(bill => {
    if (bill.items && bill.items.length) {
      bill.items.forEach((item, idx) => {
        rows.push({ 'Date': bill.date, 'Bill No': bill.billNumber, 'Hotel Name': bill.hotelName, 'Fish Name': item.fishName, 'Qty (kg)': item.quantity, 'Rate (Rs./kg)': item.rate || '', 'Item Total (Rs.)': item.total, 'Bill Total (Rs.)': idx === 0 ? bill.totalAmount : '', 'Status': idx === 0 ? bill.paymentStatus : '' });
      });
    } else {
      rows.push({ 'Date': bill.date, 'Bill No': bill.billNumber, 'Hotel Name': bill.hotelName, 'Fish Name': '', 'Qty (kg)': '', 'Rate (Rs./kg)': '', 'Item Total (Rs.)': '', 'Bill Total (Rs.)': bill.totalAmount, 'Status': bill.paymentStatus });
    }
  });
  return rows;
}

function buildShopRows(sales) {
  const rows = [];
  sales.forEach(sale => {
    if (sale.items && sale.items.length) {
      sale.items.forEach((item, idx) => {
        rows.push({ 'Date': sale.date, 'Sale ID': sale.saleId, 'Customer': sale.customerName, 'Fish Name': item.fishName, 'Qty (kg)': item.quantity, 'Rate (Rs./kg)': item.rate || '', 'Item Total (Rs.)': item.total, 'Sale Total (Rs.)': idx === 0 ? sale.totalAmount : '', 'Status': idx === 0 ? sale.paymentStatus : '' });
      });
    } else {
      rows.push({ 'Date': sale.date, 'Sale ID': sale.saleId, 'Customer': sale.customerName, 'Fish Name': '', 'Qty (kg)': '', 'Rate (Rs./kg)': '', 'Item Total (Rs.)': '', 'Sale Total (Rs.)': sale.totalAmount, 'Status': sale.paymentStatus });
    }
  });
  return rows;
}

const colWidths = [{ wch: 12 }, { wch: 14 }, { wch: 22 }, { wch: 20 }, { wch: 10 }, { wch: 14 }, { wch: 16 }, { wch: 18 }, { wch: 10 }];
function sendExcel(res, sheets, filename) {
  const wb = XLSX.utils.book_new();
  sheets.forEach(({ name, rows }) => {
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = colWidths;
    XLSX.utils.book_append_sheet(wb, ws, name);
  });
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.send(buf);
}

app.get('/api/export/all', (req, res) => {
  const bills = getAllBills().map(getBillWithItems);
  const sales = getAllShopSales().map(getShopSaleWithItems);
  sendExcel(res, [
    { name: 'Hotel Bills', rows: buildBillRows(bills) },
    { name: 'Shop Sales', rows: buildShopRows(sales) },
    { name: 'Summary', rows: [
      { 'Summary': 'Total Hotel Bills', 'Value': bills.length },
      { 'Summary': 'Hotel Sales Total (Rs.)', 'Value': bills.reduce((s, b) => s + b.totalAmount, 0).toFixed(2) },
      { 'Summary': 'Total Shop Sales', 'Value': sales.length },
      { 'Summary': 'Shop Sales Total (Rs.)', 'Value': sales.reduce((s, b) => s + b.totalAmount, 0).toFixed(2) },
      { 'Summary': 'Grand Total (Rs.)', 'Value': ([...bills, ...sales]).reduce((s, b) => s + b.totalAmount, 0).toFixed(2) },
    ]}
  ], 'SurangaSeaFood_All.xlsx');
});

app.get('/api/export/filtered', (req, res) => {
  const { hotel, billNumber, startDate, endDate, status } = req.query;
  let bills = getAllBills();
  if (hotel) bills = bills.filter(b => b.hotelName.toLowerCase().includes(hotel.toLowerCase()));
  if (billNumber) bills = bills.filter(b => b.billNumber.toLowerCase().includes(billNumber.toLowerCase()));
  if (startDate) bills = bills.filter(b => b.date >= startDate);
  if (endDate) bills = bills.filter(b => b.date <= endDate);
  if (status) bills = bills.filter(b => b.paymentStatus === status);
  sendExcel(res, [{ name: 'Hotel Bills', rows: buildBillRows(bills.map(getBillWithItems)) }], 'SurangaSeaFood_Filtered.xlsx');
});

app.get('/api/export/shop-filtered', (req, res) => {
  const { customer, startDate, endDate, status } = req.query;
  let sales = getAllShopSales();
  if (customer) sales = sales.filter(s => s.customerName.toLowerCase().includes(customer.toLowerCase()));
  if (startDate) sales = sales.filter(s => s.date >= startDate);
  if (endDate) sales = sales.filter(s => s.date <= endDate);
  if (status) sales = sales.filter(s => s.paymentStatus === status);
  sendExcel(res, [{ name: 'Shop Sales', rows: buildShopRows(sales.map(getShopSaleWithItems)) }], 'SurangaSeaFood_ShopSales.xlsx');
});

app.get('/api/export/outstanding', (req, res) => {
  const { hotel } = req.query;
  let bills = getAllBills().filter(b => b.paymentStatus === 'Unpaid');
  if (hotel) bills = bills.filter(b => b.hotelName.toLowerCase() === hotel.toLowerCase());
  const total = bills.reduce((s, b) => s + b.totalAmount, 0);
  sendExcel(res, [
    { name: 'Outstanding', rows: buildBillRows(bills.map(getBillWithItems)) },
    { name: 'Summary', rows: [{ 'Summary': 'Hotel', 'Value': hotel || 'All' }, { 'Summary': 'Unpaid Bills', 'Value': bills.length }, { 'Summary': 'Total Outstanding (Rs.)', 'Value': total.toFixed(2) }] }
  ], 'SurangaSeaFood_Outstanding.xlsx');
});

app.get('/api/export/monthly', (req, res) => {
  const { hotel, month } = req.query;
  let bills = getAllBills();
  if (hotel) bills = bills.filter(b => b.hotelName.toLowerCase() === hotel.toLowerCase());
  if (month) bills = bills.filter(b => getMonthKey(b.date) === month);
  const total = bills.reduce((s, b) => s + b.totalAmount, 0);

  const grouped = {};
  bills.forEach(bill => {
    const hotelName = bill.hotelName || 'Unknown';
    if (!grouped[hotelName]) grouped[hotelName] = { Hotel: hotelName, Bills: 0, Paid: 0, Unpaid: 0, 'Total Amount (Rs.)': 0 };
    grouped[hotelName].Bills += 1;
    grouped[hotelName]['Total Amount (Rs.)'] += bill.totalAmount;
    if (bill.paymentStatus === 'Paid') grouped[hotelName].Paid += 1;
    else grouped[hotelName].Unpaid += 1;
  });
  const rows = Object.values(grouped).map(g => ({ ...g, 'Total Amount (Rs.)': parseFloat(g['Total Amount (Rs.)'].toFixed(2)) }));

  sendExcel(res, [
    { name: 'Monthly Summary', rows },
    { name: 'Totals', rows: [{ 'Summary': 'Month', 'Value': month }, { 'Summary': 'Hotel', 'Value': hotel || 'All' }, { 'Summary': 'Total Hotels', 'Value': Object.keys(grouped).length }, { 'Summary': 'Total Bills', 'Value': bills.length }, { 'Summary': 'Total Amount (Rs.)', 'Value': total.toFixed(2) }, { 'Summary': 'Paid', 'Value': bills.filter(b => b.paymentStatus === 'Paid').length }, { 'Summary': 'Unpaid', 'Value': bills.filter(b => b.paymentStatus !== 'Paid').length }] }
  ], `SurangaSeaFood_Monthly_${month || 'All'}.xlsx`);
});

app.get('/api/export/monthly-word', (req, res) => {
  const { hotel, month } = req.query;
  let bills = getAllBills();
  if (hotel) bills = bills.filter(b => b.hotelName.toLowerCase().includes(hotel.toLowerCase()));
  if (month) bills = bills.filter(b => getMonthKey(b.date) === month);

  const grouped = {};
  bills.forEach(bill => {
    const hotelName = bill.hotelName || 'Unknown';
    if (!grouped[hotelName]) grouped[hotelName] = { hotelName, totalAmount: 0 };
    grouped[hotelName].totalAmount += Number(bill.totalAmount || 0);
  });

  const summary = Object.values(grouped)
    .map(g => ({ ...g, totalAmount: parseFloat(g.totalAmount.toFixed(2)) }))
    .sort((a, b) => b.totalAmount - a.totalAmount);

  const formattedMonth = month || 'All Months';
  const headerHotel = hotel ? hotel : 'All Hotels';
  const monthlyTotal = parseFloat(summary.reduce((sum, g) => sum + g.totalAmount, 0).toFixed(2));

  const escapeHtml = text => String(text || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  const rowsHtml = summary.map(h => `
      <tr>
        <td>${escapeHtml(h.hotelName)}</td>
        <td>Rs. ${h.totalAmount.toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
      </tr>
    `).join('');

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Monthly Sales Report</title>
  <style>
    body { font-family: Arial, sans-serif; color: #111; margin: 24px; }
    h1 { color: #0f4c81; }
    .meta { margin-bottom: 20px; }
    .meta div { margin: 4px 0; }
    table { width: 100%; border-collapse: collapse; margin-top: 16px; }
    th, td { border: 1px solid #999; padding: 8px 10px; text-align: left; }
    th { background: #0f4c81; color: #fff; }
    tr:nth-child(even) { background: #f7f7f7; }
    .month-total { margin-top: 20px; font-weight: bold; }
  </style>
</head>
<body>
  <h1>Monthly Sales Report</h1>
  <div class="meta">
    <div><strong>Month:</strong> ${escapeHtml(formattedMonth)}</div>
    <div><strong>Hotel Filter:</strong> ${escapeHtml(headerHotel)}</div>
    <div><strong>Total Hotels:</strong> ${summary.length}</div>
    <div><strong>Monthly Total Amount:</strong> Rs. ${monthlyTotal.toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
  </div>
  <table>
    <thead>
      <tr>
        <th>Hotel</th>
        <th>Total Amount (Rs.)</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
    </tbody>
  </table>
  <div class="month-total">Monthly Total: Rs. ${monthlyTotal.toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
</body>
</html>`;

  const filename = `SurangaSeaFood_Monthly_${month || 'All'}.doc`;
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Content-Type', 'application/vnd.ms-word');
  res.send(html);
});

function buildPurchaseOrderRows(orders) {
  const rows = [];
  orders.forEach(order => {
    const dropsText = order.drops && order.drops.length ? order.drops.map(d => `${d.locationName}: ${d.quantityDropped}`).join('; ') : '';
    if (order.items && order.items.length) {
      order.items.forEach((item, idx) => {
        rows.push({
          Date: order.date,
          'PO ID': order.poId,
          Supplier: order.supplierName,
          'Fish Name': item.fishName,
          'Qty (kg)': item.quantity,
          'Rate (Rs./kg)': item.rate || '',
          'Item Total (Rs.)': item.total,
          'PO Total (Rs.)': idx === 0 ? order.totalAmount : '',
          Status: idx === 0 ? order.status : '',
          'Expected Delivery': idx === 0 ? order.expectedDeliveryDate || '' : '',
          'Cool Room Qty (kg)': idx === 0 ? order.coolRoomQuantity : '',
          Drops: idx === 0 ? dropsText : ''
        });
      });
    } else {
      rows.push({
        Date: order.date,
        'PO ID': order.poId,
        Supplier: order.supplierName,
        'Fish Name': '',
        'Qty (kg)': '',
        'Rate (Rs./kg)': '',
        'Item Total (Rs.)': '',
        'PO Total (Rs.)': order.totalAmount,
        Status: order.status,
        'Expected Delivery': order.expectedDeliveryDate || '',
        'Cool Room Qty (kg)': order.coolRoomQuantity,
        Drops: dropsText
      });
    }
  });
  return rows;
}

function buildMaintenanceRows(records) {
  return records.map(record => ({
    Date: record.date,
    'Record ID': record.recordId,
    'Lorry Number': record.lorryNumber,
    Type: record.maintenanceType,
    Description: record.description,
    'Mileage (km)': record.mileage,
    'Cost (Rs.)': record.cost,
    Status: record.status,
    'Receipt File': record.receiptFile || ''
  }));
}

app.get('/api/export/purchase-orders', (req, res) => {
  const { search, status } = req.query;
  let orders = getAllPurchaseOrders();
  if (search) {
    const q = search.toLowerCase();
    orders = orders.filter(o => ((o.poId || '').toLowerCase().includes(q) || o.supplierName.toLowerCase().includes(q) || o.date.includes(q)));
  }
  if (status) orders = orders.filter(o => o.status === status);
  const rows = buildPurchaseOrderRows(orders.map(getPurchaseOrderWithDetails));
  sendExcel(res, [{ name: 'Purchase Orders', rows }], 'SurangaSeaFood_PurchaseOrders.xlsx');
});

app.get('/api/export/lorry-maintenance', (req, res) => {
  const { search, type } = req.query;
  let records = getAllLorryMaintenance();
  if (search) {
    const q = search.toLowerCase();
    records = records.filter(r => r.recordId.toLowerCase().includes(q) || r.lorryNumber.toLowerCase().includes(q) || r.description.toLowerCase().includes(q) || r.date.includes(q));
  }
  if (type) records = records.filter(r => r.maintenanceType === type);
  const rows = buildMaintenanceRows(records);
  sendExcel(res, [{ name: 'Lorry Maintenance', rows }], 'SurangaSeaFood_LorryMaintenance.xlsx');
});

app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`\n🦞 Suranga Sea Food Billing System`);
  console.log(`✅ Running at http://localhost:${PORT}\n`);
});
