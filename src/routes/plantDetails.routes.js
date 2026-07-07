const router = require('express').Router();
const ctrl = require('../controllers/plantDetails.controller');
const { authenticate } = require('../middleware/auth.middleware');

router.use(authenticate);

router.get('/', ctrl.listPlants);
router.get('/:code', ctrl.getPlantByCode);
router.post('/', ctrl.createPlant);
router.put('/:code', ctrl.updatePlant);

module.exports = router;
