const { getPool, sql } = require('../config/database');

async function executeQuery(query, params = []) {
  const pool = await getPool();
  const request = pool.request();
  for (const { name, type, value } of params) {
    request.input(name, type, value);
  }
  const result = await request.query(query);
  return result.recordset;
}

async function executeStoredProcedure(spName, params = []) {
  const pool = await getPool();
  const request = pool.request();
  for (const { name, type, value } of params) {
    request.input(name, type, value);
  }
  const result = await request.execute(spName);
  return result.recordset || result.rowsAffected;
}

async function executeBulkSP(spName, paramName, tvpTypeName, rows, columns) {
  const pool = await getPool();
  const request = pool.request();
  const table = new sql.Table(tvpTypeName || undefined);
  table.create = false;
  for (const col of columns) {
    table.columns.add(col.name, col.type, col.options || {});
  }
  for (const row of rows) {
    table.rows.add(...columns.map((c) => row[c.name]));
  }
  request.input(paramName, table);
  const result = await request.execute(spName);
  return result.rowsAffected[0] > 0;
}

module.exports = { executeQuery, executeStoredProcedure, executeBulkSP, sql };
