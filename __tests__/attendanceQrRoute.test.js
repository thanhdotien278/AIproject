jest.mock('../backend/models/Conference', () => ({
  findOne: jest.fn(),
}));

jest.mock('qrcode', () => ({
  toBuffer: jest.fn(async () => Buffer.from('qr')),
}));

jest.mock('sharp', () => jest.fn(() => {
  throw new Error('skip logo overlay');
}));

const fs = require('fs');
const path = require('path');
const Conference = require('../backend/models/Conference');
const QRCode = require('qrcode');
const router = require('../backend/routes/attendanceQr');

const attendanceQrHandler = router.stack.find(layer => layer.route?.path === '/api/attendance-qr')
  .route.stack[0].handle;
const qrPageHandler = router.stack.find(layer => layer.route?.path === '/qrcode')
  .route.stack[0].handle;

function vietnamTimeMs(year, month, day, hour, minute, second = 0) {
  return Date.UTC(year, month - 1, day, hour, minute, second) - 7 * 60 * 60 * 1000;
}

function buildConference(overrides = {}) {
  return {
    code: 'QR01',
    isActive: true,
    startDate: new Date('2026-07-01T00:00:00.000Z'),
    time: '08:00 - 17:00',
    qrConfig: {
      availableFromAt: new Date(vietnamTimeMs(2026, 7, 1, 7, 45)),
      availableDurationMinutes: 1,
      rotationTtlSeconds: 10,
    },
    ...overrides,
  };
}

async function invokeAttendanceQr(query = { code: 'QR01' }) {
  const req = {
    query,
    protocol: 'http',
    get: jest.fn(() => 'localhost:3100'),
  };
  const res = {
    statusCode: 200,
    headers: {},
    set: jest.fn((key, value) => {
      res.headers[key] = value;
      return res;
    }),
    status: jest.fn(code => {
      res.statusCode = code;
      return res;
    }),
    json: jest.fn(body => {
      res.body = body;
      return res;
    }),
  };

  await attendanceQrHandler(req, res);
  return res;
}

describe('attendance QR API window behavior', () => {
  const originalBaseUrl = process.env.BASE_URL;

  beforeEach(() => {
    process.env.BASE_URL = 'http://example.test';
    jest.spyOn(Date, 'now').mockReturnValue(vietnamTimeMs(2026, 7, 1, 7, 45, 5));
    Conference.findOne.mockResolvedValue(buildConference());
  });

  afterEach(() => {
    Date.now.mockRestore();
    process.env.BASE_URL = originalBaseUrl;
    jest.clearAllMocks();
  });

  test('returns configured rotation metadata and QR payload during the window', async () => {
    const res = await invokeAttendanceQr();

    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({
      success: true,
      state: 'available',
      conferenceCode: 'QR01',
      source: 'qrConfig.availableFromAt',
      rotationTtlSeconds: 10,
      ttlMs: 10000,
      ttlSeconds: 10,
    });
    expect(res.body.qrCodeDataUrl).toMatch(/^data:image\/png;base64,/);
    expect(res.body.checkinUrl).toContain('/qr/checkin?token=');
    expect(res.body.token).toBeTruthy();
    expect(QRCode.toBuffer).toHaveBeenCalledTimes(1);
    expect(QRCode.toBuffer).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ width: 900 }),
    );
  });

  test('before the window returns not_available_yet and no QR payload', async () => {
    Date.now.mockReturnValue(vietnamTimeMs(2026, 7, 1, 7, 44, 59));

    const res = await invokeAttendanceQr();

    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({
      success: true,
      state: 'not_available_yet',
      message: 'Chưa đến thời gian mở QR Check-in',
    });
    expect(res.body).not.toHaveProperty('qrCodeDataUrl');
    expect(res.body).not.toHaveProperty('checkinUrl');
    expect(res.body).not.toHaveProperty('token');
    expect(QRCode.toBuffer).not.toHaveBeenCalled();
  });

  test('after the window returns window_closed and no QR payload', async () => {
    Date.now.mockReturnValue(vietnamTimeMs(2026, 7, 1, 7, 46, 1));

    const res = await invokeAttendanceQr();

    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({
      success: true,
      state: 'window_closed',
      message: 'Đã hết thời gian đăng ký',
    });
    expect(res.body).not.toHaveProperty('qrCodeDataUrl');
    expect(res.body).not.toHaveProperty('checkinUrl');
    expect(res.body).not.toHaveProperty('token');
    expect(QRCode.toBuffer).not.toHaveBeenCalled();
  });

  test('unknown conference does not issue QR', async () => {
    Conference.findOne.mockResolvedValue(null);

    const res = await invokeAttendanceQr();

    expect(res.statusCode).toBe(404);
    expect(res.body).toMatchObject({
      success: false,
      state: 'conference_not_found',
    });
    expect(res.body).not.toHaveProperty('qrCodeDataUrl');
    expect(QRCode.toBuffer).not.toHaveBeenCalled();
  });

  test('inactive conference does not issue QR', async () => {
    Conference.findOne.mockResolvedValue(buildConference({ isActive: false }));

    const res = await invokeAttendanceQr();

    expect(res.statusCode).toBe(403);
    expect(res.body).toMatchObject({
      success: false,
      state: 'conference_inactive',
    });
    expect(res.body).not.toHaveProperty('qrCodeDataUrl');
    expect(QRCode.toBuffer).not.toHaveBeenCalled();
  });

  test('missing availableFromAt does not issue QR', async () => {
    Conference.findOne.mockResolvedValue(buildConference({ qrConfig: undefined }));

    const res = await invokeAttendanceQr();

    expect(res.statusCode).toBe(400);
    expect(res.body).toMatchObject({
      success: false,
      state: 'invalid_config',
      rotationTtlSeconds: 30,
    });
    expect(res.body).not.toHaveProperty('qrCodeDataUrl');
    expect(QRCode.toBuffer).not.toHaveBeenCalled();
  });

  test('defaults check-in URL port to 3100 when BASE_URL and PORT are unset', async () => {
    const originalPort = process.env.PORT;
    const originalNodeEnv = process.env.NODE_ENV;
    delete process.env.BASE_URL;
    delete process.env.PORT;
    process.env.NODE_ENV = 'development';

    try {
      const res = await invokeAttendanceQr();

      expect(res.statusCode).toBe(200);
      expect(res.body.checkinUrl).toMatch(/^http:\/\/[^/]+:3100\/qr\/checkin\?token=/);
    } finally {
      if (originalPort === undefined) {
        delete process.env.PORT;
      } else {
        process.env.PORT = originalPort;
      }
      if (originalNodeEnv === undefined) {
        delete process.env.NODE_ENV;
      } else {
        process.env.NODE_ENV = originalNodeEnv;
      }
    }
  });
});

describe('/qrcode page fallback and view behavior', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  async function invokeQrPage(query = {}) {
    const req = { query };
    const res = {
      render: jest.fn((view, locals) => {
        res.rendered = { view, locals };
        return res;
      }),
    };
    await qrPageHandler(req, res);
    return res;
  }

  test('falls back to the active conference code when query code is missing or ALL', async () => {
    Conference.findOne.mockResolvedValue({ code: 'QR01' });

    const missingCodeRes = await invokeQrPage({});
    expect(Conference.findOne).toHaveBeenCalledWith(
      { isActive: true },
      'code',
      { sort: { createdAt: -1 } },
    );
    expect(missingCodeRes.rendered).toEqual({
      view: 'qrcode',
      locals: { defaultConferenceCode: 'QR01', layout: false },
    });

    const allCodeRes = await invokeQrPage({ code: 'all' });
    expect(allCodeRes.rendered).toEqual({
      view: 'qrcode',
      locals: { defaultConferenceCode: 'QR01', layout: false },
    });
  });

  test('skips active conference lookup when query code is provided', async () => {
    const res = await invokeQrPage({ code: 'CUSTOM' });

    expect(Conference.findOne).not.toHaveBeenCalled();
    expect(res.rendered).toEqual({
      view: 'qrcode',
      locals: { defaultConferenceCode: '', layout: false },
    });
  });

  test('renders empty defaultConferenceCode when no conference is active', async () => {
    Conference.findOne.mockResolvedValue(null);

    const res = await invokeQrPage({});

    expect(res.rendered).toEqual({
      view: 'qrcode',
      locals: { defaultConferenceCode: '', layout: false },
    });
  });

  test('qrcode.ejs uses data-default-code, displays API message, and hides broken image', () => {
    const src = fs.readFileSync(path.join(__dirname, '../frontend/views/qrcode.ejs'), 'utf8');

    expect(src).toContain('data-default-code=');
    expect(src).toContain('data?.message');
    expect(src).toContain('qrCodeElement.style.display = \'none\'');
    expect(src).not.toContain('<img id="qr-code" class="qr-code" src=""');
  });

  test('qrcode.ejs sizes QR to viewport height and links to /dashboard', () => {
    const src = fs.readFileSync(path.join(__dirname, '../frontend/views/qrcode.ejs'), 'utf8');

    expect(src).not.toContain('max-width: 400px');
    expect(src).not.toContain('max-height: 400px');
    expect(src).toMatch(/\.qr-container\s*\{[^}]*height:\s*100dvh;/s);
    expect(src).toContain('min(100cqw, 100cqh)');
    expect(src).toContain('id="open-dashboard-link"');
    expect(src).toContain('href="/dashboard"');
  });
});
