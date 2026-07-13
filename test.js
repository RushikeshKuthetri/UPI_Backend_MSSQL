const { executeQuery } = require('./src/services/db.service');

async function run() {
  try {
    const q1 = `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME='POConfirmData' AND IS_NULLABLE='NO' AND COLUMN_DEFAULT IS NULL`;
    const d1 = await executeQuery(q1, []);
    console.log("POConfirmData missing defaults:", d1.map(x => x.COLUMN_NAME).join(', '));

    const q2 = `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME='POBOMMaster' AND IS_NULLABLE='NO' AND COLUMN_DEFAULT IS NULL`;
    const d2 = await executeQuery(q2, []);
    console.log("POBOMMaster missing defaults:", d2.map(x => x.COLUMN_NAME).join(', '));

    const q3 = `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME='DPRPOTagMapping' AND IS_NULLABLE='NO' AND COLUMN_DEFAULT IS NULL`;
    const d3 = await executeQuery(q3, []);
    console.log("DPRPOTagMapping missing defaults:", d3.map(x => x.COLUMN_NAME).join(', '));

    process.exit(0);
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}
run();
