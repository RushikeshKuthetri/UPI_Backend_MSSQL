/**
 * IIOT API service — mirrors ABG.UTCL.MFG.IIOT_DATA/Program.cs.
 * Authenticates with the IIOT REST API and fetches tag data by time window.
 */
const axios = require('axios');
const { writeLog } = require('./logger.service');
require('dotenv').config();

let cachedToken = null;
let tokenExpiry = null;

async function getToken() {
  if (cachedToken && tokenExpiry && Date.now() < tokenExpiry) return cachedToken;

  const apiUrl = process.env.IIOT_API_URL;
  const loginEndpoint = process.env.IIOT_LOGIN_ENDPOINT || '/api/users/loginVendor';
  if (!apiUrl) return null;

  const res = await axios.post(`${apiUrl}${loginEndpoint}`, {
    userid: process.env.IIOT_USER,
    password: process.env.IIOT_PASSWORD,
  });

  if (res.data?.Data?.Token) {
    cachedToken = res.data.Data.Token;
    const expiresMin = parseInt(process.env.IIOT_TOKEN_EXPIRES_MIN) || 55;
    tokenExpiry = Date.now() + expiresMin * 60 * 1000;
    return cachedToken;
  }
  return null;
}

/**
 * Fetch IIOT tag values for given UID tags in a time window.
 * Mirrors the httpWebRequest block from IIOT_DATA/Program.cs.
 */
async function fetchTagData(plantCode, uidTags, fromTime, toTime, moduleName) {
  const apiUrl = process.env.IIOT_API_URL;
  const endpoint = process.env.IIOT_DATA_ENDPOINT || '/api/data/getTagValues';
  if (!apiUrl) {
    writeLog('IIOT_API_URL not configured — skipping IIOT fetch', 'IIOT');
    return [];
  }

  const token = await getToken();
  if (!token) { writeLog('Could not get IIOT bearer token', 'IIOT'); return []; }

  const CHUNK_SIZE = parseInt(process.env.IIOT_TAG_LIMIT) || 20;
  const chunks = chunkArray(uidTags, CHUNK_SIZE);
  const results = [];

  for (const chunk of chunks) {
    try {
      const res = await axios.post(
        `${apiUrl}${endpoint}`,
        { sd: fromTime, ed: toTime, pln_code: plantCode, uid: chunk },
        { headers: { Authorization: `Bearer ${token}`, 'Cache-Control': 'no-cache' } }
      );
      if (res.data?.result) {
        for (const row of res.data.result) {
          results.push({
            ModuleName: moduleName.toUpperCase(),
            PlantCode: plantCode,
            TagUIDName: row.Id,
            TagTimeStamp: new Date(row.Timestamp),
            TagValue: row.Value,
            ProcessStatus: 'N',
            StatusText: '',
            CreatedBy: 'IIOTSCHEDULER',
            CreatedOn: new Date(),
          });
        }
      }
    } catch (err) {
      writeLog(`IIOT fetch error for plant ${plantCode}: ${err.message}`, 'IIOT');
    }
  }

  // Deduplicate on PlantCode + TagUIDName + TagTimeStamp (mirrors C# GroupBy)
  const seen = new Set();
  return results.filter((r) => {
    const key = `${r.PlantCode}|${r.TagUIDName}|${r.TagTimeStamp.toISOString()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Get tag mappings from DB for a module.
 * Mirrors _iiotHelp.GetGCStoppageTagMapping().
 */
async function getTagMappings(plantCode, moduleName) {
  const { executeQuery, sql } = require('./db.service');
  return executeQuery(
    `SELECT PlantCode, Module, ResourceCode, Line, Material, TagName AS alias, UIDTAG
     FROM DPRTagMappings WHERE PlantCode=@plant AND UPPER(Module)=@mod AND IsActive=1`,
    [
      { name: 'plant', type: sql.NVarChar, value: plantCode },
      { name: 'mod', type: sql.NVarChar, value: moduleName.toUpperCase() },
    ]
  );
}

/**
 * Insert raw IIOT data into IIOT_RawData table.
 * Mirrors _iiotHelp.InsertbulkIIOTdata().
 */
async function insertIIOTData(rows) {
  const { executeBulkSP, sql } = require('./db.service');
  if (!rows.length) return false;
  const columns = [
    { name: 'ModuleName', type: sql.NVarChar(50) },
    { name: 'PlantCode', type: sql.NVarChar(20) },
    { name: 'TagUIDName', type: sql.NVarChar(100) },
    { name: 'TagTimeStamp', type: sql.DateTime },
    { name: 'TagValue', type: sql.NVarChar(100) },
    { name: 'ProcessStatus', type: sql.NVarChar(1) },
    { name: 'StatusText', type: sql.NVarChar(200) },
    { name: 'CreatedBy', type: sql.NVarChar(50) },
    { name: 'CreatedOn', type: sql.DateTime },
  ];
  return executeBulkSP('dbo.BulkUploadIIOTTableFromFileUpload', 'Data', null, rows, columns);
}

function chunkArray(arr, size) {
  const chunks = [];
  for (let i = 0; i < arr.length; i += size) chunks.push(arr.slice(i, i + size));
  return chunks;
}

module.exports = { fetchTagData, getTagMappings, insertIIOTData };
