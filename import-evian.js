const XLSX = require('xlsx');
const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const excelPath = path.join('C:', 'Users', 'DELL', 'Desktop', 'Backup', 'Evian Sea Food.xlsx');
const dbPath = path.join(__dirname, 'database', 'data.sqlite');

if (!fs.existsSync(excelPath)) {
  console.error('Excel file not found:', excelPath);
  process.exit(1);
}
if (!fs.existsSync(dbPath)) {
  console.error('Database file not found:', dbPath);
  process.exit(1);
}

const workbook = XLSX.readFile(excelPath);
const sheets = ['Ananthara', 'Tangerine'];
const missing = sheets.filter(name => !workbook.SheetNames.includes(name));
if (missing.length) {
  console.error('Required sheets missing:', missing.join(', '));
  console.log('Available sheets:', workbook.SheetNames.join(', '));
  process.exit(1);
}

const db = new Database(dbPath);
const insertBill = db.prepare('INSERT INTO bills (billNumber, date, hotelName, totalAmount, paymentStatus, createdAt) VALUES (?, ?, ?, ?, ?, ?)');
const insertItem = db.prepare('INSERT INTO billItems (id, billNumber, fishName, quantity, rate, total) VALUES (?, ?, ?, ?, ?, ?)');
const deleteBill = db.prepare('DELETE FROM bills WHERE billNumber = ?');
const deleteBillItems = db.prepare('DELETE FROM billItems WHERE billNumber = ?');

function normalizeHeader(header) {
  if (header == null) return '';
  return String(header).trim().replace(/\s+/g, ' ').toLowerCase();
}

function excelDateToIso(value) {
  if (value == null || value === '') return null;
  if (typeof value === 'number') {
    const dt = XLSX.SSF.parse_date_code(value);
    if (!dt) return null;
    const date = new Date(Date.UTC(dt.y, dt.m - 1, dt.d));
    return date.toISOString().slice(0, 10);
  }
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }
  if (typeof value === 'string') {
    const clean = value.trim();
    if (!clean) return null;
    const parsed = new Date(clean);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString().slice(0, 10);
    }
    const parts = clean.split('/').map(p => p.trim());
    if (parts.length === 3) {
      const [day, month, year] = parts;
      if (year && month && day) {
        return `${year.padStart(4, '0')}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
      }
    }
    return clean;
  }
  return null;
}

function mapRow(row) {
  const mapped = {};
  Object.keys(row).forEach(key => {
    mapped[normalizeHeader(key)] = row[key];
  });
  return {
    date: mapped['date'] || mapped['invoice date'] || mapped['bill date'],
    billNo: mapped['bill no'] || mapped['bill number'] || mapped['billno'] || mapped['bill no.'],
    customer: mapped['customer'] || mapped['hotel'] || mapped['hotel name'],
    fish: mapped['fish'] || mapped['fish name'],
    qty: mapped['qty'] || mapped['quantity'] || mapped['qty (kg)'] || mapped['quantity (kg)'],
    price: mapped['price'] || mapped['rate'] || mapped['unit price'],
    total: mapped['total'] || mapped['amount'],
    billTotal: mapped['bill total'] || mapped['invoice total'] || mapped['total bill']
  };
}

function buildBills(rows) {
  const bills = new Map();
  rows.forEach(raw => {
    if (!Object.values(raw).some(v => v !== undefined && v !== null && v !== '')) return;
    const row = mapRow(raw);
    if (!row.billNo) return;
    const billNumber = String(row.billNo).trim();
    if (!billNumber) return;
    const date = excelDateToIso(row.date);
    const hotelName = row.customer ? String(row.customer).trim() : '';
    const fishName = row.fish ? String(row.fish).trim() : '';
    const quantity = Number(row.qty || 0) || 0;
    const rate = Number(row.price || 0) || 0;
    let itemTotal = Number(row.total || 0) || 0;
    if (!itemTotal && quantity && rate) {
      itemTotal = Number((quantity * rate).toFixed(2));
    }
    if (!bills.has(billNumber)) {
      bills.set(billNumber, {
        billNumber,
        date,
        hotelName,
        paymentStatus: 'Unpaid',
        createdAt: new Date().toISOString(),
        items: [],
        billTotal: row.billTotal != null && row.billTotal !== '' ? Number(row.billTotal) : null
      });
    }
    const bill = bills.get(billNumber);
    if (!bill.date && date) bill.date = date;
    if (!bill.hotelName && hotelName) bill.hotelName = hotelName;
    if (bill.billTotal == null && row.billTotal != null && row.billTotal !== '') {
      bill.billTotal = Number(row.billTotal);
    }
    bill.items.push({ fishName, quantity, rate, total: itemTotal });
  });
  return Array.from(bills.values()).map(bill => ({
    ...bill,
    totalAmount: bill.billTotal != null ? Number(bill.billTotal) : bill.items.reduce((sum, item) => sum + item.total, 0)
  }));
}

const allBills = [];
for (const sheetName of sheets) {
  const ws = workbook.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json(ws, { defval: '' });
  console.log(`Processing sheet ${sheetName} with ${rows.length} rows`);
  const bills = buildBills(rows);
  console.log(`  ${bills.length} unique bills found in ${sheetName}`);
  allBills.push(...bills);
}
if (!allBills.length) {
  console.error('No bills found in the selected sheets. Please verify the file format.');
  process.exit(1);
}
const totalItems = allBills.reduce((sum, bill) => sum + bill.items.length, 0);
console.log(`Importing ${allBills.length} bills and ${totalItems} items...`);
const importTx = db.transaction(() => {
  allBills.forEach(bill => {
    deleteBillItems.run(bill.billNumber);
    deleteBill.run(bill.billNumber);
    insertBill.run(bill.billNumber, bill.date || '', bill.hotelName || '', bill.totalAmount, bill.paymentStatus, bill.createdAt);
    bill.items.forEach((item, idx) => {
      const itemId = `${bill.billNumber}-${idx + 1}`;
      insertItem.run(itemId, bill.billNumber, item.fishName, item.quantity, item.rate, item.total);
    });
  });
});
importTx();
console.log('Import completed successfully.');
console.log(`Inserted ${allBills.length} bills and ${totalItems} items.`);
