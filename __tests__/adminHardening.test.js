describe('admin hardening fixes', () => {
  afterEach(() => {
    jest.resetModules();
    jest.dontMock('../backend/models/Participant');
    jest.dontMock('../backend/models/Conference');
    jest.dontMock('../backend/services/registrationEmail');
    jest.dontMock('../backend/controllers/speakerController');
  });

  test('isAuthenticated sets res.locals.username from req.session.username', () => {
    const adminController = require('../backend/controllers/adminController');
    const req = { session: { isAuthenticated: true, username: 'admin_vmmu' } };
    const res = { locals: {}, redirect: jest.fn() };
    const next = jest.fn();

    adminController.isAuthenticated(req, res, next);

    expect(res.locals.username).toBe('admin_vmmu');
    expect(next).toHaveBeenCalledTimes(1);
    expect(res.redirect).not.toHaveBeenCalled();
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
