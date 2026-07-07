const router = require('express').Router();
const ctrl = require('../controllers/businessUnit.controller');
const { authenticate } = require('../middleware/auth.middleware');

router.use(authenticate);

router.get('/', ctrl.listBusinessUnits);
router.get('/users/:userId', ctrl.getUserBUs);
router.post('/users/:userId', ctrl.updateUserBUs);

module.exports = router;
