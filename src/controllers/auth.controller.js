const jwt = require('jsonwebtoken');
const { executeQuery, executeStoredProcedure, sql } = require('../services/db.service');
const { writeLog } = require('../services/logger.service');

async function login(req, res, next) {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ message: 'Username and password required' });
    }

    // Mirrors IsAuthenticatedUser from C# — only validates username + IsActive,
    // no password check (original app behaviour: LDAP was disabled, password field unused)
    const users = await executeQuery(
      `SELECT u.Id, u.UserName, u.FirstName, u.LastName, u.Email, u.IsActive,
              STRING_AGG(r.Name, ',') AS Roles,
              STRING_AGG(udp.PlantCode, ',') AS Plants
       FROM UserDetails u
       LEFT JOIN UserDetailsRoles udr ON u.Id = udr.UserDetailsId
       LEFT JOIN Roles r ON udr.RoleId = r.Id
       LEFT JOIN UserDetailsPlants udp ON u.Id = udp.UserDetailsId
       WHERE u.UserName = @username AND u.IsActive = 1
       GROUP BY u.Id, u.UserName, u.FirstName, u.LastName, u.Email, u.IsActive`,
      [
        { name: 'username', type: sql.NVarChar, value: username },
      ]
    );

    if (!users || users.length === 0) {
      writeLog(`Login failed for user: ${username}`, 'Auth');
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    const user = users[0];
    const roles = user.Roles ? user.Roles.split(',') : [];
    const plants = user.Plants ? user.Plants.split(',') : [];

    const payload = {
      userId: user.Id,
      username: user.UserName,
      firstName: user.FirstName,
      lastName: user.LastName,
      email: user.Email,
      roles,
      plants,
    };

    const token = jwt.sign(payload, process.env.JWT_SECRET, {
      expiresIn: process.env.JWT_EXPIRES_IN || '8h',
    });

    writeLog(`Login success for user: ${username}`, 'Auth');
    return res.json({ token, user: payload });
  } catch (err) {
    next(err);
  }
}

async function getProfile(req, res) {
  res.json(req.user);
}

module.exports = { login, getProfile };
