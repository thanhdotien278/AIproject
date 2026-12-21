const fs = require('fs');
const path = require('path');

function createMockRes() {
  return {
    locals: {},
    status: jest.fn().mockReturnThis(),
    json: jest.fn(),
    send: jest.fn()
  };
}

describe('Security Fix 3: sameSite session cookie & admin CSRF protection', () => {
  afterEach(() => {
    jest.resetModules();
    jest.dontMock('../backend/models/User');
    jest.dontMock('../backend/controllers/speakerController');
    jest.dontMock('../backend/middleware/conferenceDocumentUpload');
  });

  test('backend/server.js configures httpOnly: true and sameSite: "lax" on session cookie', () => {
    const serverSource = fs.readFileSync(path.join(__dirname, '../backend/server.js'), 'utf8');
    expect(serverSource).toMatch(/cookie:\s*\{[\s\S]*httpOnly:\s*true[\s\S]*sameSite:\s*'lax'[\s\S]*secure:\s*process\.env\.NODE_ENV\s*===\s*'production'[\s\S]*\}/);
  });

  describe('adminCsrf middleware', () => {
    test('ensureCsrfToken generates a 64-char hex token once, reuses it, and exposes res.locals.csrfToken', () => {
      const { ensureCsrfToken } = require('../backend/middleware/adminCsrf');
      const session = {};
      const req = { session };
      const res1 = createMockRes();
      const next1 = jest.fn();

      ensureCsrfToken(req, res1, next1);

      expect(next1).toHaveBeenCalledTimes(1);
      expect(session.csrfToken).toMatch(/^[a-f0-9]{64}$/);
      expect(res1.locals.csrfToken).toBe(session.csrfToken);

      const firstToken = session.csrfToken;
      const res2 = createMockRes();
      const next2 = jest.fn();

      ensureCsrfToken(req, res2, next2);

      expect(next2).toHaveBeenCalledTimes(1);
      expect(session.csrfToken).toBe(firstToken);
      expect(res2.locals.csrfToken).toBe(firstToken);
    });

    test.each(['GET', 'HEAD', 'OPTIONS'])('verifyCsrfToken allows safe method %s without a token', (method) => {
      const { verifyCsrfToken } = require('../backend/middleware/adminCsrf');
      const req = { method, session: {}, headers: {}, body: {} };
      const res = createMockRes();
      const next = jest.fn();

      verifyCsrfToken(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      expect(res.status).not.toHaveBeenCalled();
    });

    test.each(['POST', 'PUT', 'DELETE'])('verifyCsrfToken rejects %s with missing or wrong token', (method) => {
      const { verifyCsrfToken, generateCsrfToken } = require('../backend/middleware/adminCsrf');
      const validToken = generateCsrfToken();

      const apiReq = {
        method,
        path: '/api/users',
        originalUrl: '/admin/api/users',
        headers: { accept: 'application/json' },
        session: { csrfToken: validToken },
        body: {}
      };
      const apiRes = createMockRes();
      const apiNext = jest.fn();

      verifyCsrfToken(apiReq, apiRes, apiNext);

      expect(apiNext).not.toHaveBeenCalled();
      expect(apiRes.status).toHaveBeenCalledWith(403);
      expect(apiRes.json).toHaveBeenCalledWith({
        success: false,
        message: 'CSRF token không hợp lệ hoặc đã hết hạn. Vui lòng tải lại trang.'
      });

      const htmlReq = {
        method: 'POST',
        path: '/speakers/delete/123',
        originalUrl: '/admin/speakers/delete/123',
        headers: { accept: 'text/html', 'x-csrf-token': 'bad-token' },
        session: { csrfToken: validToken },
        body: {}
      };
      const htmlRes = createMockRes();
      const htmlNext = jest.fn();

      verifyCsrfToken(htmlReq, htmlRes, htmlNext);

      expect(htmlNext).not.toHaveBeenCalled();
      expect(htmlRes.status).toHaveBeenCalledWith(403);
      expect(htmlRes.send).toHaveBeenCalledWith('CSRF token không hợp lệ hoặc đã hết hạn. Vui lòng tải lại trang.');
    });

    test('verifyCsrfToken accepts matching token via X-CSRF-Token header or req.body._csrf', () => {
      const { verifyCsrfToken, generateCsrfToken } = require('../backend/middleware/adminCsrf');
      const token = generateCsrfToken();

      const headerNext = jest.fn();
      verifyCsrfToken(
        {
          method: 'POST',
          headers: { 'x-csrf-token': token },
          session: { csrfToken: token },
          body: {}
        },
        createMockRes(),
        headerNext
      );
      expect(headerNext).toHaveBeenCalledTimes(1);

      const bodyNext = jest.fn();
      verifyCsrfToken(
        {
          method: 'POST',
          headers: {},
          session: { csrfToken: token },
          body: { _csrf: token }
        },
        createMockRes(),
        bodyNext
      );
      expect(bodyNext).toHaveBeenCalledTimes(1);
    });
  });

  test('adminController.login assigns a fresh csrfToken after regenerating session', async () => {
    const mockUser = {
      _id: 'u1',
      username: 'admin1',
      userRole: 'admin',
      sessionVersion: 0,
      comparePassword: jest.fn().mockResolvedValue(true)
    };
    jest.doMock('../backend/models/User', () => ({
      findOne: jest.fn().mockResolvedValue(mockUser)
    }));

    const adminController = require('../backend/controllers/adminController');
    const oldToken = 'a'.repeat(64);
    const newSession = { save: jest.fn((cb) => cb(null)) };
    const req = {
      body: { username: 'admin1', password: 'secret' },
      session: {
        csrfToken: oldToken,
        regenerate: jest.fn((cb) => {
          req.session = newSession;
          cb(null);
        })
      }
    };
    const res = createMockRes();

    await adminController.login(req, res);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(newSession.csrfToken).toMatch(/^[a-f0-9]{64}$/);
    expect(newSession.csrfToken).not.toBe(oldToken);
  });

  describe('route wiring', () => {
    function getRouteHandlers(router, method, routePath) {
      const layer = router.stack.find(
        (item) => item.route && item.route.path === routePath && item.route.methods[method]
      );
      return layer ? layer.route.stack.map((s) => s.handle) : null;
    }

    test('mounts ensureCsrfToken and wires verifyCsrfToken on mutating admin/speaker routes (after multer)', () => {
      const uploadConferenceDocuments = jest.fn((req, res, next) => next());
      const uploadAvatar = jest.fn((req, res, next) => next());

      jest.doMock('../backend/middleware/conferenceDocumentUpload', () => ({
        uploadConferenceDocuments,
        CONFERENCE_SPEAKER_AVATAR_URL_PREFIX: '/avatars/',
        CONFERENCE_BACKGROUND_URL_PREFIX: '/backgrounds/',
        cleanupUploadedFiles: jest.fn(),
        removeStoredDocumentFile: jest.fn(),
        removeStoredSpeakerAvatarFile: jest.fn(),
        removeStoredBackgroundImageFile: jest.fn(),
        resolveStoredDocumentPath: jest.fn()
      }));
      jest.doMock('../backend/controllers/speakerController', () => ({
        showSpeakersPage: jest.fn(),
        uploadAvatar,
        createSpeaker: jest.fn(),
        updateSpeaker: jest.fn(),
        deleteSpeaker: jest.fn()
      }));

      const { ensureCsrfToken, verifyCsrfToken } = require('../backend/middleware/adminCsrf');
      const adminRouter = require('../backend/routes/admin');
      const speakerRouter = require('../backend/routes/speaker');

      expect(adminRouter.stack.some((layer) => layer.handle === ensureCsrfToken)).toBe(true);

      const adminMutatingRoutes = [
        ['post', '/login'],
        ['post', '/send-email/:participantId'],
        ['post', '/send-bulk-emails'],
        ['post', '/settings'],
        ['post', '/conferences/create'],
        ['post', '/conferences/update/:id'],
        ['delete', '/conferences/delete/:id'],
        ['post', '/locations'],
        ['put', '/locations/:id'],
        ['delete', '/locations/:id'],
        ['post', '/api/users'],
        ['put', '/api/users/:id'],
        ['delete', '/api/users/:id'],
        ['post', '/api/conferences/:conferenceCode/activate'],
        ['post', '/api/conferences/:conferenceCode/deactivate'],
        ['put', '/api/participants/:id'],
        ['delete', '/api/participants/:id'],
        ['post', '/api/participants/:participantId/send-email']
      ];

      for (const [method, routePath] of adminMutatingRoutes) {
        const handlers = getRouteHandlers(adminRouter, method, routePath);
        expect(handlers).toContain(verifyCsrfToken);
      }

      for (const routePath of ['/conferences/create', '/conferences/update/:id']) {
        const handlers = getRouteHandlers(adminRouter, 'post', routePath);
        expect(handlers.indexOf(verifyCsrfToken)).toBeGreaterThan(handlers.indexOf(uploadConferenceDocuments));
      }

      const speakerMutatingRoutes = [
        ['post', '/add'],
        ['post', '/update/:id'],
        ['post', '/delete/:id']
      ];

      for (const [method, routePath] of speakerMutatingRoutes) {
        const handlers = getRouteHandlers(speakerRouter, method, routePath);
        expect(handlers).toContain(verifyCsrfToken);
      }

      for (const routePath of ['/add', '/update/:id']) {
        const handlers = getRouteHandlers(speakerRouter, 'post', routePath);
        expect(handlers.indexOf(verifyCsrfToken)).toBeGreaterThan(handlers.indexOf(uploadAvatar));
      }
    });
  });

  test('admin EJS views include CSRF meta tag, fetch wrapper, login header, and speaker hidden _csrf inputs', () => {
    const layoutSource = fs.readFileSync(path.join(__dirname, '../frontend/views/layouts/admin.ejs'), 'utf8');
    const speakersSource = fs.readFileSync(path.join(__dirname, '../frontend/views/admin/speakers.ejs'), 'utf8');
    const loginSource = fs.readFileSync(path.join(__dirname, '../frontend/views/admin/login.ejs'), 'utf8');

    expect(layoutSource).toContain('<meta name="csrf-token"');
    expect(layoutSource).toContain('window.fetch = function');
    expect(layoutSource).toContain('X-CSRF-Token');

    expect(speakersSource).toMatch(/<form id="speakerForm"[\s\S]*?<input type="hidden" name="_csrf"/);
    expect(speakersSource).toMatch(/<form id="deleteSpeakerForm"[\s\S]*?<input type="hidden" name="_csrf"/);

    expect(loginSource).toContain('<meta name="csrf-token"');
    expect(loginSource).toContain("'X-CSRF-Token': csrfToken");
  });
});
