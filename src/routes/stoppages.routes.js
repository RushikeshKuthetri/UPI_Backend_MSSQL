const router = require('express').Router();
const multer = require('multer');
const ctrl = require('../controllers/stoppages.controller');
const { authenticate } = require('../middleware/auth.middleware');

const upload = multer({ storage: multer.memoryStorage() });

// WS endpoint (DCS systems)
router.get('/', (req, res) => res.json(['Record Inserted Successfully..']));
router.post('/', ctrl.createFromWS);

// Authenticated read endpoints
router.get('/list', authenticate, ctrl.list);
router.get('/template', authenticate, ctrl.downloadTemplate);
router.get('/lines', authenticate, ctrl.getLines);
router.get('/types', authenticate, ctrl.getStoppageTypes);
router.get('/reasons', authenticate, ctrl.getReasons);
router.get('/departments', authenticate, ctrl.getDepartments);
router.get('/open-events', authenticate, ctrl.getOpenEvents);

// Authenticated write endpoints
router.put('/update', authenticate, ctrl.updateRecord);
router.post('/split', authenticate, ctrl.splitRecord);
router.post('/send-to-sap', authenticate, ctrl.sendToSAP);
router.post('/run-af-job', authenticate, ctrl.runAfJob);
router.post('/manual', authenticate, ctrl.createManual);
router.get('/test-schema', ctrl.testSchema);
router.post('/upload', authenticate, upload.single('file'), ctrl.uploadExcel);

module.exports = router;
