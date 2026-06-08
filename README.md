# 🦐 Suranga Sea Food – Billing Management System
**Created by Vihanga Fernando**

---

## ✅ Quick Start (Step-by-Step)

### 1. Install Node.js
Download from https://nodejs.org (version 16 or later recommended)

### 2. Download/Copy the Project
Place the `suranga-seafood` folder anywhere on your computer (e.g., `C:\suranga-seafood` on Windows or `~/suranga-seafood` on Mac/Linux)

### 3. Open Terminal / Command Prompt
Navigate to the project folder:
```
cd C:\suranga-seafood       # Windows
cd ~/suranga-seafood         # Mac/Linux
```

### 4. Install Dependencies
```
npm install
```
This downloads required packages (express, better-sqlite3, xlsx) into the `node_modules` folder.

### 5. Start the Server
```
node server.js
```
You should see:
```
🦞 Suranga Sea Food Billing System
✅ Running at http://localhost:3000
```

### 6. Open in Browser
Visit: **http://localhost:3000**

---

## 📁 Project Structure
```
suranga-seafood/
├── server.js           ← Backend server (Node.js + Express)
├── package.json        ← Dependencies
├── database/
│   └── data.sqlite     ← YOUR DATA IS STORED HERE (auto-created)
└── public/
    ├── index.html      ← Main HTML file
    ├── css/
    │   └── style.css   ← Styles
    └── js/
        ├── api.js      ← API helper
        └── app.js      ← Frontend logic
```

---

## 💾 Data Storage
- All data is saved in `database/data.sqlite`
- **Backup this file** to keep your data safe!
- Works 100% offline – no internet needed

---

## 📥 Excel Export
From the **Reports** page → **Export tab**, you can download:
1. **All Bills** – Complete history
2. **Filtered Bills** – Go to Bills page, filter, then click Export
3. **Monthly Summary** – Select hotel + month
4. **Outstanding Report** – All unpaid bills

All files download as `.xlsx` (compatible with Microsoft Excel, LibreOffice, Google Sheets)

---

## 🔧 Features
- ✅ Add bills with multiple fish items
- ✅ Auto-calculate totals
- ✅ Search bills by number, hotel, or date
- ✅ Set payment status (Paid/Unpaid)
- ✅ Quick status update inline
- ✅ Date range reports
- ✅ Monthly summaries
- ✅ Outstanding amount tracker
- ✅ Export to Excel (.xlsx)
- ✅ Auto-suggestions for hotel & fish names
- ✅ Dashboard with key stats

---

## 🚀 Future Improvements
1. Print individual bills as PDF
2. SMS/email payment reminders
3. Customer ledger view
4. Multiple users with login
5. Backup & restore feature
6. Price per kg tracking
7. Profit/loss analytics
8. Bill templates for frequent customers
