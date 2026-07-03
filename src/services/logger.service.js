const fs = require('fs');
const path = require('path');
require('dotenv').config();

const logsDir = path.join(__dirname, '../../logs');
if (!fs.existsSync(logsDir)) fs.mkdirSync(logsDir, { recursive: true });

function writeLog(message, context = 'App') {
  if (process.env.LOGS_ENABLED !== 'true') return;
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const filename = path.join(logsDir, `log_${context}_${date}.log`);
  const line = `${new Date().toISOString()} : ${message}\n`;
  fs.appendFileSync(filename, line, 'utf8');
}

function logError(err, context = 'App') {
  writeLog(`ERROR: ${err.message}\n${err.stack}`, context);
}

module.exports = { writeLog, logError };
