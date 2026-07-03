/**
 * Equipment Standby Scheduler — mirrors ABG.UTCL.MFG.SchdullerStandByEquipment.
 */
const { writeLog, logError } = require('../services/logger.service');
const { executeBulkSP, sql } = require('../services/db.service');
const piWebApi = require('../services/piWebApi.service');
require('dotenv').config();

const EQ_COLUMNS = [
  { name: 'WERKS', type: sql.NVarChar(10) },
  { name: 'ARBPL', type: sql.NVarChar(50) },
  { name: 'EQUNR', type: sql.NVarChar(50) },
  { name: 'Line', type: sql.NVarChar(50) },
  { name: 'StartTime', type: sql.DateTime },
  { name: 'StopTime', type: sql.DateTime },
  { name: 'Duration', type: sql.NVarChar(20) },
  { name: 'SerialNumber', type: sql.Int },
  { name: 'SerialNumberActual', type: sql.Int },
  { name: 'CreatedBy', type: sql.NVarChar(50) },
  { name: 'CreatedOn', type: sql.DateTime },
];

async function runEquipmentStandByScheduler(plantCode) {
  const context = `EquipmentStandBy_${plantCode}`;
  writeLog('='.repeat(40), context);
  writeLog(`Starting Equipment Standby scheduler for plant: ${plantCode}`, context);

  try {
    const env = process.env.SCHEDULER_ENV || 'PRODUCTION';
    let startTime, endTime;

    if (env.toUpperCase() === 'PRODUCTION') {
      endTime = new Date();
      startTime = new Date(endTime.getTime() - 86400000);
    } else {
      const d = process.env.SCHEDULER_EXECUTION_DATE || new Date().toISOString().split('T')[0];
      startTime = new Date(d);
      endTime = new Date(startTime.getTime() + 86400000);
    }

    writeLog(`Fetching PI equipment standby: ${startTime.toISOString()} → ${endTime.toISOString()}`, context);

    const rows = await piWebApi.getEquipmentStandByData(
      process.env.PI_AF_SERVER,
      process.env.PI_AF_DATABASE,
      'EquipmentStandBy',
      plantCode,
      startTime,
      endTime
    );

    writeLog(`Records found: ${rows.length}`, context);

    if (rows.length > 0) {
      await executeBulkSP('dbo.BulkUploadEquipmentStandByFromPlant', 'Data', null, rows, EQ_COLUMNS);
      writeLog(`Inserted ${rows.length} equipment standby records`, context);
    } else {
      writeLog('No equipment standby records found', context);
    }
    writeLog('Equipment Standby scheduler completed', context);
  } catch (err) {
    logError(err, context);
  }
}

module.exports = { runEquipmentStandByScheduler };
