const express = require('express');
const router = express.Router();
const registerController = require('../controllers/registerController');

// Public API endpoints for dashboards/clients
router.get('/conferences', registerController.getConferencesApi);
router.get('/stats', registerController.getStatsApi);
router.get('/participants', registerController.getParticipantsApi);

module.exports = router;
