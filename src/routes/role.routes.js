const router = require('express').Router();
const ctrl = require('../controllers/role.controller');
const { authenticate } = require('../middleware/auth.middleware');

router.use(authenticate);

router.get('/', ctrl.listRoles);
router.get('/:id', ctrl.getRole);
router.post('/', ctrl.createRole);
router.put('/:id', ctrl.updateRole);
router.delete('/:id', ctrl.deleteRole);

module.exports = router;
