const { executeQuery, sql } = require('../services/db.service');

// ─── CREATE USER ─────────────────────────────────────────────────────────────
async function createUser(req, res, next) {
  try {
    const { UserName, FirstName, LastName, Email, EmailId, EmployeeId, PhNumber, Password = '', roleIds = [], plantCodes = [] } = req.body;
    if (!UserName) return res.status(400).json({ message: 'Username required' });

    const finalFirstName = FirstName || EmployeeId || '';
    const finalEmail = Email || EmailId || '';

    const result = await executeQuery(
      `INSERT INTO UserDetails(UserName, Password, FirstName, LastName, Email, PhNumber, IsActive, CreatedOn, CreatedBy)
       OUTPUT INSERTED.Id
       VALUES(@user, @pwd, @firstName, @lastName, @email, @phone, 1, GETDATE(), @createdBy)`,
      [
        { name: 'user',      type: sql.NVarChar, value: UserName },
        { name: 'pwd',       type: sql.NVarChar, value: Password },
        { name: 'firstName', type: sql.NVarChar, value: finalFirstName },
        { name: 'lastName',  type: sql.NVarChar, value: LastName || '' },
        { name: 'email',     type: sql.NVarChar, value: finalEmail },
        { name: 'phone',     type: sql.NVarChar, value: PhNumber || '' },
        { name: 'createdBy', type: sql.NVarChar, value: 'Admin' },
      ]
    );
    const userId = result[0]?.Id;
    if (userId) {
      for (const roleId of roleIds) {
        await executeQuery(
          `INSERT INTO UserDetailsRoles(UserDetailsId, RoleId, IsActive, CreatedOn, CreatedBy) VALUES(@uid, @rid, 1, GETDATE(), 'Admin')`,
          [{ name: 'uid', type: sql.Int, value: userId }, { name: 'rid', type: sql.Int, value: parseInt(roleId) }]
        );
      }
      for (const plantCode of plantCodes) {
        await executeQuery(
          `INSERT INTO UserDetailsPlants(UserDetailsId, PlantCode, IsActive, CreatedOn, CreatedBy) VALUES(@uid, @plant, 1, GETDATE(), 'Admin')`,
          [{ name: 'uid', type: sql.Int, value: userId }, { name: 'plant', type: sql.NVarChar, value: plantCode }]
        );
      }
    }
    res.status(201).json({ message: 'User created', userId });
  } catch (err) { next(err); }
}

// ─── UPDATE USER ─────────────────────────────────────────────────────────────
async function updateUser(req, res, next) {
  try {
    const { id } = req.params;
    const { FirstName, LastName, Email, EmailId, EmployeeId, PhNumber, IsActive, Password, roleIds, plantCodes } = req.body;
    const uid = parseInt(id);

    const finalFirstName = FirstName || EmployeeId || '';
    const finalEmail = Email || EmailId || '';

    const params = [
      { name: 'firstName', type: sql.NVarChar, value: finalFirstName },
      { name: 'lastName',  type: sql.NVarChar, value: LastName || '' },
      { name: 'email',     type: sql.NVarChar, value: finalEmail },
      { name: 'phone',     type: sql.NVarChar, value: PhNumber || '' },
      { name: 'active',    type: sql.Bit,      value: IsActive !== undefined ? IsActive : true },
      { name: 'uid',       type: sql.Int,      value: uid },
    ];
    let setPwd = '';
    if (Password) {
      params.unshift({ name: 'pwd', type: sql.NVarChar, value: Password });
      setPwd = 'Password=@pwd,';
    }
    await executeQuery(
      `UPDATE UserDetails SET ${setPwd}FirstName=@firstName, LastName=@lastName, Email=@email, PhNumber=@phone, IsActive=@active, ModifiedOn=GETDATE() WHERE Id=@uid`,
      params
    );

    if (roleIds !== undefined) {
      await executeQuery(`DELETE FROM UserDetailsRoles WHERE UserDetailsId=@uid`, [{ name: 'uid', type: sql.Int, value: uid }]);
      for (const roleId of roleIds) {
        await executeQuery(
          `INSERT INTO UserDetailsRoles(UserDetailsId, RoleId, IsActive, CreatedOn, CreatedBy) VALUES(@uid, @rid, 1, GETDATE(), 'Admin')`,
          [{ name: 'uid', type: sql.Int, value: uid }, { name: 'rid', type: sql.Int, value: parseInt(roleId) }]
        );
      }
    }
    if (plantCodes !== undefined) {
      await executeQuery(`DELETE FROM UserDetailsPlants WHERE UserDetailsId=@uid`, [{ name: 'uid', type: sql.Int, value: uid }]);
      for (const pc of plantCodes) {
        await executeQuery(
          `INSERT INTO UserDetailsPlants(UserDetailsId, PlantCode, IsActive, CreatedOn, CreatedBy) VALUES(@uid, @plant, 1, GETDATE(), 'Admin')`,
          [{ name: 'uid', type: sql.Int, value: uid }, { name: 'plant', type: sql.NVarChar, value: pc }]
        );
      }
    }
    res.json({ message: 'User updated' });
  } catch (err) { next(err); }
}

// ─── TOGGLE ACTIVE ────────────────────────────────────────────────────────────
async function toggleUserActive(req, res, next) {
  try {
    const { id } = req.params;
    await executeQuery(
      `UPDATE UserDetails SET IsActive = CASE WHEN IsActive=1 THEN 0 ELSE 1 END, ModifiedOn=GETDATE() WHERE Id=@uid`,
      [{ name: 'uid', type: sql.Int, value: parseInt(id) }]
    );
    res.json({ message: 'User status toggled' });
  } catch (err) { next(err); }
}

async function listUsers(req, res, next) {
  try {
    const users = await executeQuery(
      `SELECT u.Id AS UserId, u.UserName, u.FirstName, u.LastName, u.Email, u.IsActive,
              STRING_AGG(r.Name, ',') AS Roles
       FROM UserDetails u
       LEFT JOIN UserDetailsRoles udr ON u.Id = udr.UserDetailsId
       LEFT JOIN Roles r ON udr.RoleId = r.Id
       GROUP BY u.Id, u.UserName, u.FirstName, u.LastName, u.Email, u.IsActive
       ORDER BY u.UserName`
    );
    res.json(users);
  } catch (err) { next(err); }
}

async function getUser(req, res, next) {
  try {
    const { id } = req.params;
    const users = await executeQuery(
      `SELECT u.Id AS UserId, u.UserName, u.FirstName, u.LastName, u.Email, u.IsActive,
              STRING_AGG(r.Name, ',') AS Roles,
              STRING_AGG(udp.PlantCode, ',') AS Plants
       FROM UserDetails u
       LEFT JOIN UserDetailsRoles udr ON u.Id = udr.UserDetailsId
       LEFT JOIN Roles r ON udr.RoleId = r.Id
       LEFT JOIN UserDetailsPlants udp ON u.Id = udp.UserDetailsId
       WHERE u.Id = @id
       GROUP BY u.Id, u.UserName, u.FirstName, u.LastName, u.Email, u.IsActive`,
      [{ name: 'id', type: sql.Int, value: parseInt(id) }]
    );
    if (!users.length) return res.status(404).json({ message: 'User not found' });
    res.json(users[0]);
  } catch (err) { next(err); }
}

async function listRoles(req, res, next) {
  try {
    const roles = await executeQuery(
      `SELECT Id AS RoleId, Name AS RoleName, Description FROM Roles WHERE IsActive = 1 ORDER BY Name`
    );
    res.json(roles);
  } catch (err) { next(err); }
}

async function listMenus(req, res, next) {
  try {
    const { roleId } = req.query;
    let query = `SELECT m.Id AS MenuId, m.Title AS MenuName, m.ControllerName AS Controller,
                        m.ActionName AS Action, m.ParentID AS ParentId, m.BSIcon AS Icon,
                        m.MenuOrder AS SortOrder, m.MenuURL
                 FROM Menus m`;
    const params = [];
    if (roleId) {
      query += ` INNER JOIN RoleMenus rm ON m.Id = rm.MenuId WHERE rm.RoleId = @roleId AND m.IsActive = 1`;
      params.push({ name: 'roleId', type: sql.Int, value: parseInt(roleId) });
    } else {
      query += ` WHERE m.IsActive = 1`;
    }
    query += ` ORDER BY m.MenuOrder`;
    const menus = await executeQuery(query, params);
    res.json(menus);
  } catch (err) { next(err); }
}

async function listPlants(req, res, next) {
  try {
    const plants = await executeQuery(
      `SELECT PlantCode, PlantName, BussinesUnitBUCode AS BUCode FROM Plants WHERE IsActive = 1 ORDER BY PlantName`
    );
    res.json(plants);
  } catch (err) { next(err); }
}

async function getDashboardStats(req, res, next) {
  try {
    const [hits] = await executeQuery(
      `SELECT
         COUNT(1)                                                              AS Hits,
         COUNT(DISTINCT UserLogin)                                             AS UniqueTotal,
         SUM(CASE WHEN MONTH(LogTime)=MONTH(GETDATE())
                   AND YEAR(LogTime)=YEAR(GETDATE()) THEN 1 ELSE 0 END)      AS MTDHits,
         COUNT(DISTINCT CASE WHEN MONTH(LogTime)=MONTH(GETDATE())
                   AND YEAR(LogTime)=YEAR(GETDATE()) THEN UserLogin END)      AS UniqueMTD
       FROM CustomAnalytics`
    ).catch(() => [{ Hits: 0, UniqueTotal: 0, MTDHits: 0, UniqueMTD: 0 }]);

    // Mirror GetModuleSummary SP logic: filter by yesterday's PostingDate (DateTime.Now.Date.AddDays(-1))
    const yesterday = `CAST(DATEADD(day, -1, CAST(GETDATE() AS DATE)) AS DATE)`;
    const moduleSummary = await executeQuery(
      `SELECT 'Grade Change' AS Module, PlantCode AS Plant,
              SUM(CASE WHEN IsManualEntry=0 THEN 1 ELSE 0 END) AS LiveEntry,
              SUM(CASE WHEN IsManualEntry=1 THEN 1 ELSE 0 END) AS ManualEntry,
              COUNT(1) AS TotalEntry,
              SUM(CASE WHEN IsTransferred=1 THEN 1 ELSE 0 END) AS Uploaded,
              CAST(MAX(PostingDate) AS VARCHAR) AS DateTime
       FROM GradeChangeData WHERE IsActive=1 AND CAST(PostingDate AS DATE) = ${yesterday}
       GROUP BY PlantCode
       UNION ALL
       SELECT 'Stoppages', WERKS,
              SUM(CASE WHEN IsManualEntry=0 THEN 1 ELSE 0 END),
              SUM(CASE WHEN IsManualEntry=1 THEN 1 ELSE 0 END),
              COUNT(1),
              SUM(CASE WHEN IsTransferred=1 THEN 1 ELSE 0 END),
              CAST(MAX(PostingDate) AS VARCHAR)
       FROM StoppageData WHERE IsActive=1 AND CAST(PostingDate AS DATE) = ${yesterday}
       GROUP BY WERKS
       UNION ALL
       SELECT 'Equipment Standby', WERKS,
              0, 0,
              COUNT(1), 0,
              CAST(MAX(PostingDate) AS VARCHAR)
       FROM StandByEquipmentData WHERE IsActive=1 AND CAST(PostingDate AS DATE) = ${yesterday}
       GROUP BY WERKS
       UNION ALL
       SELECT 'Meter Reading', WERKS,
              SUM(CASE WHEN IsManual=0 THEN 1 ELSE 0 END),
              SUM(CASE WHEN IsManual=1 THEN 1 ELSE 0 END),
              COUNT(1),
              SUM(CASE WHEN IsTransferred=1 THEN 1 ELSE 0 END),
              CAST(MAX(PostingDate) AS VARCHAR)
       FROM MeterReadingDatas WHERE IsActive=1 AND CAST(PostingDate AS DATE) = ${yesterday}
       GROUP BY WERKS
       ORDER BY Module, Plant`
    ).catch(() => []);

    res.json({ hits, moduleSummary });
  } catch (err) { next(err); }
}

module.exports = { listUsers, getUser, createUser, updateUser, toggleUserActive, listRoles, listMenus, listPlants, getDashboardStats };
