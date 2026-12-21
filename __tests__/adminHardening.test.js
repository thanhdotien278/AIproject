describe('admin hardening fixes', () => {
  afterEach(() => {
    jest.resetModules();
    jest.dontMock('../backend/models/User');
    jest.dontMock('../backend/models/Participant');
    jest.dontMock('../backend/models/Conference');
    jest.dontMock('../backend/services/registrationEmail');
    jest.dontMock('../backend/controllers/speakerController');
  });

  test('isAuthenticated sets res.locals.username from verified User record', async () => {
    const user = {
      _id: '507f1f77bcf86cd799439011',
      username: 'admin_vmmu',
      userRole: 'admin',
      isAdmin: true,
      sessionVersion: 0
    };
    jest.doMock('../backend/models/User', () => ({
      findOne: jest.fn(() => ({ select: jest.fn().mockResolvedValue(user) })),
      findById: jest.fn(() => ({ select: jest.fn().mockResolvedValue(user) }))
    }));

    const adminController = require('../backend/controllers/adminController');
    const req = { session: { isAuthenticated: true, username: 'admin_vmmu', sessionVersion: 0 } };
    const res = { locals: {}, redirect: jest.fn() };
    const next = jest.fn();

    await adminController.isAuthenticated(req, res, next);

    expect(res.locals.username).toBe('admin_vmmu');
    expect(res.locals.userRole).toBe('admin');
    expect(req.currentUser).toBe(user);
    expect(next).toHaveBeenCalledTimes(1);
    expect(res.redirect).not.toHaveBeenCalled();
  });

  test('isAuthenticated returns 401 JSON for unauthenticated API/AJAX requests and redirects HTML requests', async () => {
    const adminController = require('../backend/controllers/adminController');

    const apiReq = {
      session: {},
      path: '/api/conferences/123',
      originalUrl: '/admin/api/conferences/123',
      method: 'GET',
      headers: { accept: 'application/json' }
    };
    const apiRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
      redirect: jest.fn()
    };
    const apiNext = jest.fn();

    await adminController.isAuthenticated(apiReq, apiRes, apiNext);

    expect(apiNext).not.toHaveBeenCalled();
    expect(apiRes.redirect).not.toHaveBeenCalled();
    expect(apiRes.status).toHaveBeenCalledWith(401);
    expect(apiRes.json).toHaveBeenCalledWith(expect.objectContaining({
      success: false,
      authRequired: true,
      loginUrl: '/admin/login'
    }));

    const pageReq = {
      session: {},
      path: '/conferences',
      originalUrl: '/admin/conferences',
      method: 'GET',
      headers: { accept: 'text/html,application/xhtml+xml' }
    };
    const pageRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
      redirect: jest.fn()
    };
    const pageNext = jest.fn();

    await adminController.isAuthenticated(pageReq, pageRes, pageNext);

    expect(pageNext).not.toHaveBeenCalled();
    expect(pageRes.status).not.toHaveBeenCalled();
    expect(pageRes.redirect).toHaveBeenCalledWith('/admin/login');
  });

  test('sendBulkEmails filters pending participants by req.body.conferenceCode', async () => {
    jest.resetModules();

    const Participant = {
      find: jest.fn().mockResolvedValue([]),
    };
    const Conference = {
      findOne: jest.fn(),
    };

    jest.doMock('../backend/models/Participant', () => Participant);
    jest.doMock('../backend/models/Conference', () => Conference);
    jest.doMock('../backend/services/registrationEmail', () => ({
      isRegistrationEmailConfigured: jest.fn(() => true),
      sendRegistrationConfirmationEmail: jest.fn(),
    }));

    const adminController = require('../backend/controllers/adminController');
    const res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };

    await adminController.sendBulkEmails({ body: { conferenceCode: 'YDT1' } }, res);

    expect(Participant.find).toHaveBeenCalledWith({
      emailSent: false,
      conferenceCode: 'YDT1',
    });
    expect(res.status).toHaveBeenCalledWith(200);
  });

  test('speaker router registers POST /delete/:id', () => {
    jest.resetModules();
    const deleteSpeaker = jest.fn();
    jest.doMock('../backend/controllers/speakerController', () => ({
      showSpeakersPage: jest.fn(),
      uploadAvatar: jest.fn((req, res, next) => next()),
      createSpeaker: jest.fn(),
      updateSpeaker: jest.fn(),
      deleteSpeaker,
    }));

    const speakerRouter = require('../backend/routes/speaker');
    const hasPostDelete = speakerRouter.stack.some(
      (layer) =>
        layer.route &&
        layer.route.path === '/delete/:id' &&
        layer.route.methods.post === true
    );

    expect(hasPostDelete).toBe(true);
  });
});
