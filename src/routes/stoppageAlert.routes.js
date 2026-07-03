const router = require('express').Router();
const ctrl = require('../controllers/stoppageAlert.controller');
const { authenticate } = require('../middleware/auth.middleware');

router.use(authenticate);
router.get('/', ctrl.list);
router.get('/clusters', ctrl.getClusters);
router.get('/plants-by-cluster', ctrl.getPlantsByCluster);
router.get('/lines', ctrl.getLines);
router.get('/cluster-by-plant', ctrl.getClusterByPlant);
router.post('/update', ctrl.updateStoppageData);
router.post('/save', ctrl.saveStoppageAlert);

module.exports = router;
