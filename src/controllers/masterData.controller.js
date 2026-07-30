/**
 * Master data controller — lookup data for all dropdowns.
 * Mirrors MasterDataModel.cs methods.
 */
const { executeQuery, sql } = require('../services/db.service');

async function getResources(req, res, next) {
  try {
    const { plantCode, line } = req.query;
    let query = `SELECT ResourceCode, Description, ResourceType, Line, PlantCode FROM ResourceMst WHERE IsActive=1`;
    const params = [];
    if (plantCode) {
      query += ' AND PlantCode=@plant'; params.push({ name: 'plant', type: sql.NVarChar, value: plantCode });
    }
    if (line) {
      query += ' AND Line=@line'; params.push({ name: 'line', type: sql.NVarChar, value: line });
    }
    query += ' ORDER BY ResourceCode';
    res.json(await executeQuery(query, params));
  } catch (err) { next(err); }
}

async function getMaterials(req, res, next) {
  try {
    const { plantCode } = req.query;
    const params = [];
    let query = `SELECT DISTINCT Material, WorkCenter FROM ResourceMaterial`;
    if (plantCode) {
      query += ' WHERE PlantCode=@plant'; params.push({ name: 'plant', type: sql.NVarChar, value: plantCode });
    }
    res.json(await executeQuery(query, params));
  } catch (err) { next(err); }
}

async function getLines(req, res, next) {
  try {
    const { plantCode } = req.query;
    const params = [];
    let query = `SELECT UnitCode, UnitName, PlantCode FROM Unit WHERE IsActive=1`;
    if (plantCode) {
      query += ' AND PlantCode=@plant'; params.push({ name: 'plant', type: sql.NVarChar, value: plantCode });
    }
    query += ' ORDER BY UnitCode';
    res.json(await executeQuery(query, params));
  } catch (err) { next(err); }
}

async function getReasons(req, res, next) {
  try {
    const { plantCode } = req.query;
    const params = [];
    let query = `SELECT GRUND, GRDTX FROM ReasonMaster WHERE IsActive=1`;
    if (plantCode) {
      query += ' AND WERKS=@plant'; params.push({ name: 'plant', type: sql.NVarChar, value: plantCode });
    }
    query += ' ORDER BY GRDTX';
    res.json(await executeQuery(query, params));
  } catch (err) { next(err); }
}

async function getStoppageTypes(req, res, next) {
  try {
    res.json(await executeQuery(`SELECT StoppageType1 AS StoppageType, Descr FROM StoppageType WHERE IsActive=1 ORDER BY Descr`));
  } catch (err) { next(err); }
}

async function getEquipment(req, res, next) {
  try {
    const { plantCode, section, plannerGroup, techIdentNo } = req.query;
    const params = [];
    let query = `SELECT EQUNR, Descr, TechIdentNo FROM EquipmentMaster WHERE IsActive=1`;
    if (plantCode) {
      query += ' AND PlantCode=@plant'; params.push({ name: 'plant', type: sql.NVarChar, value: plantCode });
    }
    if (section) {
      query += ' AND Section=@section'; params.push({ name: 'section', type: sql.NVarChar, value: section });
    }
    if (plannerGroup) {
      query += ' AND PlannerGroup=@pg'; params.push({ name: 'pg', type: sql.NVarChar, value: plannerGroup });
    }
    if (techIdentNo) {
      query += ' AND TechIdentNo LIKE @tid'; params.push({ name: 'tid', type: sql.NVarChar, value: `%${techIdentNo}%` });
    }
    query += ' ORDER BY EQUNR';
    res.json(await executeQuery(query, params));
  } catch (err) { next(err); }
}

async function getPlannerGroups(req, res, next) {
  try {
    const { plantCode } = req.query;
    const params = [];
    let query = `SELECT DISTINCT PlannerGroup FROM EquipmentMaster WHERE IsActive=1`;
    if (plantCode) {
      query += ' AND PlantCode=@plant'; params.push({ name: 'plant', type: sql.NVarChar, value: plantCode });
    }
    res.json(await executeQuery(query, params));
  } catch (err) { next(err); }
}

async function getSections(req, res, next) {
  try {
    const { plantCode } = req.query;
    const params = [];
    let query = `SELECT SectionCode, SectionName FROM PlantSection WHERE IsActive=1`;
    if (plantCode) {
      query += ' AND PlantCode=@plant'; params.push({ name: 'plant', type: sql.NVarChar, value: plantCode });
    }
    res.json(await executeQuery(query, params));
  } catch (err) { next(err); }
}

async function debugGradeChange(req, res, next) {
  try {
    const result = await executeQuery(`SELECT p.name AS ParameterName, t.name AS TypeName FROM sys.parameters p JOIN sys.types t ON p.user_type_id = t.user_type_id WHERE p.object_id = OBJECT_ID('dbo.BulkUploadGradeChangeExcelFromPlant')`);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getResources,
  getMaterials,
  getLines,
  getReasons,
  getStoppageTypes,
  getEquipment,
  getPlannerGroups,
  getSections,
  debugGradeChange
};
