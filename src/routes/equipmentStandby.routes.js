const router = require('express').Router();
const multer = require('multer');
const ctrl = require('../controllers/equipmentStandby.controller');
const { authenticate } = require('../middleware/auth.middleware');

const upload = multer({ storage: multer.memoryStorage() });

router.get('/', (req, res) => res.json(['Record Inserted Successfully..']));
router.post('/', ctrl.createFromWS);

router.get('/list',        authenticate, ctrl.list);
router.get('/lines',       authenticate, ctrl.getLines);
router.get('/open-events', authenticate, ctrl.getOpenEvents);
router.put('/update',       authenticate, ctrl.updateRecord);
router.post('/send-to-sap', authenticate, ctrl.sendToSAP);
router.post('/run-af-job',  authenticate, ctrl.runAfJob);
router.post('/manual',      authenticate, ctrl.createManual);
router.post('/upload',      authenticate, upload.single('file'), ctrl.uploadExcel);

module.exports = router;
