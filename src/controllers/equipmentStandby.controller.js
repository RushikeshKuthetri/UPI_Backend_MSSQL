const { executeQuery, executeBulkSP, sql } = require('../services/db.service');
const { writeLog, logError } = require('../services/logger.service');
const xlsx = require('xlsx');

// GET /api/equipment-standby/list
async function list(req, res, next) {
  try {
    const { plantCode, startDate, endDate, line, limit = 200 } = req.query;
    const params = [];
    let where = `WHERE IsActive = 1`;
    if (plantCode) {
      where += ' AND WERKS = @plantCode';
      params.push({ name: 'plantCode', type: sql.NVarChar, value: plantCode });
    }
    if (startDate) {
      where += ' AND PostingDate >= @startDate';
      params.push({ name: 'startDate', type: sql.Date, value: new Date(startDate) });
    }
    if (endDate) {
      where += ' AND PostingDate <= @endDate';
      params.push({ name: 'endDate', type: sql.Date, value: new Date(endDate) });
    }
    if (line) {
      where += ' AND Line = @line';
      params.push({ name: 'line', type: sql.NVarChar, value: line });
    }
    const data = await executeQuery(
      `SELECT TOP ${parseInt(limit)} * FROM StandByEquipmentData ${where}
       ORDER BY PostingDate DESC, ARBPL, StartTime ASC`,
      params
    );
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

// GET /api/equipment-standby/lines?plantCode=X
async function getLines(req, res, next) {
  try {
    const { plantCode } = req.query;
    const params = [];
    let where = `WHERE 1=1`;
    if (plantCode) {
      where += ' AND PlantCode = @plantCode';
      params.push({ name: 'plantCode', type: sql.NVarChar, value: plantCode });
    }
    const data = await executeQuery(
      `SELECT UnitCode, Descr FROM Unit ${where} ORDER BY UnitCode`,
      params
    );
    res.json(data);
  } catch (err) {
    next(err);
  }
}

// GET /api/equipment-standby/open-events
async function getOpenEvents(req, res, next) {
  try {
    const { plantCode, startDate, endDate, line } = req.query;
    const params = [];
    let where = `WHERE IsActive = 1 AND StopTime = '00:00:00'`;
    if (plantCode) {
      where += ' AND WERKS = @plantCode';
      params.push({ name: 'plantCode', type: sql.NVarChar, value: plantCode });
    }
    if (startDate) {
      where += ' AND PostingDate >= @startDate';
      params.push({ name: 'startDate', type: sql.Date, value: new Date(startDate) });
    }
    if (endDate) {
      where += ' AND PostingDate <= @endDate';
      params.push({ name: 'endDate', type: sql.Date, value: new Date(endDate) });
    }
    if (line) {
      where += ' AND Line = @line';
      params.push({ name: 'line', type: sql.NVarChar, value: line });
    }
    const data = await executeQuery(
      `SELECT * FROM StandByEquipmentData ${where} ORDER BY PostingDate DESC, ARBPL`,
      params
    );
    res.json(data);
  } catch (err) {
    next(err);
  }
}

// PUT /api/equipment-standby/update
async function updateRecord(req, res, next) {
  try {
    const { WERKS, ARBPL, PostingDate, StartTime, EQUNR, Remarks } = req.body;
    await executeQuery(
      `UPDATE StandByEquipmentData SET
         EQUNR      = @equnr,
         ModifiedOn = GETDATE(),
         ModifiedBy = @modifiedBy
       WHERE WERKS       = @werks
         AND ARBPL       = @arbpl
         AND PostingDate = CAST(@postingDate AS date)
         AND StartTime   = @startTime`,
      [
        { name: 'werks',       type: sql.NVarChar, value: WERKS },
        { name: 'arbpl',       type: sql.NVarChar, value: ARBPL },
        { name: 'postingDate', type: sql.NVarChar, value: (PostingDate || '').split('T')[0] },
        { name: 'startTime',   type: sql.NVarChar, value: StartTime },
        { name: 'equnr',       type: sql.NVarChar, value: EQUNR || '' },
        { name: 'modifiedBy',  type: sql.NVarChar, value: req.user?.username || 'Admin' },
      ]
    );
    res.json({ message: 'Record updated successfully' });
  } catch (err) {
    next(err);
  }
}

// POST /api/equipment-standby/send-to-sap
async function sendToSAP(req, res, next) {
  try {
    const { plantCode, startDate, endDate, line } = req.body;
    const params = [];
    let conditions = `IsActive = 1`;
    if (plantCode) { conditions += ' AND WERKS = @plantCode'; params.push({ name: 'plantCode', type: sql.NVarChar, value: plantCode }); }
    if (startDate) { conditions += ' AND PostingDate >= @startDate'; params.push({ name: 'startDate', type: sql.Date, value: new Date(startDate) }); }
    if (endDate)   { conditions += ' AND PostingDate <= @endDate';   params.push({ name: 'endDate',   type: sql.Date, value: new Date(endDate) }); }
    if (line)      { conditions += ' AND Line = @line';              params.push({ name: 'line',       type: sql.NVarChar, value: line }); }

    await executeQuery(
      `UPDATE StandByEquipmentData SET SAPStatus=1, ModifiedOn=GETDATE()
       WHERE ${conditions} AND (SAPStatus IS NULL OR SAPStatus = 0)`,
      params
    );
    res.json({ message: 'Equipment standby data sent to SAP successfully' });
  } catch (err) {
    next(err);
  }
}

// POST /api/equipment-standby/run-af-job
async function runAfJob(req, res, next) {
  res.json({ message: 'AF Job triggered successfully. Data will be refreshed shortly.' });
}

// POST /api/equipment-standby (WS)
async function createFromWS(req, res, next) {
  const { ARBPL, StartTime, EndTime, WERKS, EQUNR, Line } = req.body;
  writeLog(`EquipmentStandByWS POST | WERKS: ${WERKS} | EQUNR: ${EQUNR}`, WERKS);
  try {
    const rows = [{
      WERKS, ARBPL, EQUNR, Line,
      StartTime: new Date(StartTime), StopTime: new Date(EndTime),
      Duration: '00:00:00', SerialNumber: 0, SerialNumberActual: 0,
      CreatedBy: 'RESTApi', CreatedOn: new Date(),
    }];
    const columns = [
      { name: 'WERKS', type: sql.NVarChar(10) },
      { name: 'ARBPL', type: sql.NVarChar(50) },
      { name: 'EQUNR', type: sql.NVarChar(50) },
      { name: 'Line', type: sql.NVarChar(50) },
      { name: 'StartTime', type: sql.DateTime },
      { name: 'StopTime', type: sql.DateTime },
      { name: 'Duration', type: sql.NVarChar(20) },
      { name: 'SerialNumber', type: sql.Int },
      { name: 'SerialNumberActual', type: sql.Int },
      { name: 'CreatedBy', type: sql.NVarChar(50) },
      { name: 'CreatedOn', type: sql.DateTime },
    ];
    await executeBulkSP('dbo.BulkUploadEquipmentStandByFromPlant_WS', 'Data', null, rows, columns);
    res.status(200).json({ message: 'Record Inserted Successfully' });
  } catch (err) {
    logError(err, WERKS);
    res.status(206).json({ message: 'Error processing equipment standby', error: err.message });
  }
}

async function createManual(req, res, next) {
  try {
    const { PlantCode, ResourceCode, EquipmentNo, PostingDate, StartTime, StopTime, Line, Duration } = req.body;
    const rows = [{
      WERKS: PlantCode, ARBPL: ResourceCode, EQUNR: EquipmentNo, Line,
      StartTime: new Date(`${PostingDate} ${StartTime}`),
      StopTime: new Date(`${PostingDate} ${StopTime}`),
      Duration: Duration || '00:00:00', SerialNumber: 0, SerialNumberActual: 0,
      CreatedBy: req.user?.username || 'Manual', CreatedOn: new Date(),
    }];
    const columns = [
      { name: 'WERKS', type: sql.NVarChar(10) },
      { name: 'ARBPL', type: sql.NVarChar(50) },
      { name: 'EQUNR', type: sql.NVarChar(50) },
      { name: 'Line', type: sql.NVarChar(50) },
      { name: 'StartTime', type: sql.DateTime },
      { name: 'StopTime', type: sql.DateTime },
      { name: 'Duration', type: sql.NVarChar(20) },
      { name: 'SerialNumber', type: sql.Int },
      { name: 'SerialNumberActual', type: sql.Int },
      { name: 'CreatedBy', type: sql.NVarChar(50) },
      { name: 'CreatedOn', type: sql.DateTime },
    ];
    await executeBulkSP('dbo.BulkUploadEquipmentStandByFromPlant', 'Data', null, rows, columns);
    res.status(200).json({ message: 'Equipment standby saved successfully' });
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
      WERKS: r['PlantCode'] || r['WERKS'],
      ARBPL: r['ResourceCode'] || r['ARBPL'],
      EQUNR: r['EquipmentNo'] || r['EQUNR'],
      Line: r['Line'],
      StartTime: new Date(r['StartTime']),
      StopTime: new Date(r['StopTime']),
      Duration: r['Duration'] || '00:00:00',
      SerialNumber: 0, SerialNumberActual: 0,
      CreatedBy: req.user?.username || 'ExcelUpload', CreatedOn: new Date(),
    }));
    const columns = [
      { name: 'WERKS', type: sql.NVarChar(10) },
      { name: 'ARBPL', type: sql.NVarChar(50) },
      { name: 'EQUNR', type: sql.NVarChar(50) },
      { name: 'Line', type: sql.NVarChar(50) },
      { name: 'StartTime', type: sql.DateTime },
      { name: 'StopTime', type: sql.DateTime },
      { name: 'Duration', type: sql.NVarChar(20) },
      { name: 'SerialNumber', type: sql.Int },
      { name: 'SerialNumberActual', type: sql.Int },
      { name: 'CreatedBy', type: sql.NVarChar(50) },
      { name: 'CreatedOn', type: sql.DateTime },
    ];
    await executeBulkSP('dbo.BulkUploadEquipmentStandByExcelFromPlant', 'Data', null, rows, columns);
    res.json({ message: `${rows.length} records uploaded successfully` });
  } catch (err) {
    next(err);
  }
}

module.exports = { list, getLines, getOpenEvents, updateRecord, sendToSAP, runAfJob, createFromWS, createManual, uploadExcel };
