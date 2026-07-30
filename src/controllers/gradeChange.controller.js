const { executeBulkSP, executeQuery, sql } = require('../services/db.service');
const { writeLog, logError } = require('../services/logger.service');
const xlsx = require('xlsx');

function toIST(utcDate) {
  const d = new Date(utcDate);
  d.setMinutes(d.getMinutes() + 330);
  return d;
}

function calcDuration(start, end) {
  const diffMs = end - start;
  if (diffMs <= 0) return '00:00:00';
  const totalSec = Math.floor(diffMs / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h >= 24) return '24:00:00';
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function normalizeTime(t) {
  if (!t) return '00:00:00';
  const parts = t.split(':');
  if (parts.length === 2) return `${t}:00`;
  return t;
}

function formatSeconds(totalSec) {
  if (!totalSec || isNaN(totalSec)) return '00:00:00';
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

// GET /api/grade-change/list
async function list(req, res, next) {
  try {
    const { plantCode, startDate, endDate, line, limit = 200 } = req.query;
    const params = [];
    // time type column — exclude open events (StopTime = 23:59:59)
    let where = `WHERE IsActive = 1 AND CONVERT(varchar(8), StopTime, 108) != '23:59:59'`;
    if (plantCode) {
      where += ' AND PlantCode = @plantCode';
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
      `SELECT TOP ${parseInt(limit)} * FROM GradeChangeData ${where}
       ORDER BY ModifiedOn ASC, ResourceCode, StartTime ASC`,
      params
    );
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

// GET /api/grade-change/lines?plantCode=X
async function getLines(req, res, next) {
  try {
     const { plantCode } = req.query;
    const params = [];
    let query = `SELECT UnitCode AS Line FROM Unit WHERE IsActive = 1 AND UnitCode IS NOT NULL AND UnitCode != ''`;
    
    if (plantCode) {
      query += ` AND PlantCode = @plantCode`;
      params.push({ name: 'plantCode', type: sql.NVarChar, value: plantCode });
    }
    
    query += ` ORDER BY UnitCode`;
    
    const data = await executeQuery(query, params);
    res.json(data.map(r => r.Line));
  } catch (err) {
    next(err);
  }
}

// GET /api/grade-change/reasons
async function getReasons(req, res, next) {
  try {
    const data = await executeQuery(
      `SELECT GRUND, GRDTX FROM GradeChangeReasons WHERE IsActive = 1 ORDER BY GRUND`
    );
    res.json(data);
  } catch (err) {
    next(err);
  }
}

// GET /api/grade-change/resource-duration
async function getResourceDuration(req, res, next) {
  try {
    const { plantCode, startDate, endDate, line } = req.query;
    const params = [];
    let where = `WHERE IsActive = 1 AND CONVERT(varchar(8), StopTime, 108) != '23:59:59'`;
    if (plantCode) {
      where += ' AND PlantCode = @plantCode';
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
      `SELECT ResourceCode AS Resource,
              SUM(
                CAST(LEFT(ISNULL(Duration,'00:00:00'), 2) AS INT) * 3600 +
                CAST(SUBSTRING(ISNULL(Duration,'00:00:00'), 4, 2) AS INT) * 60 +
                CAST(RIGHT(ISNULL(Duration,'00:00:00'), 2) AS INT)
              ) AS TotalSeconds
       FROM GradeChangeData ${where}
       GROUP BY ResourceCode
       ORDER BY ResourceCode`,
      params
    );
    res.json(data.map((r) => ({ Resource: r.Resource, TotalDuration: formatSeconds(r.TotalSeconds) })));
  } catch (err) {
    next(err);
  }
}

// GET /api/grade-change/open-events
async function getOpenEvents(req, res, next) {
  try {
    const { plantCode, startDate, endDate, line } = req.query;
    const params = [];
    // Open events: StopTime = 23:59:59 (C# app) or 00:00:00 (still running / WS inserts)
    let where = `WHERE IsActive = 1 AND (CONVERT(varchar(8), StopTime, 108) = '23:59:59' OR CONVERT(varchar(8), StopTime, 108) = '00:00:00')`;
    if (plantCode) {
      where += ' AND PlantCode = @plantCode';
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
      `SELECT * FROM GradeChangeData ${where} ORDER BY ModifiedOn ASC, ResourceCode, StartTime ASC`,
      params
    );
    res.json(data);
  } catch (err) {
    next(err);
  }
}

// PUT /api/grade-change/update — update editable fields (StartTime, StopTime, Material, GRUND, Remarks)
async function updateRecord(req, res, next) {
  try {
    const { PlantCode, ResourceCode, PostingDate, OriginalStartTime, StartTime, StopTime, Material, GRUND, Remarks } = req.body;
    const dateStr = (PostingDate || '').split('T')[0];
    const st = normalizeTime(StartTime);
    const et = normalizeTime(StopTime);
    const duration = calcDuration(new Date(`${dateStr} ${st}`), new Date(`${dateStr} ${et}`));

    // StartTime/StopTime are SQL time columns — pass as NVarChar for implicit conversion
    await executeQuery(
      `UPDATE GradeChangeData SET
         StartTime  = CAST(@startTime AS time),
         StopTime   = CAST(@stopTime  AS time),
         Duration   = @duration,
         Material   = @material,
         GRUND      = @grund,
         Remarks    = @remarks,
         ModifiedOn = GETDATE(),
         ModifiedBy = @modifiedBy
       WHERE PlantCode    = @plantCode
         AND ResourceCode = @resourceCode
         AND PostingDate  = CAST(@postingDate AS date)
         AND CONVERT(varchar(8), StartTime, 108) = @origStartTime`,
      [
        { name: 'plantCode',     type: sql.NVarChar, value: PlantCode },
        { name: 'resourceCode',  type: sql.NVarChar, value: ResourceCode },
        { name: 'postingDate',   type: sql.NVarChar, value: dateStr },
        { name: 'origStartTime', type: sql.NVarChar, value: normalizeTime(OriginalStartTime) },
        { name: 'startTime',     type: sql.NVarChar, value: st },
        { name: 'stopTime',      type: sql.NVarChar, value: et },
        { name: 'duration',      type: sql.NVarChar, value: duration },
        { name: 'material',      type: sql.NVarChar, value: Material || '' },
        { name: 'grund',         type: sql.NVarChar, value: GRUND || '' },
        { name: 'remarks',       type: sql.NVarChar, value: (Remarks || '').substring(0, 30) },
        { name: 'modifiedBy',    type: sql.NVarChar, value: req.user?.username || 'Admin' },
      ]
    );
    res.json({ message: 'Record updated successfully' });
  } catch (err) {
    next(err);
  }
}

// POST /api/grade-change/merge — merge two selected records
async function merge(req, res, next) {
  try {
    const { records, material } = req.body;
    if (!records || records.length !== 2) {
      return res.status(400).json({ message: 'Exactly 2 records required for merge' });
    }
    const sorted = [...records].sort((a, b) => a.StartTime.localeCompare(b.StartTime));
    const [r1, r2] = sorted;
    if (r1.ResourceCode !== r2.ResourceCode) {
      return res.status(400).json({ message: 'Records must belong to the same resource' });
    }
    const dateStr = (r1.PostingDate || '').split('T')[0];
    const mergedDuration = calcDuration(
      new Date(`${dateStr} ${normalizeTime(r1.StartTime)}`),
      new Date(`${dateStr} ${normalizeTime(r2.StopTime)}`)
    );
    const mergedMaterial = material || r1.Material;

    // Delete second record (time columns need CONVERT for comparison)
    await executeQuery(
      `DELETE FROM GradeChangeData
       WHERE PlantCode = @pc AND ResourceCode = @rc
         AND PostingDate = CAST(@pd AS date)
         AND CONVERT(varchar(8), StartTime, 108) = @st`,
      [
        { name: 'pc', type: sql.NVarChar, value: r2.PlantCode },
        { name: 'rc', type: sql.NVarChar, value: r2.ResourceCode },
        { name: 'pd', type: sql.NVarChar, value: dateStr },
        { name: 'st', type: sql.NVarChar, value: normalizeTime(r2.StartTime) },
      ]
    );
    // Update first record's StopTime and Duration
    await executeQuery(
      `UPDATE GradeChangeData SET StopTime = CAST(@stopTime AS time), Duration = @duration,
         Material = @material, ModifiedOn = GETDATE(), ModifiedBy = @modifiedBy
       WHERE PlantCode = @pc AND ResourceCode = @rc
         AND PostingDate = CAST(@pd AS date)
         AND CONVERT(varchar(8), StartTime, 108) = @st`,
      [
        { name: 'pc',         type: sql.NVarChar, value: r1.PlantCode },
        { name: 'rc',         type: sql.NVarChar, value: r1.ResourceCode },
        { name: 'pd',         type: sql.NVarChar, value: dateStr },
        { name: 'st',         type: sql.NVarChar, value: normalizeTime(r1.StartTime) },
        { name: 'stopTime',   type: sql.NVarChar, value: normalizeTime(r2.StopTime) },
        { name: 'duration',   type: sql.NVarChar, value: mergedDuration },
        { name: 'material',   type: sql.NVarChar, value: mergedMaterial },
        { name: 'modifiedBy', type: sql.NVarChar, value: req.user?.username || 'Admin' },
      ]
    );
    res.json({ message: 'Records merged successfully' });
  } catch (err) {
    next(err);
  }
}

// POST /api/grade-change/send-to-sap — validate then mark as sent (SAP WSDL stub)
async function sendToSAP(req, res, next) {
  try {
    const { plantCode, startDate, endDate, line } = req.body;
    const params = [];
    let conditions = `IsActive = 1 AND CONVERT(varchar(8), StopTime, 108) != '23:59:59'`;
    if (plantCode) {
      conditions += ' AND PlantCode = @plantCode';
      params.push({ name: 'plantCode', type: sql.NVarChar, value: plantCode });
    }
    if (startDate) {
      conditions += ' AND PostingDate >= @startDate';
      params.push({ name: 'startDate', type: sql.Date, value: new Date(startDate) });
    }
    if (endDate) {
      conditions += ' AND PostingDate <= @endDate';
      params.push({ name: 'endDate', type: sql.Date, value: new Date(endDate) });
    }
    if (line) {
      conditions += ' AND Line = @line';
      params.push({ name: 'line', type: sql.NVarChar, value: line });
    }

    const records = await executeQuery(`SELECT * FROM GradeChangeData WHERE ${conditions}`, params);

    const errors = new Set();
    const byResource = {};
    for (const r of records) {
      if (!r.GRUND) errors.add(`Please select valid reason for ${r.ResourceCode}`);
      const parts = (r.Duration || '00:00:00').split(':').map(Number);
      byResource[r.ResourceCode] = (byResource[r.ResourceCode] || 0) +
        (parts[0] || 0) * 3600 + (parts[1] || 0) * 60 + (parts[2] || 0);
    }
    for (const [resource, secs] of Object.entries(byResource)) {
      if (secs !== 86400) errors.add(`Total duration should be 24 Hrs for ${resource}`);
    }
    if (errors.size > 0) {
      return res.status(422).json({ errors: [...errors] });
    }

    await executeQuery(
      `UPDATE GradeChangeData SET SAPStatus = 'S', ModifiedOn = GETDATE()
       WHERE ${conditions} AND (SAPStatus IS NULL OR SAPStatus != 'S')`,
      params
    );
    res.json({ message: 'Data sent to SAP successfully' });
  } catch (err) {
    next(err);
  }
}

// POST /api/grade-change/run-af-job — trigger AF job (PI Server stub)
async function runAfJob(req, res, next) {
  res.json({ message: 'AF Job triggered successfully. Data will be refreshed shortly.' });
}

// POST /api/grade-change — DCS/WS insert (mirrors GradeChangeWSController.Post)
async function createFromWS(req, res, next) {
  const { ResourceName, PlantCode, Material, Line, StartTime, EndTime } = req.body;
  writeLog('===========================================', PlantCode);
  writeLog('calling POST GradeChange', PlantCode);
  writeLog(`ResourceName: ${ResourceName} | PlantCode: ${PlantCode} | Line: ${Line} | Material: ${Material}`, PlantCode);
  writeLog(`StartTime: ${StartTime} | EndTime: ${EndTime}`, PlantCode);
  try {
    let stIST = toIST(new Date(StartTime));
    let endIST = toIST(new Date(EndTime));
    stIST.setSeconds(0);
    endIST.setSeconds(0);

    const endDateStr = endIST.toLocaleDateString('en-US');
    const isRunning = endDateStr === '12/31/9999';

    if (!isRunning) {
      const endHHMM = `${String(endIST.getHours()).padStart(2, '0')}:${String(endIST.getMinutes()).padStart(2, '0')}`;
      if (endHHMM >= '23:59') endIST.setMinutes(endIST.getMinutes() + 1);
    }

    const duration = isRunning ? '00:00:00' : calcDuration(stIST, endIST);
    const stopTime = isRunning
      ? '23:59:59.0000000'
      : `${String(endIST.getHours()).padStart(2, '0')}:${String(endIST.getMinutes()).padStart(2, '0')}:00`;

    writeLog(`Duration: ${duration} | StartTime IST: ${stIST.toTimeString()} | StopTime: ${stopTime}`, PlantCode);

    if (isRunning || endIST.getTime() !== stIST.getTime()) {
      const rows = [{
        PlantCode,
        ResourceCode: ResourceName,
        PostingDate: stIST,
        StartTime: `${String(stIST.getHours()).padStart(2, '0')}:${String(stIST.getMinutes()).padStart(2, '0')}:00`,
        StopTime: stopTime,
        SerialNumberActual: 0,
        Material,
        Duration: duration,
        Line,
        CreatedBy: 'RESTApi',
        CreatedOn: new Date(),
      }];
      const columns = [
        { name: 'PlantCode',          type: sql.NVarChar(50) },
        { name: 'ResourceCode',       type: sql.NVarChar(50) },
        { name: 'PostingDate',        type: sql.DateTime },
        { name: 'StartTime',          type: sql.NVarChar(20) },
        { name: 'StopTime',           type: sql.NVarChar(20) },
        { name: 'SerialNumberActual', type: sql.Int },
        { name: 'Material',           type: sql.NVarChar(50) },
        { name: 'Duration',           type: sql.NVarChar(20) },
        { name: 'Line',               type: sql.NVarChar(50) },
        { name: 'CreatedBy',          type: sql.NVarChar(50) },
        { name: 'CreatedOn',          type: sql.DateTime },
      ];
      await executeBulkSP('dbo.BulkUploadGradeChangeFromPlant_WS', 'Data', null, rows, columns);
    }

    res.status(200).json({ message: 'Record Inserted Successfully' });
  } catch (err) {

    console.log(err)
    logError(err, PlantCode);
    res.status(206).json({ message: 'Error processing grade change', error: err.message });
  }
}

// POST /api/grade-change/manual
async function createManual(req, res, next) {
  try {
    const { PlantCode, ResourceCode, PostingDate, StartTime, StopTime, Material, Line, GRUND, Remarks } = req.body;
    const st = normalizeTime(StartTime);
    const et = normalizeTime(StopTime);
    const duration = calcDuration(new Date(`${PostingDate} ${st}`), new Date(`${PostingDate} ${et}`));
    const rows = [{
      PlantCode, ResourceCode, PostingDate: new Date(PostingDate), StartTime: st, StopTime: et,
      SerialNumberActual: 0, Material, Duration: duration, Line,
      GRUND: GRUND || '', Remarks: (Remarks || '').substring(0, 30),
      CreatedBy: req.user?.username || 'Manual', CreatedOn: new Date(),
    }];
    const columns = [
      { name: 'PlantCode',          type: sql.NVarChar(50) },
      { name: 'ResourceCode',       type: sql.NVarChar(50) },
      { name: 'PostingDate',        type: sql.DateTime },
      { name: 'StartTime',          type: sql.NVarChar(20) },
      { name: 'StopTime',           type: sql.NVarChar(20) },
      { name: 'SerialNumberActual', type: sql.Int },
      { name: 'Material',           type: sql.NVarChar(50) },
      { name: 'Duration',           type: sql.NVarChar(20) },
      { name: 'Line',               type: sql.NVarChar(50) },
      { name: 'CreatedBy',          type: sql.NVarChar(50) },
      { name: 'CreatedOn',          type: sql.DateTime },
    ];
    await executeBulkSP('dbo.BulkUploadGradeChangeFromPlant', 'Data', null, rows, columns);
    res.status(200).json({ message: 'Grade change saved successfully' });
  } catch (err) {
    console.log(err)
    next(err);
  }
}

// POST /api/grade-change/upload — Excel upload
async function uploadExcel(req, res, next) {
  try {
    const { plantCode, line, postingDate } = req.body;
    
    const pCode = plantCode || req.query.plantCode;
    const pLine = line || req.query.line;
    const pDate = postingDate || req.query.postingDate;

    if (!req.file) return res.json({ message: 'No files selected.' });
    const wb = xlsx.read(req.file.buffer, { type: 'buffer' });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const rawRows = xlsx.utils.sheet_to_json(ws);
    
    if (rawRows.length === 0) return res.json({ message: 'File is Empty' });

    let errorExcelDataNotFoundList = [];
    let remarksLengthError = false;

    const formatTime = (val) => {
        if (val === undefined || val === null) return null;
        let str = String(val).trim();
        if (!isNaN(str) && !str.includes(':')) {
           const totalSeconds = Math.round(parseFloat(str) * 24 * 60 * 60);
           const hh = String(Math.floor(totalSeconds / 3600)).padStart(2, '0');
           const mm = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, '0');
           const ss = String(totalSeconds % 60).padStart(2, '0');
           return `${hh}:${mm}:${ss}`;
        }
        return str;
    };

    const parseDate = (dStr) => {
        if (!dStr) return new Date();
        if (dStr.includes('/')) {
            const [d, m, y] = dStr.split('/');
            return new Date(`${y}-${m}-${d}`);
        }
        return new Date(dStr);
    };
    
    const pDateObj = parseDate(pDate);

    const rows = [];
    for (const gd of rawRows) {
        // Skip completely empty rows
        if (!gd['Resource'] && !gd['ResourceCode'] && !gd['Resource Code'] && !gd['Material'] && gd['StartTime'] === undefined && gd['EndTime'] === undefined) {
            continue;
        }

        const resourceCode = gd['Resource'] || gd['ResourceCode'] || gd['Resource Code'];
        const material = gd['Material'];
        const rawStartTime = gd['StartTime'] !== undefined ? gd['StartTime'] : gd['Start Time'];
        const rawEndTime = gd['EndTime'] !== undefined ? gd['EndTime'] : gd['End Time'];
        const startTime = formatTime(rawStartTime);
        const endTime = formatTime(rawEndTime);
        const remarks = gd['Remarks'];

        if (!material || !resourceCode || !startTime || !endTime || !pLine) {
            errorExcelDataNotFoundList.push(resourceCode || 'Unknown');
        }

        if (remarks && String(remarks).length >= 30) {
            remarksLengthError = true;
        }

        let duration = '';
        if (startTime === '00:00:00' && endTime === '00:00:00') {
            duration = '24:00:00';
        } else if (startTime && endTime) {
            const getSecs = (tStr) => {
                const parts = tStr.split(':').map(Number);
                return (parts[0] * 3600) + (parts[1] * 60) + (parts[2] || 0);
            };
            const sSecs = getSecs(startTime);
            const eSecs = getSecs(endTime);

            if (eSecs === 0) {
                const diff = 86400 - sSecs;
                duration = new Date(diff * 1000).toISOString().substr(11, 8);
            } else {
                const diff = eSecs - sSecs;
                duration = new Date(diff * 1000).toISOString().substr(11, 8);
            }
        }

        rows.push({
            PlantCode: pCode,
            ResourceCode: resourceCode ? resourceCode.trim() : '',
            PostingDate: pDateObj,
            StartTime: startTime,
            StopTime: endTime,
            Material: material ? material.trim() : '',
            Duration: duration,
            Line: pLine,
            GRUND: null,
            Remarks: remarks || null,
            CreatedBy: req.user?.username || 'ExcelUpload',
            CreatedOn: new Date(),
        });
    }

    if (errorExcelDataNotFoundList.length > 0) {
        return res.json({ message: 'All fields are mandatory in Excel !\r\n' });
    }

    if (remarksLengthError) {
        return res.json({ message: 'Remarks value should be less then 30 character' });
    }

    const validResources = await executeQuery(`SELECT ResourceCode, Line, PlantCode FROM ResourceMst WHERE IsActive=1 AND PlantCode = @pCode`, [{ name: 'pCode', type: sql.NVarChar, value: pCode }]);
    const validMaterials = await executeQuery(`SELECT DISTINCT Material, WorkCenter FROM ResourceMaterial`);
    
    const existingSAPData = await executeQuery(`SELECT ResourceCode FROM GradeChangeData WHERE SAPStatus = 'S' AND PlantCode = @pCode AND Line = @pLine AND CAST(PostingDate AS DATE) = @pDate`, [
        { name: 'pCode', type: sql.NVarChar, value: pCode },
        { name: 'pLine', type: sql.NVarChar, value: pLine },
        { name: 'pDate', type: sql.Date, value: pDateObj }
    ]);

    let invalidResource = [];
    let invalidLine = [];
    let invalidMaterial = [];
    let invalidResourceMaterialMapping = [];
    let checkexistData = [];

    for (const r of rows) {
        const resMst = validResources.find(v => v.ResourceCode === r.ResourceCode && v.PlantCode === r.PlantCode);
        if (!resMst) invalidResource.push(r.ResourceCode);
        else if (resMst.Line !== r.Line) invalidLine.push(r.ResourceCode);
        
        const matMst = validMaterials.find(v => v.Material === r.Material);
        if (!matMst) invalidMaterial.push(r.ResourceCode);
        else {
            const mapping = validMaterials.find(v => v.Material === r.Material && v.WorkCenter === r.ResourceCode);
            if (!mapping) invalidResourceMaterialMapping.push(r.ResourceCode);
        }
        
        const isSent = existingSAPData.find(v => v.ResourceCode === r.ResourceCode);
        if (isSent) checkexistData.push(r.ResourceCode);
    }

    invalidResource = [...new Set(invalidResource)];
    invalidLine = [...new Set(invalidLine)];
    invalidMaterial = [...new Set(invalidMaterial)];
    invalidResourceMaterialMapping = [...new Set(invalidResourceMaterialMapping)];
    checkexistData = [...new Set(checkexistData)];

    let message = '';

    if (invalidResource.length === 0 && invalidMaterial.length === 0 && invalidResourceMaterialMapping.length === 0) {
        if (invalidLine.length === 0) {
            if (checkexistData.length === 0) {
                
                let invalidStartTime = [];
                
                for (const r of rows) {
                    if (r.StopTime <= r.StartTime && r.StopTime !== '00:00:00' && r.StartTime !== '00:00:00') {
                        invalidStartTime.push(r.ResourceCode);
                    }
                }
                
                invalidStartTime = [...new Set(invalidStartTime)];
                
                if (invalidStartTime.length === 0) {
                    
                    // Delete existing non-SAP records for this combination
                    await executeQuery(
                        `DELETE FROM GradeChangeData WHERE PlantCode = @pCode AND Line = @pLine AND CAST(PostingDate AS DATE) = @pDate AND (SAPStatus != 'S' OR SAPStatus IS NULL)`,
                        [
                            { name: 'pCode', type: sql.NVarChar, value: pCode },
                            { name: 'pLine', type: sql.NVarChar, value: pLine },
                            { name: 'pDate', type: sql.Date, value: pDateObj }
                        ]
                    );

                    const formatToSQLDate = (d) => {
                        const yyyy = d.getFullYear();
                        const mm = String(d.getMonth() + 1).padStart(2, '0');
                        const dd = String(d.getDate()).padStart(2, '0');
                        return `${yyyy}-${mm}-${dd} 00:00:00`;
                    };

                    const formattedRows = rows.map(r => ({
                        ...r,
                        PostingDate: formatToSQLDate(r.PostingDate),
                        CreatedOn: formatToSQLDate(r.CreatedOn)
                    }));

                    const columns = [
                        { name: 'PlantCode',          type: sql.NVarChar(50) },
                        { name: 'ResourceCode',       type: sql.NVarChar(50) },
                        { name: 'PostingDate',        type: sql.NVarChar(50) },
                        { name: 'StartTime',          type: sql.NVarChar(20) },
                        { name: 'StopTime',           type: sql.NVarChar(20) },
                        { name: 'Material',           type: sql.NVarChar(50) },
                        { name: 'Duration',           type: sql.NVarChar(20) },
                        { name: 'Line',               type: sql.NVarChar(50) },
                        { name: 'GRUND',              type: sql.NVarChar(50) },
                        { name: 'Remarks',            type: sql.NVarChar(30) },
                        { name: 'CreatedBy',          type: sql.NVarChar(50) },
                        { name: 'CreatedOn',          type: sql.NVarChar(50) }
                    ];
                    
                    await executeBulkSP('dbo.BulkUploadGradeChangeExcelFromPlant', 'Data', null, formattedRows, columns);
                    return res.json({ message: 'Data Uploaded Successfully' });
                }

                if (invalidStartTime.length > 0)
                    message += "End Time is greater than Start Time\r\n";
                
                return res.json({ message });

            }
            if (checkexistData.length > 0)
                message += "Some Record already send to SAP for same time!\r\n";
            return res.json({ message });
        }
        if (invalidLine.length > 0)
            message += "Resource is not available for selected Line!\r\n";
        return res.json({ message });
    }

    if (invalidMaterial.length > 0) message += "Uploaded Material is not available\r\n";
    if (invalidResource.length > 0) message += "Uploaded Resource is not available\r\n";
    if (invalidMaterial.length === 0 && invalidResource.length === 0 && invalidResourceMaterialMapping.length > 0) {
        message += "Uploaded Resource and Material mapping is not available\r\n";
    }

    return res.json({ message });

  } catch (err) {
    console.log(err)
    next(err);
  }
}

// GET /api/grade-change/template — download blank Excel template
function downloadTemplate(req, res) {
  const headers = [{ Resource: '', Material: '', StartTime: '', EndTime: '' }];
  const ws = xlsx.utils.json_to_sheet(headers);
  // Set column widths
  ws['!cols'] = [16, 16, 16, 16].map((w) => ({ wch: w }));
  const wb = xlsx.utils.book_new();
  xlsx.utils.book_append_sheet(wb, ws, 'GradeChange');
  const buf = xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });
  res.setHeader('Content-Disposition', 'attachment; filename="GradeChange_Upload_Template.xlsx"');
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.send(buf);
}

// POST /api/grade-change/shift-duration-calculate
async function calculateShiftDuration(req, res, next) {
  try {
    const { SerialNumberCsv, Line, PlantCode, postdate } = req.body;
    if (!SerialNumberCsv) return res.status(400).json({ message: 'No serial numbers provided' });

    const serialNumbers = SerialNumberCsv.split(',').map(Number);
    const pd = new Date(postdate);

    // Get grade change data for these serial numbers
    const records = await executeQuery(`
      SELECT * FROM GradeChangeData
      WHERE PlantCode = @pc AND Line = @line AND PostingDate = @pd
    `, [
      { name: 'pc', type: sql.NVarChar, value: PlantCode },
      { name: 'line', type: sql.NVarChar, value: Line },
      { name: 'pd', type: sql.Date, value: pd }
    ]);

    // Stub functions for priority and restrictions
    const getMaterialPriority = (pc, rc, material) => 1; // Stub
    const shiftChangeinMin = 30; // Stub, e.g., 30 mins

    let shiftApplicable = false;
    const resultList = [];

    const formatTime = (t) => {
        if (!t) return '00:00:00';
        if (typeof t === 'string') return normalizeTime(t);
        const date = new Date(t);
        return `${String(date.getUTCHours()).padStart(2, '0')}:${String(date.getUTCMinutes()).padStart(2, '0')}:${String(date.getUTCSeconds()).padStart(2, '0')}`;
    };

    const addMinutes = (timeStr, minutes) => {
       const [h, m, s] = timeStr.split(':').map(Number);
       const date = new Date(2000, 0, 1, h, m, s);
       date.setMinutes(date.getMinutes() + minutes);
       return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}:${String(date.getSeconds()).padStart(2, '0')}`;
    };
    
    const diffTime = (startStr, stopStr) => {
        const [sh, sm, ss] = startStr.split(':').map(Number);
        const ds = new Date(2000, 0, 1, sh, sm, ss);
        let de;
        if (stopStr === '00:00:00' || stopStr === '24:00:00') {
            de = new Date(2000, 0, 2, 0, 0, 0);
        } else {
            const [eh, em, es] = stopStr.split(':').map(Number);
            de = new Date(2000, 0, 1, eh, em, es);
        }
        return formatSeconds(Math.floor((de - ds) / 1000));
    };

    for (let i = 0; i < serialNumbers.length - 1; i++) {
        const curIdx = serialNumbers[i];
        const nextIdx = serialNumbers[i + 1];
        
        const curData = records.find(r => r.SerialNumber === curIdx || r.SerialNumberActual === curIdx);
        const nextData = records.find(r => r.SerialNumber === nextIdx || r.SerialNumberActual === nextIdx);
        
        if (!curData || !nextData) continue;
        
        const curResourceCode = curData.ResourceCode;
        const curMaterial = curData.Material;
        let curStartTime = formatTime(curData.StartTime);
        let curStopTime = formatTime(curData.StopTime);
        const curDuration = formatTime(curData.Duration);
        const curPriority = getMaterialPriority(PlantCode, curResourceCode, curMaterial);
        
        const nxtResourceCode = nextData.ResourceCode;
        const nxtMaterial = nextData.Material;
        const nxtPriority = getMaterialPriority(PlantCode, nxtResourceCode, nxtMaterial);
        
        let viewModel = {
            SerialNumber: curIdx,
            Plant: PlantCode,
            Postingdate: postdate,
            Line: Line,
            Resource: curResourceCode,
            Material: curMaterial,
            OldStartTime: curStartTime,
            OldStopTime: curStopTime,
            OldDuration: curDuration,
            Priority: curPriority.toString(),
            GRUND: curData.GRUND,
            Remarks: curData.Remarks,
            ShiftInMinutes: shiftChangeinMin.toString()
        };
        
        if (curResourceCode === nxtResourceCode && nxtPriority > curPriority) {
            if (shiftApplicable) {
                curStartTime = addMinutes(curStartTime, shiftChangeinMin);
                viewModel.StartTime = curStartTime;
                viewModel.Verified = true;
            } else {
                viewModel.StartTime = curStartTime;
            }
            
            if (curStopTime !== '00:00:00') {
                curStopTime = addMinutes(curStopTime, shiftChangeinMin);
                viewModel.StopTime = curStopTime;
                viewModel.Duration = diffTime(curStartTime, curStopTime);
                viewModel.Verified = true;
                shiftApplicable = true;
            } else {
                viewModel.StopTime = curStopTime;
                viewModel.Duration = diffTime(curStartTime, '24:00:00');
                viewModel.Verified = true;
                shiftApplicable = false;
            }
        } else if (curResourceCode === nxtResourceCode && nxtPriority <= curPriority) {
            if (shiftApplicable) {
                curStartTime = addMinutes(curStartTime, shiftChangeinMin);
                viewModel.StartTime = curStartTime;
                viewModel.StopTime = curStopTime;
                viewModel.Duration = diffTime(curStartTime, curStopTime === '00:00:00' ? '24:00:00' : curStopTime);
                viewModel.Verified = true;
            } else {
                viewModel.StartTime = curStartTime;
                viewModel.StopTime = curStopTime;
                viewModel.Duration = curDuration;
                viewModel.Verified = false;
            }
            shiftApplicable = false;
        } else {
            viewModel.StartTime = curStartTime;
            viewModel.StopTime = curStopTime;
            viewModel.Duration = curDuration;
            viewModel.Verified = false;
            shiftApplicable = false;
        }
        
        resultList.push(viewModel);
    }
    
    // Add the last record
    if (serialNumbers.length > 0) {
      const lastIdx = serialNumbers[serialNumbers.length - 1];
      const lastData = records.find(r => r.SerialNumber === lastIdx || r.SerialNumberActual === lastIdx);
      if (lastData) {
          let curStartTime1 = formatTime(lastData.StartTime);
          let curStopTime1 = formatTime(lastData.StopTime);
          const curDuration1 = formatTime(lastData.Duration);
          const curPriority1 = getMaterialPriority(PlantCode, lastData.ResourceCode, lastData.Material);
          
          let viewModel1 = {
              SerialNumber: lastIdx,
              Plant: PlantCode,
              Postingdate: postdate,
              Line: Line,
              Resource: lastData.ResourceCode,
              Material: lastData.Material,
              OldStartTime: curStartTime1,
              OldStopTime: curStopTime1,
              OldDuration: curDuration1,
              Priority: curPriority1.toString(),
              GRUND: lastData.GRUND,
              Remarks: lastData.Remarks,
              ShiftInMinutes: shiftChangeinMin.toString()
          };
          
          if (shiftApplicable) {
              curStartTime1 = addMinutes(curStartTime1, shiftChangeinMin);
              viewModel1.StartTime = curStartTime1;
              viewModel1.StopTime = curStopTime1;
              viewModel1.Duration = diffTime(curStartTime1, curStopTime1 === '00:00:00' ? '24:00:00' : curStopTime1);
              viewModel1.Verified = true;
          } else {
              viewModel1.StartTime = curStartTime1;
              viewModel1.StopTime = curStopTime1;
              viewModel1.Duration = curDuration1;
              viewModel1.Verified = false;
          }
          
          resultList.push(viewModel1);
      }
    }
    
    res.json({ data: resultList });
  } catch (err) {
    next(err);
  }
}

// POST /api/grade-change/shift-duration-save
async function saveShiftDuration(req, res, next) {
  try {
    const viewModelList = req.body.data;
    if (!viewModelList || !Array.isArray(viewModelList) || viewModelList.length === 0) {
      return res.status(400).json({ message: 'No valid data provided' });
    }

    const rows = [];
    for (const item of viewModelList) {
      let durationStr = item.Duration;
      if (item.StartTime === '00:00:00' && item.StopTime === '00:00:00') {
         durationStr = '24:00:00';
      }

      rows.push({
        SerialNumber: item.SerialNumber,
        CreatedOn: new Date(),
        CreatedBy: req.user?.username || 'Admin',
        IsManualEntry: 1, // boolean as int 
        IsActive: 1,
        Line: item.Line,
        Material: (item.Material || '').trim(),
        PlantCode: item.Plant,
        ResourceCode: item.Resource,
        GRUND: item.GRUND || '',
        Remarks: item.Remarks || '',
        PostingDate: new Date(item.Postingdate),
        StartTime: normalizeTime(item.StartTime),
        StopTime: normalizeTime(item.StopTime),
        Duration: durationStr
      });
    }

    const columns = [
      { name: 'SerialNumber', type: sql.Int },
      { name: 'CreatedOn', type: sql.DateTime },
      { name: 'CreatedBy', type: sql.NVarChar(50) },
      { name: 'IsManualEntry', type: sql.Bit },
      { name: 'IsActive', type: sql.Bit },
      { name: 'Line', type: sql.NVarChar(50) },
      { name: 'Material', type: sql.NVarChar(50) },
      { name: 'PlantCode', type: sql.NVarChar(50) },
      { name: 'ResourceCode', type: sql.NVarChar(50) },
      { name: 'GRUND', type: sql.NVarChar(50) },
      { name: 'Remarks', type: sql.NVarChar(50) },
      { name: 'PostingDate', type: sql.Date },
      { name: 'StartTime', type: sql.NVarChar(20) },
      { name: 'StopTime', type: sql.NVarChar(20) },
      { name: 'Duration', type: sql.NVarChar(20) }
    ];

    await executeBulkSP('dbo.BulkUploadGradeChangeShiftDuration', 'Data', null, rows, columns);
    res.json({ message: 'Grade Time Shift Duration updated Successfully' });
  } catch (err) {
    console.error(err);
    next(err);
  }
}

module.exports = { list, getLines, getReasons, getResourceDuration, getOpenEvents, updateRecord, merge, sendToSAP, runAfJob, createFromWS, createManual, uploadExcel, downloadTemplate, calculateShiftDuration, saveShiftDuration };
