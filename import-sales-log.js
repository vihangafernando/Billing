const XLSX = require('xlsx');
const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const excelPath = path.join('C:', 'Users', 'DELL', 'Desktop', 'Backup', 'Sales Log Suranga SF.xlsx');
const dbPath = path.join(__dirname, 'database', 'data.sqlite');

if (!fs.existsSync(excelPath)) {
  console.error('Excel file not found:', excelPath);
  process.exit(1);
}
if (!fs.existsSync(dbPath)) {
  console.error('Database file not found:', dbPath);
  process.exit(1);
}

const wb = XLSX.readFile(excelPath);
const sheetNames = wb.SheetNames;
const startIndex = sheetNames.indexOf('Aknara');
const endIndex = sheetNames.indexOf('Hibiscus');
if (startIndex === -1 || endIndex === -1 || endIndex < startIndex) {
  console.error('Could not find hotel sheet range from Aknara to Hibiscus.');
  console.log('Available sheets:', sheetNames.join(', '));
  process.exit(1);
}

const hotelSheets = sheetNames.slice(startIndex, endIndex + 1);
console.log('Importing sheets:', hotelSheets.join(', '));

const db = new Database(dbPath);
const insertBillRecord = db.prepare('INSERT INTO bills (billNumber, date, hotelName, totalAmount, paymentStatus, createdAt) VALUES (?, ?, ?, ?, ?, ?)');
const insertBillItem = db.prepare('INSERT INTO billItems (id, billNumber, fishName, quantity, rate, total) VALUES (?, ?, ?, ?, ?, ?)');
const deleteBillByNumber = db.prepare('DELETE FROM bills WHERE billNumber = ?');
const deleteBillItemsByBillNumber = db.prepare('DELETE FROM billItems WHERE billNumber = ?');

function normalizeHeader(header) {
  return header ? header.toString().trim().replace(/\s+$/, '') : header;
}

function excelDateToIso(value) {
  if (typeof value === 'number') {
    const dt = XLSX.SSF.parse_date_code(value);
    if (!dt) return null;
    const date = new Date(Date.UTC(dt.y, dt.m - 1, dt.d));
    return date.toISOString().slice(0, 10);
  }
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }
  if (typeof value === 'string' && value.trim()) {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString().slice(0, 10);
    }
    return value.trim();
  }
  return null;
}

function mapRow(row) {
  const mapped = {};
  Object.keys(row).forEach(key => {
    const trimmed = normalizeHeader(key).replace(/\s+$/, '').trim();
    const normalized = trimmed.toLowerCase();
    mapped[normalized] = row[key];
  });
  return {
    date: mapped['date'],
    billNo: mapped['bill no'] || mapped['billno'] || mapped['bill no.'],
    customer: mapped['customer'],
    fish: mapped['fish'] || mapped['fish '],
    qty: mapped['qty (kg)'] || mapped['qty'],
    price: mapped['price'] || mapped['rate'],
    total: mapped['total'],
    billTotal: mapped['bill total']
  };
}

function buildBills(rows) {
  const bills = new Map();

  rows.forEach((rawRow, idx) => {
    if (!Object.values(rawRow).some(v => v !== undefined && v !== null && v !== '')) return;
    const row = mapRow(rawRow);
    if (!row.billNo) return;

    const billNumber = row.billNo.toString().trim();
    const date = excelDateToIso(row.date);
    const hotelName = row.customer ? row.customer.toString().trim() : '';
    const fishName = row.fish ? row.fish.toString().trim() : '';
    const quantity = Number(row.qty || 0) || 0;
    const rate = Number(row.price || 0) || 0;
    const itemTotal = Number(row.total || 0) || 0;
    const billTotalValue = row.billTotal !== undefined && row.billTotal !== null && row.billTotal !== '' ? Number(row.billTotal) : null;

    if (!bills.has(billNumber)) {
      bills.set(billNumber, {
        billNumber,
        date,
        hotelName,
        paymentStatus: 'Unpaid',
        createdAt: new Date().toISOString(),
        items: [],
        billTotal: billTotalValue
      });
    }

    const bill = bills.get(billNumber);
    if (!bill.date && date) bill.date = date;
    if (!bill.hotelName && hotelName) bill.hotelName = hotelName;
    if (billTotalValue !== null) bill.billTotal = billTotalValue;

    bill.items.push({
      fishName,
      quantity,
      rate,
      total: itemTotal
    });
  });

  return Array.from(bills.values()).map(bill => {
    const totalAmount = bill.billTotal || bill.items.reduce((sum, item) => sum + item.total, 0);
    return { ...bill, totalAmount };
  });
}

const allBills = [];

hotelSheets.forEach(sheetName => {
  const ws = wb.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json(ws, { defval: '' });
  console.log(`Processing sheet ${sheetName}, rows ${rows.length}`);
  const bills = buildBills(rows);
  console.log(`  Found ${bills.length} unique bills in sheet ${sheetName}`);
  allBills.push(...bills);
});

console.log(`\nTotal bills to import: ${allBills.length}`);

const importTx = db.transaction(() => {
  allBills.forEach(bill => {
    deleteBillItemsByBillNumber.run(bill.billNumber);
    deleteBillByNumber.run(bill.billNumber);
    insertBillRecord.run(bill.billNumber, bill.date || '', bill.hotelName || '', bill.totalAmount, 'Unpaid', bill.createdAt);
    bill.items.forEach((item, idx) => {
      const itemId = `${bill.billNumber}-${idx + 1}`;
      insertBillItem.run(itemId, bill.billNumber, item.fishName, item.quantity, item.rate, item.total);
    });
  });
});

importTx();
console.log('\nImport completed successfully.');
console.log(`Inserted ${allBills.length} bills and ${allBills.reduce((sum, bill) => sum + bill.items.length, 0)} items.`);
