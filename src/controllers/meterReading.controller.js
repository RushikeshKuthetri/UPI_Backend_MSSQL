const { executeQuery, executeStoredProcedure, executeBulkSP, sql } = require('../services/db.service');
const xlsx = require('xlsx');

// async function list(req, res, next) {
//   try {
//     const { plantCode, startDate, endDate, page = 1, limit = 50 } = req.query;
//     const offset = (parseInt(page) - 1) * parseInt(limit);
//     let query = `SELECT * FROM MeterReadingDatas WHERE IsActive = 1`;
//     const params = [];
//     if (plantCode) {
//       query += ' AND WERKS = @plantCode';
//       params.push({ name: 'plantCode', type: sql.NVarChar, value: plantCode });
//     }
//     if (startDate) {
//       query += ' AND PostingDate >= @startDate';
//       params.push({ name: 'startDate', type: sql.Date, value: new Date(startDate) });
//     }
//     if (endDate) {
//       query += ' AND PostingDate <= @endDate';
//       params.push({ name: 'endDate', type: sql.Date, value: new Date(endDate) });
//     }
//     query += ` ORDER BY PostingDate DESC OFFSET ${offset} ROWS FETCH NEXT ${limit} ROWS ONLY`;
//     const data = await executeQuery(query, params);
//     res.json({ data, page: parseInt(page), limit: parseInt(limit) });
//   } catch (err) {
//     next(err);
//   }
// }
async function list(req, res, next) {
  try {
    const {
      plantCode,
      postingDate,
      startDate,
      endDate,
      line,
      isManual,
      page = 1,
      limit = 50
    } = req.query;

    const offset = (parseInt(page) - 1) * parseInt(limit);

    // Support postingDate or startDate/endDate
    const effectiveStart = postingDate || startDate;
    const effectiveEnd = postingDate || endDate;

    let query = `SELECT * FROM MeterReadingDatas WHERE IsActive = 1`;
    const params = [];

    if (plantCode) {
      query += ` AND WERKS = @plantCode`;
      params.push({
        name: "plantCode",
        type: sql.NVarChar,
        value: plantCode
      });
    }

    if (effectiveStart) {
      query += ` AND PostingDate >= @startDate`;
      params.push({
        name: "startDate",
        type: sql.Date,
        value: new Date(effectiveStart)
      });
    }

    if (effectiveEnd) {
      query += ` AND PostingDate <= @endDate`;
      params.push({
        name: "endDate",
        type: sql.Date,
        value: new Date(effectiveEnd)
      });
    }

    // Added line filter
    if (line) {
      query += ` AND Line = @line`;
      params.push({
        name: "line",
        type: sql.NVarChar,
        value: line
      });
    }

    // Optional manual filter
    if (isManual === "true") {
      query += ` AND IsManual = 1`;
    }

    query += `
      ORDER BY IsManual DESC, MeterId
      OFFSET ${offset} ROWS
      FETCH NEXT ${parseInt(limit)} ROWS ONLY
    `;

    const data = await executeQuery(query, params);

    res.json({
      data,
      page: parseInt(page),
      limit: parseInt(limit)
    });

  } catch (err) {
    console.error(err);
    next(err);
  }
}

async function createManual(req, res, next) {
  try {
    const records = Array.isArray(req.body) ? req.body : [req.body];
    const columns = [
      { name: 'WERKS',               type: sql.NVarChar(10) },
      { name: 'MeterId',             type: sql.NVarChar(50) },
      { name: 'MeterReading',        type: sql.Float },
      { name: 'MeterNo',             type: sql.NVarChar(50) },
      { name: 'Descr',               type: sql.NVarChar(200) },
      { name: 'Line',                type: sql.NVarChar(50) },
      { name: 'WorkCenterLocation',  type: sql.NVarChar(100) },
      { name: 'IsManual',            type: sql.Bit },
      { name: 'IsCalFail',           type: sql.Bit },
      { name: 'PostingDate',         type: sql.DateTime },
      { name: 'CreatedBy',           type: sql.NVarChar(50) },
      { name: 'CreatedOn',           type: sql.DateTime },
    ];
    const rows = records.map((r) => ({
      WERKS: r.WERKS || r.Plant,
      MeterId: r.MeterId,
      MeterReading: r.MeterReading || r.MeterValue,
      MeterNo: r.MeterNo,
      Descr: r.Descr || r.MeterDescription || '',
      Line: r.Line || '',
      WorkCenterLocation: r.WorkCenterLocation || '',
      IsManual: true,
      IsCalFail: false,
      PostingDate: new Date(r.PostingDate),
      CreatedBy: req.user?.username || 'Manual',
      CreatedOn: new Date(),
    }));
    await executeBulkSP('dbo.BulkUploadMeterReadingFromPlant', 'Data', null, rows, columns);
    res.json({ message: 'Meter reading saved successfully' });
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
    const columns = [
      { name: 'WERKS',               type: sql.NVarChar(10) },
      { name: 'MeterId',             type: sql.NVarChar(50) },
      { name: 'MeterReading',        type: sql.Float },
      { name: 'MeterNo',             type: sql.NVarChar(50) },
      { name: 'Descr',               type: sql.NVarChar(200) },
      { name: 'Line',                type: sql.NVarChar(50) },
      { name: 'WorkCenterLocation',  type: sql.NVarChar(100) },
      { name: 'IsManual',            type: sql.Bit },
      { name: 'IsCalFail',           type: sql.Bit },
      { name: 'PostingDate',         type: sql.DateTime },
      { name: 'CreatedBy',           type: sql.NVarChar(50) },
      { name: 'CreatedOn',           type: sql.DateTime },
    ];
    const rows = rawRows.map((r) => ({
      WERKS: r['WERKS'] || r['Plant'],
      MeterId: r['MeterId'],
      MeterReading: parseFloat(r['MeterReading'] || r['MeterValue']) || 0,
      MeterNo: r['MeterNo'] || '',
      Descr: r['Descr'] || r['MeterDescription'] || '',
      Line: r['Line'] || '',
      WorkCenterLocation: r['WorkCenterLocation'] || '',
      IsManual: true,
      IsCalFail: false,
      PostingDate: new Date(r['PostingDate']),
      CreatedBy: req.user?.username || 'ExcelUpload',
      CreatedOn: new Date(),
    }));
    await executeBulkSP('dbo.BulkUploadMeterReadingExcelFromPlant', 'Data', null, rows, columns);
    res.json({ message: `${rows.length} records uploaded successfully` });
  } catch (err) {
    next(err);
  }
}
// POST /api/meter-reading/run-calculation
// Mirrors C# UpdateMRCalculations: fetches configured formulas (stored procedures)
// from MeterCalculation table and executes them sequentially.
async function runCalculation(req, res, next) {
  try {
    const { plantCode, postingDate, line } = req.body;

    if (!plantCode || !postingDate || !line) {
      return res.status(400).json({ success: false, message: 'plantCode, postingDate, and line are required' });
    }

    // Format posting date as yyyy-MM-dd (matching C# pDate format)
    const pDate = new Date(postingDate);
    const formattedDate = pDate.toISOString().split('T')[0]; // yyyy-MM-dd

    // 1. Fetch configured formulas from MeterCalculation table
    const meterCalculations = await executeQuery(
      `SELECT Id, PlantName, Formula, Output FROM MeterCalculation WHERE IsActive = 1 AND PlantName = @PlantName`,
      [{ name: 'PlantName', type: sql.NVarChar, value: plantCode }]
    );

    if (!meterCalculations || meterCalculations.length === 0) {
      return res.json({ success: false, message: 'No formula found for calculation' });
    }

    // 2. Execute each formula (stored procedure) sequentially
    let message = '';
    const errors = [];

    for (const calc of meterCalculations) {
      try {
        const spParams = [
          { name: 'Plantcode', type: sql.VarChar, value: plantCode },
          { name: 'postingdate', type: sql.VarChar, value: formattedDate },
          { name: 'line', type: sql.VarChar, value: line },
        ];
        await executeStoredProcedure(calc.Formula, spParams);
        message = 'Calculation has been done successfully';
      } catch (spErr) {
        console.error(`Error executing formula "${calc.Formula}":`, spErr.message);
        errors.push(`Formula "${calc.Formula}" failed: ${spErr.message}`);
      }
    }

    if (errors.length > 0 && !message) {
      return res.json({
        success: false,
        message: 'Please check all formulas some records may not be saved.',
        errors,
      });
    }

    res.json({
      success: true,
      message: message || 'Calculation completed',
      formulasExecuted: meterCalculations.length,
      errors: errors.length > 0 ? errors : undefined,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { list, createManual, uploadExcel, runCalculation };
