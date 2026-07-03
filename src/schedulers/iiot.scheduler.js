/**
 * IIOT Data Scheduler — mirrors ABG.UTCL.MFG.IIOT_DATA/Program.cs.
 * Fetches tag data from the IIOT REST API and inserts into IIOT_RawData table.
 * Module types: GC_Stoppage (GradeChange + Stoppages), POConfirm, Meter
 */
const { writeLog, logError } = require('../services/logger.service');
const { executeQuery, sql } = require('../services/db.service');
const iiotService = require('../services/iiot.service');
require('dotenv').config();

async function runIIOTScheduler(moduleName) {
  const context = `IIOT_${moduleName}`;
  writeLog('='.repeat(40), context);
  writeLog(`Starting IIOT scheduler: ${moduleName} at ${new Date().toISOString()}`, context);

  if (!process.env.IIOT_API_URL) {
    writeLog('IIOT_API_URL not set — skipping IIOT scheduler', context);
    return;
  }

  try {
    const env = process.env.SCHEDULER_ENV || 'PRODUCTION';
    let fromTime, toTime;
    const moduleType = moduleName === 'GC_Stoppage' ? 'GradeChange' : moduleName;
    const durationKey = `IIOT_DURATION_${moduleName.toUpperCase()}`;
    const durationMin = parseInt(process.env[durationKey]) || 60;

    if (env.toUpperCase() === 'PRODUCTION') {
      toTime = new Date();
      fromTime = new Date(toTime.getTime() - durationMin * 60 * 1000);
    } else {
      fromTime = new Date(process.env.IIOT_FROM_TIME || Date.now() - 3600000);
      toTime = new Date(process.env.IIOT_TO_TIME || Date.now());
    }

    // IST format: yyyy-MM-ddTHH:mm:ss.fff+05:30
    const toIST = (d) => {
      const ist = new Date(d.getTime() + 330 * 60000);
      return ist.toISOString().replace('Z', '+05:30').slice(0, 23) + '+05:30';
    };
    const strFrom = toIST(fromTime);
    const strTo = toIST(toTime);
    writeLog(`Time window: ${strFrom} → ${strTo}`, context);

    // Get authorized plants from IIOT API token
    const plants = (process.env.IIOT_PLANT_CODES || '').split(',').filter(Boolean);
    if (!plants.length) { writeLog('No IIOT_PLANT_CODES configured', context); return; }

    for (const plantCode of plants) {
      try {
        // Get tag mappings for this module
        const moduleForMapping = moduleName === 'GC_Stoppage' ? 'GradeChange' : moduleName;
        const tagMappings = await iiotService.getTagMappings(plantCode, moduleForMapping);

        // Extract unique UID tags
        const uidTags = [...new Set(
          tagMappings
            .map((r) => r.UIDTAG || r.UidTag)
            .filter(Boolean)
            .flatMap((t) => t.split('+').map((s) => s.trim()).filter(Boolean))
        )];

        if (!uidTags.length) { writeLog(`No UID tags for ${plantCode}/${moduleName}`, context); continue; }

        writeLog(`Fetching ${uidTags.length} tags for ${plantCode}`, context);
        const rows = await iiotService.fetchTagData(plantCode, uidTags, strFrom, strTo, moduleType);
        writeLog(`Records fetched: ${rows.length} for ${plantCode}`, context);

        // If GC_Stoppage, also fetch stoppage tags
        if (moduleName.toUpperCase() === 'GC_STOPPAGE') {
          const stoppageMappings = await iiotService.getTagMappings(plantCode, 'Stoppages');
          const stoppageTags = [...new Set(
            stoppageMappings.map((r) => r.UIDTAG || r.UidTag).filter(Boolean)
          )];
          if (stoppageTags.length) {
            const stoppageRows = await iiotService.fetchTagData(plantCode, stoppageTags, strFrom, strTo, 'STOPPAGES');
            rows.push(...stoppageRows);
            writeLog(`Stoppage records: ${stoppageRows.length} for ${plantCode}`, context);
          }
        }

        if (rows.length > 0) {
          await iiotService.insertIIOTData(rows);
          writeLog(`Inserted ${rows.length} IIOT records for ${plantCode}`, context);
        }
      } catch (plantErr) {
        logError(plantErr, context);
      }
    }
    writeLog('IIOT scheduler completed', context);
  } catch (err) {
    logError(err, context);
  }
}

module.exports = { runIIOTScheduler };
