const { executeQuery, sql } = require('../services/db.service');

// GET /api/roles
async function listRoles(req, res, next) {
  try {
    const roles = await executeQuery(`SELECT * FROM Roles ORDER BY Name`);
    res.json(roles);
  } catch (err) {
    next(err);
  }
}

// GET /api/roles/:id
async function getRole(req, res, next) {
  try {
    const { id } = req.params;
    const role = await executeQuery(`SELECT * FROM Roles WHERE Id = @id`, [
      { name: 'id', type: sql.Int, value: parseInt(id) }
    ]);
    if (!role || role.length === 0) {
      return res.status(404).json({ message: 'Role not found' });
    }
    res.json(role[0]);
  } catch (err) {
    next(err);
  }
}

// POST /api/roles
async function createRole(req, res, next) {
  try {
    const { Name, Description, IsActive } = req.body;
    const user = req.user?.username || 'Admin';

    if (!Name) {
      return res.status(400).json({ message: 'Role Name is required' });
    }

    await executeQuery(
      `INSERT INTO Roles(Name, Description, IsActive, CreatedOn, CreatedBy)
       VALUES(@Name, @Description, @IsActive, GETDATE(), @user)`,
      [
        { name: 'Name', type: sql.NVarChar, value: Name },
        { name: 'Description', type: sql.NVarChar, value: Description || '' },
        { name: 'IsActive', type: sql.Bit, value: IsActive !== undefined ? IsActive : 1 },
        { name: 'user', type: sql.NVarChar, value: user }
      ]
    );

    res.status(201).json({ message: 'Role created successfully' });
  } catch (err) {
    next(err);
  }
}

// PUT /api/roles/:id
async function updateRole(req, res, next) {
  try {
    const { id } = req.params;
    const { Name, Description, IsActive } = req.body;
    const user = req.user?.username || 'Admin';

    const checkExists = await executeQuery(`SELECT COUNT(1) AS cnt FROM Roles WHERE Id = @id`, [
      { name: 'id', type: sql.Int, value: parseInt(id) }
    ]);
    if (checkExists[0].cnt === 0) {
      return res.status(404).json({ message: 'Role not found' });
    }

    await executeQuery(
      `UPDATE Roles SET
          Name = @Name,
          Description = @Description,
          IsActive = @IsActive,
          ModifiedOn = GETDATE(),
          ModifiedBy = @user
       WHERE Id = @id`,
      [
        { name: 'id', type: sql.Int, value: parseInt(id) },
        { name: 'Name', type: sql.NVarChar, value: Name },
        { name: 'Description', type: sql.NVarChar, value: Description || '' },
        { name: 'IsActive', type: sql.Bit, value: IsActive !== undefined ? IsActive : 1 },
        { name: 'user', type: sql.NVarChar, value: user }
      ]
    );

    res.json({ message: 'Role updated successfully' });
  } catch (err) {
    next(err);
  }
}

// DELETE /api/roles/:id
async function deleteRole(req, res, next) {
  try {
    const { id } = req.params;
    await executeQuery(`DELETE FROM Roles WHERE Id = @id`, [
      { name: 'id', type: sql.Int, value: parseInt(id) }
    ]);
    res.json({ message: 'Role deleted successfully' });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listRoles,
  getRole,
  createRole,
  updateRole,
  deleteRole
};
