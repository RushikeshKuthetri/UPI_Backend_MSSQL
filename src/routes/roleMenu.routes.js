const router = require('express').Router();
const ctrl = require('../controllers/roleMenu.controller');
const { authenticate } = require('../middleware/auth.middleware');

router.use(authenticate);

// GET /api/role-menu
router.get('/', ctrl.listRoleMenus);

// GET /api/role-menu/:roleId
router.get('/:roleId', ctrl.getRoleMenus);

// POST /api/role-menu
router.post('/', ctrl.saveRoleMenus);

// DELETE /api/role-menu/:roleId
router.delete('/:roleId', ctrl.deleteRoleMenus);

module.exports = router;
