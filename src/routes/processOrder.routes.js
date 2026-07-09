const router = require('express').Router();
const multer = require('multer');
const ctrl = require('../controllers/processOrder.controller');
const { authenticate } = require('../middleware/auth.middleware');

const upload = multer({ storage: multer.memoryStorage() });

router.get('/list', authenticate, ctrl.list);
router.post('/list', authenticate, ctrl.list);
router.post('/manual', authenticate, ctrl.createManual);
router.post('/upload', authenticate, upload.single('file'), ctrl.uploadExcel);

module.exports = router;
