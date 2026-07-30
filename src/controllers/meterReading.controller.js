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
    const rows = records.map((r) => {
      const postingDate = new Date(r.PostingDate);
      let pTime = '00:00:00';
      if (r.PostingTime) {
        if (typeof r.PostingTime === 'string' && r.PostingTime.includes('T')) {
          pTime = r.PostingTime.split('T')[1].substring(0, 8);
        } else {
          pTime = String(r.PostingTime).substring(0, 8);
        }
      }
      return {
        WERKS: r.WERKS || r.Plant || '',
        MeterId: r.MeterId || '',
        WorkCenterLocation: r.WorkCenterLocation || '',
        PostingDate: isNaN(postingDate.getTime()) ? new Date() : postingDate,
        PostingTime: pTime,
        Descr: r.Descr || r.MeterDescription || '',
        MeterReading: parseFloat(r.MeterReading || r.MeterValue) || 0,
        MeterNo: r.MeterNo || '',
        IsManual: true,
        IsCalFail: false,
        Line: r.Line || '',
        CreatedBy: req.user?.username || 'Manual',
      };
    });
    await executeBulkSP('dbo.BulkUploadMeterReadingFromPlant', 'Data', null, rows, columns);
    res.json({ message: 'Meter reading saved successfully' });
  } catch (err) {
    next(err);
  }
}

async function uploadExcel(req, res, next) {
  try {
    const { PlantCode, Line, PostingDate } = req.body;
    if (!PlantCode || !Line || !PostingDate) {
      return res.status(400).json({ message: 'PlantCode, Line, and PostingDate are required.' });
    }

    if (!req.file) return res.status(400).json({ message: 'No file uploaded' });
    const wb = xlsx.read(req.file.buffer, { type: 'buffer' });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const rawRows = xlsx.utils.sheet_to_json(ws);
    
    if (rawRows.length === 0) {
      return res.status(400).json({ message: 'File is Empty' });
    }

    const headerRow = xlsx.utils.sheet_to_json(ws, { header: 1 })[0];
    const expectedHeaders = ['MeterId', 'Description', 'MeterNumber', 'MeterReading'];
    const hasValidHeaders = expectedHeaders.every(h => headerRow.includes(h));
    if (!hasValidHeaders) {
      return res.status(400).json({ message: 'File header not match!' });
    }

    let errorExcelDataNotFoundList = [];
    const pDate = new Date(PostingDate);
    if (isNaN(pDate.getTime())) {
      return res.status(400).json({ message: 'Invalid PostingDate format' });
    }
    const formattedPostingDate = pDate.toISOString().split('T')[0];

    const rows = [];
    for (const r of rawRows) {
      const meterId = String(r['MeterId'] || '').trim();
      const descr = String(r['Description'] || '').trim();
      const meterNo = String(r['MeterNumber'] || '').trim();
      const meterReading = r['MeterReading'] !== undefined ? parseFloat(r['MeterReading']) : null;

      if (!meterId) {
        errorExcelDataNotFoundList.push('MeterId missing');
        continue;
      }

      rows.push({
        WERKS: PlantCode,
        MeterId: meterId,
        WorkCenterLocation: '',
        PostingDate: new Date(`${formattedPostingDate}T00:00:00Z`),
        PostingTime: '00:00:00',
        Descr: descr,
        MeterReading: meterReading || 0,
        MeterNo: meterNo,
        IsManual: true,
        Line: Line,
        IsCalFail: false,
        CreatedBy: req.user?.username || 'ExcelUpload'
      });
    }

    if (errorExcelDataNotFoundList.length > 0) {
      return res.status(400).json({ message: 'All fields are mandatory in Excel !\n' });
    }

    const columns = [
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
      { name: 'CreatedBy', type: sql.NVarChar(50) }
    ];

    await executeBulkSP('dbo.BulkUploadMeterReadingExcelFromPlant', 'Data', 'typBulkInsertMeterReading', rows, columns);
    res.status(200).json({ message: 'Data Uploaded Successfully' });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: "Error occurred. Error details: " + err.message });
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

// PUT /api/meter-reading/update
// Updates a specific meter reading based on WERKS, PostingDate, and MeterId
async function update(req, res, next) {
  try {
    const { WERKS, PostingDate, MeterId, MeterReading } = req.body;

    if (!WERKS || !PostingDate || !MeterId || MeterReading === undefined) {
      return res.status(400).json({ message: 'WERKS, PostingDate, MeterId, and MeterReading are required.' });
    }

    const modifiedBy = req.user?.username || 'System';
    const modifiedOn = new Date();

    const updateQuery = `
      UPDATE MeterReadingDatas
      SET 
        MeterReading = @MeterReading,
        ModifiedBy = @ModifiedBy,
        ModifiedOn = @ModifiedOn,
        AFReading = @MeterReading
      WHERE 
        WERKS = @WERKS AND 
        PostingDate = @PostingDate AND 
        MeterId = @MeterId
    `;

    const params = [
      { name: 'MeterReading', type: sql.Float, value: parseFloat(MeterReading) },
      { name: 'ModifiedBy', type: sql.NVarChar(50), value: modifiedBy },
      { name: 'ModifiedOn', type: sql.DateTime, value: modifiedOn },
      { name: 'WERKS', type: sql.NVarChar(10), value: WERKS },
      { name: 'PostingDate', type: sql.DateTime, value: new Date(PostingDate) },
      { name: 'MeterId', type: sql.NVarChar(50), value: MeterId }
    ];

    const result = await executeQuery(updateQuery, params);
    
    // Check if any rows were actually updated by running a quick select (or simply returning success)
    res.json({ message: 'Meter reading updated successfully' });
  } catch (err) {
    next(err);
  }
}

// GET /api/meter-reading/template
async function downloadTemplate(req, res, next) {
  try {
    const wb = xlsx.utils.book_new();
    const wsData = [
      ["MeterId", "Description", "MeterNumber", "MeterReading"]
    ];
    const ws = xlsx.utils.aoa_to_sheet(wsData);
    xlsx.utils.book_append_sheet(wb, ws, "Template");
    const buffer = xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });
    
    res.setHeader('Content-Disposition', 'attachment; filename="MeterReading_Template.xlsx"');
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.send(buffer);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  list,
  createManual,
  uploadExcel,
  runCalculation,
  update,
  downloadTemplate
};
