const router = require('express').Router();
const multer = require('multer');
const ctrl = require('../controllers/processOrder.controller');
const { authenticate } = require('../middleware/auth.middleware');

const upload = multer({ storage: multer.memoryStorage() });

router.get('/list', authenticate, ctrl.list);
router.post('/list', authenticate, ctrl.list);
router.get('/lines', authenticate, ctrl.getLines);
router.post('/manual', authenticate, ctrl.createManual);
router.post('/bom-item', authenticate, ctrl.saveBomItem);
router.put('/bom-item', authenticate, ctrl.updateBomItem);
router.post('/bom-item/split', authenticate, ctrl.splitBomItem);
router.post('/upload', authenticate, upload.single('file'), ctrl.uploadExcel);
router.get('/download-template', authenticate, ctrl.downloadTemplate);
router.get('/details', authenticate, ctrl.getDetails);
router.put('/update', authenticate, ctrl.updateProcessOrder);
router.post('/send-to-sap', authenticate, ctrl.sendToSAP);
router.get('/validate-mappings', authenticate, ctrl.validateMappings);

module.exports = router;
