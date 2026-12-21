const path = require('path');
const ejs = require('ejs');

function createMockRes() {
  return {
    status: jest.fn().mockReturnThis(),
    json: jest.fn()
  };
}

describe('adminController.login session regeneration', () => {
  afterEach(() => {
    jest.resetModules();
    jest.dontMock('../backend/models/User');
    jest.restoreAllMocks();
  });

  test('regenerates session before assigning auth fields, saves, and returns 200', async () => {
    const mockUser = {
      _id: 'user-123',
      username: 'admin1',
      userRole: 'admin',
      sessionVersion: 3,
      comparePassword: jest.fn().mockResolvedValue(true)
    };

    jest.doMock('../backend/models/User', () => ({
      findOne: jest.fn().mockResolvedValue(mockUser)
    }));

    const adminController = require('../backend/controllers/adminController');
    const events = [];
    const oldSession = {
      id: 'old-sid',
      regenerate: jest.fn((cb) => {
        events.push({
          step: 'regenerate',
          isAuthenticatedBefore: oldSession.isAuthenticated,
          userIdBefore: oldSession.userId,
          usernameBefore: oldSession.username,
          userRoleBefore: oldSession.userRole,
          sessionVersionBefore: oldSession.sessionVersion
        });
        req.session = newSession;
        cb(null);
      })
    };
    const newSession = {
      id: 'new-sid',
      save: jest.fn((cb) => {
        events.push({
          step: 'save',
          isAuthenticated: newSession.isAuthenticated,
          userId: newSession.userId,
          username: newSession.username,
          userRole: newSession.userRole,
          sessionVersion: newSession.sessionVersion
        });
        cb(null);
      })
    };

    const req = {
      body: { username: 'admin1', password: 'secret' },
      session: oldSession
    };
    const res = createMockRes();

    await adminController.login(req, res);

    expect(oldSession.regenerate).toHaveBeenCalledTimes(1);
    expect(newSession.save).toHaveBeenCalledTimes(1);
    expect(events).toEqual([
      {
        step: 'regenerate',
        isAuthenticatedBefore: undefined,
        userIdBefore: undefined,
        usernameBefore: undefined,
        userRoleBefore: undefined,
        sessionVersionBefore: undefined
      },
      {
        step: 'save',
        isAuthenticated: true,
        userId: 'user-123',
        username: 'admin1',
        userRole: 'admin',
        sessionVersion: 3
      }
    ]);
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({
      success: true,
      redirectUrl: '/admin/dashboard'
    });
  });

  test('returns 500 and does not authenticate when session regeneration fails', async () => {
    const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const mockUser = {
      _id: 'user-123',
      username: 'admin1',
      userRole: 'admin',
      sessionVersion: 2,
      comparePassword: jest.fn().mockResolvedValue(true)
    };

    jest.doMock('../backend/models/User', () => ({
      findOne: jest.fn().mockResolvedValue(mockUser)
    }));

    const adminController = require('../backend/controllers/adminController');
    const session = {
      regenerate: jest.fn((cb) => cb(new Error('regenerate failed'))),
      save: jest.fn((cb) => cb(null))
    };
    const req = {
      body: { username: 'admin1', password: 'secret' },
      session
    };
    const res = createMockRes();

    await adminController.login(req, res);

    expect(session.regenerate).toHaveBeenCalledTimes(1);
    expect(session.save).not.toHaveBeenCalled();
    expect(session.isAuthenticated).toBeUndefined();
    expect(session.userId).toBeUndefined();
    expect(session.username).toBeUndefined();
    expect(session.userRole).toBeUndefined();
    expect(session.sessionVersion).toBeUndefined();
    expect(consoleErrorSpy).toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message: 'An error occurred during login'
    });
  });
});

describe('thankyou.ejs XSS escaping', () => {
  test('escapes HTML and script breakout payloads in participant fields', async () => {
    const templatePath = path.join(__dirname, '../frontend/views/thankyou.ejs');
    const scriptBreakout = '</script><script>alert(1)</script>';
    const imgPayload = '<img src=x onerror=alert(1)>';

    const html = await ejs.renderFile(templatePath, {
      contentFor: () => '',
      conference: {
        code: 'CONF2026',
        name: 'Safe Conference',
        startDate: '2026-07-01T00:00:00.000Z',
        time: '08:00',
        mainSpeaker: 'Dr. Test',
        description: 'Description'
      },
      participant: {
        name: scriptBreakout,
        email: 'user@example.com',
        phone: '0123456789',
        workunit: imgPayload,
        feedback: `${scriptBreakout}\n${imgPayload}`,
        questions: `${imgPayload}\n${scriptBreakout}`,
        registrationDate: '2026-07-01T00:00:00.000Z'
      },
      registrationFields: ['name', 'email', 'phone', 'workunit', 'feedback', 'questions'],
      participantId: '0001',
      formattedDates: '01/07/2026',
      locationName: 'Main Hall',
      locationAddress: '123 Test Street'
    });

    expect(html).not.toContain('</script><script>');
    expect(html).not.toContain('<img src=x onerror=alert(1)>');
    expect(html).toContain('&lt;/script&gt;&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(html).toContain('\\u003c/script\\u003e\\u003cscript\\u003ealert(1)\\u003c/script\\u003e');
    expect(html).toContain('\\u003cimg src=x onerror=alert(1)\\u003e');
  });
});
