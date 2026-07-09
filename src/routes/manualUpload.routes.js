const router = require('express').Router();
const ctrl = require('../controllers/manualUpload.controller');
const { authenticate } = require('../middleware/auth.middleware');

router.use(authenticate);
router.get('/', ctrl.getRequests);
router.get('/pending', ctrl.getPendingRequests);
router.get('/check', ctrl.checkUploadEnabled);
router.post('/request', ctrl.sendRequest);
router.post('/approve', ctrl.approveRequest); 
router.post('/reject', ctrl.rejectRequest);

module.exports = router;
