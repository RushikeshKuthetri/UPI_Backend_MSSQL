const router = require('express').Router();
const { login, getProfile } = require('../controllers/auth.controller');
const { authenticate } = require('../middleware/auth.middleware');

router.post('/login', login);
router.get('/profile', authenticate, getProfile);

module.exports = router;
