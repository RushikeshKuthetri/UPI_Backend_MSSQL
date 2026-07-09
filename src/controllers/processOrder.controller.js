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
    const payload = req.method === 'POST' ? req.body : req.query;
    const { PlantCode, FromDate, ToDate, plantCode, startDate, endDate, page = 1, limit = 50 } = payload;

    const pCode = PlantCode || plantCode;

    const parseCustomDate = (dateStr) => {
      if (!dateStr) return null;
      if (dateStr.includes('/')) {
        const parts = dateStr.split(/[ /:]+/);
        if (parts.length >= 3) {
          const d = parseInt(parts[0], 10);
          const m = parseInt(parts[1], 10) - 1;
          const y = parseInt(parts[2], 10);
          const hr = parts[3] ? parseInt(parts[3], 10) : 0;
          const min = parts[4] ? parseInt(parts[4], 10) : 0;
          const sec = parts[5] ? parseInt(parts[5], 10) : 0;
          return new Date(y, m, d, hr, min, sec);
        }
      }
      return new Date(dateStr);
    };

    const parsedStartDate = FromDate ? parseCustomDate(FromDate) : (startDate ? new Date(startDate) : null);
    const parsedEndDate = ToDate ? parseCustomDate(ToDate) : (endDate ? new Date(endDate) : null);

    const offset = (parseInt(page) - 1) * parseInt(limit);
    let query = `SELECT * FROM ProcessOrders WHERE 1=1`;
    const params = [];
    if (pCode) {
      query += ' AND Plant = @plantCode';
      params.push({ name: 'plantCode', type: sql.NVarChar, value: pCode });
    }
    if (parsedStartDate) {
      query += ' AND BasicStartDate >= @startDate';
      params.push({ name: 'startDate', type: sql.DateTime, value: parsedStartDate });
    }
    if (parsedEndDate) {
      query += ' AND BasicStartDate <= @endDate';
      params.push({ name: 'endDate', type: sql.DateTime, value: parsedEndDate });
    }
    query += ` ORDER BY BasicStartDate DESC OFFSET ${offset} ROWS FETCH NEXT ${limit} ROWS ONLY`;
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
