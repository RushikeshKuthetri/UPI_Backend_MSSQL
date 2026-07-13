/**
 * Process Order Reversal controller.
 * The original C# project (ProcessOrderReversalAreaRegistration.cs) had no implementation —
 * only the area was registered. This implements it as a proper module:
 *   - List transferred PO records eligible for reversal
 *   - Mark records as reversed (IsReversal=true, IsTransferred=false)
 *   - Bulk reverse via stored procedure (calls BulkUploadPOConfirmFromPlant with IsReversal=true)
 */
const { executeQuery, executeBulkSP, sql } = require('../services/db.service');

// GET /api/po-reversal?plantCode=&resource=&material=&postingDate=&page=&limit=
async function listReversable(req, res, next) {
  try {
    const { plantCode, resource, material, postingDate, page = 1, limit = 50 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);
    const params = [];
    let query = `SELECT Id, WERKS, Resource, Material, PostingDate, Goods, Batch, Line,
                        StorageLocation, MovementType, Quantity, UOM, ISOUOM,
                        IsReversal, IsManual, IsTransferred, SAPStatus, SAPMessage,
                        CreatedOn, CreatedBy, ModifiedOn, ModifiedBy
                 FROM POConfirmData
                 WHERE IsActive=1 AND IsTransferred=1 AND IsReversal=0`;
    if (plantCode) {
      query += ' AND WERKS=@plant'; params.push({ name: 'plant', type: sql.NVarChar, value: plantCode });
    }
    if (resource) {
      query += ' AND Resource=@res'; params.push({ name: 'res', type: sql.NVarChar, value: resource });
    }
    if (material) {
      query += ' AND Material=@mat'; params.push({ name: 'mat', type: sql.NVarChar, value: material });
    }
    if (postingDate) {
      query += ' AND PostingDate=@pd'; params.push({ name: 'pd', type: sql.Date, value: new Date(postingDate) });
    }
    query += ` ORDER BY PostingDate DESC, CreatedOn DESC
               OFFSET ${offset} ROWS FETCH NEXT ${limit} ROWS ONLY`;
    const data = await executeQuery(query, params);
    res.json({ data, page: parseInt(page), limit: parseInt(limit) });
  } catch (err) { next(err); }
}

// POST /api/po-reversal/reverse  — reverse single PO record
// async function reverseRecord(req, res, next) {
//   try {
//     const { Id, Reason } = req.body;
//     const user = req.user?.username || 'User';
//     await executeQuery(
//       `UPDATE POConfirmData
//        SET IsReversal=1, IsTransferred=0, SAPStatus=NULL, SAPMessage=NULL,
//            ModifiedBy=@user, ModifiedOn=GETDATE(),
//            ConfirmationText=COALESCE(ConfirmationText, '') + ' [REVERSED: ' + @reason + ']'
//        WHERE Id=@id`,
//       [
//         { name: 'id', type: sql.Int, value: parseInt(Id) },
//         { name: 'user', type: sql.NVarChar, value: user },
//         { name: 'reason', type: sql.NVarChar, value: Reason || 'Manual reversal' },
//       ]
//     );
    
//     res.json({ success: true, message: 'Record reversed successfully' });
//   } catch (err) { next(err); }
// }

async function reverseRecord(req, res, next) {
  try {
    const { Id, Reason } = req.body;
    const user = req.user?.username || 'User';

    const result = await executeQuery(
      `UPDATE POConfirmData
       SET IsReversal = 1,
           IsTransferred = 0,
           SAPStatus = NULL,
           SAPMessage = NULL,
           ModifiedBy = @user,
           ModifiedOn = GETDATE(),
           ConfirmationText = COALESCE(ConfirmationText, '') + ' [REVERSED: ' + @reason + ']'
       OUTPUT INSERTED.*
       WHERE Id = @id`,
      [
        { name: 'id', type: sql.Int, value: parseInt(Id) },
        { name: 'user', type: sql.NVarChar, value: user },
        { name: 'reason', type: sql.NVarChar, value: Reason || 'Manual reversal' },
      ]
    );

    if (!result || result.length === 0) {
      return res.status(404).json({
        success: false,
        message: `Record with Id ${Id} not found in POConfirmData.`
      });
    }

    console.log("Updated Row:", result);

    res.json({
      success: true,
      message: 'Record reversed successfully',
      data: result
    });
  } catch (err) {
    next(err);
  }
}

// POST /api/po-reversal/bulk-reverse  — reverse multiple records by IDs
async function bulkReverse(req, res, next) {
  try {
    const { ids, Reason } = req.body;
    if (!ids?.length) return res.status(400).json({ message: 'No IDs provided' });
    const user = req.user?.username || 'User';

    // Build bulk reversal records and re-insert with IsReversal=true
    const records = await executeQuery(
      `SELECT * FROM POConfirmData WHERE Id IN (${ids.map((_, i) => `@id${i}`).join(',')}) AND IsActive=1`,
      ids.map((id, i) => ({ name: `id${i}`, type: sql.Int, value: parseInt(id) }))
    );

    if (!records.length) return res.status(404).json({ message: 'No records found' });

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

    const reversalRows = records.map((r) => ({
      ...r,
      IsReversal: true,
      IsTransferred: false,
      SAPStatus: null,
      Reason: Reason || 'Bulk reversal',
      CreatedBy: user,
      CreatedOn: new Date(),
    }));

    await executeBulkSP('dbo.BulkUploadPOConfirmFromPlant', 'Data', null, reversalRows, PO_COLUMNS);

    // Mark originals as reversed
    for (const id of ids) {
      await executeQuery(
        `UPDATE POConfirmData SET IsReversal=1, ModifiedBy=@user, ModifiedOn=GETDATE() WHERE Id=@id`,
        [
          { name: 'id', type: sql.Int, value: parseInt(id) },
          { name: 'user', type: sql.NVarChar, value: user },
        ]
      );
    }

    res.json({ success: true, message: `${records.length} records reversed` });
  } catch (err) { next(err); }
}

module.exports = { listReversable, reverseRecord, bulkReverse };
