const { executeQuery, sql } = require('../services/db.service');

// GET /api/role-menu
// Fetch all role menus grouped by role
async function listRoleMenus(req, res, next) {
  try {
    const roleMenus = await executeQuery(
      `SELECT rm.RoleId, r.Name AS RoleName, rm.MenuId, m.Title AS MenuTitle
       FROM RoleMenus rm
       INNER JOIN Roles r ON rm.RoleId = r.Id
       INNER JOIN Menus m ON rm.MenuId = m.Id
       ORDER BY r.Name, m.MenuOrder`
    );
    
    // Grouping by Role for the frontend is often helpful
    const grouped = roleMenus.reduce((acc, curr) => {
      let role = acc.find(r => r.RoleId === curr.RoleId);
      if (!role) {
        role = { RoleId: curr.RoleId, RoleName: curr.RoleName, Menus: [] };
        acc.push(role);
      }
      role.Menus.push({ MenuId: curr.MenuId, MenuTitle: curr.MenuTitle });
      return acc;
    }, []);

    res.json({ flat: roleMenus, grouped: grouped });
  } catch (err) {
    next(err);
  }
}

// GET /api/role-menu/:roleId
async function getRoleMenus(req, res, next) {
  try {
    const { roleId } = req.params;
    const roleMenus = await executeQuery(
      `SELECT MenuId FROM RoleMenus WHERE RoleId = @roleId`,
      [{ name: 'roleId', type: sql.Int, value: parseInt(roleId) }]
    );
    res.json(roleMenus.map(rm => rm.MenuId));
  } catch (err) {
    next(err);
  }
}

// POST /api/role-menu
// Replaces all mapped menus for a given RoleId
async function saveRoleMenus(req, res, next) {
  try {
    const { RoleId, MenuIds } = req.body;
    const user = req.user?.username || 'Admin';
    
    if (!RoleId) {
      return res.status(400).json({ message: 'RoleId is required' });
    }

    // 1. Delete all existing mappings for this role
    await executeQuery(`DELETE FROM RoleMenus WHERE RoleId = @roleId`, [
      { name: 'roleId', type: sql.Int, value: parseInt(RoleId) }
    ]);

    // 2. Insert new mappings
    if (MenuIds && Array.isArray(MenuIds) && MenuIds.length > 0) {
      for (const menuId of MenuIds) {
        await executeQuery(
          `INSERT INTO RoleMenus (RoleId, MenuId, CreatedOn, CreatedBy) VALUES (@roleId, @menuId, GETDATE(), @user)`,
          [
            { name: 'roleId', type: sql.Int, value: parseInt(RoleId) },
            { name: 'menuId', type: sql.Int, value: parseInt(menuId) },
            { name: 'user', type: sql.NVarChar, value: user }
          ]
        );
      }
    }

    res.json({ message: 'Role-Menu mappings saved successfully' });
  } catch (err) {
    next(err);
  }
}

// DELETE /api/role-menu/:roleId
async function deleteRoleMenus(req, res, next) {
  try {
    const { roleId } = req.params;
    await executeQuery(`DELETE FROM RoleMenus WHERE RoleId = @roleId`, [
      { name: 'roleId', type: sql.Int, value: parseInt(roleId) }
    ]);
    res.json({ message: 'Role-Menu mappings deleted successfully' });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listRoleMenus,
  getRoleMenus,
  saveRoleMenus,
  deleteRoleMenus
};
