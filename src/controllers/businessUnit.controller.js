const { executeQuery, sql } = require('../services/db.service');

// GET /api/business-units
async function listBusinessUnits(req, res, next) {
  try {
    const bus = await executeQuery(
      `SELECT BUCode, ShortName, BUName FROM BussinesUnits WHERE IsActive = 1 ORDER BY BUName`
    );
    res.json(bus);
  } catch (err) { next(err); }
}

// GET /api/business-units/users/:userId
async function getUserBUs(req, res, next) {
  try {
    const { userId } = req.params;
    const userBUs = await executeQuery(
      `SELECT BussinesUnitBUCode AS BUCode FROM UserBU WHERE UserDetailsId = @uid AND IsActive = 1`,
      [{ name: 'uid', type: sql.Int, value: parseInt(userId) }]
    );
    res.json(userBUs.map(u => u.BUCode));
  } catch (err) { next(err); }
}

// POST /api/business-units/users/:userId
async function updateUserBUs(req, res, next) {
  try {
    const { userId } = req.params;
    const { buCodes = [] } = req.body;
    const uid = parseInt(userId);
    const user = req.user?.username || 'Admin';

    // Delete existing mappings
    await executeQuery(
      `DELETE FROM UserBU WHERE UserDetailsId = @uid`,
      [{ name: 'uid', type: sql.Int, value: uid }]
    );

    // Insert new mappings
    for (const code of buCodes) {
      await executeQuery(
        `INSERT INTO UserBU(UserDetailsId, BussinesUnitBUCode, IsActive, CreatedOn, CreatedBy) VALUES(@uid, @code, 1, GETDATE(), @user)`,
        [
          { name: 'uid', type: sql.Int, value: uid },
          { name: 'code', type: sql.NVarChar, value: code },
          { name: 'user', type: sql.NVarChar, value: user }
        ]
      );
    }
    res.json({ message: 'User Business Units updated successfully' });
  } catch (err) {
    console.log(err);
    next(err); }
}

module.exports = {
  listBusinessUnits,
  getUserBUs,
  updateUserBUs
};
