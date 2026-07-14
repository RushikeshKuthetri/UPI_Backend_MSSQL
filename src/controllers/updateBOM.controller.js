/**
 * Update BOM controller — mirrors UpdateBOMController.cs + POConfirmUtil BOM methods.
 * Manages POBOMMaster table: list, toggle visibility, add new BOM item.
 */
const { executeQuery, executeStoredProcedure, sql } = require('../services/db.service');

// GET /api/update-bom?plantCode=&resource=&material=
async function list(req, res, next) {
  try {
    const { plantCode, resource, material } = req.query;
    const params = [];
    let query = `SELECT WERKS, Resource, Material, Line, Goods, Constant,
                        CreatedOn, CreatedBy, ModifiedOn, ModifiedBy,
                        WeighFeeder, RoundingOfMaterial, isBaseMaterial, isVisible
                 FROM POBOMMaster WHERE 1=1`;
    if (plantCode) {
      query += ' AND WERKS=@plant'; params.push({ name: 'plant', type: sql.NVarChar, value: plantCode });
    }
    if (resource) {
      query += ' AND Resource=@res'; params.push({ name: 'res', type: sql.NVarChar, value: resource });
    }
    if (material) {
      query += ' AND Material=@mat AND Material<>Goods'; params.push({ name: 'mat', type: sql.NVarChar, value: material });
    }
    query += ' ORDER BY CreatedOn DESC';
    res.json(await executeQuery(query, params));
  } catch (err) { next(err); }
}

// GET /api/update-bom/check?plant=&resource=&material=&goods=
async function checkExists(req, res, next) {
  try {
    const { plant, resource, material, goods } = req.query;
    const result = await executeQuery(
      `SELECT COUNT(1) AS cnt FROM POBOMMaster
       WHERE WERKS=@plant AND Resource=@res AND Material=@mat AND Goods=@goods`,
      [
        { name: 'plant', type: sql.NVarChar, value: plant },
        { name: 'res', type: sql.NVarChar, value: resource },
        { name: 'mat', type: sql.NVarChar, value: material },
        { name: 'goods', type: sql.NVarChar, value: goods },
      ]
    );
    res.json({ exists: result[0].cnt > 0 });
  } catch (err) { next(err); }
}

// POST /api/update-bom/visibility  — mirrors UpdatePOBOMViewVisible / SP_upd_POBOMView
async function updateVisibility(req, res, next) {
  try {
    const { WERKS, Resource, Material, Goods, isVisible } = req.body;
    await executeStoredProcedure('SP_upd_POBOMView', [
      { name: 'Plantcode', type: sql.NVarChar, value: WERKS },
      { name: 'Resource', type: sql.NVarChar, value: Resource },
      { name: 'Material', type: sql.NVarChar, value: Material },
      { name: 'Goods', type: sql.NVarChar, value: Goods },
      { name: 'isVisible', type: sql.Bit, value: isVisible },
    ]);
    res.json({ success: true });
  } catch (err) { next(err); }
}

// POST /api/update-bom  — mirrors SaveBomItemfromUpdateBOM
// Inserts into POBOMMaster + DPRPOTagMapping
async function saveBOMItem(req, res, next) {
  try {
    const { WERKS, Resource, Material, Goods, Line, StorageLocation, MovementType, WeighFeeder } = req.body;
    const user = req.user?.username || 'User';
    const today = new Date();

    // Insert into POBOMMaster
    await executeQuery(
      `INSERT INTO POBOMMaster(WERKS, Resource, Material, Line, Goods, WeighFeeder, Constant, IsVisible, IsBaseMaterial, CreatedOn, CreatedBy)
       VALUES(@plant, @res, @mat, @line, @goods, @wf, 0, 1, 0, @now, @user)`,
      [
        { name: 'plant', type: sql.NVarChar, value: WERKS },
        { name: 'res', type: sql.NVarChar, value: Resource },
        { name: 'mat', type: sql.NVarChar, value: Material },
        { name: 'line', type: sql.NVarChar, value: Line },
        { name: 'goods', type: sql.NVarChar, value: Goods },
        { name: 'wf', type: sql.NVarChar, value: WeighFeeder || '' },
        { name: 'now', type: sql.DateTime, value: today },
        { name: 'user', type: sql.NVarChar, value: user },
      ]
    );

    // Insert into DPRPOTagMapping
    await executeQuery(
      `INSERT INTO DPRPOTagMapping(
         WERKS, ARBPL_Resource, Line, MATNR_Material, Parent_Material,
         LGORT_StorageLoc, BWART_MovType, MEINS_UOM1, MEINS_UOM2,
         IsManualEntry, IsPercentInput, IsQuantityInput,
         WeighFeeder, WeighFeederValue, TagName, OperatorString,
         IsConversionFactor, ConversionFactor, ConversionOperator,
         IsActive, CreatedOn, CreatedBy, CHARG_Batch)
       VALUES(@plant, @res, @line, @goods, @mat,
              @sloc, @movt, 'MT', 'MT',
              1, 1, 1,
              @wf, 0, '', '+',
              0, 0, '*',
              1, @now, @user, '')`,
      [
        { name: 'plant', type: sql.NVarChar, value: WERKS },
        { name: 'res', type: sql.NVarChar, value: Resource },
        { name: 'line', type: sql.NVarChar, value: Line },
        { name: 'goods', type: sql.NVarChar, value: Goods },
        { name: 'mat', type: sql.NVarChar, value: Material },
        { name: 'sloc', type: sql.NVarChar, value: StorageLocation || '' },
        { name: 'movt', type: sql.Int, value: parseInt(MovementType) || 261 },
        { name: 'wf', type: sql.NVarChar, value: WeighFeeder || '' },
        { name: 'now', type: sql.DateTime, value: today },
        { name: 'user', type: sql.NVarChar, value: user },
      ]
    );

    res.status(201).json({ success: true, message: 'BOM item saved' });
  } catch (err) { next(err); }
}

// GET /api/update-bom/materials?plantCode=&line=&resource=
// async function getMaterialsByResource(req, res, next) {
//   try {
//     const { plantCode, line, resource } = req.query;
//     const params = [{ name: 'plant', type: sql.NVarChar, value: plantCode }];
//     // let query = `

//     // SELECT DISTINCT Material, WorkCenter AS Resource, Line, PlantCode
//     //              FROM ResourceMaterial WHERE PlantCode=@plant AND IsActive=1

//     //              `;
//     const query = `
//     SELECT DISTINCT
//         a.Material,
//         a.WorkCenter AS Resource,
//         a.PlantCode
//     FROM ResourceMaterial a
//     INNER JOIN POBOMMaster b
//         ON a.PlantCode = b.WERKS
//        AND a.WorkCenter = b.Resource
//     WHERE a.PlantCode = @plant
//       AND b.Line = @line
//       AND b.Resource = @resource
//     ORDER BY a.Material
// `;
//     if (line) {
//       query += ' AND Line=@line'; params.push({ name: 'line', type: sql.NVarChar, value: line });
//     }
//     if (resource) {
//       query += ' AND WorkCenter=@res'; params.push({ name: 'res', type: sql.NVarChar, value: resource });
//     }
//     res.json(await executeQuery(query, params));
//   } catch (err) { 
//     console.log(err)
//     next(err); }
// }

async function getMaterialsByResource(req, res, next) {
  try {
    const { plantCode, line, resource } = req.query;

    if (!plantCode || !line || !resource) {
      return res.status(400).json({
        message: "plantCode, line and resource are required."
      });
    }

    const params = [
      { name: "plant", type: sql.NVarChar, value: plantCode },
      { name: "line", type: sql.NVarChar, value: line },
      { name: "resource", type: sql.NVarChar, value: resource }
    ];

    const query = `
      SELECT DISTINCT
          a.Material,
          a.WorkCenter AS Resource,
          a.PlantCode
      FROM ResourceMaterial a
      INNER JOIN POBOMMaster b
          ON a.PlantCode = b.WERKS
         AND a.WorkCenter = b.Resource
      WHERE a.PlantCode = @plant
        AND b.Line = @line
        AND b.Resource = @resource
      ORDER BY a.Material
    `;

    const data = await executeQuery(query, params);

    res.status(200).json(data);

  } catch (err) {
    console.error("getMaterialsByResource Error:", err);
    next(err);
  }
}

module.exports = { list, checkExists, updateVisibility, saveBOMItem, getMaterialsByResource };
