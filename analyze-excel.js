const XLSX = require('xlsx');

const filePath = 'C:\\Users\\DELL\\Desktop\\Backup\\Sales Log Suranga SF.xlsx';

try {
  const wb = XLSX.readFile(filePath);
  console.log('\n📊 EXCEL FILE ANALYSIS\n');
  console.log('Sheet Names:', wb.SheetNames);
  
  wb.SheetNames.forEach(sheetName => {
    const ws = wb.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json(ws);
    
    console.log(`\n─── SHEET: ${sheetName} ───`);
    console.log(`Total Rows: ${rows.length}`);
    
    if (rows.length > 0) {
      console.log('Columns:', Object.keys(rows[0]));
      console.log('\nFirst 3 rows:');
      rows.slice(0, 3).forEach((row, idx) => {
        console.log(`Row ${idx + 1}:`, JSON.stringify(row, null, 2));
      });
    }
  });
} catch (err) {
  console.error('Error:', err.message);
}
