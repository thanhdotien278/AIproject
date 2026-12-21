const express = require('express');
const router = express.Router();
const speakerController = require('../controllers/speakerController');
// const { isAdmin } = require('../middleware/authMiddleware'); // Assuming you have auth middleware
const adminController = require('../controllers/adminController'); // Use existing adminController for isAuthenticated

// Protect all speaker routes - only admins can access
// router.use(isAdmin);
router.use(adminController.isAuthenticated); // Use the existing middleware

// GET /admin/speakers - Display all speakers
router.get('/', speakerController.showSpeakersPage);

// POST /admin/speakers/add - Create a new speaker
router.post('/add', adminController.requireRole('admin'), speakerController.uploadAvatar, speakerController.createSpeaker);

// POST /admin/speakers/update/:id - Update an existing speaker
router.post('/update/:id', adminController.requireRole('admin'), speakerController.uploadAvatar, speakerController.updateSpeaker);

// POST /admin/speakers/delete/:id - Delete a speaker
router.post('/delete/:id', adminController.requireRole('admin'), speakerController.deleteSpeaker);

// GET /admin/speakers/delete/:id - Delete a speaker (legacy compatibility)
router.get('/delete/:id', adminController.requireRole('admin'), speakerController.deleteSpeaker);

module.exports = router; 