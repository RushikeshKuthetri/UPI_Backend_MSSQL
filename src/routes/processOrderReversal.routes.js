const router = require('express').Router();
const ctrl = require('../controllers/processOrderReversal.controller');
const { authenticate } = require('../middleware/auth.middleware');

router.use(authenticate);
router.get('/', ctrl.listReversable);
router.post('/reverse', ctrl.reverseRecord);
router.post('/bulk-reverse', ctrl.bulkReverse);

module.exports = router;
