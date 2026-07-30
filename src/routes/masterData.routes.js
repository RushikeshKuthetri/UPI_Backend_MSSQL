const router = require('express').Router();
const ctrl = require('../controllers/masterData.controller');
const { authenticate } = require('../middleware/auth.middleware');

router.get('/debug-gradechange', ctrl.debugGradeChange);

router.use(authenticate);
router.get('/resources', ctrl.getResources);
router.get('/materials', ctrl.getMaterials);
router.get('/lines', ctrl.getLines);
router.get('/reasons', ctrl.getReasons);
router.get('/stoppage-types', ctrl.getStoppageTypes);
router.get('/equipment', ctrl.getEquipment);
router.get('/planner-groups', ctrl.getPlannerGroups);
router.get('/sections', ctrl.getSections);
router.get('/debug-gradechange', ctrl.debugGradeChange);

module.exports = router;
