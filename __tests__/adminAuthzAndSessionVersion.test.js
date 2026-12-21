function createMockRes() {
  return {
    locals: {},
    status: jest.fn().mockReturnThis(),
    json: jest.fn(),
    send: jest.fn(),
    redirect: jest.fn()
  };
}

function mockUserQuery(result) {
  return {
    select: jest.fn().mockResolvedValue(result)
  };
}

describe('admin authorization and sessionVersion invalidation', () => {
  afterEach(() => {
    jest.resetModules();
    jest.dontMock('../backend/models/User');
    jest.dontMock('../backend/controllers/speakerController');
    jest.dontMock('../backend/middleware/conferenceDocumentUpload');
  });

  describe('requireRole', () => {
    test('blocks receptionist with 403 JSON on API request and 403 response on HTML request', () => {
      const adminController = require('../backend/controllers/adminController');
      const guard = adminController.requireRole('admin');

      const apiReq = {
        currentUser: { userRole: 'receptionist' },
        path: '/api/users',
        originalUrl: '/admin/api/users',
        method: 'GET',
        headers: { accept: 'application/json' }
      };
      const apiRes = createMockRes();
      const apiNext = jest.fn();

      guard(apiReq, apiRes, apiNext);

      expect(apiNext).not.toHaveBeenCalled();
      expect(apiRes.status).toHaveBeenCalledWith(403);
      expect(apiRes.json).toHaveBeenCalledWith({
        success: false,
        message: 'Bạn không có quyền thực hiện thao tác này.'
      });

      const htmlReq = {
        session: { userRole: 'receptionist' },
        path: '/users',
        originalUrl: '/admin/users',
        method: 'GET',
        headers: { accept: 'text/html' }
      };
      const htmlRes = createMockRes();
      const htmlNext = jest.fn();

      guard(htmlReq, htmlRes, htmlNext);

      expect(htmlNext).not.toHaveBeenCalled();
      expect(htmlRes.status).toHaveBeenCalledWith(403);
      expect(htmlRes.send).toHaveBeenCalledWith('Bạn không có quyền thực hiện thao tác này.');
    });

    test('allows admin for both API and HTML requests', () => {
      const adminController = require('../backend/controllers/adminController');
      const guard = adminController.requireRole('admin');

      const req = {
        currentUser: { userRole: 'admin' },
        path: '/users',
        originalUrl: '/admin/users',
        method: 'GET',
        headers: { accept: 'text/html' }
      };
      const res = createMockRes();
      const next = jest.fn();

      guard(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      expect(res.status).not.toHaveBeenCalled();
    });
  });

  describe('isAuthenticated session invalidation', () => {
    test('rejects deleted user', async () => {
      jest.doMock('../backend/models/User', () => ({
        findById: jest.fn(() => mockUserQuery(null)),
        findOne: jest.fn(() => mockUserQuery(null))
      }));

      const adminController = require('../backend/controllers/adminController');
      const destroy = jest.fn((cb) => cb && cb());
      const req = {
        session: { isAuthenticated: true, userId: 'u1', username: 'staff1', sessionVersion: 0, destroy },
        path: '/api/users',
        originalUrl: '/admin/api/users',
        method: 'GET',
        headers: { accept: 'application/json' }
      };
      const res = createMockRes();
      const next = jest.fn();

      await adminController.isAuthenticated(req, res, next);

      expect(next).not.toHaveBeenCalled();
      expect(destroy).toHaveBeenCalled();
      expect(req.session.isAuthenticated).toBe(false);
      expect(res.status).toHaveBeenCalledWith(401);
    });

    test('rejects renamed user', async () => {
      jest.doMock('../backend/models/User', () => ({
        findById: jest.fn(() => mockUserQuery({
          _id: 'u1',
          username: 'new_name',
          userRole: 'admin',
          sessionVersion: 0
        }))
      }));

      const adminController = require('../backend/controllers/adminController');
      const destroy = jest.fn((cb) => cb && cb());
      const req = {
        session: { isAuthenticated: true, userId: 'u1', username: 'old_name', sessionVersion: 0, destroy },
        path: '/dashboard',
        originalUrl: '/admin/dashboard',
        method: 'GET',
        headers: { accept: 'text/html' }
      };
      const res = createMockRes();
      const next = jest.fn();

      await adminController.isAuthenticated(req, res, next);

      expect(next).not.toHaveBeenCalled();
      expect(destroy).toHaveBeenCalled();
      expect(res.redirect).toHaveBeenCalledWith('/admin/login');
    });

    test('rejects mismatched sessionVersion', async () => {
      jest.doMock('../backend/models/User', () => ({
        findById: jest.fn(() => mockUserQuery({
          _id: 'u1',
          username: 'admin1',
          userRole: 'admin',
          sessionVersion: 2
        }))
      }));

      const adminController = require('../backend/controllers/adminController');
      const destroy = jest.fn((cb) => cb && cb());
      const req = {
        session: { isAuthenticated: true, userId: 'u1', username: 'admin1', sessionVersion: 1, destroy },
        path: '/api/users',
        originalUrl: '/admin/api/users',
        method: 'GET',
        headers: { accept: 'application/json' }
      };
      const res = createMockRes();
      const next = jest.fn();

      await adminController.isAuthenticated(req, res, next);

      expect(next).not.toHaveBeenCalled();
      expect(destroy).toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(401);
    });
  });

  describe('user lifecycle sessionVersion rules', () => {
    test('createUser defaults to user role and isAdmin false', async () => {
      let savedUser = null;
      const UserMock = jest.fn(function (data) {
        Object.assign(this, data);
        this._id = 'u-new';
        this.createdAt = new Date();
        this.save = jest.fn(async () => {
          savedUser = this;
        });
      });
      UserMock.findOne = jest.fn().mockResolvedValue(null);

      jest.doMock('../backend/models/User', () => UserMock);
      const adminController = require('../backend/controllers/adminController');

      const req = { body: { username: 'new_staff', password: 'secret' } };
      const res = createMockRes();

      await adminController.createUser(req, res);

      expect(res.status).toHaveBeenCalledWith(201);
      expect(savedUser.userRole).toBe('user');
      expect(savedUser.isAdmin).toBe(false);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
        success: true,
        user: expect.objectContaining({ userRole: 'user', isAdmin: false })
      }));
    });

    test.each([
      { label: 'password change', body: { password: 'new-password' } },
      { label: 'username change', body: { username: 'renamed_user' } },
      { label: 'role change', body: { userRole: 'receptionist' } }
    ])('updateUser increments sessionVersion on $label', async ({ body }) => {
      const user = {
        _id: 'u1',
        username: 'admin1',
        userRole: 'admin',
        isAdmin: true,
        sessionVersion: 3,
        save: jest.fn().mockResolvedValue(undefined)
      };

      jest.doMock('../backend/models/User', () => ({
        findById: jest.fn().mockResolvedValue(user),
        findOne: jest.fn().mockResolvedValue(null)
      }));

      const adminController = require('../backend/controllers/adminController');
      const res = createMockRes();

      await adminController.updateUser({ params: { id: 'u1' }, body }, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(user.sessionVersion).toBe(4);
      expect(user.save).toHaveBeenCalledTimes(1);
    });

    test('updateSettings increments sessionVersion on password change and updates current session', async () => {
      const user = {
        _id: 'u1',
        username: 'admin1',
        fullName: 'Admin',
        email: 'admin@example.com',
        bio: '',
        sessionVersion: 1,
        comparePassword: jest.fn().mockResolvedValue(true),
        save: jest.fn().mockResolvedValue(undefined)
      };

      jest.doMock('../backend/models/User', () => ({
        findOne: jest.fn().mockResolvedValue(user)
      }));

      const adminController = require('../backend/controllers/adminController');
      const req = {
        session: { username: 'admin1', sessionVersion: 1 },
        body: { currentPassword: 'old', password: 'new' }
      };
      const res = createMockRes();

      await adminController.updateSettings(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(user.sessionVersion).toBe(2);
      expect(req.session.sessionVersion).toBe(2);
    });
  });

  describe('route wiring', () => {
    function getRouteHandlers(router, method, routePath) {
      const layer = router.stack.find(
        (item) => item.route && item.route.path === routePath && item.route.methods[method]
      );
      return layer ? layer.route.stack.map((s) => s.handle) : null;
    }

    function hasAdminRoleGuard(router, method, routePath) {
      const handlers = getRouteHandlers(router, method, routePath);
      if (!handlers) return false;
      return handlers.some((fn) => {
        if (typeof fn !== 'function') return false;
        let allowed = false;
        const mockRes = createMockRes();
        fn(
          {
            currentUser: { userRole: 'receptionist' },
            path: routePath,
            originalUrl: `/admin${routePath}`,
            method: method.toUpperCase(),
            headers: { accept: 'application/json' }
          },
          mockRes,
          () => {
            allowed = true;
          }
        );
        return !allowed && mockRes.status.mock.calls.some((call) => call[0] === 403);
      });
    }

    test('mounts requireRole("admin") on privileged admin routes', () => {
      jest.doMock('../backend/controllers/speakerController', () => ({
        showSpeakersPage: jest.fn(),
        uploadAvatar: jest.fn((req, res, next) => next()),
        createSpeaker: jest.fn(),
        updateSpeaker: jest.fn(),
        deleteSpeaker: jest.fn()
      }));
      jest.doMock('../backend/middleware/conferenceDocumentUpload', () => ({
        uploadConferenceDocuments: jest.fn((req, res, next) => next()),
        CONFERENCE_SPEAKER_AVATAR_URL_PREFIX: '/avatars/',
        CONFERENCE_BACKGROUND_URL_PREFIX: '/backgrounds/',
        cleanupUploadedFiles: jest.fn(),
        removeStoredDocumentFile: jest.fn(),
        removeStoredSpeakerAvatarFile: jest.fn(),
        removeStoredBackgroundImageFile: jest.fn(),
        resolveStoredDocumentPath: jest.fn()
      }));

      const adminRouter = require('../backend/routes/admin');
      const privilegedAdminRoutes = [
        ['get', '/users'],
        ['get', '/api/users'],
        ['post', '/api/users'],
        ['put', '/api/users/:id'],
        ['delete', '/api/users/:id'],
        ['get', '/export'],
        ['post', '/send-bulk-emails'],
        ['post', '/conferences/create'],
        ['post', '/conferences/update/:id'],
        ['delete', '/conferences/delete/:id'],
        ['post', '/api/conferences/:conferenceCode/activate'],
        ['post', '/api/conferences/:conferenceCode/deactivate'],
        ['post', '/locations'],
        ['put', '/locations/:id'],
        ['delete', '/locations/:id'],
        ['delete', '/api/participants/:id']
      ];

      for (const [method, routePath] of privilegedAdminRoutes) {
        expect(hasAdminRoleGuard(adminRouter, method, routePath)).toBe(true);
      }

      const speakerRouter = require('../backend/routes/speaker');
      const mutatingSpeakerRoutes = [
        ['post', '/add'],
        ['post', '/update/:id'],
        ['post', '/delete/:id'],
        ['get', '/delete/:id']
      ];

      for (const [method, routePath] of mutatingSpeakerRoutes) {
        expect(hasAdminRoleGuard(speakerRouter, method, routePath)).toBe(true);
      }
    });
  });
});
