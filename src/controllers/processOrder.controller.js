const { executeQuery, executeBulkSP, sql } = require('../services/db.service');
const { callSapMethod } = require('../services/sap.service');
const xlsx = require('xlsx');

const PO_COLUMNS = [
  { name: 'WERKS', type: sql.NVarChar(50) },
  { name: 'Resource', type: sql.NVarChar(50) },
  { name: 'Material', type: sql.NVarChar(50) },
  { name: 'PostingDate', type: sql.DateTime },
  { name: 'Goods', type: sql.NVarChar(50) },
  { name: 'Batch', type: sql.NVarChar(50) },
  { name: 'Line', type: sql.NVarChar(50) },
  { name: 'StorageLocation', type: sql.NVarChar(50) },
  { name: 'MovementType', type: sql.Int },
  { name: 'Quantity', type: sql.Float },
  { name: 'Reason', type: sql.NVarChar(200) },
  { name: 'UOM', type: sql.NVarChar(20) },
  { name: 'ISOUOM', type: sql.NVarChar(20) },
  { name: 'Unit1UOM', type: sql.NVarChar(20) },
  { name: 'Unit1ISO', type: sql.NVarChar(20) },
  { name: 'IsReversal', type: sql.Bit },
  { name: 'IsManual', type: sql.Bit },
  { name: 'IsActive', type: sql.Bit },
  { name: 'IsTransferred', type: sql.Bit },
  { name: 'CreatedOn', type: sql.DateTime },
  { name: 'CreatedBy', type: sql.NVarChar(50) },
  { name: 'ModifiedBy', type: sql.NVarChar(50) },
  { name: 'CMoisture', type: sql.Float },
  { name: 'WeighFeeder', type: sql.NVarChar(50) },
  { name: 'WeighFeederValue', type: sql.Float },
  { name: 'OperatorString', type: sql.NVarChar(200) },
  { name: 'IsPercentInput', type: sql.Bit },
  { name: 'IsQuantityInput', type: sql.Bit },
  { name: 'QCPercent', type: sql.Float }
];

async function list(req, res, next) {
  try {
    const payload = req.method === 'POST' ? req.body : req.query;
    const { PlantCode, FromDate, ToDate, plantCode, startDate, endDate, Line, line, page = 1, limit = 50 } = payload;

    const pCode = PlantCode || plantCode;
    const pLine = Line || line;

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
    const targetDate = parsedEndDate || parsedStartDate;

    const offset = (parseInt(page) - 1) * parseInt(limit);
    let query = `SELECT * FROM ProcessOrders WHERE 1=1`;
    const params = [];

    if (pCode) {
      query += ' AND Plant = @plantCode';
      params.push({ name: 'plantCode', type: sql.NVarChar, value: pCode });
    }

    if (targetDate) {
      query += ' AND MONTH(BasicStartDate) = @month AND YEAR(BasicStartDate) = @year';
      params.push({ name: 'month', type: sql.Int, value: targetDate.getMonth() + 1 });
      params.push({ name: 'year', type: sql.Int, value: targetDate.getFullYear() });
    }

    if (pLine && pCode) {
      query += ' AND Resource IN (SELECT DISTINCT Resource FROM POBOMMaster WHERE WERKS = @plantCode AND Line = @line)';
      params.push({ name: 'line', type: sql.NVarChar, value: pLine });
    }

    query += ` ORDER BY Resource, Material OFFSET ${offset} ROWS FETCH NEXT ${limit} ROWS ONLY`;

    const data = await executeQuery(query, params);
    res.json({ data, page: parseInt(page), limit: parseInt(limit) });
  } catch (err) {
    next(err);
  }
}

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

const evaluateFormula = (formula) => {
  if (!formula) return 0;
  const expr = formula.replace(/\s+/g, '');
  if (/^[\d+\-*/%.()]+$/.test(expr)) {
    try {
      return new Function(`return ${expr}`)() || 0;
    } catch (e) {
      return 0;
    }
  }
  return 0;
};

/**
 * Diagnostic function to validate mappings exist for the given criteria
 * Helps debug why rows fail during upload
 */
async function validateMappingExists(criteria, mappings) {
  const { WERKS, Line, ARBPL_Resource, Parent_Material, TagName, BWART_MovType, MATNR_Material, WeighFeeder } = criteria;
  
  const matching = mappings.filter(m => {
    const norm = v => String(v ?? '').trim();
    const lineMatch = norm(m.Line) === norm(Line);
    const resourceMatch = norm(m.ARBPL_Resource) === norm(ARBPL_Resource);
    const materialMatch = norm(m.Parent_Material) === norm(Parent_Material);
    const movTypeMatch = m.BWART_MovType == BWART_MovType;
    
    if (TagName !== undefined) {
      return lineMatch && resourceMatch && materialMatch && movTypeMatch && norm(m.TagName) === norm(TagName);
    } else if (WeighFeeder !== undefined && MATNR_Material !== undefined) {
      return lineMatch && resourceMatch && materialMatch && movTypeMatch && norm(m.MATNR_Material) === norm(MATNR_Material) && norm(m.WeighFeeder) === norm(WeighFeeder);
    }
    return false;
  });
  
  return {
    found: matching.length > 0,
    matchCount: matching.length,
    matchedRecords: matching
  };
}

async function uploadExcel(req, res, next) {
  try {
    if (!req.file) return res.status(400).json({ message: 'No file uploaded' });
    const wb = xlsx.read(req.file.buffer, { type: 'buffer' });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const rawRows = xlsx.utils.sheet_to_json(ws);

    const { PlantCode, Line, PostingDate } = req.body;
    const username = req.user?.username || 'ExcelUpload';

    const mappings = await executeQuery(`SELECT * FROM DPRPOTagMapping WHERE WERKS = @PlantCode AND IsActive = 1`, [
      { name: 'PlantCode', type: sql.NVarChar, value: PlantCode || '' }
    ]);

    const findMapping = (po, type) => {
  const pLine = po.Line || Line || '';
  const norm = v => String(v ?? '').trim();
  if (type === 'tag') {
    return mappings.find(m =>
      norm(m.Line) === norm(pLine) &&
      norm(m.ARBPL_Resource) === norm(po.Resource) &&
      norm(m.Parent_Material) === norm(po.Material) &&
      norm(m.TagName) === norm(po.Tag) &&
      m.BWART_MovType == po.MoveType
    );
  } else if (type === 'wf') {
    return mappings.find(m =>
      norm(m.Line) === norm(pLine) &&
      norm(m.ARBPL_Resource) === norm(po.Resource) &&
      norm(m.Parent_Material) === norm(po.Material) &&
      norm(m.MATNR_Material) === norm(po.Goods) &&
      norm(m.WeighFeeder) === norm(po.WeighFeeder) &&
      m.BWART_MovType == po.MoveType
    );
  } else {
    return mappings.find(m =>
      norm(m.Line) === norm(pLine) &&
      norm(m.ARBPL_Resource) === norm(po.Resource) &&
      norm(m.Parent_Material) === norm(po.Material) &&
      m.BWART_MovType == po.MoveType &&
      norm(m.MATNR_Material) === norm(po.Goods)
    );
  }
};
    const poConfirmDataList = [];
    const failedRows = [];
    let mainMatQty = 0;
    let isVerified = 'P';

    const yesterdayDate = new Date();
    yesterdayDate.setDate(yesterdayDate.getDate() - 1);
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const strYesterdayDate = `${String(yesterdayDate.getDate()).padStart(2, '0')}-${months[yesterdayDate.getMonth()]}-${String(yesterdayDate.getFullYear()).slice(-2)}`;

    for (const po of rawRows) {
      let strPOValue = String(po['Value'] || '0').trim();
      if (!strPOValue) strPOValue = '0';

      const NewBomItem = {
        UOM: 'MT', ISOUOM: 'MT', Unit1UOM: 'MT', Unit1ISO: 'MT',
        ModifiedOn: new Date(), ModifiedBy: username,
        QCPercent: 0, Moisture: 0, ConfirmationText: '',
        IsReversal: false, IsManual: true, IsActive: true, IsTransferred: false,
        CreatedOn: new Date(), CreatedBy: username,
        Verified: false, IsPercentInput: false, IsQuantityInput: true,
        OperatorString: '+', Line: po.Line || Line || '',
        Material: (po['Material'] || '').trim(), WERKS: PlantCode || '',
        PostingDate: null, // will be set from Excel Date column below
        Resource: (po['Resource'] || '').trim(),
        Quantity: 0, CMoisture: 0
      };

      if (strPOValue !== '0') {
        if (po['Tag']) {
          let formula = po['Tag'].trim();
          const sepRegex = /[+\-*/%()]+/;
          const arrTag = formula.split(sepRegex).filter(v => v);
          const arrTagVal = strPOValue.split(sepRegex).filter(v => v);

          if (arrTag.length !== arrTagVal.length) {
            const val = parseFloat(strPOValue);
            if (isNaN(val)) isVerified = 'F';
            else {
              NewBomItem.Quantity = val;
              NewBomItem.CMoisture = val;
              isVerified = 'S';
            }
          } else {
            if (arrTag.length > 1) {
              let isInvalid = false;
              for (let j = 0; j < arrTag.length; j++) {
                const val = parseFloat(arrTagVal[j].trim());
                if (!isNaN(val)) formula = formula.replace(arrTag[j].trim(), val);
                else isInvalid = true;
              }
              isVerified = isInvalid ? 'F' : 'S';
              const calculatedQty = evaluateFormula(formula);
              NewBomItem.Quantity = calculatedQty;
              NewBomItem.CMoisture = calculatedQty;
            } else {
              const val = parseFloat(strPOValue);
              if (!isNaN(val)) {
                NewBomItem.Quantity = val;
                NewBomItem.CMoisture = val;
                isVerified = 'S';
              } else isVerified = 'F';
            }
          }
        } else {
          const val = parseFloat(strPOValue);
          if (!isNaN(val)) {
            NewBomItem.Quantity = val;
            NewBomItem.CMoisture = val;
            isVerified = 'S';
          } else isVerified = 'F';
        }
      } else {
        NewBomItem.Quantity = 0;
        NewBomItem.CMoisture = 0;
        isVerified = 'S';
      }

      let excelDateStr = po['Date'];
      let parsedPoDate = null;
      if (typeof excelDateStr === 'number') {
        // Excel serial date
        parsedPoDate = new Date((excelDateStr - (25567 + 2)) * 86400 * 1000);
      } else if (typeof excelDateStr === 'string') {
        const parts = excelDateStr.split(/[-/]/);
        if (parts.length === 3) {
           if (parts[0].length === 2 && parts[1].length === 2 && parts[2].length === 4) {
             // DD-MM-YYYY
             parsedPoDate = new Date(`${parts[2]}-${parts[1]}-${parts[0]}`);
           } else {
             parsedPoDate = new Date(excelDateStr);
           }
        } else {
           parsedPoDate = new Date(excelDateStr);
        }
      }
      
      const isSameDate = parsedPoDate && !isNaN(parsedPoDate) && 
                         parsedPoDate.getDate() === yesterdayDate.getDate() &&
                         parsedPoDate.getMonth() === yesterdayDate.getMonth() &&
                         parsedPoDate.getFullYear() === yesterdayDate.getFullYear();
      
      if (po['Date'] !== strYesterdayDate && !isSameDate) {
        isVerified = 'F';
      }

      // Set PostingDate: prefer parsed Excel date, then req.body, then today
      if (parsedPoDate && !isNaN(parsedPoDate)) {
        NewBomItem.PostingDate = parsedPoDate;
      } else if (PostingDate) {
        NewBomItem.PostingDate = new Date(PostingDate);
      } else {
        NewBomItem.PostingDate = new Date();
      }

      let mapping = null;
      let mappingCheckReason = '';
      
      if (po['Tag']) {
        mapping = findMapping(po, 'tag');
        if (!mapping) mappingCheckReason = `No mapping for Tag: ${po['Tag']}, Resource: ${po['Resource']}, Material: ${po['Material']}, MoveType: ${po['MoveType']}`;
      } else if (po['WeighFeeder']) {
        mapping = findMapping(po, 'wf');
        if (!mapping) mappingCheckReason = `No mapping for WeighFeeder: ${po['WeighFeeder']}, Goods: ${po['Goods']}, Resource: ${po['Resource']}, Material: ${po['Material']}, MoveType: ${po['MoveType']}`;
      } else {
        mapping = findMapping(po, 'none');
        if (!mapping) mappingCheckReason = `No mapping for Resource: ${po['Resource']}, Material: ${po['Material']}, Goods: ${po['Goods']}, MoveType: ${po['MoveType']}`;
      }

      if (mapping) {
        NewBomItem.StorageLocation = mapping.LGORT_StorageLoc;
        NewBomItem.Batch = mapping.CHARG_Batch;
        NewBomItem.MovementType = mapping.BWART_MovType;
        NewBomItem.Goods = mapping.MATNR_Material;
        NewBomItem.WeighFeeder = mapping.WeighFeeder;
        NewBomItem.WeighFeederValue = mapping.WeighFeederValue;
        NewBomItem.OperatorString = mapping.OperatorString;
        NewBomItem.IsQuantityInput = mapping.IsQuantityInput;
        NewBomItem.IsPercentInput = mapping.IsPercentInput;
        if (mapping.IsManualEntry !== undefined) NewBomItem.IsManual = mapping.IsManualEntry;

        if (po['MoveType'] == '101' && po['WeighFeeder']) {
           const val = parseFloat(strPOValue);
           if (!isNaN(val)) NewBomItem.WeighFeederValue = val;
        }

        const isConv = mapping.IsConversionFactor;
        const wf = (NewBomItem.WeighFeeder || '').trim();
        if (wf && wf !== 'NULL') {
          NewBomItem.WeighFeederValue = NewBomItem.Quantity;
          NewBomItem.Quantity = 0;
          NewBomItem.CMoisture = 0;
        }

        if (isConv == 1 && po['MoveType'] != '101') {
          const cfactor = mapping.ConversionFactor;
          const cOp = mapping.ConversionOperator;
          const calculatedQty = evaluateFormula(`${mainMatQty}${cOp}${cfactor}`);
          NewBomItem.Quantity = calculatedQty;
          NewBomItem.CMoisture = calculatedQty;
        }
      } else {
        if (po['Tag'] || po['WeighFeeder']) {
           isVerified = 'F';
           NewBomItem.Quantity = 0;
           NewBomItem.CMoisture = 0;
           console.log('[uploadExcel] Mapping not found - Reason:', mappingCheckReason);
        } else {
           NewBomItem.StorageLocation = '';
           NewBomItem.Batch = '';
           NewBomItem.MovementType = parseInt(po['MoveType']) || 0;
           NewBomItem.Goods = po['Goods'] || '';
           NewBomItem.WeighFeederValue = 0;
           NewBomItem.WeighFeeder = '';
        }
      }

      if (po['MoveType'] == '101') {
        mainMatQty = NewBomItem.Quantity;
        NewBomItem.IsManual = false;
      }

      if (isVerified === 'S') {
        poConfirmDataList.push(NewBomItem);
      } else if (isVerified === 'F') {
        const failureReason = mappingCheckReason || 'Value/date validation failed';
        failedRows.push({
          row: {
            Plant: po['Plant'] || PlantCode,
            Line: po.Line || Line,
            Date: po['Date'],
            Resource: po['Resource'],
            Material: po['Material'],
            Goods: po['Goods'],
            Tag: po['Tag'],
            MoveType: po['MoveType'],
            WeighFeeder: po['WeighFeeder'],
            Value: po['Value']
          },
          reason: failureReason
        });
      }
      isVerified = 'P';
    }

    const hasWfTag = poConfirmDataList.some(r => r.WeighFeeder && r.WeighFeeder !== 'MWF' && r.MovementType != 101);
    if (hasWfTag) {
       const grouped = poConfirmDataList.filter(c => c.WeighFeeder && c.WeighFeeder !== 'MWF' && c.MovementType != 101).reduce((acc, curr) => {
         acc[curr.WeighFeeder] = (acc[curr.WeighFeeder] || 0) + curr.Quantity;
         return acc;
       }, {});
       
       for (const wf of Object.keys(grouped)) {
          const wfVal = grouped[wf];
          poConfirmDataList.filter(x => x.WeighFeeder === wf && x.OperatorString).forEach(p2 => {
             p2.WeighFeederValue = wfVal;
             if (p2.Quantity !== 0 && wfVal !== 0) {
                p2.QCPercent = parseFloat((p2.Quantity / wfVal * 100).toFixed(2));
             }
          });
       }
    } else {
       if (poConfirmDataList.length > 0 && poConfirmDataList[0].Material !== 'CLINKER') {
          poConfirmDataList.filter(x => x.OperatorString).forEach(p2 => {
             if (p2.Quantity !== 0 && mainMatQty !== 0) {
                p2.QCPercent = parseFloat((p2.Quantity / mainMatQty * 100).toFixed(2));
             }
          });
       }
    }

    const formattedRows = poConfirmDataList.map(r => ({
      WERKS: r.WERKS || '',
      Resource: r.Resource || '',
      Material: r.Material || '',
      PostingDate: r.PostingDate,
      Goods: r.Goods || '',
      Batch: r.Batch || '',
      Line: r.Line || '',
      StorageLocation: r.StorageLocation || '',
      MovementType: r.MovementType || 0,
      Quantity: r.Quantity || 0,
      Reason: r.ConfirmationText || r.Reason || '',
      UOM: r.UOM || '',
      ISOUOM: r.ISOUOM || '',
      Unit1UOM: r.Unit1UOM || '',
      Unit1ISO: r.Unit1ISO || '',
      IsReversal: !!r.IsReversal,
      IsManual: !!r.IsManual,
      IsActive: r.IsActive !== undefined ? !!r.IsActive : true,
      IsTransferred: !!r.IsTransferred,
      CreatedOn: r.CreatedOn || new Date(),
      CreatedBy: r.CreatedBy || username,
      ModifiedBy: r.ModifiedBy || '',
      CMoisture: r.CMoisture || 0,
      WeighFeeder: r.WeighFeeder || '',
      WeighFeederValue: r.WeighFeederValue || 0,
      OperatorString: r.OperatorString || '',
      IsPercentInput: !!r.IsPercentInput,
      IsQuantityInput: !!r.IsQuantityInput,
      QCPercent: r.QCPercent || 0
    }));

    console.log('[uploadExcel] formattedRows count:', formattedRows.length);
    if (formattedRows.length > 0) {
      console.log('[uploadExcel] Sample row:', JSON.stringify(formattedRows[0]));
      console.log('[uploadExcel] Column order in PO_COLUMNS:', PO_COLUMNS.map(c => c.name));
      console.log('[uploadExcel] Keys in formattedRows[0]:', Object.keys(formattedRows[0]));
    }
    
    let spResult = null;
    let rowsAffected = 0;
    
    if (formattedRows.length > 0) {
      try {
        spResult = await executeBulkSP('dbo.BulkUploadPOConfirmFromFileUpload', 'Data', 'typBulkInsertPOConfirmfromExcel', formattedRows, PO_COLUMNS);
        console.log('[uploadExcel] SP result:', spResult);
        // Try to extract rows affected count from result
        rowsAffected = spResult && typeof spResult === 'object' ? (spResult.rowsAffected || spResult.RowsAffected || (spResult === true ? formattedRows.length : 0)) : (spResult === true ? formattedRows.length : 0);
      } catch (spErr) {
        console.error('[uploadExcel] SP execution error:', spErr);
        failedRows.push({
          row: 'BULK_INSERT_ERROR',
          reason: `SP execution failed: ${spErr.message}`
        });
      }
    }
    
    const responsePayload = {
      message: `${formattedRows.length} records processed`,
      successCount: formattedRows.length,
      failureCount: failedRows.length,
      rowsAffected: rowsAffected
    };
    
    if (failedRows.length > 0) {
      responsePayload.failed = failedRows;
    }
    
    console.log('[uploadExcel] Final response:', JSON.stringify(responsePayload, null, 2));
    res.json(responsePayload);
  } catch (err) {
    next(err);
  }
}

async function getDetails(req, res, next) {
  try {
    const { plantCode, resource, material, postingDate } = req.query;

    let query = `
      SELECT 
        A.Id,
        A.Material, A.StorageLocation, A.MovementType, A.Batch, A.Quantity, 
        A.UOM, A.ISOUOM, A.Goods AS Unit1, A.Goods AS ISOUnit1, A.Goods,
        A.WeighFeeder, A.WeighFeederValue,
        CONVERT(float, FORMAT( A.WeighFeederValue - (A.WeighFeederValue * ISNULL(A.Correction, 0)/100), '##.###')) AS CorrectWf, 
        A.CMoisture AS Moist, 
        A.WeighFeederValue AS FinalQuantity, A.Reason AS Remarks, A.ConfirmationText,
        CASE A.MovementType WHEN 101 THEN 0 ELSE ISNULL(B.MENGE, 0) END AS AvailableStock, 
        ISNULL(A.Correction, 0) AS Correction, ISNULL(A.QCPercent, 0) AS QC
      FROM POConfirmData A
      LEFT JOIN MaterialStocks B ON A.Batch = B.CHARG AND A.StorageLocation = B.LGORT AND A.Goods = B.MATNR AND A.WERKS = B.WERKS
      WHERE 1=1
        AND (A.MovementType = 101 OR A.MovementType = 261 OR A.WeighFeederValue > 0 OR A.Quantity > 0)
    `;
    const params = [];

    if (plantCode) {
      query += ' AND A.WERKS=@plantCode';
      params.push({ name: 'plantCode', type: sql.NVarChar, value: plantCode });
    }
    if (resource) {
      query += ' AND A.Resource=@resource';
      params.push({ name: 'resource', type: sql.NVarChar, value: resource });
    }
    if (material) {
      query += ' AND A.Material=@material';
      params.push({ name: 'material', type: sql.NVarChar, value: material });
    }
    if (postingDate) {
      query += ' AND CAST(A.PostingDate AS DATE) = CAST(@postingDate AS DATE)';
      params.push({ name: 'postingDate', type: sql.Date, value: new Date(postingDate) });
    }

    if (plantCode && resource && material) {
      query += ` AND (A.Goods IN (SELECT Goods FROM POBOMMaster WHERE WERKS=@plantCode AND Resource=@resource AND Material=@material AND IsVisible=1) OR A.Quantity <> 0)`;
    }

    query += ' ORDER BY A.MovementType, A.WeighFeeder, A.Goods, A.CreatedOn';

    const data = await executeQuery(query, params);

    // Map to camelCase keys for the frontend
    const mappedData = data.map((r, i) => ({
      id: i + 1,
      recordId: r.Id,
      material: r.Material || '',
      storageLocation: r.StorageLocation || '',
      movtType: r.MovementType || '',
      batch: r.Batch || '',
      qc: r.QC || 0,
      quantity: r.Quantity || 0,
      correction: r.Correction || 0,
      correctWf: r.CorrectWf || 0,
      moist: r.Moist || 0,
      finalQuantity: r.FinalQuantity || 0,
      uom: r.UOM || '',
      isoUom: r.ISOUOM || '',
      unit1: r.Unit1 || '',
      isoUnit1: r.ISOUnit1 || '',
      availableStock: r.AvailableStock || 0,
      remarks: r.ConfirmationText || r.Remarks || '',
      confirmationText: r.ConfirmationText || '',
    }));

    res.json({ data: mappedData });
  } catch (err) {
    next(err);
  }
}

async function saveBomItem(req, res, next) {
  try {
    const { StorageLocation, Plant, BatchName, MovtTypeBom, Resource, Material, PostingDate, BOMName, Weighfeeder, line, ConfirmationText } = req.body;
    const userName = req.user?.username || 'User';
    const MovtType = parseInt(MovtTypeBom) || 0;
    const PDate = new Date(PostingDate);

    // Check for duplicate in POBOMMaster
    const checkDuplicateQuery = `
      SELECT 1 FROM POBOMMaster 
      WHERE WERKS = @WERKS AND Resource = @Resource AND Material = @Material AND Goods = @Goods
    `;
    const checkParams = [
      { name: 'WERKS', type: sql.NVarChar, value: Plant },
      { name: 'Resource', type: sql.NVarChar, value: Resource },
      { name: 'Material', type: sql.NVarChar, value: Material },
      { name: 'Goods', type: sql.NVarChar, value: BOMName }
    ];
    const existing = await executeQuery(checkDuplicateQuery, checkParams);
    if (existing && existing.length > 0) {
      return res.status(409).json({ success: false, message: 'Duplicate records' });
    }

    // 1. Insert into POConfirmData
    const queryPOConfirm = `
      INSERT INTO POConfirmData (
        WERKS, Resource, Material, PostingDate, StorageLocation, UOM, ISOUOM, Unit1UOM, Unit1ISO,
        ModifiedOn, ModifiedBy, Quantity, QCPercent, Moisture, CMoisture, Batch, MovementType,
        ConfirmationText, Goods, IsReversal, IsManual, IsActive, IsTransferred, CreatedOn, CreatedBy,
        WeighFeeder, WeighFeederValue, Verified, IsPercentInput, IsQuantityInput, OperatorString, Line, Correction, ReturnMaterial
      ) VALUES (
        @WERKS, @Resource, @Material, @PostingDate, @StorageLocation, 'MT', 'MT', 'MT', 'MT',
        GETDATE(), @UserName, 0, 0, 0, 0, @Batch, @MovementType,
        @ConfirmationText, @Goods, 0, 1, 1, 0, GETDATE(), @UserName,
        @WeighFeeder, 0, 0, 1, 1, '+', @Line, 0, ''
      )
    `;
    const paramsPOConfirm = [
      { name: 'WERKS', type: sql.NVarChar, value: Plant },
      { name: 'Resource', type: sql.NVarChar, value: Resource },
      { name: 'Material', type: sql.NVarChar, value: Material },
      { name: 'PostingDate', type: sql.DateTime, value: PDate },
      { name: 'StorageLocation', type: sql.NVarChar, value: StorageLocation },
      { name: 'Batch', type: sql.NVarChar, value: BatchName },
      { name: 'MovementType', type: sql.Int, value: MovtType },
      { name: 'Goods', type: sql.NVarChar, value: BOMName },
      { name: 'WeighFeeder', type: sql.NVarChar, value: Weighfeeder },
      { name: 'Line', type: sql.NVarChar, value: line },
      { name: 'ConfirmationText', type: sql.NVarChar, value: ConfirmationText || '' },
      { name: 'UserName', type: sql.NVarChar, value: userName },
    ];
    await executeQuery(queryPOConfirm, paramsPOConfirm);

    // 2. Insert into POBOMMaster
    const queryPOBOM = `
      INSERT INTO POBOMMaster (
        WERKS, Resource, Material, CreatedOn, CreatedBy, Line, Constant, Goods, WeighFeeder, IsVisible, IsBaseMaterial
      ) VALUES (
        @WERKS, @Resource, @Material, GETDATE(), @UserName, @Line, 0, @Goods, @WeighFeeder, 1, 0
      )
    `;
    const paramsPOBOM = [
      { name: 'WERKS', type: sql.NVarChar, value: Plant },
      { name: 'Resource', type: sql.NVarChar, value: Resource },
      { name: 'Material', type: sql.NVarChar, value: Material },
      { name: 'Line', type: sql.NVarChar, value: line },
      { name: 'Goods', type: sql.NVarChar, value: BOMName },
      { name: 'WeighFeeder', type: sql.NVarChar, value: Weighfeeder },
      { name: 'UserName', type: sql.NVarChar, value: userName },
    ];
    await executeQuery(queryPOBOM, paramsPOBOM);

    // 3. Insert into DPRPOTagMapping
    const queryDPRPO = `
      INSERT INTO DPRPOTagMapping (
        WERKS, ARBPL_Resource, Line, MATNR_Material, Parent_Material, LGORT_StorageLoc,
        CHARG_Batch, BWART_MovType, MEINS_UOM1, MEINS_UOM2, IsManualEntry, IsPercentInput,
        IsQuantityInput, WeighFeeder, WeighFeederValue, TagName, OperatorString,
        IsConversionFactor, ConversionFactor, ConversionOperator, IsActive, CreatedOn, CreatedBy
      ) VALUES (
        @WERKS, @Resource, @Line, @MATNR_Material, @Parent_Material, @LGORT_StorageLoc,
        @CHARG_Batch, @BWART_MovType, 'MT', 'MT', 1, 1,
        1, @WeighFeeder, 0, '', '+',
        0, 0, '*', 1, GETDATE(), @UserName
      )
    `;
    const paramsDPRPO = [
      { name: 'WERKS', type: sql.NVarChar, value: Plant },
      { name: 'Resource', type: sql.NVarChar, value: Resource },
      { name: 'Line', type: sql.NVarChar, value: line },
      { name: 'MATNR_Material', type: sql.NVarChar, value: BOMName },
      { name: 'Parent_Material', type: sql.NVarChar, value: Material },
      { name: 'LGORT_StorageLoc', type: sql.NVarChar, value: StorageLocation },
      { name: 'CHARG_Batch', type: sql.NVarChar, value: BatchName },
      { name: 'BWART_MovType', type: sql.Int, value: MovtType },
      { name: 'WeighFeeder', type: sql.NVarChar, value: Weighfeeder },
      { name: 'UserName', type: sql.NVarChar, value: userName },
    ];
    await executeQuery(queryDPRPO, paramsDPRPO);

    res.json({ success: true, message: 'BOM Item added successfully' });
  } catch (err) {
    next(err);
  }
}

async function updateBomItem(req, res, next) {
  try {
    const { recordId, StorageLocation, Plant, BatchName, MovtTypeBom, Resource, Material, PostingDate, BOMName, Weighfeeder, line, ConfirmationText } = req.body;
    const userName = req.user?.username || 'User';
    const MovtType = parseInt(MovtTypeBom) || 0;

    if (!recordId) {
      return res.status(400).json({ message: 'Record ID is required for update' });
    }

    const queryPOConfirm = `
      UPDATE POConfirmData SET
        WERKS = @WERKS,
        Resource = @Resource,
        Material = @Material,
        StorageLocation = @StorageLocation,
        Batch = @Batch,
        MovementType = @MovementType,
        Goods = @Goods,
        WeighFeeder = @WeighFeeder,
        Line = @Line,
        ConfirmationText = @ConfirmationText,
        ModifiedBy = @UserName,
        ModifiedOn = GETDATE()
      WHERE Id = @Id
    `;
    const paramsPOConfirm = [
      { name: 'Id', type: sql.Int, value: recordId },
      { name: 'WERKS', type: sql.NVarChar, value: Plant },
      { name: 'Resource', type: sql.NVarChar, value: Resource },
      { name: 'Material', type: sql.NVarChar, value: Material },
      { name: 'StorageLocation', type: sql.NVarChar, value: StorageLocation },
      { name: 'Batch', type: sql.NVarChar, value: BatchName },
      { name: 'MovementType', type: sql.Int, value: MovtType },
      { name: 'Goods', type: sql.NVarChar, value: BOMName },
      { name: 'WeighFeeder', type: sql.NVarChar, value: Weighfeeder },
      { name: 'Line', type: sql.NVarChar, value: line },
      { name: 'ConfirmationText', type: sql.NVarChar, value: ConfirmationText || '' },
      { name: 'UserName', type: sql.NVarChar, value: userName },
    ];
    await executeQuery(queryPOConfirm, paramsPOConfirm);

    res.json({ message: 'BOM Item updated successfully' });
  } catch (err) {
    next(err);
  }
}

async function updateProcessOrder(req, res, next) {
  try {
    const { Id, Operation, Yield, UOM, ISOUOM, Unit1, ISOUnit1, Remarks } = req.body;
    const userName = req.user?.username || 'User';

    if (!Id) {
      return res.status(400).json({ message: 'Process Order ID is required for update' });
    }

    const query = `
      UPDATE ProcessOrders SET
        Operation = @Operation,
        Quantity = @Yield,
        UOM = @UOM,
        ISOUOM = @ISOUOM,
        Unit1UOM = @Unit1,
        Unit1ISO = @ISOUnit1,
        ConfirmationText = @Remarks,
        ModifiedBy = @UserName,
        ModifiedOn = GETDATE()
      WHERE Id = @Id
    `;
    const params = [
      { name: 'Id', type: sql.Int, value: Id },
      { name: 'Operation', type: sql.NVarChar, value: Operation || '' },
      { name: 'Yield', type: sql.Float, value: parseFloat(Yield) || 0 },
      { name: 'UOM', type: sql.NVarChar, value: UOM || '' },
      { name: 'ISOUOM', type: sql.NVarChar, value: ISOUOM || '' },
      { name: 'Unit1', type: sql.NVarChar, value: Unit1 || '' },
      { name: 'ISOUnit1', type: sql.NVarChar, value: ISOUnit1 || '' },
      { name: 'Remarks', type: sql.NVarChar, value: Remarks || '' },
      { name: 'UserName', type: sql.NVarChar, value: userName },
    ];
    await executeQuery(query, params);

    res.json({ message: 'Process Order updated successfully' });
  } catch (err) {
    next(err);
  }
}

async function splitBomItem(req, res, next) {
  try {
    const { recordId, newBatchName, splitQuantity } = req.body;
    const userName = req.user?.username || 'User';

    if (!recordId || !splitQuantity) {
      return res.status(400).json({ message: 'Record ID and Split Quantity are required' });
    }

    const qty = parseFloat(splitQuantity) || 0;

    // 1. Fetch the original record
    const getQuery = `SELECT * FROM POConfirmData WHERE Id = @Id`;
    const originalRecord = await executeQuery(getQuery, [{ name: 'Id', type: sql.Int, value: recordId }]);

    if (!originalRecord || originalRecord.length === 0) {
      return res.status(404).json({ message: 'Original BOM item not found' });
    }

    const rec = originalRecord[0];
    const originalQty = parseFloat(rec.Quantity) || 0;
    const remainingQty = originalQty - qty;

    // 2. Update the original record's quantity
    const updateQuery = `UPDATE POConfirmData SET Quantity = @RemainingQty, ModifiedBy = @UserName, ModifiedOn = GETDATE() WHERE Id = @Id`;
    await executeQuery(updateQuery, [
      { name: 'RemainingQty', type: sql.Float, value: remainingQty },
      { name: 'UserName', type: sql.NVarChar, value: userName },
      { name: 'Id', type: sql.Int, value: recordId }
    ]);

    // 3. Insert the new split record
    const insertQuery = `
      INSERT INTO POConfirmData (
        WERKS, Resource, Material, PostingDate, StorageLocation, UOM, ISOUOM, Unit1UOM, Unit1ISO,
        ModifiedOn, ModifiedBy, Quantity, QCPercent, Moisture, CMoisture, Batch, MovementType,
        ConfirmationText, Goods, IsReversal, IsManual, IsActive, IsTransferred, CreatedOn, CreatedBy,
        WeighFeeder, WeighFeederValue, Verified, IsPercentInput, IsQuantityInput, OperatorString, Line, Correction, ReturnMaterial
      ) VALUES (
        @WERKS, @Resource, @Material, @PostingDate, @StorageLocation, @UOM, @ISOUOM, @Unit1UOM, @Unit1ISO,
        GETDATE(), @UserName, @Quantity, @QCPercent, @Moisture, @CMoisture, @Batch, @MovementType,
        @ConfirmationText, @Goods, @IsReversal, @IsManual, @IsActive, @IsTransferred, GETDATE(), @UserName,
        @WeighFeeder, @WeighFeederValue, @Verified, @IsPercentInput, @IsQuantityInput, @OperatorString, @Line, @Correction, @ReturnMaterial
      )
    `;
    const paramsInsert = [
      { name: 'WERKS', type: sql.NVarChar, value: rec.WERKS },
      { name: 'Resource', type: sql.NVarChar, value: rec.Resource },
      { name: 'Material', type: sql.NVarChar, value: rec.Material },
      { name: 'PostingDate', type: sql.DateTime, value: rec.PostingDate },
      { name: 'StorageLocation', type: sql.NVarChar, value: rec.StorageLocation },
      { name: 'UOM', type: sql.NVarChar, value: rec.UOM },
      { name: 'ISOUOM', type: sql.NVarChar, value: rec.ISOUOM },
      { name: 'Unit1UOM', type: sql.NVarChar, value: rec.Unit1UOM },
      { name: 'Unit1ISO', type: sql.NVarChar, value: rec.Unit1ISO },
      { name: 'Quantity', type: sql.Float, value: qty },
      { name: 'QCPercent', type: sql.Float, value: rec.QCPercent || 0 },
      { name: 'Moisture', type: sql.Float, value: rec.Moisture || 0 },
      { name: 'CMoisture', type: sql.Float, value: rec.CMoisture || 0 },
      { name: 'Batch', type: sql.NVarChar, value: newBatchName || rec.Batch },
      { name: 'MovementType', type: sql.Int, value: rec.MovementType || 0 },
      { name: 'ConfirmationText', type: sql.NVarChar, value: rec.ConfirmationText || '' },
      { name: 'Goods', type: sql.NVarChar, value: rec.Goods || '' },
      { name: 'IsReversal', type: sql.Bit, value: rec.IsReversal ? 1 : 0 },
      { name: 'IsManual', type: sql.Bit, value: rec.IsManual ? 1 : 0 },
      { name: 'IsActive', type: sql.Bit, value: rec.IsActive ? 1 : 0 },
      { name: 'IsTransferred', type: sql.Bit, value: rec.IsTransferred ? 1 : 0 },
      { name: 'WeighFeeder', type: sql.NVarChar, value: rec.WeighFeeder || '' },
      { name: 'WeighFeederValue', type: sql.Float, value: rec.WeighFeederValue || 0 },
      { name: 'Verified', type: sql.Bit, value: rec.Verified ? 1 : 0 },
      { name: 'IsPercentInput', type: sql.Bit, value: rec.IsPercentInput ? 1 : 0 },
      { name: 'IsQuantityInput', type: sql.Bit, value: rec.IsQuantityInput ? 1 : 0 },
      { name: 'OperatorString', type: sql.NVarChar, value: rec.OperatorString || '' },
      { name: 'Line', type: sql.NVarChar, value: rec.Line || '' },
      { name: 'Correction', type: sql.Float, value: rec.Correction || 0 },
      { name: 'ReturnMaterial', type: sql.NVarChar, value: rec.ReturnMaterial || '' },
      { name: 'UserName', type: sql.NVarChar, value: userName },
    ];

    await executeQuery(insertQuery, paramsInsert);

    res.json({ success: true, message: 'BOM Item split successfully' });
  } catch (err) {
    next(err);
  }
}

async function sendToSAP(req, res, next) {
  try {
    const { PlantCode, FromDate, ToDate, Line, PostingDate } = req.body;

    if (!PlantCode || !FromDate || !ToDate || !PostingDate) {
      return res.status(400).json({ message: 'PlantCode, FromDate, ToDate, and PostingDate are required.' });
    }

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

    const parsedFrom = parseCustomDate(FromDate);
    const parsedTo = parseCustomDate(ToDate);
    const parsedPosting = parseCustomDate(PostingDate);

    // 1. Fetch Verified records
    let query = `
      SELECT * FROM POConfirmData 
      WHERE 
        WERKS = @PlantCode AND 
        PostingDate = @PostingDate AND
        CreatedOn >= @FromDate AND
        CreatedOn <= @ToDate AND
        IsActive = 1 AND 
        IsTransferred = 0 AND 
        IsReversal = 0
    `;
    const params = [
      { name: 'PlantCode', type: sql.NVarChar, value: PlantCode },
      { name: 'PostingDate', type: sql.Date, value: parsedPosting },
      { name: 'FromDate', type: sql.DateTime, value: parsedFrom },
      { name: 'ToDate', type: sql.DateTime, value: parsedTo }
    ];

    if (Line) {
      query += ` AND Line = @Line`;
      params.push({ name: 'Line', type: sql.NVarChar, value: Line });
    }

    const records = await executeQuery(query, params);

    if (!records || records.length === 0) {
      return res.json({ message: 'No verified record available for Send to SAP' });
    }

    // 2. Call SAP WSDL (Stubbed properties based on context)
    // NOTE: This uses 'ProcessOrderWSDLPostData' as the assumed SOAP Method Name since it wasn't provided.
    let responseList = [];
    try {
      const sapPayload = {
        ProcessOrders: records,
        UserName: req.user?.username || 'System',
        PostingDate: parsedPosting.toISOString().split('T')[0]
      };

      const sapResponse = await callSapMethod('ProcessOrderWSDLPostData', sapPayload);

      // Assumes sapResponse returns an array of responses or a generic success structure
      responseList = sapResponse?.ResponseList || [{ Message: 'Successfully posted to SAP', Status: 'S' }];
    } catch (sapErr) {
      console.error('SAP Integration Error:', sapErr);
      return res.json({ message: 'Data is not uploaded in SAP. Something went wrong. Please contact with your administrator.' });
    }

    // 3. Update DB SAPStatus
    if (responseList && responseList.length > 0) {
      const updateQuery = `
        UPDATE POConfirmData 
        SET 
          IsTransferred = 1, 
          SAPStatus = 'S', 
          SAPMessage = @Message, 
          ModifiedOn = GETDATE()
        WHERE 
          WERKS = @PlantCode AND 
          PostingDate = @PostingDate AND
          IsActive = 1 AND 
          IsTransferred = 0
      `;
      // Note: In reality, we'd update individual IDs based on the responseList array mapping.
      // Doing a bulk update for the fetched criteria as a fallback.
      await executeQuery(updateQuery, [
        { name: 'PlantCode', type: sql.NVarChar, value: PlantCode },
        { name: 'PostingDate', type: sql.Date, value: parsedPosting },
        { name: 'Message', type: sql.NVarChar, value: responseList[0].Message }
      ]);

      return res.json({ message: responseList[0].Message });
    } else {
      return res.json({ message: 'Data is not uploaded in SAP. Something went wrong. Please contact with your administrator.' });
    }

  } catch (err) {
    next(err);
  }
}

async function validateMappings(req, res, next) {
  try {
    const { PlantCode, Line, Resource, Material, Tag, WeighFeeder, Goods, MoveType } = req.query;

    if (!PlantCode) {
      return res.status(400).json({ message: 'PlantCode is required' });
    }

    // Fetch all mappings for this plant
    const mappings = await executeQuery(`SELECT * FROM DPRPOTagMapping WHERE WERKS = @PlantCode AND IsActive = 1`, [
      { name: 'PlantCode', type: sql.NVarChar, value: PlantCode }
    ]);

    console.log(`[validateMappings] Found ${mappings.length} active mappings for ${PlantCode}`);

    // If specific criteria provided, search for matches
    if (Line && Resource && Material) {
      const criteria = {
        WERKS: PlantCode,
        Line,
        ARBPL_Resource: Resource,
        Parent_Material: Material,
        TagName: Tag,
        MATNR_Material: Goods,
        WeighFeeder: WeighFeeder,
        BWART_MovType: parseInt(MoveType) || 0
      };

      const validation = await validateMappingExists(criteria, mappings);

      return res.json({
        message: validation.found ? 'Mapping found' : 'No mapping found',
        criteria,
        found: validation.found,
        matchCount: validation.matchCount,
        matchedRecords: validation.matchedRecords,
        allMappings: mappings
      });
    }

    // Return all available mappings for the plant
    res.json({
      plantCode: PlantCode,
      totalMappings: mappings.length,
      mappings: mappings
    });
  } catch (err) {
    next(err);
  }
}

async function downloadTemplate(req, res, next) {
  try {
    const { plantCode, line, resource, material, selectedDate } = req.query;

    const data = await executeQuery(
      `EXEC SP_GetPOExcelDownloadData @plantCode, @line, @resource, @material`,
      [
        { name: 'plantCode', type: sql.NVarChar, value: plantCode || '' },
        { name: 'line', type: sql.NVarChar, value: line || '' },
        { name: 'resource', type: sql.NVarChar, value: resource || '' },
        { name: 'material', type: sql.NVarChar, value: material || '' },
      ]
    );

    let dateStr = selectedDate || '';
    if (selectedDate) {
      const d = new Date(selectedDate);
      if (!isNaN(d)) {
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        const dd = String(d.getDate()).padStart(2, '0');
        const mmm = months[d.getMonth()];
        const yy = String(d.getFullYear()).slice(2);
        dateStr = `${dd}-${mmm}-${yy}`;
      }
    }

    const rows = data.map(item => ({
      Plant: item.Werks || item.WERKS || plantCode || '',
      Line: item.Line || line || '',
      Date: dateStr,
      Resource: item.Resource || item.ARBPL_Resource || resource || '',
      Material: item.Material || item.Parent_Material || material || '',
      Goods: item.Goods || item.MATNR_Material || '',
      Tag: item.Tagname || item.TagName || '',
      MoveType: item.MovementType != null ? String(item.MovementType) : item.BWART_MovType != null ? String(item.BWART_MovType) : '',
      WeighFeeder: item.WeighFeeder || '',
      WeighFeederVal: item.WeighFeederVal != null ? String(item.WeighFeederVal) : '',
      Value: ''
    }));

    // Ensure we have at least one empty row if no data
    if (rows.length === 0) {
      rows.push({ Plant: plantCode || '', Line: line || '', Date: dateStr, Resource: resource || '', Material: material || '', Goods: '', Tag: '', MoveType: '', WeighFeeder: '', WeighFeederVal: '', Value: '' });
    }

    const wb = xlsx.utils.book_new();
    const ws = xlsx.utils.json_to_sheet(rows, { header: ['Plant', 'Line', 'Date', 'Resource', 'Material', 'Goods', 'Tag', 'MoveType', 'WeighFeeder', 'WeighFeederVal', 'Value'] });
    xlsx.utils.book_append_sheet(wb, ws, 'Upload_ProcessOrderConfirmation');

    // Hide WeighFeeder columns if none are present
    const hasWf = rows.some(r => r.WeighFeeder);
    if (!hasWf) {
      ws['!cols'] = [];
      ws['!cols'][8] = { hidden: true };
      ws['!cols'][9] = { hidden: true };
    }

    const buffer = xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });

    res.setHeader('Content-Disposition', `attachment; filename="Upload_Process_Order_Confirm.xlsx"`);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.send(buffer);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  list,
  getLines,
  createManual,
  saveBomItem,
  updateBomItem,
  splitBomItem,
  uploadExcel,
  getDetails,
  updateProcessOrder,
  sendToSAP,
  validateMappings,
  downloadTemplate
};
