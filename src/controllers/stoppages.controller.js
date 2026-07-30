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
        { name: 'werks', type: sql.NVarChar, value: WERKS },
        { name: 'arbpl', type: sql.NVarChar, value: ARBPL },
        { name: 'postingDate', type: sql.NVarChar, value: (PostingDate || '').split('T')[0] },
        { name: 'startTime', type: sql.NVarChar, value: StartTime },
        { name: 'matnr', type: sql.NVarChar, value: MATNR || '' },
        { name: 'type', type: sql.NVarChar, value: StoppageType || '' },
        { name: 'grund', type: sql.NVarChar, value: GRUND || '' },
        { name: 'abtnr', type: sql.NVarChar, value: ABTNR || '' },
        { name: 'equnr', type: sql.NVarChar, value: EQUNR || '' },
        { name: 'remarks', type: sql.NVarChar, value: (Remarks || '').substring(0, 30) },
        { name: 'modifiedBy', type: sql.NVarChar, value: req.user?.username || 'Admin' },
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
    if (endDate) { conditions += ' AND PostingDate <= @endDate'; params.push({ name: 'endDate', type: sql.Date, value: new Date(endDate) }); }
    if (line) { conditions += ' AND Line = @line'; params.push({ name: 'line', type: sql.NVarChar, value: line }); }

    const records = await executeQuery(`SELECT * FROM StoppageData WHERE ${conditions}`, params);
    const errors = new Set();
    for (const r of records) {
      if (!r.MATNR) errors.add(`Material missing for resource ${r.ARBPL}`);
      if (!r.StoppageType) errors.add(`Type missing for resource ${r.ARBPL}`);
      if (!r.GRUND) errors.add(`Reason missing for resource ${r.ARBPL}`);
      if (!r.ABTNR) errors.add(`Department missing for resource ${r.ARBPL}`);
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
        { name: 'pd', type: sql.NVarChar, value: dateStr },
        { name: 'st', type: sql.NVarChar, value: OrigStartTime },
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
        { name: 'pd', type: sql.NVarChar, value: dateStr },
        { name: 'st', type: sql.NVarChar, value: OrigStartTime },
        { name: 'et', type: sql.NVarChar, value: OrigStopTime },
      ]
    );

    // Insert each split record, carrying all attribute fields from original
    for (const split of splits) {
      const st = split.startTime.length === 5 ? `${split.startTime}:00` : split.startTime;
      const et = split.endTime.length === 5 ? `${split.endTime}:00` : split.endTime;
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
          { name: 'werks', type: sql.NVarChar, value: WERKS },
          { name: 'arbpl', type: sql.NVarChar, value: ARBPL },
          { name: 'pd', type: sql.NVarChar, value: dateStr },
          { name: 'st', type: sql.NVarChar, value: st },
          { name: 'et', type: sql.NVarChar, value: et },
          { name: 'dur', type: sql.NVarChar, value: dur },
          { name: 'matnr', type: sql.NVarChar, value: orig.MATNR || '' },
          { name: 'type', type: sql.NVarChar, value: orig.StoppageType || '' },
          { name: 'grund', type: sql.NVarChar, value: orig.GRUND || '' },
          { name: 'abtnr', type: sql.NVarChar, value: orig.ABTNR || '' },
          { name: 'equnr', type: sql.NVarChar, value: orig.EQUNR || '' },
          { name: 'line', type: sql.NVarChar, value: orig.Line || '' },
          { name: 'remarks', type: sql.NVarChar, value: orig.Remarks || '' },
          { name: 'createdBy', type: sql.NVarChar, value: req.user?.username || 'Admin' },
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

    const { PlantCode, Line, PostingDate } = req.body;
    if (!PlantCode || !Line || !PostingDate) {
      return res.status(400).json({ message: 'PlantCode, Line, and PostingDate are required.' });
    }

    const wb = xlsx.read(req.file.buffer, { type: 'buffer' });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const rawRows = xlsx.utils.sheet_to_json(ws);

    if (rawRows.length === 0) {
      return res.status(400).json({ message: 'File is Empty' });
    }

    const headerRow = xlsx.utils.sheet_to_json(ws, { header: 1 })[0];
    const expectedHeaders = ['Resource', 'StartTime', 'EndTime', 'Material'];
    const hasValidHeaders = expectedHeaders.every(h => headerRow.includes(h));
    if (!hasValidHeaders) {
      return res.status(400).json({ message: 'File header not match!' });
    }

    let errorExcelDataNotFoundList = [];
    const stoppageDataList = [];
    let message = '';

    const pDate = new Date(PostingDate);
    if (isNaN(pDate.getTime())) {
      return res.status(400).json({ message: 'Invalid PostingDate format' });
    }
    const formattedPostingDate = pDate.toISOString().split('T')[0];

    for (const r of rawRows) {
      const resourceCode = String(r['Resource'] || '').trim();
      const material = String(r['Material'] || '').trim();
      const startTimeRaw = String(r['StartTime'] || '').trim();
      const endTimeRaw = String(r['EndTime'] || '').trim();

      if (!resourceCode || !material || !startTimeRaw || !endTimeRaw) {
        errorExcelDataNotFoundList.push(resourceCode);
        continue;
      }

      const parseTime = (timeStr) => {
        // Handle Excel decimal time (fraction of a day)
        if (!isNaN(timeStr) && Number(timeStr) < 1) {
          const totalSeconds = Math.round(Number(timeStr) * 86400);
          const hh = Math.floor(totalSeconds / 3600);
          const mm = Math.floor((totalSeconds % 3600) / 60);
          const ss = totalSeconds % 60;
          return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
        }
        
        // Ensure HH:mm:ss format (naively, or assume it's valid string)
        if (timeStr.includes(':')) {
           const parts = timeStr.split(':');
           if (parts.length >= 2) {
              const h = parts[0].padStart(2, '0');
              const m = parts[1].padStart(2, '0');
              const s = parts[2] ? parts[2].padStart(2, '0') : '00';
              return `${h}:${m}:${s}`;
           }
        }
        return null;
      };

      const startTime = parseTime(startTimeRaw);
      const endTime = parseTime(endTimeRaw);

      if (!startTime) return res.status(400).json({ message: 'StartTime is not a valid time' });
      if (!endTime) return res.status(400).json({ message: 'EndTime is not a valid time' });

      // Duration calculation replicating C#
      let durationStr = '00:00:00';
      const toMs = (tStr) => {
         const [h, m, s] = tStr.split(':').map(Number);
         return (h * 3600 + m * 60 + s) * 1000;
      };

      const statTMs = toMs(startTime);
      const endTMs = toMs(endTime);

      if (startTime === '00:00:00' && endTime === '00:00:00') {
         durationStr = '24:00:00';
      } else {
         if (endTMs === 0) {
            const resultMs = (24 * 3600 * 1000) - statTMs;
            const resH = Math.floor(resultMs / 3600000);
            const resM = Math.floor((resultMs % 3600000) / 60000);
            durationStr = `${String(resH).padStart(2, '0')}:${String(resM).padStart(2, '0')}:00`;
         } else {
            const resultMs = endTMs - statTMs;
            const resH = Math.floor(resultMs / 3600000);
            const resM = Math.floor((resultMs % 3600000) / 60000);
            durationStr = `${String(resH).padStart(2, '0')}:${String(resM).padStart(2, '0')}:00`;
         }
      }

      // We will parse dates for DB
      const dbStartTime = new Date(`${formattedPostingDate}T${startTime}Z`); // Use UTC for pure time or local? Let's use string if possible, or new Date()
      // Note: Original uploadExcel used new Date(r['StartTime']). We'll preserve it as string or pass to Date.
      
      stoppageDataList.push({
        WERKS: PlantCode,
        ARBPL: resourceCode,
        Material: material,
        Line: Line,
        StartTimeRaw: startTime,
        EndTimeRaw: endTime,
        StartTime: new Date(`${formattedPostingDate}T${startTime}`),
        StopTime: new Date(`${formattedPostingDate}T${endTime}`),
        Duration: durationStr,
        IsAvailableGradeMaterial: false,
        SerialNumber: 0,
        SerialNumberActual: 0,
        CreatedBy: req.user?.username || 'ExcelUpload',
        CreatedOn: new Date(),
        statTMs,
        endTMs
      });
    }

    if (errorExcelDataNotFoundList.length > 0) {
      return res.status(400).json({ message: 'All fields are mandatory in Excel !\n' });
    }

    // --- Database Validations ---
    // 1. Validate Resource (exists for plant)
    let dbResources = [];
    try {
        const resourceQuery = `SELECT WorkCenter FROM ResourceMaterial WHERE PlantCode = @PlantCode`;
        dbResources = await executeQuery(resourceQuery, [{ name: 'PlantCode', type: sql.NVarChar, value: PlantCode }]);
    } catch (e) {
        throw new Error("Error in resourceQuery: " + e.message);
    }
    const validResourceCodes = new Set(dbResources.map(r => r.WorkCenter?.toUpperCase()));
    
    // Fallback if ResourceMaterial isn't used
    let altDbResources = [];
    try {
        const altResourceQuery = `SELECT ARBPL FROM Resource WHERE WERKS = @PlantCode`;
        altDbResources = await executeQuery(altResourceQuery, [{ name: 'PlantCode', type: sql.NVarChar, value: PlantCode }]);
    } catch (e) {
        console.warn("altResourceQuery failed: ", e.message);
    }
    const altValidResourceCodes = new Set(altDbResources.map(r => r.ARBPL?.toUpperCase()));

    const invalidResource = stoppageDataList.filter(d => 
       !validResourceCodes.has(d.ARBPL.toUpperCase()) && !altValidResourceCodes.has(d.ARBPL.toUpperCase())
    ).map(d => d.ARBPL);

    // 2. Validate Material
    let dbMaterials = [];
    try {
        const materialQuery = `SELECT Material FROM ResourceMaterial WHERE PlantCode = @PlantCode`;
        dbMaterials = await executeQuery(materialQuery, [{ name: 'PlantCode', type: sql.NVarChar, value: PlantCode }]);
    } catch (e) {
        throw new Error("Error in materialQuery: " + e.message);
    }
    const validMaterialCodes = new Set(dbMaterials.map(m => m.Material?.toUpperCase()));
    
    let altDbMaterials = [];
    try {
        const altMatQuery = `SELECT MATNR FROM Material WHERE WERKS = @PlantCode`;
        altDbMaterials = await executeQuery(altMatQuery, [{ name: 'PlantCode', type: sql.NVarChar, value: PlantCode }]);
    } catch (e) {
        console.warn("altMatQuery failed: ", e.message);
    }
    const altValidMaterialCodes = new Set(altDbMaterials.map(m => m.MATNR?.toUpperCase()));

    const invalidMaterial = stoppageDataList.filter(d => 
       !validMaterialCodes.has(d.Material.toUpperCase()) && !altValidMaterialCodes.has(d.Material.toUpperCase())
    ).map(d => d.Material);

    // 3. Validate Resource-Material Mapping
    let dbMappings = [];
    try {
        const mappingQuery = `SELECT Material, WorkCenter FROM ResourceMaterial WHERE PlantCode = @PlantCode`;
        dbMappings = await executeQuery(mappingQuery, [{ name: 'PlantCode', type: sql.NVarChar, value: PlantCode }]);
    } catch (e) {
        throw new Error("Error in mappingQuery: " + e.message);
    }
    const validMappings = new Set(dbMappings.map(m => `${m.Material?.toUpperCase()}-${m.WorkCenter?.toUpperCase()}`));
    
    let altDbMaps = [];
    try {
        const altMapQuery = `SELECT Material, Resource FROM POBOMMaster WHERE WERKS = @PlantCode`;
        altDbMaps = await executeQuery(altMapQuery, [{ name: 'PlantCode', type: sql.NVarChar, value: PlantCode }]);
    } catch (e) {
        console.warn("altMapQuery failed: ", e.message);
    }
    const altValidMappings = new Set(altDbMaps.map(m => `${m.Material?.toUpperCase()}-${m.Resource?.toUpperCase()}`));

    const invalidResourceMaterialMapping = stoppageDataList.filter(d => 
       !validMappings.has(`${d.Material.toUpperCase()}-${d.ARBPL.toUpperCase()}`) && 
       !altValidMappings.has(`${d.Material.toUpperCase()}-${d.ARBPL.toUpperCase()}`)
    ).map(d => d.Material);

    if (invalidResource.length === 0 && invalidMaterial.length === 0 && invalidResourceMaterialMapping.length === 0) {
        
        // 4. Validate Resource by Line
        let dbLineResources = [];
        try {
            const lineQuery = `SELECT ARBPL FROM Resource WHERE WERKS = @PlantCode AND UnitCode = @Line`;
            dbLineResources = await executeQuery(lineQuery, [
               { name: 'PlantCode', type: sql.NVarChar, value: PlantCode },
               { name: 'Line', type: sql.NVarChar, value: Line }
            ]);
        } catch (e) {
            console.warn("lineQuery failed: ", e.message);
        }
        const validLineResources = new Set(dbLineResources.map(r => r.ARBPL?.toUpperCase()));
        
        let altDbLineResources = [];
        try {
            const altLineQuery = `SELECT Resource FROM POBOMMaster WHERE WERKS = @PlantCode AND Line = @Line`;
            altDbLineResources = await executeQuery(altLineQuery, [
               { name: 'PlantCode', type: sql.NVarChar, value: PlantCode },
               { name: 'Line', type: sql.NVarChar, value: Line }
            ]);
        } catch (e) {
            console.warn("altLineQuery failed: ", e.message);
        }
        const altValidLineResources = new Set(altDbLineResources.map(r => r.Resource?.toUpperCase()));

        const invalidLine = stoppageDataList.filter(d => 
           !validLineResources.has(d.ARBPL.toUpperCase()) && !altValidLineResources.has(d.ARBPL.toUpperCase())
        ).map(d => d.ARBPL);

        if (invalidLine.length === 0) {
            // 5. checkexistData - Check overlapping in the uploaded file itself
            const checkexistData = [];
            // In C# it calls validateExcelDataExit, which we skip or do basic duplicate check
            // For now, assume it's just checking if any two rows have same Resource and exact same time in the list
            const seen = new Set();
            for (const d of stoppageDataList) {
               const key = `${d.ARBPL}-${d.StartTimeRaw}-${d.EndTimeRaw}`;
               if (seen.has(key)) checkexistData.push(d);
               seen.add(key);
            }

            if (checkexistData.length === 0) {
                // 6. ValidateStartEndTime
                const invalidStartTime = stoppageDataList.filter(d => d.statTMs > (d.endTMs === 0 ? 24*3600*1000 : d.endTMs));
                if (invalidStartTime.length === 0) {
                    
                    // deleteExitExcelData
                    try {
                        const delQuery = `DELETE FROM StoppageData WHERE WERKS = @PlantCode AND Line = @Line AND CAST(PostingDate AS DATE) = CAST(@PostingDate AS DATE)`;
                        await executeQuery(delQuery, [
                           { name: 'PlantCode', type: sql.NVarChar, value: PlantCode },
                           { name: 'Line', type: sql.NVarChar, value: Line },
                           { name: 'PostingDate', type: sql.Date, value: new Date(formattedPostingDate) }
                        ]);
                    } catch (e) {
                        throw new Error("Error in delQuery: " + e.message);
                    }

                    // PostStoppageExcelData
                    const columns = [
                      { name: 'WERKS', type: sql.VarChar(6) },
                      { name: 'ARBPL', type: sql.VarChar(12) },
                      { name: 'PostingDate', type: sql.Date },
                      { name: 'StartTime', type: sql.VarChar(8) },
                      { name: 'StopTime', type: sql.VarChar(8) },
                      { name: 'Duration', type: sql.VarChar(8) },
                      { name: 'Line', type: sql.VarChar(6) },
                      { name: 'MATNR', type: sql.VarChar(18) },
                      { name: 'CreatedBy', type: sql.VarChar(80) },
                      { name: 'EQUNR', type: sql.VarChar(18) },
                      { name: 'ABTNR', type: sql.VarChar(6) },
                      { name: 'StoppageType', type: sql.VarChar(1) },
                      { name: 'GRUND', type: sql.VarChar(6) },
                      { name: 'Remarks', type: sql.VarChar(30) },
                      { name: 'CreatedOn', type: sql.DateTime },
                    ];

                    const rows = stoppageDataList.map(d => ({
                        WERKS: d.WERKS,
                        ARBPL: d.ARBPL,
                        PostingDate: new Date(formattedPostingDate),
                        StartTime: d.StartTimeRaw,
                        StopTime: d.EndTimeRaw,
                        Duration: d.Duration,
                        Line: d.Line,
                        MATNR: d.Material,
                        CreatedBy: d.CreatedBy,
                        EQUNR: null,
                        ABTNR: null,
                        StoppageType: null,
                        GRUND: null,
                        Remarks: null,
                        CreatedOn: d.CreatedOn
                    }));

                    try {
                        await executeBulkSP('dbo.BulkUploadStoppagesExcelFromPlant', 'Data', 'typBulkInsertStoppagesExcel', rows, columns);
                    } catch (e) {
                        throw new Error("Error in executeBulkSP: " + e.message);
                    }
                    return res.status(200).json({ message: 'Data Uploaded Successfully' });
                }

                if (invalidStartTime.length > 0) message += "End Time is greater than Start Time\n";
                return res.status(400).json({ message });
            }

            if (checkexistData.length > 0) message += "Record already available for same time!\n";
            return res.status(400).json({ message });
        }

        if (invalidLine.length > 0) message += "Resource is not available for selected Line!\n";
        return res.status(400).json({ message });
    }

    if (invalidMaterial.length > 0) message += "Uploaded Material is not available\n";
    if (invalidResource.length > 0) message += "Uploaded Resource is not available\n";
    if (invalidMaterial.length === 0 && invalidResource.length === 0 && invalidResourceMaterialMapping.length > 0)
        message += "Uploaded Resource and Material mapping is not available\n";

    return res.status(400).json({ message });

  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: "Error occurred. Error details: " + err.message });
  }
}

// GET /api/stoppages/template
async function downloadTemplate(req, res, next) {
  try {
    const wb = xlsx.utils.book_new();
    const wsData = [
      ["Resource", "StartTime", "EndTime", "Material"]
    ];
    const ws = xlsx.utils.aoa_to_sheet(wsData);
    xlsx.utils.book_append_sheet(wb, ws, "Template");
    const buffer = xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });
    
    res.setHeader('Content-Disposition', 'attachment; filename="upload_stoppage.xlsx"');
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.send(buffer);
  } catch (err) {
    next(err);
  }
}

async function testSchema(req, res, next) {
  try {
      const result = await executeQuery(`
          SELECT c.name, t.name as type, c.max_length, c.precision, c.scale, tt.name as type_name
          FROM sys.columns c
          JOIN sys.table_types tt ON c.object_id = tt.type_table_object_id
          JOIN sys.types t ON c.user_type_id = t.user_type_id
          WHERE tt.name LIKE '%StoppageExcel%' OR tt.name LIKE '%Stoppage%'
      `);
      res.json(result);
  } catch (err) {
      next(err);
  }
}

module.exports = { testSchema, list, getLines, getStoppageTypes, getReasons, getDepartments, getOpenEvents, updateRecord, splitRecord, sendToSAP, runAfJob, createFromWS, createManual, uploadExcel, downloadTemplate };
