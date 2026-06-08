const express = require('express');
const router = express.Router();
const db = require('../db/database');
const { v4: uuidv4 } = require('uuid');

// Get all bills (with items)
router.get('/', (req, res) => {
  try {
    const { hotel, status, startDate, endDate, search } = req.query;
    let bills = db.get('bills').value();

    if (hotel) bills = bills.filter(b => b.hotelName.toLowerCase().includes(hotel.toLowerCase()));
    if (status) bills = bills.filter(b => b.paymentStatus === status);
    if (startDate) bills = bills.filter(b => b.date >= startDate);
    if (endDate) bills = bills.filter(b => b.date <= endDate);
    if (search) {
      const s = search.toLowerCase();
      bills = bills.filter(b =>
        b.billNumber.toLowerCase().includes(s) ||
        b.hotelName.toLowerCase().includes(s) ||
        b.date.includes(s)
      );
    }

    // Attach items
    const allItems = db.get('billItems').value();
    bills = bills.map(b => ({
      ...b,
      items: allItems.filter(i => i.billNumber === b.billNumber)
    }));

    bills.sort((a, b) => new Date(b.date) - new Date(a.date));
    res.json({ success: true, data: bills });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Get single bill
router.get('/:billNumber', (req, res) => {
  try {
    const bill = db.get('bills').find({ billNumber: req.params.billNumber }).value();
    if (!bill) return res.status(404).json({ success: false, error: 'Bill not found' });
    const items = db.get('billItems').filter({ billNumber: req.params.billNumber }).value();
    res.json({ success: true, data: { ...bill, items } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Create bill
router.post('/', (req, res) => {
  try {
    const { billNumber, date, hotelName, items, paymentStatus } = req.body;

    if (!billNumber || !date || !hotelName || !items || items.length === 0) {
      return res.status(400).json({ success: false, error: 'Missing required fields' });
    }

    const exists = db.get('bills').find({ billNumber }).value();
    if (exists) return res.status(400).json({ success: false, error: 'Bill number already exists' });

    const totalAmount = items.reduce((sum, item) => sum + parseFloat(item.total || 0), 0);

    const bill = { billNumber, date, hotelName, totalAmount, paymentStatus: paymentStatus || 'unpaid', createdAt: new Date().toISOString() };
    db.get('bills').push(bill).write();

    const billItemsToSave = items.map(item => ({
      id: uuidv4(),
      billNumber,
      fishName: item.fishName,
      quantity: parseFloat(item.quantity),
      total: parseFloat(item.total)
    }));
    db.get('billItems').push(...billItemsToSave).write();

    // Save hotel name for autocomplete
    const hotelExists = db.get('hotels').includes(hotelName).value();
    if (!hotelExists) db.get('hotels').push(hotelName).write();

    res.json({ success: true, data: { ...bill, items: billItemsToSave } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Update payment status
router.patch('/:billNumber/payment', (req, res) => {
  try {
    const { paymentStatus } = req.body;
    const bill = db.get('bills').find({ billNumber: req.params.billNumber });
    if (!bill.value()) return res.status(404).json({ success: false, error: 'Bill not found' });
    bill.assign({ paymentStatus }).write();
    res.json({ success: true, data: bill.value() });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Delete bill
router.delete('/:billNumber', (req, res) => {
  try {
    db.get('bills').remove({ billNumber: req.params.billNumber }).write();
    db.get('billItems').remove({ billNumber: req.params.billNumber }).write();
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Dashboard stats
router.get('/meta/stats', (req, res) => {
  try {
    const bills = db.get('bills').value();
    const totalSales = bills.reduce((s, b) => s + b.totalAmount, 0);
    const outstanding = bills.filter(b => b.paymentStatus === 'unpaid').reduce((s, b) => s + b.totalAmount, 0);
    const paidCount = bills.filter(b => b.paymentStatus === 'paid').length;
    const unpaidCount = bills.filter(b => b.paymentStatus === 'unpaid').length;

    // This month
    const now = new Date();
    const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const monthBills = bills.filter(b => b.date.startsWith(thisMonth));
    const monthSales = monthBills.reduce((s, b) => s + b.totalAmount, 0);

    res.json({ success: true, data: { totalBills: bills.length, totalSales, outstanding, paidCount, unpaidCount, monthSales } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
