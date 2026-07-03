const router = require('express').Router();
const ctrl = require('../controllers/user.controller');
const { authenticate } = require('../middleware/auth.middleware');

router.use(authenticate);
router.get('/', ctrl.listUsers);
router.get('/roles', ctrl.listRoles);
router.get('/menus', ctrl.listMenus);
router.get('/plants', ctrl.listPlants);
router.get('/dashboard', ctrl.getDashboardStats);
router.post('/', ctrl.createUser);
router.get('/:id', ctrl.getUser);
router.put('/:id', ctrl.updateUser);
router.patch('/:id/toggle', ctrl.toggleUserActive);

module.exports = router;
