const { sql, poolPromise } = require('./src/config/db.config.js');
async function run() {
  const pool = await poolPromise;
  const res1 = await pool.request().query('SELECT TOP 1 * FROM ProcessOrders');
  console.log('ProcessOrders Columns:', Object.keys(res1.recordset[0] || {}));
  const res2 = await pool.request().query('SELECT TOP 1 * FROM POConfirmData');
  console.log('POConfirmData Columns:', Object.keys(res2.recordset[0] || {}));
  process.exit(0);
}
run();
