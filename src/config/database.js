const sql = require('mssql');
require('dotenv').config();

const config = {
  server: process.env.DB_SERVER,
  database: process.env.DB_DATABASE,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  port: parseInt(process.env.DB_PORT) || 1433,
  options: {
    encrypt: false,
    trustServerCertificate: true,
    enableArithAbort: true,
    multipleActiveResultSets: true,
    appName: 'OSIPIWebApp',
    connectTimeout: 15000,
    requestTimeout: 30000,
  },
  pool: {
    max: 10,
    min: 0,
    idleTimeoutMillis: 30000,
    acquireTimeoutMillis: 15000,
  },
};

let pool = null;
let dbStatus = { connected: false, error: null, server: process.env.DB_SERVER };

async function getPool() {
  if (pool && pool.connected) return pool;
  pool = null; // reset so we retry cleanly
  try {
    pool = await sql.connect(config);
    dbStatus = { connected: true, error: null, server: process.env.DB_SERVER };
    console.log(`[DB] Connected to SQL Server: ${process.env.DB_SERVER}/${process.env.DB_DATABASE}`);
    return pool;
  } catch (err) {
    dbStatus = { connected: false, error: err.message, server: process.env.DB_SERVER };
    throw err;
  }
}

async function closePool() {
  if (pool) {
    await pool.close();
    pool = null;
    dbStatus.connected = false;
  }
}

function getDbStatus() {
  return dbStatus;
}

module.exports = { getPool, closePool, getDbStatus, sql };
