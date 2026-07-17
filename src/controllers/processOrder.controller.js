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

async function getDetails(req, res, next) {
  try {
    const { plantCode, resource, material, postingDate } = req.query;

    let query = `
      SELECT 
        Id,
        Material, StorageLocation, MovementType, Batch, Quantity, 
        UOM, ISOUOM, Goods AS Unit1, Goods AS ISOUnit1, 
        WeighFeederValue AS CorrectWf, CMoisture AS Moist, 
        WeighFeederValue AS FinalQuantity, Reason AS Remarks, ConfirmationText,
        0 AS AvailableStock, 0 AS Correction, 0 AS QC
      FROM POConfirmData 
      WHERE IsActive=1 AND IsTransferred=0 AND IsReversal=0
    `;
    const params = [];

    if (plantCode) {
      query += ' AND WERKS=@plantCode';
      params.push({ name: 'plantCode', type: sql.NVarChar, value: plantCode });
    }
    if (resource) {
      query += ' AND Resource=@resource';
      params.push({ name: 'resource', type: sql.NVarChar, value: resource });
    }
    if (material) {
      query += ' AND Material=@material';
      params.push({ name: 'material', type: sql.NVarChar, value: material });
    }
    if (postingDate) {
      query += ' AND CAST(PostingDate AS DATE) = @postingDate';
      params.push({ name: 'postingDate', type: sql.Date, value: new Date(postingDate) });
    }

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

module.exports = {
  list,
  createManual,
  saveBomItem,
  updateBomItem,
  splitBomItem,
  uploadExcel,
  getDetails,
  updateProcessOrder
};
