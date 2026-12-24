const fs = require('fs');
const path = require('path');
const ejs = require('ejs');

jest.mock('../backend/models/Participant', () => ({
  find: jest.fn(),
  countDocuments: jest.fn(),
  findById: jest.fn(),
  findByIdAndUpdate: jest.fn(),
  findByIdAndDelete: jest.fn(),
  deleteMany: jest.fn(),
}));

jest.mock('../backend/models/Conference', () => ({
  find: jest.fn(),
  findOne: jest.fn(),
}));

jest.mock('../backend/models/User', () => ({
  findById: jest.fn(),
}));

const Participant = require('../backend/models/Participant');
const Conference = require('../backend/models/Conference');
const adminController = require('../backend/controllers/adminController');

const dashboardPath = path.join(__dirname, '..', 'frontend', 'views', 'admin', 'dashboard.ejs');
const layoutPath = path.join(__dirname, '..', 'frontend', 'views', 'layouts', 'admin.ejs');
const cssPath = path.join(__dirname, '..', 'frontend', 'public', 'css', 'admin-premium.css');

const dashboardSrc = fs.readFileSync(dashboardPath, 'utf8');
const layoutSrc = fs.readFileSync(layoutPath, 'utf8');
const cssSrc = fs.readFileSync(cssPath, 'utf8');

describe('Admin Dashboard Session 10 Polish (F13, F19, F21, dynamic <title>)', () => {
  test('F13: eliminates leaked blue-* classes and clips #participant-modal to 4-corner rounded-2xl', () => {
    const blueUtilityRegex = /\b(?:ring|bg|text|border|focus:border|focus-visible:ring)-blue-[0-9]+/;
    expect(dashboardSrc).not.toMatch(blueUtilityRegex);
    expect(layoutSrc).not.toMatch(blueUtilityRegex);

    expect(dashboardSrc).toContain(
      '<div class="ux-modal-panel bg-white rounded-2xl max-w-3xl w-full mx-4 max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">'
    );
    expect(dashboardSrc).toContain('class="overflow-y-auto px-6 py-4 flex-1 min-h-0"');
    expect(dashboardSrc).toContain('id="participant-speech" name="speech" class="form-checkbox h-4 w-4 rounded border-slate-300 text-teal-600 accent-teal-600');
  });

  test('F19: uses neutral multi-org fallbacks, omits unconfigured contact email, and styles <code> in Help modal', () => {
    const originalEnv = { ...process.env };
    try {
      delete process.env.ORG_NAME;
      delete process.env.ORG_SHORT_NAME;
      delete process.env.ORG_LOGO;
      delete process.env.ORG_CONTACT_EMAIL;
      delete process.env.ORG_INTERNAL_LABEL;
      delete process.env.ORG_INTERNAL_SHORT_LABEL;
      delete process.env.ORG_INTERNAL_KEYWORD;

      const defaults = adminController._getOrgBrand();
      expect(defaults.name).toBe('Quản Trị Hội Nghị');
      expect(defaults.contactEmail).toBe('');
      expect(defaults.internalLabel).toBe('Đại biểu nội bộ');
      expect(defaults.internalShortLabel).toBe('Nội bộ');

      process.env.ORG_SHORT_NAME = 'Hội Thảo Quốc Tế';
      expect(adminController._getOrgBrand().name).toBe('Hội Thảo Quốc Tế');

      process.env.ORG_NAME = 'Ban Tổ Chức A';
      process.env.ORG_CONTACT_EMAIL = 'support@example.org';
      process.env.ORG_INTERNAL_LABEL = 'Đại biểu Bệnh viện A';
      const custom = adminController._getOrgBrand();
      expect(custom.name).toBe('Ban Tổ Chức A');
      expect(custom.contactEmail).toBe('support@example.org');
      expect(custom.internalLabel).toBe('Đại biểu Bệnh viện A');
    } finally {
      process.env = originalEnv;
    }

    expect(layoutSrc).not.toContain('Quản Trị Hội Nghị VMMU');
    expect(layoutSrc).not.toContain('Thanhdt@vmmu.edu.vn');
    expect(dashboardSrc).not.toContain('Đại biểu Học viện');

    const renderedLayoutDefault = ejs.render(layoutSrc, {
      body: '<p>Test</p>',
      currentPath: '/admin/dashboard',
      username: 'admin',
      userRole: 'admin',
      orgBrand: { name: 'Quản Trị Hội Nghị', logo: '/images/HVQYicon.png', contactEmail: '' },
    });
    expect(renderedLayoutDefault).toContain('Quản Trị Hội Nghị');
    expect(renderedLayoutDefault).not.toContain('Thanhdt@vmmu.edu.vn');
    expect(renderedLayoutDefault).not.toMatch(/Quản Trị Hội Nghị\s*-\s*</);

    const renderedLayoutWithEmail = ejs.render(layoutSrc, {
      body: '<p>Test</p>',
      currentPath: '/admin/dashboard',
      username: 'admin',
      userRole: 'admin',
      orgBrand: { name: 'Ban Tổ Chức A', logo: '/images/HVQYicon.png', contactEmail: 'ops@example.org' },
    });
    expect(renderedLayoutWithEmail).toContain('Ban Tổ Chức A - ops@example.org');

    expect(dashboardSrc).toMatch(/<code class="ux-inline-code ux-font-mono[^>]*>\/qrcode<\/code>/);
    expect(cssSrc).toContain('#dashboard-help-modal code');
    expect(cssSrc).toContain('[data-theme="dark"] #dashboard-help-modal code');
  });

  test('F21: gives desktop header clearance for sidebar toggle and stretches sidebar divider full height', () => {
    expect(layoutSrc).toContain('class="ux-sidebar-sticky flex flex-col flex-1 min-h-0"');
    expect(layoutSrc).toContain('w-full px-3 sm:px-6 md:pl-8 lg:pl-9 py-2.5 sm:py-3');
    expect(cssSrc).toContain('align-self: stretch;');
    expect(cssSrc).toContain('min-height: 100vh;');
    expect(cssSrc).toContain('.ux-sidebar-sticky {');
    expect(cssSrc).toContain('max-height: 100vh;');
  });

  test('Dynamic <title>: sets conference-scoped title on SSR and client conference switch', async () => {
    const originalEnv = { ...process.env };
    try {
      delete process.env.ORG_NAME;
      delete process.env.ORG_SHORT_NAME;

      Conference.find.mockReturnValue({
        populate: jest.fn().mockReturnValue({
          sort: jest.fn().mockResolvedValue([
            { code: 'YDT1', name: 'Hội nghị Y dược', isActive: true, startDate: new Date('2026-10-01') },
          ]),
        }),
      });
      Participant.find.mockReturnValue({
        sort: jest.fn().mockResolvedValue([]),
      });

      const req = {
        query: {},
        session: { username: 'admin', userRole: 'admin' },
        currentUser: { userRole: 'admin' },
      };
      const res = {
        render: jest.fn(),
        status: jest.fn().mockReturnThis(),
        send: jest.fn(),
      };

      await adminController.showDashboard(req, res);

      expect(res.render).toHaveBeenCalledWith(
        'admin/dashboard',
        expect.objectContaining({
          title: 'Bảng Điều Khiển (YDT1) — Quản Trị Hội Nghị',
        })
      );
    } finally {
      process.env = originalEnv;
    }

    expect(dashboardSrc).toContain('function updateDashboardDocumentTitle(conferenceCode)');
    expect(dashboardSrc).toContain('`Bảng Điều Khiển (${cleanCode}) — ${DASHBOARD_ORG_BRAND_TITLE}`');
    expect(dashboardSrc).toContain('`Bảng Điều Khiển — ${DASHBOARD_ORG_BRAND_TITLE}`');
    expect(dashboardSrc).toContain('updateDashboardDocumentTitle(conferenceCode);');
    expect(dashboardSrc).toContain('updateDashboardDocumentTitle(conferenceSelect ? conferenceSelect.value : \'\');');
  });
});
