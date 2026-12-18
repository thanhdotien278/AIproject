const fs = require('fs');
const os = require('os');
const path = require('path');
const mongoose = require('mongoose');

const Conference = require('../backend/models/Conference');
const {
  CONFERENCE_BACKGROUNDS_DIR,
  CONFERENCE_BACKGROUND_URL_PREFIX,
  MAX_BACKGROUND_IMAGE_SIZE_BYTES,
  resolveStoredBackgroundImagePath,
  validateUploadedBackgroundImageFile
} = require('../backend/middleware/conferenceDocumentUpload');

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
const JPEG_MAGIC = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);

describe('Conference backgroundImageUrl schema & homepage wiring', () => {
  const baseConference = {
    code: 'BKG1',
    name: 'Hội nghị Hình nền',
    startDate: new Date('2026-12-20T00:00:00Z'),
    endDate: new Date('2026-12-20T00:00:00Z'),
    time: '08:00 - 11:30',
    location: new mongoose.Types.ObjectId(),
    maxAttendees: 100
  };

  test('defaults backgroundImageUrl to empty string and accepts valid URL', () => {
    const confDefault = new Conference(baseConference);
    expect(confDefault.backgroundImageUrl).toBe('');
    expect(confDefault.validateSync()).toBeUndefined();

    const confWithBg = new Conference({
      ...baseConference,
      backgroundImageUrl: '/uploads/conference-backgrounds/hero.png'
    });
    expect(confWithBg.validateSync()).toBeUndefined();
    expect(confWithBg.backgroundImageUrl).toBe('/uploads/conference-backgrounds/hero.png');
  });

  test('homepage uses resolveHomepageConferenceAndBackdrop with Cache-Control no-store and backdropUrl fallback', () => {
    const serverSrc = fs.readFileSync(path.join(__dirname, '..', 'backend', 'server.js'), 'utf8');
    const indexSrc = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'views', 'index.ejs'), 'utf8');

    expect(serverSrc).toContain('resolveHomepageConferenceAndBackdrop');
    expect(serverSrc).toContain("res.set('Cache-Control', 'no-store')");
    expect(indexSrc).toContain('backdropUrl');
    expect(indexSrc).toContain('conference.backgroundImageUrl');
    expect(indexSrc).toContain("'/images/backdrop.jpg'");
    expect(indexSrc).toContain('onerror=');
  });

  test('resolveHomepageConferenceAndBackdrop prioritizes active conference, falls back to latest uploaded backdrop, and skips missing files', async () => {
    fs.mkdirSync(CONFERENCE_BACKGROUNDS_DIR, { recursive: true });
    const activeFile = `test-home-active-${Date.now()}.png`;
    const fallbackFile = `test-home-fallback-${Date.now()}.png`;
    const activePath = path.join(CONFERENCE_BACKGROUNDS_DIR, activeFile);
    const fallbackPath = path.join(CONFERENCE_BACKGROUNDS_DIR, fallbackFile);
    fs.writeFileSync(activePath, PNG_MAGIC);
    fs.writeFileSync(fallbackPath, PNG_MAGIC);

    try {
      const {
        DEFAULT_HOMEPAGE_BACKDROP_URL,
        resolveHomepageConferenceAndBackdrop
      } = require('../backend/services/homepageBackdrop');

      const buildQuery = (result) => ({
        sort: jest.fn().mockReturnValue({
          populate: jest.fn().mockResolvedValue(result),
          limit: jest.fn().mockReturnValue({
            select: jest.fn().mockReturnValue({
              lean: jest.fn().mockResolvedValue(result)
            })
          })
        })
      });

      // Case 1: Active conference has its own existing backdrop
      const Model1 = {
        findOne: jest.fn().mockReturnValueOnce(buildQuery({
          code: 'YDT5',
          isActive: true,
          backgroundImageUrl: `${CONFERENCE_BACKGROUND_URL_PREFIX}${activeFile}`
        })),
        find: jest.fn()
      };
      const res1 = await resolveHomepageConferenceAndBackdrop(Model1);
      expect(res1.conference.code).toBe('YDT5');
      expect(res1.backdropUrl).toBe(`${CONFERENCE_BACKGROUND_URL_PREFIX}${activeFile}`);

      // Case 2: Active conference (YDT5) has no backdrop, inactive conference (NCKH) has latest uploaded backdrop
      const Model2 = {
        findOne: jest.fn().mockReturnValueOnce(buildQuery({
          code: 'YDT5',
          isActive: true,
          backgroundImageUrl: ''
        })),
        find: jest.fn().mockReturnValueOnce(buildQuery([
          { backgroundImageUrl: `${CONFERENCE_BACKGROUND_URL_PREFIX}missing-file.png` },
          { backgroundImageUrl: `${CONFERENCE_BACKGROUND_URL_PREFIX}${fallbackFile}` }
        ]))
      };
      const res2 = await resolveHomepageConferenceAndBackdrop(Model2);
      expect(res2.conference.code).toBe('YDT5');
      expect(res2.backdropUrl).toBe(`${CONFERENCE_BACKGROUND_URL_PREFIX}${fallbackFile}`);

      // Case 3: No conference has a usable backdrop -> default /images/backdrop.jpg
      const Model3 = {
        findOne: jest.fn()
          .mockReturnValueOnce(buildQuery(null))
          .mockReturnValueOnce(buildQuery(null)),
        find: jest.fn().mockReturnValueOnce(buildQuery([]))
      };
      const res3 = await resolveHomepageConferenceAndBackdrop(Model3);
      expect(res3.conference).toBeNull();
      expect(res3.backdropUrl).toBe(DEFAULT_HOMEPAGE_BACKDROP_URL);
    } finally {
      if (fs.existsSync(activePath)) fs.unlinkSync(activePath);
      if (fs.existsSync(fallbackPath)) fs.unlinkSync(fallbackPath);
    }
  });
});

describe('conference background image validator & path safety', () => {
  let tmpDir;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'conf-bg-test-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  test('accepts genuine PNG/JPEG images and rejects spoofed/SVG/oversized files', async () => {
    const pngPath = path.join(tmpDir, 'bg.png');
    const jpgPath = path.join(tmpDir, 'bg.jpg');
    const spoofedPngPath = path.join(tmpDir, 'fake.png');
    const svgPath = path.join(tmpDir, 'icon.svg');

    fs.writeFileSync(pngPath, PNG_MAGIC);
    fs.writeFileSync(jpgPath, JPEG_MAGIC);
    fs.writeFileSync(spoofedPngPath, Buffer.from('<script>alert(1)</script>'));
    fs.writeFileSync(svgPath, Buffer.from('<svg></svg>'));

    const validPng = await validateUploadedBackgroundImageFile({
      originalname: 'backdrop.png',
      filename: 'stored-bg-1.png',
      path: pngPath,
      size: PNG_MAGIC.length
    });
    expect(validPng.valid).toBe(true);
    expect(validPng.backgroundImageUrl).toBe(`${CONFERENCE_BACKGROUND_URL_PREFIX}stored-bg-1.png`);

    const validJpg = await validateUploadedBackgroundImageFile({
      originalname: 'backdrop.jpg',
      filename: 'stored-bg-2.jpg',
      path: jpgPath,
      size: JPEG_MAGIC.length
    });
    expect(validJpg.valid).toBe(true);

    const fakeResult = await validateUploadedBackgroundImageFile({
      originalname: 'fake.png',
      filename: 'stored-fake.png',
      path: spoofedPngPath,
      size: 25
    });
    expect(fakeResult.valid).toBe(false);

    const svgResult = await validateUploadedBackgroundImageFile({
      originalname: 'icon.svg',
      filename: 'stored-icon.svg',
      path: svgPath,
      size: 11
    });
    expect(svgResult.valid).toBe(false);

    const oversizedResult = await validateUploadedBackgroundImageFile({
      originalname: 'big.png',
      filename: 'stored-big.png',
      path: pngPath,
      size: MAX_BACKGROUND_IMAGE_SIZE_BYTES + 1
    });
    expect(oversizedResult.valid).toBe(false);
  });

  test('prevents path traversal in resolveStoredBackgroundImagePath', () => {
    expect(resolveStoredBackgroundImagePath('/uploads/conference-backgrounds/hero.png'))
      .toBe(path.join(CONFERENCE_BACKGROUNDS_DIR, 'hero.png'));
    expect(resolveStoredBackgroundImagePath('/uploads/conference-backgrounds/../secret.png')).toBeNull();
    expect(resolveStoredBackgroundImagePath('/etc/passwd')).toBeNull();
    expect(resolveStoredBackgroundImagePath('..\\secret.png')).toBeNull();
    expect(resolveStoredBackgroundImagePath('')).toBeNull();
  });
});

describe('adminController conference background lifecycle', () => {
  afterEach(() => {
    jest.resetModules();
    jest.dontMock('../backend/models/Participant');
    jest.dontMock('../backend/models/User');
    jest.dontMock('../backend/models/Conference');
    jest.dontMock('../backend/models/Location');
    jest.dontMock('nodemailer');
    jest.dontMock('write-excel-file/universal');
  });

  test('saves backgroundImageUrl on create, cleans up on duplicate code, replaces/removes on update, and deletes on deleteConference', async () => {
    jest.resetModules();
    fs.mkdirSync(CONFERENCE_BACKGROUNDS_DIR, { recursive: true });
    const bgCreate = `test-bg-create-${Date.now()}.png`;
    const bgDup = `test-bg-dup-${Date.now()}.png`;
    const bgReplace = `test-bg-replace-${Date.now()}.png`;
    const bgCreatePath = path.join(CONFERENCE_BACKGROUNDS_DIR, bgCreate);
    const bgDupPath = path.join(CONFERENCE_BACKGROUNDS_DIR, bgDup);
    const bgReplacePath = path.join(CONFERENCE_BACKGROUNDS_DIR, bgReplace);
    fs.writeFileSync(bgCreatePath, PNG_MAGIC);
    fs.writeFileSync(bgDupPath, PNG_MAGIC);
    fs.writeFileSync(bgReplacePath, PNG_MAGIC);

    try {
      const savedConferences = [];
      const ConferenceMock = jest.fn().mockImplementation((data) => {
        const instance = {
          ...data,
          save: jest.fn().mockResolvedValue()
        };
        savedConferences.push(instance);
        return instance;
      });
      ConferenceMock.findOne = jest.fn()
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ code: 'DUP1' });

      const conferenceDoc = {
        _id: '507f1f77bcf86cd799439011',
        code: 'BKG2',
        name: 'Hội nghị B',
        startDate: new Date('2026-12-20'),
        endDate: new Date('2026-12-20'),
        time: '08:00 - 11:30',
        location: '507f1f77bcf86cd799439012',
        maxAttendees: 100,
        backgroundImageUrl: `${CONFERENCE_BACKGROUND_URL_PREFIX}${bgCreate}`,
        documents: [],
        speakers: [],
        save: jest.fn().mockResolvedValue()
      };
      ConferenceMock.findById = jest.fn().mockResolvedValue(conferenceDoc);
      ConferenceMock.findByIdAndDelete = jest.fn().mockResolvedValue(conferenceDoc);

      jest.doMock('../backend/models/Participant', () => ({ countDocuments: jest.fn().mockResolvedValue(0) }));
      jest.doMock('../backend/models/User', () => ({}));
      jest.doMock('../backend/models/Conference', () => ConferenceMock);
      jest.doMock('../backend/models/Location', () => ({}));
      jest.doMock('nodemailer', () => ({ createTransport: jest.fn(() => ({})) }));
      jest.doMock('write-excel-file/universal', () => jest.fn());

      const adminController = require('../backend/controllers/adminController');

      // 1. Create with backgroundImage
      const resCreate = { status: jest.fn().mockReturnThis(), json: jest.fn() };
      await adminController.createConference({
        body: {
          code: 'BKG2',
          name: 'Hội nghị B',
          startDate: '2026-12-20',
          endDate: '2026-12-20',
          time: '08:00 - 11:30',
          location: '507f1f77bcf86cd799439011',
          targetAudience: ['Sĩ quan']
        },
        files: {
          documents: [],
          speakerAvatars: [],
          backgroundImage: [{
            path: bgCreatePath,
            filename: bgCreate,
            validatedBackgroundImageUrl: `${CONFERENCE_BACKGROUND_URL_PREFIX}${bgCreate}`
          }]
        },
        flash: jest.fn()
      }, resCreate);

      expect(resCreate.status).toHaveBeenCalledWith(201);
      expect(savedConferences[0].backgroundImageUrl).toBe(`${CONFERENCE_BACKGROUND_URL_PREFIX}${bgCreate}`);

      // 2. Duplicate code cleans up uploaded background file
      const resDup = { status: jest.fn().mockReturnThis(), json: jest.fn() };
      await adminController.createConference({
        body: {
          code: 'DUP1',
          name: 'Hội nghị Trùng',
          startDate: '2026-12-20',
          endDate: '2026-12-20',
          time: '08:00 - 11:30',
          location: '507f1f77bcf86cd799439011'
        },
        files: {
          documents: [],
          speakerAvatars: [],
          backgroundImage: [{
            path: bgDupPath,
            filename: bgDup,
            validatedBackgroundImageUrl: `${CONFERENCE_BACKGROUND_URL_PREFIX}${bgDup}`
          }]
        },
        flash: jest.fn()
      }, resDup);

      expect(resDup.status).toHaveBeenCalledWith(400);
      expect(fs.existsSync(bgDupPath)).toBe(false);

      // 3. Update without new file preserves existing backgroundImageUrl
      const resKeep = { status: jest.fn().mockReturnThis(), json: jest.fn() };
      await adminController.updateConference({
        params: { id: '507f1f77bcf86cd799439011' },
        body: { name: 'Hội nghị B' },
        files: { documents: [], speakerAvatars: [], backgroundImage: [] },
        flash: jest.fn()
      }, resKeep);
      expect(resKeep.status).toHaveBeenCalledWith(200);
      expect(conferenceDoc.backgroundImageUrl).toBe(`${CONFERENCE_BACKGROUND_URL_PREFIX}${bgCreate}`);
      expect(fs.existsSync(bgCreatePath)).toBe(true);

      // 4. Update with replacement background deletes old file from disk
      const resReplace = { status: jest.fn().mockReturnThis(), json: jest.fn() };
      await adminController.updateConference({
        params: { id: '507f1f77bcf86cd799439011' },
        body: { name: 'Hội nghị B' },
        files: {
          documents: [],
          speakerAvatars: [],
          backgroundImage: [{
            path: bgReplacePath,
            filename: bgReplace,
            validatedBackgroundImageUrl: `${CONFERENCE_BACKGROUND_URL_PREFIX}${bgReplace}`
          }]
        },
        flash: jest.fn()
      }, resReplace);
      expect(resReplace.status).toHaveBeenCalledWith(200);
      expect(conferenceDoc.backgroundImageUrl).toBe(`${CONFERENCE_BACKGROUND_URL_PREFIX}${bgReplace}`);
      expect(fs.existsSync(bgCreatePath)).toBe(false);
      expect(fs.existsSync(bgReplacePath)).toBe(true);

      // 5. Delete conference removes remaining background image
      const resDelete = { status: jest.fn().mockReturnThis(), json: jest.fn() };
      await adminController.deleteConference({
        params: { id: '507f1f77bcf86cd799439011' },
        flash: jest.fn()
      }, resDelete);
      expect(resDelete.status).toHaveBeenCalledWith(200);
      expect(fs.existsSync(bgReplacePath)).toBe(false);
    } finally {
      if (fs.existsSync(bgCreatePath)) fs.unlinkSync(bgCreatePath);
      if (fs.existsSync(bgDupPath)) fs.unlinkSync(bgDupPath);
      if (fs.existsSync(bgReplacePath)) fs.unlinkSync(bgReplacePath);
    }
  });
});
