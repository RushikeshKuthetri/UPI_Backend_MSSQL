const { executeQuery, executeBulkSP, sql } = require('../services/db.service');
const { writeLog, logError } = require('../services/logger.service');
const xlsx = require('xlsx');

// ─── READ ENDPOINTS ──────────────────────────────────────────────────────────

// GET /api/stoppages/list
async function list(req, res, next) {
  try {
    const { plantCode, startDate, endDate, line, limit = 200 } = req.query;
    const params = [];
    // StopTime is varchar — exclude open events (00:00:00 = still running)
    let where = `WHERE IsActive = 1 AND StopTime != '00:00:00'`;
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
      `SELECT TOP ${parseInt(limit)} * FROM StoppageData ${where}
       ORDER BY PostingDate DESC, ARBPL, StartTime ASC`,
      params
    );
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

// GET /api/stoppages/lines?plantCode=X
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

// GET /api/stoppages/types
async function getStoppageTypes(req, res, next) {
  try {
    const data = await executeQuery(
      `SELECT StoppageType, Descr FROM StoppageType WHERE IsActive = 1 ORDER BY StoppageType`
    );
    res.json(data);
  } catch (err) {
    next(err);
  }
}

// GET /api/stoppages/reasons
async function getReasons(req, res, next) {
  try {
    const data = await executeQuery(
      `SELECT GRUND, GRDTX FROM Reasons WHERE IsActive = 1 ORDER BY GRUND`
    );
    res.json(data);
  } catch (err) {
    next(err);
  }
}

// GET /api/stoppages/departments
async function getDepartments(req, res, next) {
  try {
    const data = await executeQuery(
      `SELECT ABTNR, DESCR FROM SAPDept WHERE IsActive = 1 ORDER BY ABTNR`
    );
    res.json(data);
  } catch (err) {
    next(err);
  }
}

// GET /api/stoppages/open-events
async function getOpenEvents(req, res, next) {
  try {
    const { plantCode, startDate, endDate, line } = req.query;
    const params = [];
    // Open events: stoppages where StopTime = 00:00:00 (still running/pending)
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
      `SELECT * FROM StoppageData ${where} ORDER BY PostingDate DESC, ARBPL, StartTime`,
      params
    );
    res.json(data);
  } catch (err) {
    next(err);
  }
}

// ─── WRITE ENDPOINTS ─────────────────────────────────────────────────────────

// PUT /api/stoppages/update — update editable fields (Type, Reason, Dept, Equip, Material, Remarks)
async function updateRecord(req, res, next) {
  try {
    const { WERKS, ARBPL, PostingDate, StartTime, MATNR, StoppageType, GRUND, ABTNR, EQUNR, Remarks } = req.body;
    await executeQuery(
      `UPDATE StoppageData SET
         MATNR        = @matnr,
         StoppageType = @type,
         GRUND        = @grund,
         ABTNR        = @abtnr,
         EQUNR        = @equnr,
         Remarks      = @remarks,
         ModifiedOn   = GETDATE(),
         ModifiedBy   = @modifiedBy
       WHERE WERKS       = @werks
         AND ARBPL       = @arbpl
         AND PostingDate = CAST(@postingDate AS date)
         AND StartTime   = @startTime`,
      [
        { name: 'werks',       type: sql.NVarChar, value: WERKS },
        { name: 'arbpl',       type: sql.NVarChar, value: ARBPL },
        { name: 'postingDate', type: sql.NVarChar, value: (PostingDate || '').split('T')[0] },
        { name: 'startTime',   type: sql.NVarChar, value: StartTime },
        { name: 'matnr',       type: sql.NVarChar, value: MATNR || '' },
        { name: 'type',        type: sql.NVarChar, value: StoppageType || '' },
        { name: 'grund',       type: sql.NVarChar, value: GRUND || '' },
        { name: 'abtnr',       type: sql.NVarChar, value: ABTNR || '' },
        { name: 'equnr',       type: sql.NVarChar, value: EQUNR || '' },
        { name: 'remarks',     type: sql.NVarChar, value: (Remarks || '').substring(0, 30) },
        { name: 'modifiedBy',  type: sql.NVarChar, value: req.user?.username || 'Admin' },
      ]
    );
    res.json({ message: 'Record updated successfully' });
  } catch (err) {
    next(err);
  }
}

// POST /api/stoppages/send-to-sap — validate + mark as sent (SAP WSDL stub)
async function sendToSAP(req, res, next) {
  try {
    const { plantCode, startDate, endDate, line } = req.body;
    const params = [];
    let conditions = `IsActive = 1 AND StopTime != '00:00:00'`;
    if (plantCode) { conditions += ' AND WERKS = @plantCode'; params.push({ name: 'plantCode', type: sql.NVarChar, value: plantCode }); }
    if (startDate) { conditions += ' AND PostingDate >= @startDate'; params.push({ name: 'startDate', type: sql.Date, value: new Date(startDate) }); }
    if (endDate)   { conditions += ' AND PostingDate <= @endDate';   params.push({ name: 'endDate',   type: sql.Date, value: new Date(endDate) }); }
    if (line)      { conditions += ' AND Line = @line';              params.push({ name: 'line',       type: sql.NVarChar, value: line }); }

    const records = await executeQuery(`SELECT * FROM StoppageData WHERE ${conditions}`, params);
    const errors = new Set();
    for (const r of records) {
      if (!r.MATNR)        errors.add(`Material missing for resource ${r.ARBPL}`);
      if (!r.StoppageType) errors.add(`Type missing for resource ${r.ARBPL}`);
      if (!r.GRUND)        errors.add(`Reason missing for resource ${r.ARBPL}`);
      if (!r.ABTNR)        errors.add(`Department missing for resource ${r.ARBPL}`);
    }
    if (errors.size > 0) return res.status(422).json({ errors: [...errors] });

    await executeQuery(
      `UPDATE StoppageData SET SAPStatus='S', IsTransferred=1, ModifiedOn=GETDATE()
       WHERE ${conditions} AND (SAPStatus IS NULL OR SAPStatus != 'S')`,
      params
    );
    res.json({ message: 'Stoppages sent to SAP successfully' });
  } catch (err) {
    next(err);
  }
}

// POST /api/stoppages/run-af-job — PI AF job stub
async function runAfJob(req, res, next) {
  res.json({ message: 'AF Job triggered successfully. Data will be refreshed shortly.' });
}

function calcDurationStr(startHHMMSS, endHHMMSS) {
  const toSecs = (t) => {
    const p = (t || '00:00:00').split(':').map(Number);
    return (p[0] || 0) * 3600 + (p[1] || 0) * 60 + (p[2] || 0);
  };
  let diff = toSecs(endHHMMSS) - toSecs(startHHMMSS);
  if (diff < 0) diff += 86400;
  if (diff >= 86400) return '24:00:00';
  const h = Math.floor(diff / 3600);
  const m = Math.floor((diff % 3600) / 60);
  const s = diff % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

// POST /api/stoppages/split — split one stoppage into multiple time-sliced records
async function splitRecord(req, res, next) {
  try {
    const { WERKS, ARBPL, PostingDate, OrigStartTime, OrigStopTime, splits } = req.body;
    if (!splits || splits.length < 2) {
      return res.status(400).json({ message: 'At least 2 split records are required' });
    }
    const dateStr = (PostingDate || '').split('T')[0];

    // Fetch original to carry over all attribute fields
    const origRows = await executeQuery(
      `SELECT * FROM StoppageData WHERE WERKS=@werks AND ARBPL=@arbpl
       AND PostingDate=CAST(@pd AS date) AND StartTime=@st`,
      [
        { name: 'werks', type: sql.NVarChar, value: WERKS },
        { name: 'arbpl', type: sql.NVarChar, value: ARBPL },
        { name: 'pd',    type: sql.NVarChar, value: dateStr },
        { name: 'st',    type: sql.NVarChar, value: OrigStartTime },
      ]
    );
    if (!origRows.length) {
      return res.status(404).json({ message: 'Original record not found' });
    }
    const orig = origRows[0];

    // Delete original
    await executeQuery(
      `DELETE FROM StoppageData WHERE WERKS=@werks AND ARBPL=@arbpl
       AND PostingDate=CAST(@pd AS date) AND StartTime=@st AND StopTime=@et`,
      [
        { name: 'werks', type: sql.NVarChar, value: WERKS },
        { name: 'arbpl', type: sql.NVarChar, value: ARBPL },
        { name: 'pd',    type: sql.NVarChar, value: dateStr },
        { name: 'st',    type: sql.NVarChar, value: OrigStartTime },
        { name: 'et',    type: sql.NVarChar, value: OrigStopTime },
      ]
    );

    // Insert each split record, carrying all attribute fields from original
    for (const split of splits) {
      const st = split.startTime.length === 5 ? `${split.startTime}:00` : split.startTime;
      const et = split.endTime.length   === 5 ? `${split.endTime}:00`   : split.endTime;
      const dur = calcDurationStr(st, et);
      await executeQuery(
        `INSERT INTO StoppageData
           (WERKS, ARBPL, PostingDate, StartTime, StopTime, Duration,
            MATNR, StoppageType, GRUND, ABTNR, EQUNR, Line, Remarks,
            IsActive, IsManualEntry, IsAvailableGradeMaterial,
            SerialNumber, SerialNumberActual, IsTransferred, CreatedBy, CreatedOn)
         VALUES
           (@werks, @arbpl, CAST(@pd AS date), @st, @et, @dur,
            @matnr, @type, @grund, @abtnr, @equnr, @line, @remarks,
            1, 1, 0, 0, 0, 0, @createdBy, GETDATE())`,
        [
          { name: 'werks',     type: sql.NVarChar, value: WERKS },
          { name: 'arbpl',     type: sql.NVarChar, value: ARBPL },
          { name: 'pd',        type: sql.NVarChar, value: dateStr },
          { name: 'st',        type: sql.NVarChar, value: st },
          { name: 'et',        type: sql.NVarChar, value: et },
          { name: 'dur',       type: sql.NVarChar, value: dur },
          { name: 'matnr',     type: sql.NVarChar, value: orig.MATNR        || '' },
          { name: 'type',      type: sql.NVarChar, value: orig.StoppageType  || '' },
          { name: 'grund',     type: sql.NVarChar, value: orig.GRUND         || '' },
          { name: 'abtnr',     type: sql.NVarChar, value: orig.ABTNR         || '' },
          { name: 'equnr',     type: sql.NVarChar, value: orig.EQUNR         || '' },
          { name: 'line',      type: sql.NVarChar, value: orig.Line          || '' },
          { name: 'remarks',   type: sql.NVarChar, value: orig.Remarks       || '' },
          { name: 'createdBy', type: sql.NVarChar, value: req.user?.username  || 'Admin' },
        ]
      );
    }

    res.json({ message: `Record split into ${splits.length} entries successfully` });
  } catch (err) {
    console.log(`Error splitting stoppage record: ${err.message}`);
    next(err);
  }
}

// ─── DCS / WS ENDPOINT ───────────────────────────────────────────────────────

// POST /api/stoppages (WS endpoint — mirrors StoppagesWSController.Post)
async function createFromWS(req, res, next) {
  const { ARBPL, StartTime, EndTime, WERKS, Material, Line } = req.body;
  writeLog(`StoppageWS POST | WERKS: ${WERKS} | ARBPL: ${ARBPL}`, WERKS);
  try {
    const rows = [{
      WERKS, ARBPL, StartTime: new Date(StartTime), StopTime: new Date(EndTime),
      Duration: '00:00:00', Line, Material: Material || '',
      IsAvailableGradeMaterial: false, SerialNumber: 0, SerialNumberActual: 0,
      CreatedBy: 'RESTApi', CreatedOn: new Date(),
    }];
    const columns = [
      { name: 'WERKS', type: sql.NVarChar(10) },
      { name: 'ARBPL', type: sql.NVarChar(50) },
      { name: 'StartTime', type: sql.DateTime },
      { name: 'StopTime', type: sql.DateTime },
      { name: 'Duration', type: sql.NVarChar(20) },
      { name: 'Line', type: sql.NVarChar(50) },
      { name: 'Material', type: sql.NVarChar(50) },
      { name: 'IsAvailableGradeMaterial', type: sql.Bit },
      { name: 'SerialNumber', type: sql.Int },
      { name: 'SerialNumberActual', type: sql.Int },
      { name: 'CreatedBy', type: sql.NVarChar(50) },
      { name: 'CreatedOn', type: sql.DateTime },
    ];
    await executeBulkSP('dbo.BulkUploadStoppagesFromPlant_WS', 'Data', null, rows, columns);
    res.status(200).json({ message: 'Record Inserted Successfully' });
  } catch (err) {
    logError(err, WERKS);
    res.status(206).json({ message: 'Error processing stoppage', error: err.message });
  }
}

// POST /api/stoppages/manual
async function createManual(req, res, next) {
  try {
    const { PlantCode, ResourceCode, PostingDate, StartTime, StopTime, Material, Line, Duration } = req.body;
    const rows = [{
      WERKS: PlantCode, ARBPL: ResourceCode,
      StartTime: new Date(`${PostingDate} ${StartTime}`),
      StopTime: new Date(`${PostingDate} ${StopTime}`),
      Duration: Duration || '00:00:00', Line, Material: Material || '',
      IsAvailableGradeMaterial: false, SerialNumber: 0, SerialNumberActual: 0,
      CreatedBy: req.user?.username || 'Manual', CreatedOn: new Date(),
    }];
    const columns = [
      { name: 'WERKS', type: sql.NVarChar(10) },
      { name: 'ARBPL', type: sql.NVarChar(50) },
      { name: 'StartTime', type: sql.DateTime },
      { name: 'StopTime', type: sql.DateTime },
      { name: 'Duration', type: sql.NVarChar(20) },
      { name: 'Line', type: sql.NVarChar(50) },
      { name: 'Material', type: sql.NVarChar(50) },
      { name: 'IsAvailableGradeMaterial', type: sql.Bit },
      { name: 'SerialNumber', type: sql.Int },
      { name: 'SerialNumberActual', type: sql.Int },
      { name: 'CreatedBy', type: sql.NVarChar(50) },
      { name: 'CreatedOn', type: sql.DateTime },
    ];
    await executeBulkSP('dbo.BulkUploadStoppagesFromPlant', 'Data', null, rows, columns);
    res.status(200).json({ message: 'Stoppage saved successfully' });
  } catch (err) {
    next(err);
  }
}

// POST /api/stoppages/upload
async function uploadExcel(req, res, next) {
  try {
    if (!req.file) return res.status(400).json({ message: 'No file uploaded' });
    const wb = xlsx.read(req.file.buffer, { type: 'buffer' });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const rawRows = xlsx.utils.sheet_to_json(ws);
    const rows = rawRows.map((r) => ({
      WERKS: r['PlantCode'] || r['WERKS'],
      ARBPL: r['ResourceCode'] || r['ARBPL'],
      StartTime: new Date(r['StartTime']),
      StopTime: new Date(r['StopTime']),
      Duration: r['Duration'] || '00:00:00',
      Line: r['Line'],
      Material: r['Material'] || '',
      IsAvailableGradeMaterial: false, SerialNumber: 0, SerialNumberActual: 0,
      CreatedBy: req.user?.username || 'ExcelUpload', CreatedOn: new Date(),
    }));
    const columns = [
      { name: 'WERKS', type: sql.NVarChar(10) },
      { name: 'ARBPL', type: sql.NVarChar(50) },
      { name: 'StartTime', type: sql.DateTime },
      { name: 'StopTime', type: sql.DateTime },
      { name: 'Duration', type: sql.NVarChar(20) },
      { name: 'Line', type: sql.NVarChar(50) },
      { name: 'Material', type: sql.NVarChar(50) },
      { name: 'IsAvailableGradeMaterial', type: sql.Bit },
      { name: 'SerialNumber', type: sql.Int },
      { name: 'SerialNumberActual', type: sql.Int },
      { name: 'CreatedBy', type: sql.NVarChar(50) },
      { name: 'CreatedOn', type: sql.DateTime },
    ];
    await executeBulkSP('dbo.BulkUploadStoppagesExcelFromPlant', 'Data', null, rows, columns);
    res.json({ message: `${rows.length} records uploaded successfully` });
  } catch (err) {
    next(err);
  }
}

module.exports = { list, getLines, getStoppageTypes, getReasons, getDepartments, getOpenEvents, updateRecord, splitRecord, sendToSAP, runAfJob, createFromWS, createManual, uploadExcel };
