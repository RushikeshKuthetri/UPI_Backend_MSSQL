/**
 * Stoppages Scheduler — mirrors ABG.UTCL.MFG.SchdullerStoppagesData/Program.cs.
 * Fetches stoppage event frames from PI Web API and bulk-inserts into DB.
 */
const { writeLog, logError } = require('../services/logger.service');
const { executeBulkSP, sql } = require('../services/db.service');
const piWebApi = require('../services/piWebApi.service');
require('dotenv').config();

const STOPPAGE_COLUMNS = [
  { name: 'WERKS', type: sql.NVarChar(10) },
  { name: 'ARBPL', type: sql.NVarChar(50) },
  { name: 'StartTime', type: sql.DateTime },
  { name: 'StopTime', type: sql.DateTime },
  { name: 'Duration', type: sql.NVarChar(20) },
  { name: 'Line', type: sql.NVarChar(50) },
  { name: 'Material', type: sql.NVarChar(50) },
  { name: 'IsAvailableGradeMaterial', type: sql.Bit },
  { name: 'SerialNumber', type: sql.Int },
  { name: 'SerialNumberActual', type: sql.Int },
  { name: 'CreatedBy', type: sql.NVarChar(50) },
  { name: 'CreatedOn', type: sql.DateTime },
];

async function runStoppagesScheduler(plantCode) {
  const context = `Stoppages_${plantCode}`;
  writeLog('='.repeat(40), context);
  writeLog(`Starting Stoppages scheduler for plant: ${plantCode}`, context);

  try {
    const env = process.env.SCHEDULER_ENV || 'PRODUCTION';
    let startTime, endTime;

    if (env.toUpperCase() === 'PRODUCTION') {
      endTime = new Date();
      startTime = new Date(endTime.getTime() - 86400000); // yesterday
    } else {
      const d = process.env.SCHEDULER_EXECUTION_DATE || new Date().toISOString().split('T')[0];
      startTime = new Date(d);
      endTime = new Date(startTime.getTime() + 86400000);
    }

    writeLog(`Fetching PI stoppages: ${startTime.toISOString()} → ${endTime.toISOString()}`, context);

    const rows = await piWebApi.getStoppageData(
      process.env.PI_AF_SERVER,
      process.env.PI_AF_DATABASE,
      'Stoppages',
      plantCode,
      startTime,
      endTime
    );

    writeLog(`Records found: ${rows.length}`, context);

    if (rows.length > 0) {
      await executeBulkSP('dbo.BulkUploadStoppagesFromPlant', 'Data', null, rows, STOPPAGE_COLUMNS);
      writeLog(`Inserted ${rows.length} stoppage records`, context);
    } else {
      writeLog('No stoppages found for this period', context);
    }

    writeLog('Stoppages scheduler completed', context);
  } catch (err) {
    logError(err, context);
  }
}

module.exports = { runStoppagesScheduler };
