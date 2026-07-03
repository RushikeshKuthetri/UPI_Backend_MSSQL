const { executeQuery, executeBulkSP, sql } = require('../services/db.service');
const xlsx = require('xlsx');

const PP_COLUMNS = [
  { name: 'WERKS', type: sql.NVarChar(10) },
  { name: 'PlantName', type: sql.NVarChar(100) },
  { name: 'Resource', type: sql.NVarChar(50) },
  { name: 'MKMNR', type: sql.NVarChar(50) },
  { name: 'UOM', type: sql.NVarChar(20) },
  { name: 'PARANAME', type: sql.NVarChar(100) },
  { name: 'Value', type: sql.Float },
  { name: 'PostingDate', type: sql.DateTime },
  { name: 'IsManual', type: sql.Bit },
  { name: 'PostingTime', type: sql.NVarChar(20) },
  { name: 'Line', type: sql.NVarChar(50) },
  { name: 'CreatedBy', type: sql.NVarChar(50) },
  { name: 'CreatedOn', type: sql.DateTime },
];

async function list(req, res, next) {
  try {
    const { plantCode, startDate, endDate, page = 1, limit = 50 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);
    let query = `SELECT * FROM ProcessParameterDatas WHERE IsActive = 1`;
    const params = [];
    if (plantCode) {
      query += ' AND WERKS = @plantCode';
      params.push({ name: 'plantCode', type: sql.NVarChar, value: plantCode });
    }
    if (startDate) {
      query += ' AND PostingDate >= @startDate';
      params.push({ name: 'startDate', type: sql.Date, value: new Date(startDate) });
    }
    if (endDate) {
      query += ' AND PostingDate <= @endDate';
      params.push({ name: 'endDate', type: sql.Date, value: new Date(endDate) });
    }
    query += ` ORDER BY PostingDate DESC OFFSET ${offset} ROWS FETCH NEXT ${limit} ROWS ONLY`;
    const data = await executeQuery(query, params);
    res.json({ data, page: parseInt(page), limit: parseInt(limit) });
  } catch (err) {
    next(err);
  }
}

async function createManual(req, res, next) {
  try {
    const records = Array.isArray(req.body) ? req.body : [req.body];
    const rows = records.map((r) => ({
      WERKS: r.WERKS, PlantName: r.PlantName || '',
      Resource: r.Resource, MKMNR: r.MKMNR, UOM: r.UOM,
      PARANAME: r.PARANAME, Value: parseFloat(r.Value) || 0,
      PostingDate: new Date(r.PostingDate), IsManual: true,
      PostingTime: r.PostingTime || new Date().toTimeString().slice(0, 8),
      Line: r.Line,
      CreatedBy: req.user?.username || 'Manual', CreatedOn: new Date(),
    }));
    await executeBulkSP('dbo.BulkUploadProcessParameterFromPlant', 'Data', null, rows, PP_COLUMNS);
    res.json({ message: 'Process parameter saved successfully' });
  } catch (err) {
    next(err);
  }
}

async function uploadExcel(req, res, next) {
  try {
    if (!req.file) return res.status(400).json({ message: 'No file uploaded' });
    const wb = xlsx.read(req.file.buffer, { type: 'buffer' });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const rawRows = xlsx.utils.sheet_to_json(ws);
    const rows = rawRows.map((r) => ({
      WERKS: r['WERKS'], PlantName: r['PlantName'] || '',
      Resource: r['Resource'], MKMNR: r['MKMNR'], UOM: r['UOM'],
      PARANAME: r['PARANAME'], Value: parseFloat(r['Value']) || 0,
      PostingDate: new Date(r['PostingDate']), IsManual: true,
      PostingTime: r['PostingTime'] || '00:00:00', Line: r['Line'],
      CreatedBy: req.user?.username || 'ExcelUpload', CreatedOn: new Date(),
    }));
    await executeBulkSP('dbo.BulkUploadProcessParameterExcelFromPlant', 'Data', null, rows, PP_COLUMNS);
    res.json({ message: `${rows.length} records uploaded successfully` });
  } catch (err) {
    next(err);
  }
}

module.exports = { list, createManual, uploadExcel };
