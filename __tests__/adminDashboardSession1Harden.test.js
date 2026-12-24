const fs = require('fs');
const path = require('path');
const ux = require('../frontend/public/js/admin-dashboard-ux');

describe('Session 1 Harden: /admin/dashboard data reliability & RBAC', () => {
  afterEach(() => {
    jest.resetModules();
    jest.dontMock('../backend/models/Participant');
    jest.dontMock('../backend/models/Conference');
    jest.dontMock('../backend/models/Counter');
    jest.dontMock('../backend/services/registrationEmail');
    jest.dontMock('nodemailer');
  });

  test('F1: stats API includes emailSentCount while keeping manual fallback', async () => {
    jest.resetModules();
    const participants = [
      { emailSent: true, lunch: true, workunit: 'Học viện Quân y' },
      { emailSent: false, lunch: false, workunit: 'Bệnh viện 103' },
      { emailSent: true, lunch: false, workunit: 'Bệnh viện 108' },
    ];
    jest.doMock('../backend/models/Participant', () => ({
      find: jest.fn().mockReturnValue({ lean: jest.fn().mockResolvedValue(participants) }),
      countDocuments: jest.fn().mockResolvedValue(participants.length),
    }));
    jest.doMock('../backend/models/Conference', () => ({
      findOne: jest.fn().mockReturnValue({ lean: jest.fn().mockResolvedValue({ code: 'C1', expectedParticipants: 50 }) }),
    }));
    jest.doMock('../backend/models/Counter', () => ({}));
    jest.doMock('nodemailer', () => ({ createTransport: jest.fn(() => ({ sendMail: jest.fn() })) }));

    const registerController = require('../backend/controllers/registerController');
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    await registerController.getStatsApi({ query: { conferenceCode: 'C1' } }, res);

    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      emailSentCount: 2,
      totalParticipants: 3,
      totalSource: 'participants',
    }));
  });

  test('F5: Participant model enforces unique participantId per conferenceCode', () => {
    const Participant = require('../backend/models/Participant');
    const participantIdPath = Participant.schema.path('participantId');
    expect(participantIdPath.options.required).toBe(true);
    expect(participantIdPath.options.index).toBe(true);
    expect(participantIdPath.options.unique).toBeUndefined();

    const indexes = Participant.schema.indexes();
    const compound = indexes.find(([fields, options]) => (
      fields.conferenceCode === 1 && fields.participantId === 1 && options && options.unique === true
    ));
    expect(compound).toBeTruthy();
  });

  test('F2: buildCommandPaletteItems filters admin-only actions when isAdmin is false', () => {
    const userItems = ux.buildCommandPaletteItems({ isAdmin: false, query: '' });
    const userIds = userItems.actions.map((item) => item.id);
    expect(userIds).not.toContain('action-bulk-email');
    expect(userIds).not.toContain('action-export-excel');
    expect(userIds).not.toContain('action-new-conference');
    expect(userIds).not.toContain('action-toggle-conference');
    expect(userIds).toContain('action-copy-link');

    const userSearchIds = [
      ...ux.buildCommandPaletteItems({ isAdmin: false, query: 'excel' }).actions,
      ...ux.buildCommandPaletteItems({ isAdmin: false, query: 'hội nghị' }).actions,
    ].map((item) => item.id);
    expect(userSearchIds).not.toContain('action-export-excel');
    expect(userSearchIds).not.toContain('action-new-conference');
    expect(userSearchIds).not.toContain('action-toggle-conference');

    const defaultItems = ux.buildCommandPaletteItems({ query: '' });
    const defaultIds = defaultItems.actions.map((item) => item.id);
    expect(defaultIds).toContain('action-bulk-email');
    expect(ux.buildCommandPaletteItems({ query: 'excel' }).actions.map((item) => item.id)).toContain('action-export-excel');
    expect(ux.buildCommandPaletteItems({ query: 'tạo hội nghị' }).actions.map((item) => item.id)).toContain('action-new-conference');
    expect(ux.buildCommandPaletteItems({ query: 'đóng / mở' }).actions.map((item) => item.id)).toContain('action-toggle-conference');
  });

  test('F2, F11, F17: adminController passes userRole, returns bulk stats, and guards duplicate email / validation error', async () => {
    jest.resetModules();
    const p1 = { _id: '507f1f77bcf86cd799439011', email: 'ok@example.com', conferenceCode: 'C1', emailSent: false, save: jest.fn().mockResolvedValue() };
    const p2 = { _id: '507f1f77bcf86cd799439012', email: 'fail@example.com', conferenceCode: 'C1', emailSent: false, save: jest.fn().mockResolvedValue() };
    const sendMail = jest.fn()
      .mockResolvedValueOnce({ messageId: 'm1' })
      .mockRejectedValueOnce(new Error('smtp fail'));

    const Participant = {
      find: jest.fn()
        .mockReturnValueOnce({ sort: jest.fn().mockResolvedValue([p1, p2]) })
        .mockResolvedValueOnce([p1, p2]),
      findById: jest.fn().mockResolvedValue(p1),
      findOne: jest.fn().mockResolvedValue({ _id: 'other' }),
      findByIdAndUpdate: jest.fn(),
    };
    const Conference = {
      find: jest.fn().mockReturnValue({ populate: jest.fn().mockReturnValue({ sort: jest.fn().mockResolvedValue([{ code: 'C1', isActive: true }]) }) }),
      findOne: jest.fn().mockResolvedValue({ code: 'C1', name: 'Conf 1' }),
    };

    jest.doMock('../backend/models/Participant', () => Participant);
    jest.doMock('../backend/models/Conference', () => Conference);
    jest.doMock('../backend/services/registrationEmail', () => ({
      isRegistrationEmailConfigured: jest.fn(() => true),
      sendRegistrationConfirmationEmail: sendMail,
    }));
    jest.spyOn(console, 'error').mockImplementation(() => {});

    const adminController = require('../backend/controllers/adminController');

    const renderRes = { render: jest.fn(), status: jest.fn().mockReturnThis(), send: jest.fn() };
    await adminController.showDashboard({ session: { username: 'mod', userRole: 'user' }, currentUser: { userRole: 'user' } }, renderRes);
    expect(renderRes.render).toHaveBeenCalledWith('admin/dashboard', expect.objectContaining({ userRole: 'user' }));

    const bulkRes = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    await adminController.sendBulkEmails({ body: { conferenceCode: 'C1' } }, bulkRes);
    expect(bulkRes.status).toHaveBeenCalledWith(200);
    expect(bulkRes.json).toHaveBeenCalledWith(expect.objectContaining({
      success: true,
      sentCount: 1,
      failedCount: 1,
      totalCount: 2,
      failedEmails: ['fail@example.com'],
    }));

    const dupRes = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    await adminController.updateParticipant(
      { params: { id: '507f1f77bcf86cd799439011' }, body: { email: 'DUP@EXAMPLE.COM' } },
      dupRes
    );
    expect(dupRes.status).toHaveBeenCalledWith(400);
    expect(dupRes.json).toHaveBeenCalledWith(expect.objectContaining({ success: false }));

    Participant.findOne.mockResolvedValue(null);
    const valErr = new Error('validation failed');
    valErr.name = 'ValidationError';
    Participant.findByIdAndUpdate.mockRejectedValue(valErr);
    const valRes = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    await adminController.updateParticipant(
      { params: { id: '507f1f77bcf86cd799439011' }, body: { email: 'valid@example.com' } },
      valRes
    );
    expect(valRes.status).toHaveBeenCalledWith(400);
    expect(valRes.json).toHaveBeenCalledWith(expect.objectContaining({ success: false }));
  });

  test('dashboard & layout templates contain Session 1 hardening guards', () => {
    const layoutSrc = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'views', 'layouts', 'admin.ejs'), 'utf8');
    const dashboardSrc = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'views', 'admin', 'dashboard.ejs'), 'utf8');

    expect(layoutSrc).toContain("const isAdmin = typeof userRole !== 'undefined' && userRole === 'admin';");
    expect(layoutSrc).toContain("item.href !== '/admin/users'");
    expect(layoutSrc).toContain("navItems.filter((item) => item.href !== '/admin/logout')");

    expect(dashboardSrc).toContain("const CURRENT_USER_IS_ADMIN = <%= isAdmin ? 'true' : 'false' %>;");
    expect(dashboardSrc).toContain('isAdmin: CURRENT_USER_IS_ADMIN');
    expect(dashboardSrc).toContain('realtimeRefreshTimer');
    expect(dashboardSrc).toContain('lastEmailSentCount');
    expect(dashboardSrc).toContain('bulkEmailDefaultConfirmLabel');
    expect(dashboardSrc).toContain('id="participant-role" name="role" class="admin-input"');
    expect(dashboardSrc).toContain('delete-error-msg');
    expect(dashboardSrc).toContain('copyResetTimer');
    expect(dashboardSrc).toContain('encodeURIComponent(conferenceCode)');
    expect(dashboardSrc).toContain('addTableActionListeners();');
  });
});
