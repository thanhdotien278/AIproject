const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');
const { uploadConferenceDocuments } = require('../middleware/conferenceDocumentUpload');
const { ensureCsrfToken, verifyCsrfToken } = require('../middleware/adminCsrf');

router.use(ensureCsrfToken);

// GET /admin/login - Show login page
router.get('/login', adminController.showLoginPage);

// POST /admin/login - Process login
router.post('/login', verifyCsrfToken, adminController.login);

// GET /admin/logout - Logout
router.get('/logout', adminController.logout);

// GET /admin/dashboard - Show dashboard (protected)
router.get('/dashboard', adminController.isAuthenticated, adminController.showDashboard);

// GET /admin/export - Export to Excel (protected)
router.get('/export', adminController.isAuthenticated, adminController.requireRole('admin'), adminController.exportToExcel);

// POST /admin/send-email/:participantId - Send email to participant (protected)
router.post('/send-email/:participantId', adminController.isAuthenticated, verifyCsrfToken, adminController.sendEmail);

// POST /admin/send-bulk-emails - Send emails to all participants (protected)
router.post('/send-bulk-emails', adminController.isAuthenticated, adminController.requireRole('admin'), verifyCsrfToken, adminController.sendBulkEmails);

// GET /admin/settings - Show settings page (protected)
router.get('/settings', adminController.isAuthenticated, adminController.showSettings);

// POST /admin/settings - Update admin settings (protected)
router.post('/settings', adminController.isAuthenticated, verifyCsrfToken, adminController.updateSettings);

// POST /admin/conferences/create - Create new conference (protected)
// Verify CSRF after multer so req.body._csrf is available for multipart forms
router.post('/conferences/create', adminController.isAuthenticated, adminController.requireRole('admin'), uploadConferenceDocuments, verifyCsrfToken, adminController.createConference);

// GET /admin/conferences - Show conference management page (protected) 
router.get('/conferences', adminController.isAuthenticated, adminController.showConferencesPage);

// POST /admin/conferences/update/:id - Update conference (protected)
router.post('/conferences/update/:id', adminController.isAuthenticated, adminController.requireRole('admin'), uploadConferenceDocuments, verifyCsrfToken, adminController.updateConference);

// GET /admin/conferences/:id/documents/:docId - Download conference document (protected)
router.get('/conferences/:id/documents/:docId', adminController.isAuthenticated, adminController.downloadConferenceDocument);

// DELETE /admin/conferences/delete/:id - Delete conference (protected)
router.delete('/conferences/delete/:id', adminController.isAuthenticated, adminController.requireRole('admin'), verifyCsrfToken, adminController.deleteConference);

// Add routes for locations
router.get('/locations', adminController.isAuthenticated, adminController.getLocations);
router.post('/locations', adminController.isAuthenticated, adminController.requireRole('admin'), verifyCsrfToken, adminController.createLocation);
router.put('/locations/:id', adminController.isAuthenticated, adminController.requireRole('admin'), verifyCsrfToken, adminController.updateLocation);
router.delete('/locations/:id', adminController.isAuthenticated, adminController.requireRole('admin'), verifyCsrfToken, adminController.deleteLocation);

// Add routes for user management
router.get('/users', adminController.isAuthenticated, adminController.requireRole('admin'), adminController.showUsers);
router.get('/api/users', adminController.isAuthenticated, adminController.requireRole('admin'), adminController.getUsers);
router.post('/api/users', adminController.isAuthenticated, adminController.requireRole('admin'), verifyCsrfToken, adminController.createUser);
router.put('/api/users/:id', adminController.isAuthenticated, adminController.requireRole('admin'), verifyCsrfToken, adminController.updateUser);
router.delete('/api/users/:id', adminController.isAuthenticated, adminController.requireRole('admin'), verifyCsrfToken, adminController.deleteUser);

// API route to get single conference details (for editing)
router.get('/api/conferences/:id', adminController.isAuthenticated, adminController.getConferenceDetails);
router.get('/api/client-ip', adminController.isAuthenticated, adminController.getClientIp);

// API route to get dashboard data
router.get('/api/dashboard-data', adminController.isAuthenticated, adminController.getDashboardData);

// Routes for activating and deactivating conferences
router.post('/api/conferences/:conferenceCode/activate', adminController.isAuthenticated, adminController.requireRole('admin'), verifyCsrfToken, adminController.activateConference);
router.post('/api/conferences/:conferenceCode/deactivate', adminController.isAuthenticated, adminController.requireRole('admin'), verifyCsrfToken, adminController.deactivateConference);

// API routes for participant management
router.get('/api/participants/:id', adminController.isAuthenticated, adminController.getParticipantDetails);
router.put('/api/participants/:id', adminController.isAuthenticated, verifyCsrfToken, adminController.updateParticipant);
router.delete('/api/participants/:id', adminController.isAuthenticated, adminController.requireRole('admin'), verifyCsrfToken, adminController.deleteParticipant);

// Send confirmation email to a participant
router.post('/api/participants/:participantId/send-email', adminController.isAuthenticated, verifyCsrfToken, adminController.sendEmail);

// Import speaker routes
const speakerRoutes = require('./speaker'); 

// Mount speaker routes under /speakers
router.use('/speakers', speakerRoutes);

// Root path redirect to dashboard if authenticated, otherwise to login
router.get('/', (req, res) => {
  if (req.session.isAuthenticated) {
    res.redirect('/admin/dashboard');
  } else {
    res.redirect('/admin/login');
  }
});

module.exports = router; 