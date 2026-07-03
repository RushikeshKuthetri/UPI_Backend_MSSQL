/**
 * Scheduler registry — registers all node-cron jobs.
 * Cron schedules are configured via .env.
 * All jobs run independently; overlapping is prevented per-module.
 */
const cron = require('node-cron');
const { writeLog } = require('../services/logger.service');
const { runMeterReadingScheduler } = require('./meterReading.scheduler');
const { runStoppagesScheduler } = require('./stoppages.scheduler');
const { runEquipmentStandByScheduler } = require('./equipmentStandby.scheduler');
const { runIIOTScheduler } = require('./iiot.scheduler');

const running = new Set();

function guard(key, fn) {
  return async () => {
    if (running.has(key)) { writeLog(`Skipping — ${key} already running`, 'Scheduler'); return; }
    running.add(key);
    try { await fn(); }
    finally { running.delete(key); }
  };
}

function registerSchedulers() {
  const plants = (process.env.SCHEDULER_PLANTS || '').split(',').filter(Boolean);

  if (!plants.length) {
    writeLog('No SCHEDULER_PLANTS configured — schedulers inactive', 'Scheduler');
    return;
  }

  // IIOT scheduler — every N minutes per module
  const iiotGCCron    = process.env.CRON_IIOT_GC_STOPPAGE    || '*/30 * * * *'; // every 30 min
  const iiotPOCron    = process.env.CRON_IIOT_POCONFIRM       || '*/60 * * * *'; // every 60 min
  const iiotMeterCron = process.env.CRON_IIOT_METER           || '*/60 * * * *'; // every 60 min

  if (process.env.IIOT_API_URL) {
    cron.schedule(iiotGCCron,    guard('iiot_gc',    () => runIIOTScheduler('GC_Stoppage')));
    cron.schedule(iiotPOCron,    guard('iiot_po',    () => runIIOTScheduler('POConfirm')));
    cron.schedule(iiotMeterCron, guard('iiot_meter', () => runIIOTScheduler('Meter')));
    writeLog(`IIOT schedulers registered (GC:${iiotGCCron}, PO:${iiotPOCron}, Meter:${iiotMeterCron})`, 'Scheduler');
  }

  // PI Web API schedulers — once daily at configured times (default 1 AM)
  const piMeterCron  = process.env.CRON_PI_METER_READING   || '0 1 * * *';
  const piStopCron   = process.env.CRON_PI_STOPPAGES        || '0 1 * * *';
  const piEqCron     = process.env.CRON_PI_EQUIPMENT_STANDBY || '0 1 * * *';

  if (process.env.PI_WEBAPI_BASE_URL) {
    for (const plant of plants) {
      cron.schedule(piMeterCron, guard(`pi_meter_${plant}`, () => runMeterReadingScheduler(plant)));
      cron.schedule(piStopCron,  guard(`pi_stop_${plant}`,  () => runStoppagesScheduler(plant)));
      cron.schedule(piEqCron,    guard(`pi_eq_${plant}`,    () => runEquipmentStandByScheduler(plant)));
    }
    writeLog(`PI schedulers registered for plants: ${plants.join(', ')}`, 'Scheduler');
  }

  writeLog('All schedulers registered', 'Scheduler');
}

module.exports = { registerSchedulers };
