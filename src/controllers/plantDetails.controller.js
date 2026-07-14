const { executeQuery, sql } = require('../services/db.service');

// GET /api/plant-details
async function listPlants(req, res, next) {
  try {
    // const plants = await executeQuery(`SELECT * FROM Plants WHERE IsActive = 1 ORDER BY PlantName`);
      const plants = await executeQuery(`SELECT * FROM Plants  ORDER BY PlantName`);
    res.json(plants);
  } catch (err) {
    next(err);
  }
}

// GET /api/plant-details/:code
async function getPlantByCode(req, res, next) {
  try {
    const { code } = req.params;
    const plant = await executeQuery(`SELECT * FROM Plants WHERE PlantCode = @code`, [
      { name: 'code', type: sql.NVarChar, value: code }
    ]);
    if (!plant || plant.length === 0) {
      return res.status(404).json({ message: 'Plant not found' });
    }
    res.json(plant[0]);
  } catch (err) {
    next(err);
  }
}

// POST /api/plant-details
async function createPlant(req, res, next) {
  try {
    const { PlantCode, PlantName, DisplayName, BussinesUnitBUCode, ServerName, Cluster, Gradechange, Stoppages, POConfirm, MerteReading } = req.body;
    const user = req.user?.username || 'Admin';

    if (!PlantCode || !PlantName) {
      return res.status(400).json({ message: 'PlantCode and PlantName are required' });
    }

    const checkExists = await executeQuery(`SELECT COUNT(1) AS cnt FROM Plants WHERE PlantCode = @code`, [
      { name: 'code', type: sql.NVarChar, value: PlantCode }
    ]);
    if (checkExists[0].cnt > 0) {
      return res.status(400).json({ message: 'Plant already exists with this code' });
    }

    const result = await executeQuery(
      `INSERT INTO Plants(PlantCode, PlantName, DisplayName, BussinesUnitBUCode, ServerName, Cluster, Gradechange, Stoppages, POConfirm, MerteReading, IsActive, CreatedOn, CreatedBy)
       VALUES(@PlantCode, @PlantName, @DisplayName, @BussinesUnitBUCode, @ServerName, @Cluster, @Gradechange, @Stoppages, @POConfirm, @MerteReading, 1, GETDATE(), @user)`,
      [
        { name: 'PlantCode', type: sql.NVarChar, value: PlantCode },
        { name: 'PlantName', type: sql.NVarChar, value: PlantName },
        { name: 'DisplayName', type: sql.NVarChar, value: DisplayName || '' },
        { name: 'BussinesUnitBUCode', type: sql.NVarChar, value: BussinesUnitBUCode || '' },
        { name: 'ServerName', type: sql.NVarChar, value: ServerName || '' },
        { name: 'Cluster', type: sql.NVarChar, value: Cluster || '' },
        { name: 'Gradechange', type: sql.Bit, value: Gradechange !== undefined ? Gradechange : 0 },
        { name: 'Stoppages', type: sql.Bit, value: Stoppages !== undefined ? Stoppages : 0 },
        { name: 'POConfirm', type: sql.Bit, value: POConfirm !== undefined ? POConfirm : 0 },
        { name: 'MerteReading', type: sql.Bit, value: MerteReading !== undefined ? MerteReading : 0 },
        { name: 'user', type: sql.NVarChar, value: user }
      ]
    );

    res.status(201).json({ message: 'Plant created successfully' });
  } catch (err) {
    next(err);
  }
}

// PUT /api/plant-details/:code
async function updatePlant(req, res, next) {
  try {
    const { code } = req.params;
    const { PlantName, DisplayName, BussinesUnitBUCode, ServerName, Cluster, Gradechange, Stoppages, POConfirm, MerteReading, IsActive } = req.body;
    const user = req.user?.username || 'Admin';

    const checkExists = await executeQuery(`SELECT COUNT(1) AS cnt FROM Plants WHERE PlantCode = @code`, [
      { name: 'code', type: sql.NVarChar, value: code }
    ]);
    if (checkExists[0].cnt === 0) {
      return res.status(404).json({ message: 'Plant not found' });
    }

    await executeQuery(
      `UPDATE Plants SET
          PlantName = @PlantName,
          DisplayName = @DisplayName,
          BussinesUnitBUCode = @BussinesUnitBUCode,
          ServerName = @ServerName,
          Cluster = @Cluster,
          Gradechange = @Gradechange,
          Stoppages = @Stoppages,
          POConfirm = @POConfirm,
          MerteReading = @MerteReading,
          IsActive = @IsActive,
          ModifiedOn = GETDATE(),
          ModifiedBy = @user
       WHERE PlantCode = @code`,
      [
        { name: 'code', type: sql.NVarChar, value: code },
        { name: 'PlantName', type: sql.NVarChar, value: PlantName },
        { name: 'DisplayName', type: sql.NVarChar, value: DisplayName || '' },
        { name: 'BussinesUnitBUCode', type: sql.NVarChar, value: BussinesUnitBUCode || '' },
        { name: 'ServerName', type: sql.NVarChar, value: ServerName || '' },
        { name: 'Cluster', type: sql.NVarChar, value: Cluster || '' },
        { name: 'Gradechange', type: sql.Bit, value: Gradechange !== undefined ? Gradechange : 0 },
        { name: 'Stoppages', type: sql.Bit, value: Stoppages !== undefined ? Stoppages : 0 },
        { name: 'POConfirm', type: sql.Bit, value: POConfirm !== undefined ? POConfirm : 0 },
        { name: 'MerteReading', type: sql.Bit, value: MerteReading !== undefined ? MerteReading : 0 },
        { name: 'IsActive', type: sql.Bit, value: IsActive !== undefined ? IsActive : 1 },
        { name: 'user', type: sql.NVarChar, value: user }
      ]
    );

    res.json({ message: 'Plant updated successfully' });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listPlants,
  getPlantByCode,
  createPlant,
  updatePlant
};
