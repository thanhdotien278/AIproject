const fs = require('fs');
const path = require('path');
const ejs = require('ejs');

const CONFERENCES_VIEW_PATH = path.join(
  __dirname,
  '..',
  'frontend',
  'views',
  'admin',
  'conferences.ejs'
);

function renderConferencesHtml(locals = {}) {
  const rawTemplate = fs.readFileSync(CONFERENCES_VIEW_PATH, 'utf8');
  return ejs.render(
    rawTemplate,
    {
      contentFor: () => '',
      conferences: [],
      locations: [],
      participantCountByCode: {},
      success_msg: [],
      error_msg: [],
      error: [],
      ...locals
    },
    { filename: CONFERENCES_VIEW_PATH }
  );
}

describe('Conferences operational controls (F4)', () => {
  const activeConf = {
    _id: '64b000000000000000000201',
    name: 'Hội nghị Khoa học Y dược 2026',
    code: 'YDT1',
    startDate: new Date('2026-07-01T00:00:00.000Z'),
    endDate: new Date('2026-07-01T00:00:00.000Z'),
    time: '08:00 - 11:30',
    location: { name: 'Hội trường A1' },
    maxAttendees: 200,
    expectedParticipants: 150,
    isActive: true,
    documents: [],
    speakers: []
  };

  const closedConf = {
    _id: '64b000000000000000000202',
    name: 'Hội thảo Tim mạch Can thiệp',
    code: 'TM02',
    startDate: new Date('2026-08-12T00:00:00.000Z'),
    endDate: new Date('2026-08-12T00:00:00.000Z'),
    time: '13:30 - 16:30',
    location: { name: 'Giảng đường B2' },
    maxAttendees: 120,
    expectedParticipants: 0,
    isActive: false,
    documents: [],
    speakers: []
  };

  test('renders search/status filter toolbar with counts, aria-pressed, and dedicated filtered empty state', () => {
    const html = renderConferencesHtml({
      conferences: [activeConf, closedConf],
      participantCountByCode: { YDT1: 30, TM02: 5 },
      userRole: 'admin'
    });

    expect(html).toContain('id="conferences-toolbar"');
    expect(html).toContain('id="conference-search-input"');
    expect(html).toContain('id="conference-search-clear-btn"');
    expect(html).toContain('id="conferences-filter-summary"');
    expect(html).toContain('Hiển thị 2 / 2 hội nghị');

    expect(html).toMatch(/data-status-filter="all"[^>]*aria-pressed="true"/);
    expect(html).toMatch(/data-status-filter="active"[^>]*aria-pressed="false"/);
    expect(html).toMatch(/data-status-filter="closed"[^>]*aria-pressed="false"/);
    expect(html).toContain('data-filter-count="all">2<');
    expect(html).toContain('data-filter-count="active">1<');
    expect(html).toContain('data-filter-count="closed">1<');

    expect(html).toContain('id="conferences-filter-empty"');
    expect(html).toContain('id="conferences-reset-filters-btn"');
    expect(html).toContain('Xóa bộ lọc');
  });

  test('omits search/filter toolbar and filtered empty state when conference list is truly empty', () => {
    const emptyHtml = renderConferencesHtml({ conferences: [] });

    expect(emptyHtml).not.toContain('id="conferences-toolbar"');
    expect(emptyHtml).not.toContain('id="conferences-filter-empty"');
    expect(emptyHtml).toContain('Chưa có hội nghị nào được tạo.');
  });

  test('renders explicit Đang mở and Đã đóng badges plus symmetrical filter attributes on both desktop and mobile views', () => {
    const html = renderConferencesHtml({
      conferences: [activeConf, closedConf],
      userRole: 'admin'
    });

    const tableHtml = html.match(/<table id="conferences-table"[\s\S]*?<\/table>/)?.[0] || '';
    const mobileHtml = html.match(
      /<div id="conferences-mobile-list"[\s\S]*?<\/div>\s*<!-- Add\/Edit Conference Modal/
    )?.[0] || '';

    [tableHtml, mobileHtml].forEach((section) => {
      expect(section).toContain('data-conference-code="YDT1"');
      expect(section).toContain('data-conference-status="active"');
      expect(section).toContain('data-conference-search="hội nghị khoa học y dược 2026 ydt1 hội trường a1"');
      expect(section).toContain('data-conference-code="TM02"');
      expect(section).toContain('data-conference-status="closed"');
      expect(section).toContain('data-conference-search="hội thảo tim mạch can thiệp tm02 giảng đường b2"');
      expect(section).toContain('data-status-badge-label>Đang mở<');
      expect(section).toContain('data-status-badge-label>Đã đóng<');
    });
  });

  test('renders working Dashboard and QR shortcuts plus role-gated registration toggle buttons on both views', () => {
    const adminHtml = renderConferencesHtml({
      conferences: [activeConf, closedConf],
      userRole: 'admin'
    });

    const tableHtml = adminHtml.match(/<table id="conferences-table"[\s\S]*?<\/table>/)?.[0] || '';
    const mobileHtml = adminHtml.match(
      /<div id="conferences-mobile-list"[\s\S]*?<\/div>\s*<!-- Add\/Edit Conference Modal/
    )?.[0] || '';

    [tableHtml, mobileHtml].forEach((section) => {
      expect(section).toContain('href="/admin/dashboard?conferenceCode=YDT1"');
      expect(section).toContain('href="/admin/dashboard?conferenceCode=TM02"');
      expect(section).toContain('href="/qrcode?code=YDT1"');
      expect(section).toContain('href="/qrcode?code=TM02"');
      expect(section).toContain('target="_blank"');
      expect(section).toContain('rel="noopener noreferrer"');
      expect(section).toMatch(/class="[^"]*toggle-registration-btn[^"]*"[\s\S]*?data-code="YDT1"[\s\S]*?data-active="true"/);
      expect(section).toMatch(/class="[^"]*toggle-registration-btn[^"]*"[\s\S]*?data-code="TM02"[\s\S]*?data-active="false"/);
    });

    // Non-admin users do not see admin-only registration toggle buttons
    const staffHtml = renderConferencesHtml({
      conferences: [activeConf, closedConf],
      userRole: 'user'
    });
    const staffTableHtml = staffHtml.match(/<table id="conferences-table"[\s\S]*?<\/table>/)?.[0] || '';
    const staffMobileHtml = staffHtml.match(
      /<div id="conferences-mobile-list"[\s\S]*?<\/div>\s*<!-- Add\/Edit Conference Modal/
    )?.[0] || '';
    expect(staffTableHtml).not.toContain('toggle-registration-btn');
    expect(staffMobileHtml).not.toContain('toggle-registration-btn');
    expect(staffTableHtml).toContain('href="/admin/dashboard?conferenceCode=YDT1"');
    expect(staffTableHtml).toContain('href="/qrcode?code=YDT1"');
    expect(staffMobileHtml).toContain('href="/admin/dashboard?conferenceCode=YDT1"');
    expect(staffMobileHtml).toContain('href="/qrcode?code=YDT1"');
  });

  test('client script wires toggle API with readAdminJsonResponse, single-active DOM sync, and Vietnamese-friendly search', () => {
    const rawTemplate = fs.readFileSync(CONFERENCES_VIEW_PATH, 'utf8');

    expect(rawTemplate).toContain('/admin/api/conferences/${encodeURIComponent(code)}/${action}');
    expect(rawTemplate).toContain('const parsed = await readAdminJsonResponse(response);');
    expect(rawTemplate).toContain('syncConferenceStatusInDom(code, nextIsActive);');
    expect(rawTemplate).toContain(".normalize('NFD')");
    expect(rawTemplate).toContain(".replace(/đ/g, 'd')");
  });
});

describe('Backend dashboard conferenceCode query & toggle registration endpoints (F4)', () => {
  afterEach(() => {
    jest.resetModules();
    jest.dontMock('../backend/models/Conference');
    jest.dontMock('../backend/models/Participant');
  });

  test('showDashboard selects conference requested via req.query.conferenceCode when valid', async () => {
    jest.resetModules();

    const conferences = [
      { code: 'YDT1', name: 'Hội nghị YDT1', isActive: true },
      { code: 'TM02', name: 'Hội thảo TM02', isActive: false }
    ];
    const tmParticipants = [
      { _id: 'p2', name: 'Trần Văn B', conferenceCode: 'TM02', emailSent: false, workunit: 'Bệnh viện 103' }
    ];

    const Conference = {
      find: jest.fn().mockReturnValue({
        populate: jest.fn().mockReturnValue({
          sort: jest.fn().mockResolvedValue(conferences)
        })
      })
    };
    const Participant = {
      find: jest.fn().mockReturnValue({
        sort: jest.fn().mockResolvedValue(tmParticipants)
      })
    };

    jest.doMock('../backend/models/Conference', () => Conference);
    jest.doMock('../backend/models/Participant', () => Participant);

    const adminController = require('../backend/controllers/adminController');
    const req = {
      query: { conferenceCode: 'tm02' },
      session: { username: 'admin', userRole: 'admin' }
    };
    const res = {
      render: jest.fn(),
      status: jest.fn().mockReturnThis(),
      send: jest.fn()
    };

    await adminController.showDashboard(req, res);

    expect(Participant.find).toHaveBeenCalledWith({ conferenceCode: 'TM02' });
    expect(res.render).toHaveBeenCalledWith(
      'admin/dashboard',
      expect.objectContaining({
        selectedConferenceCode: 'TM02',
        participants: tmParticipants
      })
    );
  });

  test('activateConference enforces single-active invariant and deactivateConference closes active conference', async () => {
    jest.resetModules();

    const targetConf = {
      code: 'TM02',
      name: 'Hội thảo Tim mạch',
      isActive: false,
      save: jest.fn().mockResolvedValue(true)
    };
    const Conference = {
      updateMany: jest.fn().mockResolvedValue({ modifiedCount: 1 }),
      findOne: jest.fn().mockResolvedValue(targetConf)
    };

    jest.doMock('../backend/models/Conference', () => Conference);

    const adminController = require('../backend/controllers/adminController');
    const mockRes = () => {
      const res = {};
      res.status = jest.fn().mockReturnValue(res);
      res.json = jest.fn().mockReturnValue(res);
      return res;
    };

    const activateRes = mockRes();
    await adminController.activateConference({ params: { conferenceCode: 'TM02' } }, activateRes);

    expect(Conference.updateMany).toHaveBeenCalledWith({}, { isActive: false });
    expect(targetConf.isActive).toBe(true);
    expect(targetConf.save).toHaveBeenCalledTimes(1);
    expect(activateRes.status).toHaveBeenCalledWith(200);
    expect(activateRes.json).toHaveBeenCalledWith(
      expect.objectContaining({ success: true })
    );

    const deactivateRes = mockRes();
    await adminController.deactivateConference({ params: { conferenceCode: 'TM02' } }, deactivateRes);

    expect(targetConf.isActive).toBe(false);
    expect(targetConf.save).toHaveBeenCalledTimes(2);
    expect(deactivateRes.status).toHaveBeenCalledWith(200);
    expect(deactivateRes.json).toHaveBeenCalledWith(
      expect.objectContaining({ success: true })
    );
  });
});
