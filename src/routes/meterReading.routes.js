const router = require('express').Router();
const multer = require('multer');
const ctrl = require('../controllers/meterReading.controller');
const { authenticate } = require('../middleware/auth.middleware');

const upload = multer({ storage: multer.memoryStorage() });

router.get('/list', authenticate, ctrl.list);
router.post('/manual', authenticate, ctrl.createManual);
router.post('/upload', authenticate, upload.single('file'), ctrl.uploadExcel);
router.post('/run-calculation', authenticate, ctrl.runCalculation);

module.exports = router;
