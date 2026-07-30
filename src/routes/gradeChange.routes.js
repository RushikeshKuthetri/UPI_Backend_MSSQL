const router = require('express').Router();
const multer = require('multer');
const ctrl = require('../controllers/gradeChange.controller');
const { authenticate } = require('../middleware/auth.middleware');

const upload = multer({ storage: multer.memoryStorage() });

// WS endpoint (DCS systems call this)
router.get('/', (req, res) => res.json(['Record Inserted Successfully..']));
router.post('/create-from-ws', ctrl.createFromWS);

// Authenticated read endpoints
router.get('/template',          authenticate, ctrl.downloadTemplate);
router.get('/list',              authenticate, ctrl.list);
router.get('/lines',             authenticate, ctrl.getLines);
router.get('/reasons',           authenticate, ctrl.getReasons);
router.get('/resource-duration', authenticate, ctrl.getResourceDuration);
router.get('/open-events',       authenticate, ctrl.getOpenEvents);

// Authenticated write endpoints
router.put('/update',            authenticate, ctrl.updateRecord);
router.post('/merge',            authenticate, ctrl.merge);
router.post('/send-to-sap',      authenticate, ctrl.sendToSAP);
router.post('/run-af-job',       authenticate, ctrl.runAfJob);
router.post('/manual',           authenticate, ctrl.createManual); 
router.post('/upload',           authenticate, upload.single('file'), ctrl.uploadExcel);
router.post('/shift-duration/calculate', authenticate, ctrl.calculateShiftDuration);
router.post('/shift-duration/save',      authenticate, ctrl.saveShiftDuration);

module.exports = router;
