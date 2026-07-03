const router = require('express').Router();
const ctrl = require('../controllers/updateBOM.controller');
const { authenticate } = require('../middleware/auth.middleware');

router.use(authenticate);
router.get('/', ctrl.list);
router.get('/check', ctrl.checkExists);
router.get('/materials', ctrl.getMaterialsByResource);
router.post('/', ctrl.saveBOMItem);
router.post('/visibility', ctrl.updateVisibility);

module.exports = router;
