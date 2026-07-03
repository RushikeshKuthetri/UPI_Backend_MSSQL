/**
 * PI Web API service — replaces the C# AF SDK (ABG.UTCL.AFSDKHelper).
 * PI Web API is OSIsoft's REST interface to PI System data.
 * Configure PI_WEBAPI_BASE_URL and credentials in .env.
 */
const axios = require('axios');
require('dotenv').config();

const piClient = axios.create({
  baseURL: process.env.PI_WEBAPI_BASE_URL,
  auth: {
    username: process.env.PI_WEBAPI_USER || '',
    password: process.env.PI_WEBAPI_PASSWORD || '',
  },
  httpsAgent: new (require('https').Agent)({ rejectUnauthorized: false }),
  timeout: 30000,
});

async function isConfigured() {
  return !!(process.env.PI_WEBAPI_BASE_URL && process.env.PI_WEBAPI_USER);
}

/**
 * Get event frames for a given template between startTime and endTime.
 * Mirrors AFSDKHelperMethod.GetEventFrames().
 */
async function getEventFrames(databaseWebId, templateName, startTime, endTime) {
  const response = await piClient.get(
    `/assetdatabases/${databaseWebId}/eventframes`,
    {
      params: {
        templateName,
        startTime: startTime.toISOString(),
        endTime: endTime.toISOString(),
        searchMode: 'Overlapped',
        selectedFields: 'Items.Name;Items.StartTime;Items.EndTime;Items.WebId;Items.Attributes',
      },
    }
  );
  return response.data.Items || [];
}

/**
 * Get attributes of an event frame.
 */
async function getEventFrameAttributes(eventFrameWebId) {
  const response = await piClient.get(`/eventframes/${eventFrameWebId}/attributes`, {
    params: { selectedFields: 'Items.Name;Items.Value' },
  });
  return response.data.Items || [];
}

/**
 * Get all AF databases for a server.
 */
async function getDatabases(serverName) {
  const serversRes = await piClient.get('/assetservers', { params: { path: `\\\\${serverName}` } });
  const serverWebId = serversRes.data.WebId;
  const dbRes = await piClient.get(`/assetservers/${serverWebId}/assetdatabases`);
  return dbRes.data.Items || [];
}

/**
 * Get database WebId by name.
 */
async function getDatabaseWebId(serverName, databaseName) {
  const dbs = await getDatabases(serverName);
  const db = dbs.find((d) => d.Name === databaseName);
  return db ? db.WebId : null;
}

/**
 * Fetch Grade Change event frames — mirrors GradeChaneOverAF.GetGradeChangeData().
 */
async function getGradeChangeData(serverName, databaseName, templateName, startTime, endTime, plantName) {
  if (!(await isConfigured())) return [];
  const dbWebId = await getDatabaseWebId(serverName, databaseName);
  if (!dbWebId) return [];

  const frames = await getEventFrames(dbWebId, templateName, startTime, endTime);
  return frames
    .filter((f) => !plantName || f.Name?.includes(plantName))
    .map((f) => ({
      PlantCode: extractAttr(f, 'PlantCode') || plantName,
      ResourceCode: extractAttr(f, 'ResourceCode'),
      PostingDate: new Date(f.StartTime),
      StartTime: formatTime(new Date(f.StartTime)),
      StopTime: f.EndTime ? formatTime(new Date(f.EndTime)) : '00:00:00',
      Duration: calcDuration(new Date(f.StartTime), f.EndTime ? new Date(f.EndTime) : null),
      Material: extractAttr(f, 'Material') || '',
      SerialNumberActual: 0,
      Line: extractAttr(f, 'Line') || '',
      CreatedBy: 'PIWebAPI_Scheduler',
      CreatedOn: new Date(),
    }));
}

/**
 * Fetch Stoppage event frames — mirrors StoppageEntryAF.GetStoppageEntryEventFramesData().
 */
async function getStoppageData(serverName, databaseName, templateName, plantCode, startTime, endTime) {
  if (!(await isConfigured())) return [];
  const dbWebId = await getDatabaseWebId(serverName, databaseName);
  if (!dbWebId) return [];

  const frames = await getEventFrames(dbWebId, templateName, startTime, endTime);
  return frames
    .filter((f) => !plantCode || extractAttr(f, 'PlantCode') === plantCode || f.Name?.includes(plantCode))
    .map((f) => ({
      WERKS: extractAttr(f, 'PlantCode') || plantCode,
      ARBPL: extractAttr(f, 'ResourceCode'),
      StartTime: new Date(f.StartTime),
      StopTime: f.EndTime ? new Date(f.EndTime) : new Date(),
      Duration: calcDuration(new Date(f.StartTime), f.EndTime ? new Date(f.EndTime) : null),
      Line: extractAttr(f, 'Line') || '',
      Material: extractAttr(f, 'Material') || '',
      IsAvailableGradeMaterial: false,
      SerialNumber: 0,
      SerialNumberActual: 0,
      CreatedBy: 'PIWebAPI_Scheduler',
      CreatedOn: new Date(),
    }));
}

/**
 * Fetch Equipment Standby event frames — mirrors EquipmentStandByAF.
 */
async function getEquipmentStandByData(serverName, databaseName, templateName, plantCode, startTime, endTime) {
  if (!(await isConfigured())) return [];
  const dbWebId = await getDatabaseWebId(serverName, databaseName);
  if (!dbWebId) return [];

  const frames = await getEventFrames(dbWebId, templateName, startTime, endTime);
  return frames
    .filter((f) => !plantCode || extractAttr(f, 'PlantCode') === plantCode)
    .map((f) => ({
      WERKS: extractAttr(f, 'PlantCode') || plantCode,
      ARBPL: extractAttr(f, 'ResourceCode'),
      EQUNR: extractAttr(f, 'EquipmentNumber') || '',
      Line: extractAttr(f, 'Line') || '',
      StartTime: new Date(f.StartTime),
      StopTime: f.EndTime ? new Date(f.EndTime) : new Date(),
      Duration: calcDuration(new Date(f.StartTime), f.EndTime ? new Date(f.EndTime) : null),
      SerialNumber: 0,
      SerialNumberActual: 0,
      CreatedBy: 'PIWebAPI_Scheduler',
      CreatedOn: new Date(),
    }));
}

/**
 * Fetch Meter Reading data — mirrors MeterReadingAF.GetMeterReadingData().
 */
async function getMeterReadingData(serverName, databaseName, templateName, startTime, endTime, plantName) {
  if (!(await isConfigured())) return [];
  const dbWebId = await getDatabaseWebId(serverName, databaseName);
  if (!dbWebId) return [];

  const frames = await getEventFrames(dbWebId, templateName, startTime, endTime);
  return frames
    .filter((f) => !plantName || f.Name?.includes(plantName))
    .map((f) => ({
      Plant: extractAttr(f, 'PlantCode') || plantName,
      MeterId: extractAttr(f, 'MeterId') || '',
      MeterValue: parseFloat(extractAttr(f, 'MeterValue')) || 0,
      MeterNo: extractAttr(f, 'MeterNo') || '',
      Unit: extractAttr(f, 'Unit') || '',
      MeterDescription: extractAttr(f, 'Description') || '',
      MeterNumber: extractAttr(f, 'MeterNumber') || '',
      IsManual: false,
      WorkCenterLocation: extractAttr(f, 'WorkCenterLocation') || '',
      IsCalFail: false,
      PostingDate: new Date(f.StartTime),
      CreatedBy: 'PIWebAPI_Scheduler',
      CreatedOn: new Date(),
    }));
}

// Helpers
function extractAttr(frame, attrName) {
  if (!frame.Attributes?.Items) return null;
  const attr = frame.Attributes.Items.find((a) => a.Name === attrName);
  return attr?.Value?.Value ?? null;
}

function formatTime(date) {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}:00`;
}

function calcDuration(start, end) {
  if (!end) return '00:00:00';
  const diffMs = end - start;
  if (diffMs <= 0) return '00:00:00';
  const h = Math.floor(diffMs / 3600000);
  const m = Math.floor((diffMs % 3600000) / 60000);
  if (h === 24) return '24:00:00';
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`;
}

module.exports = { getGradeChangeData, getStoppageData, getEquipmentStandByData, getMeterReadingData, isConfigured };
