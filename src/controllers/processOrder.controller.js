const { executeQuery, executeBulkSP, sql } = require('../services/db.service');
const xlsx = require('xlsx');

const PO_COLUMNS = [
  { name: 'WERKS', type: sql.NVarChar(10) },
  { name: 'Resource', type: sql.NVarChar(50) },
  { name: 'Material', type: sql.NVarChar(50) },
  { name: 'Line', type: sql.NVarChar(50) },
  { name: 'Goods', type: sql.NVarChar(50) },
  { name: 'StorageLocation', type: sql.NVarChar(50) },
  { name: 'Batch', type: sql.NVarChar(50) },
  { name: 'MovementType', type: sql.Int },
  { name: 'Quantity', type: sql.Float },
  { name: 'Reason', type: sql.NVarChar(200) },
  { name: 'UOM', type: sql.NVarChar(20) },
  { name: 'ISOUOM', type: sql.NVarChar(20) },
  { name: 'IsManual', type: sql.Bit },
  { name: 'WeighFeeder', type: sql.NVarChar(50) },
  { name: 'WeighFeederValue', type: sql.Float },
  { name: 'CMoisture', type: sql.Float },
  { name: 'OperatorString', type: sql.NVarChar(200) },
  { name: 'IsPercentInput', type: sql.Bit },
  { name: 'IsQuantityInput', type: sql.Bit },
  { name: 'PostingDate', type: sql.DateTime },
  { name: 'CreatedBy', type: sql.NVarChar(50) },
  { name: 'CreatedOn', type: sql.DateTime },
];

async function list(req, res, next) {
  try {
    const { plantCode, startDate, endDate, page = 1, limit = 50 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);
    let query = `SELECT * FROM ProcessOrderConfirmData WHERE IsActive = 1`;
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
      WERKS: r.WERKS, Resource: r.Resource, Material: r.Material,
      Line: r.Line, Goods: r.Goods, StorageLocation: r.StorageLocation,
      Batch: r.Batch, MovementType: parseInt(r.MovementType) || 0,
      Quantity: parseFloat(r.Quantity) || 0, Reason: r.Reason || '',
      UOM: r.UOM, ISOUOM: r.ISOUOM, IsManual: true,
      WeighFeeder: r.WeighFeeder || '', WeighFeederValue: parseFloat(r.WeighFeederValue) || 0,
      CMoisture: parseFloat(r.CMoisture) || 0, OperatorString: r.OperatorString || '',
      IsPercentInput: !!r.IsPercentInput, IsQuantityInput: !!r.IsQuantityInput,
      PostingDate: new Date(r.PostingDate),
      CreatedBy: req.user?.username || 'Manual', CreatedOn: new Date(),
    }));
    await executeBulkSP('dbo.BulkUploadPOConfirmFromPlant', 'Data', null, rows, PO_COLUMNS);
    res.json({ message: 'Process order saved successfully' });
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
      WERKS: r['WERKS'], Resource: r['Resource'], Material: r['Material'],
      Line: r['Line'], Goods: r['Goods'], StorageLocation: r['StorageLocation'],
      Batch: r['Batch'], MovementType: parseInt(r['MovementType']) || 0,
      Quantity: parseFloat(r['Quantity']) || 0, Reason: r['Reason'] || '',
      UOM: r['UOM'], ISOUOM: r['ISOUOM'], IsManual: true,
      WeighFeeder: r['WeighFeeder'] || '', WeighFeederValue: parseFloat(r['WeighFeederValue']) || 0,
      CMoisture: parseFloat(r['CMoisture']) || 0, OperatorString: r['OperatorString'] || '',
      IsPercentInput: !!r['IsPercentInput'], IsQuantityInput: !!r['IsQuantityInput'],
      PostingDate: new Date(r['PostingDate']),
      CreatedBy: req.user?.username || 'ExcelUpload', CreatedOn: new Date(),
    }));
    await executeBulkSP('dbo.BulkUploadPOConfirmFromFileUpload', 'Data', null, rows, PO_COLUMNS);
    res.json({ message: `${rows.length} records uploaded successfully` });
  } catch (err) {
    next(err);
  }
}

module.exports = { list, createManual, uploadExcel };
