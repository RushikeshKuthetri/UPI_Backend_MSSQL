/**
 * Meter Reading Scheduler — mirrors ABG.UTCL.MFG.MeterReadingSchduller/Program.cs.
 * Supports two source types:
 *   "PI"   → PI Web API (replaces AF SDK)
 *   "IIOT" → IIOT REST API via DPRMeterTagMapping
 */
const { writeLog, logError } = require('../services/logger.service');
const { executeBulkSP, executeQuery, sql } = require('../services/db.service');
const piWebApi = require('../services/piWebApi.service');
const iiotService = require('../services/iiot.service');
require('dotenv').config();

async function runMeterReadingScheduler(plantName) {
  const context = `MeterReading_${plantName}`;
  writeLog('='.repeat(40), context);
  writeLog(`Starting Meter Reading scheduler for plant: ${plantName}`, context);

  try {
    const plantCode = plantName.split('_')[0];
    const env = process.env.SCHEDULER_ENV || 'PRODUCTION';
    const executionDate = env.toUpperCase() === 'PRODUCTION'
      ? new Date(Date.now() - 86400000).toISOString().split('T')[0]
      : (process.env.SCHEDULER_EXECUTION_DATE || new Date().toISOString().split('T')[0]);

    // Determine source type from Plants table
    const plants = await executeQuery(
      `SELECT servername FROM Plants WHERE PlantCode=@plant`,
      [{ name: 'plant', type: sql.NVarChar, value: plantCode }]
    );
    const sourceType = plants[0]?.servername || 'PI';
    writeLog(`Source type: ${sourceType}`, context);

    const METER_COLUMNS = [
      { name: 'WERKS', type: sql.NVarChar(10) },
      { name: 'MeterId', type: sql.NVarChar(50) },
      { name: 'WorkCenterLocation', type: sql.NVarChar(100) },
      { name: 'PostingDate', type: sql.DateTime },
      { name: 'PostingTime', type: sql.NVarChar(20) },
      { name: 'Descr', type: sql.NVarChar(200) },
      { name: 'MeterReading', type: sql.Float },
      { name: 'MeterNo', type: sql.NVarChar(50) },
      { name: 'IsManual', type: sql.Bit },
      { name: 'Line', type: sql.NVarChar(50) },
      { name: 'IsCalFail', type: sql.Bit },
      { name: 'CreatedBy', type: sql.NVarChar(50) },
    ];

    if (sourceType === 'PI') {
      const startTime = new Date(executionDate);
      const endTime = new Date(startTime.getTime() + 86400000);
      writeLog(`Fetching PI meter reading data: ${executionDate}`, context);

      const piRows = await piWebApi.getMeterReadingData(
        process.env.PI_AF_SERVER,
        process.env.PI_AF_DATABASE,
        'MeterReadings',
        startTime, endTime, plantName
      );

      writeLog(`PI records found: ${piRows.length}`, context);
      if (piRows.length > 0) {
        const rows = piRows.map((r) => ({
          WERKS: r.Plant, MeterId: r.MeterId, WorkCenterLocation: r.WorkCenterLocation,
          PostingDate: r.PostingDate, PostingTime: '00:00:00', Descr: r.MeterDescription,
          MeterReading: r.MeterValue, MeterNo: r.MeterNo, IsManual: false,
          Line: '', IsCalFail: false, CreatedBy: r.CreatedBy,
        }));
        await executeBulkSP('dbo.BulkUploadMeterReadingFromPlant', 'Data', null, rows, METER_COLUMNS);
        writeLog(`Inserted ${rows.length} meter reading records (PI)`, context);
      }
    } else {
      // IIOT path — mirrors C# IIOT MeterReading loop
      const tagMappings = await executeQuery(
        `SELECT * FROM DPRMeterTagmapping WHERE WERKS=@plant AND IsActive=1`,
        [{ name: 'plant', type: sql.NVarChar, value: plantCode }]
      );
      writeLog(`IIOT tag mappings found: ${tagMappings.length}`, context);

      const rows = [];
      for (const tag of tagMappings) {
        const uidTag = tag.UidTag || '';
        let meterValue = 0;
        let isCalFail = false;

        if (uidTag) {
          isCalFail = true;
          const minRows = await executeQuery(
            `SELECT TOP 1 CAST(TagValue AS FLOAT) AS v FROM IIOT_RawData
             WHERE Modulename='METER' AND PlantCode=@plant AND taguidname=@uid
               AND CAST(TagTimeStamp AS DATE)=@date AND CAST(tagvalue AS NUMERIC)>1
             ORDER BY TagTimeStamp ASC`,
            [
              { name: 'plant', type: sql.NVarChar, value: plantCode },
              { name: 'uid', type: sql.NVarChar, value: uidTag },
              { name: 'date', type: sql.Date, value: new Date(executionDate) },
            ]
          );
          const maxRows = await executeQuery(
            `SELECT TOP 1 CAST(TagValue AS FLOAT) AS v FROM IIOT_RawData
             WHERE Modulename='METER' AND PlantCode=@plant AND taguidname=@uid
               AND CAST(TagTimeStamp AS DATE)=@date AND CAST(tagvalue AS NUMERIC)>1
             ORDER BY TagTimeStamp DESC`,
            [
              { name: 'plant', type: sql.NVarChar, value: plantCode },
              { name: 'uid', type: sql.NVarChar, value: uidTag },
              { name: 'date', type: sql.Date, value: new Date(executionDate) },
            ]
          );
          if (minRows.length && maxRows.length) {
            meterValue = Math.round((maxRows[0].v - minRows[0].v) * 1000) / 1000;
          } else {
            isCalFail = false;
          }
        }

        rows.push({
          WERKS: plantCode,
          MeterId: tag.MeterId,
          WorkCenterLocation: tag.Location,
          PostingDate: new Date(executionDate),
          PostingTime: '00:00:00',
          Descr: tag.MeterDescr,
          MeterReading: meterValue,
          MeterNo: tag.Meterno,
          IsManual: tag.isManualEntry === 'TRUE' || tag.isManualEntry === '1',
          Line: tag.Line,
          IsCalFail: isCalFail,
          CreatedBy: 'IIOT_METERREADINGSCHDULLER',
        });
      }

      if (rows.length > 0) {
        await executeBulkSP('dbo.BulkUploadMeterReadingFromPlant', 'Data', null, rows, METER_COLUMNS);
        writeLog(`Inserted ${rows.length} meter reading records (IIOT)`, context);
      }
    }
    writeLog('Meter Reading scheduler completed', context);
  } catch (err) {
    logError(err, `MeterReading_${plantName}`);
  }
}

module.exports = { runMeterReadingScheduler };
