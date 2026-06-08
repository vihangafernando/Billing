const express = require('express');
const router = express.Router();
const db = require('../db/database');
const XLSX = require('xlsx');

function getBillsWithItems(filters = {}) {
  const { hotel, startDate, endDate, month, status } = filters;
  let bills = db.get('bills').value();

  if (hotel) bills = bills.filter(b => b.hotelName.toLowerCase() === hotel.toLowerCase());
  if (status) bills = bills.filter(b => b.paymentStatus === status);
  if (startDate) bills = bills.filter(b => b.date >= startDate);
  if (endDate) bills = bills.filter(b => b.date <= endDate);
  if (month) bills = bills.filter(b => b.date.startsWith(month));

  const allItems = db.get('billItems').value();
  return bills.map(b => ({ ...b, items: allItems.filter(i => i.billNumber === b.billNumber) }))
    .sort((a, b) => new Date(a.date) - new Date(b.date));
}

// Date range report
router.get('/date-range', (req, res) => {
  try {
    const { hotel, startDate, endDate } = req.query;
    if (!startDate || !endDate) return res.status(400).json({ success: false, error: 'startDate and endDate required' });

    const bills = getBillsWithItems({ hotel, startDate, endDate });
    const totalAmount = bills.reduce((s, b) => s + b.totalAmount, 0);
    res.json({ bills, totalAmount, count: bills.length });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Monthly summary
router.get('/monthly', (req, res) => {
  try {
    const { hotel, month } = req.query;
    if (!month) return res.status(400).json({ success: false, error: 'month required (YYYY-MM)' });

    const bills = getBillsWithItems({ hotel, month });
    const totalAmount = bills.reduce((s, b) => s + b.totalAmount, 0);
    const paidAmount = bills.filter(b => b.paymentStatus === 'paid').reduce((s, b) => s + b.totalAmount, 0);
    const unpaidAmount = bills.filter(b => b.paymentStatus === 'unpaid').reduce((s, b) => s + b.totalAmount, 0);
    res.json({ bills, totalAmount, paidAmount, unpaidAmount, count: bills.length, paidCount: bills.filter(b => b.paymentStatus === 'Paid' || b.paymentStatus === 'paid').length, unpaidCount: bills.filter(b => b.paymentStatus === 'Unpaid' || b.paymentStatus === 'unpaid').length });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Outstanding report
router.get('/outstanding', (req, res) => {
  try {
    const { hotel } = req.query;
    const bills = getBillsWithItems({ hotel, status: 'unpaid' });
    const totalOutstanding = bills.reduce((s, b) => s + b.totalAmount, 0);
    res.json({ bills, totalOutstanding, count: bills.length });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Autocomplete helpers
router.get('/meta/hotels', (req, res) => {
  const hotels = db.get('hotels').value();
  res.json({ success: true, data: hotels });
});

router.get('/meta/fish', (req, res) => {
  const fish = db.get('fishNames').value();
  res.json({ success: true, data: fish });
});

// Export to Excel
router.get('/export/excel', (req, res) => {
  try {
    const { type, hotel, startDate, endDate, month, status } = req.query;
    let bills, title;

    if (type === 'outstanding') {
      bills = getBillsWithItems({ hotel, status: 'unpaid' });
      title = 'Outstanding Report';
    } else if (type === 'monthly') {
      bills = getBillsWithItems({ hotel, month });
      title = `Monthly Report - ${month}`;
    } else if (type === 'daterange') {
      bills = getBillsWithItems({ hotel, startDate, endDate });
      title = `Report ${startDate} to ${endDate}`;
    } else {
      bills = getBillsWithItems({ hotel, startDate, endDate, status });
      title = 'All Bills Report';
    }

    // Flatten rows: one row per fish item
    const rows = [];
    for (const bill of bills) {
      if (bill.items.length === 0) {
        rows.push({ Date: bill.date, 'Bill No': bill.billNumber, Hotel: bill.hotelName, 'Fish Name': '', Quantity: '', 'Item Total (Rs.)': '', 'Bill Total (Rs.)': bill.totalAmount, Status: bill.paymentStatus.toUpperCase() });
      } else {
        bill.items.forEach((item, idx) => {
          rows.push({
            Date: idx === 0 ? bill.date : '',
            'Bill No': idx === 0 ? bill.billNumber : '',
            Hotel: idx === 0 ? bill.hotelName : '',
            'Fish Name': item.fishName,
            Quantity: item.quantity,
            'Item Total (Rs.)': item.total,
            'Bill Total (Rs.)': idx === 0 ? bill.totalAmount : '',
            Status: idx === 0 ? bill.paymentStatus.toUpperCase() : ''
          });
        });
      }
    }

    const ws = XLSX.utils.json_to_sheet(rows);

    // Column widths
    ws['!cols'] = [
      { wch: 12 }, { wch: 14 }, { wch: 25 }, { wch: 20 },
      { wch: 10 }, { wch: 16 }, { wch: 16 }, { wch: 12 }
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, title.substring(0, 31));

    // Summary sheet
    const totalAmount = bills.reduce((s, b) => s + b.totalAmount, 0);
    const paidAmount = bills.filter(b => b.paymentStatus === 'paid').reduce((s, b) => s + b.totalAmount, 0);
    const summaryData = [
      { Summary: 'Report Title', Value: title },
      { Summary: 'Generated On', Value: new Date().toLocaleString() },
      { Summary: 'Hotel Filter', Value: hotel || 'All Hotels' },
      { Summary: 'Total Bills', Value: bills.length },
      { Summary: 'Total Amount (Rs.)', Value: totalAmount.toFixed(2) },
      { Summary: 'Paid Amount (Rs.)', Value: paidAmount.toFixed(2) },
      { Summary: 'Outstanding (Rs.)', Value: (totalAmount - paidAmount).toFixed(2) },
      { Summary: 'Created by', Value: 'Vihanga Fernando - Suranga Sea Food' }
    ];
    const wsSummary = XLSX.utils.json_to_sheet(summaryData);
    wsSummary['!cols'] = [{ wch: 22 }, { wch: 40 }];
    XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary');

    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    res.setHeader('Content-Disposition', `attachment; filename="suranga_seafood_${type || 'bills'}_${Date.now()}.xlsx"`);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.send(buf);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
