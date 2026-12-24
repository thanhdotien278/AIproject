const fs = require('fs');
const path = require('path');
const adminController = require('../backend/controllers/adminController');

describe('Admin Dashboard Session 2 UX (F3, F4, F7, F8, F13, F15, F21)', () => {
  const dashboardSrc = fs.readFileSync(
    path.join(__dirname, '..', 'frontend', 'views', 'admin', 'dashboard.ejs'),
    'utf8'
  );
  const layoutSrc = fs.readFileSync(
    path.join(__dirname, '..', 'frontend', 'views', 'layouts', 'admin.ejs'),
    'utf8'
  );
  const cssSrc = fs.readFileSync(
    path.join(__dirname, '..', 'frontend', 'public', 'css', 'admin-premium.css'),
    'utf8'
  );
  const controllerSrc = fs.readFileSync(
    path.join(__dirname, '..', 'backend', 'controllers', 'adminController.js'),
    'utf8'
  );

  test('F3: removes duplicate #filter-audience dropdown while preserving KPI filters and distilled quick chips', () => {
    expect(dashboardSrc).not.toContain('id="filter-audience"');
    expect(dashboardSrc).not.toContain('getElementById(\'filter-audience\')');
    ['lunch', 'dinner', 'transport', 'hocvien', 'donvingoai'].forEach((key) => {
      expect(dashboardSrc).toContain(`data-kpi-filter="${key}"`);
      expect(dashboardSrc).not.toContain(`data-quick-chip="${key}"`);
    });
    expect(dashboardSrc).not.toContain('data-quick-chip="all"');
    expect(dashboardSrc).toContain('data-quick-chip="speech"');
  });

  test('F13: adds #reset-filters-btn synced with active filter state', () => {
    expect(dashboardSrc).toContain('id="reset-filters-btn"');
    expect(dashboardSrc).toContain('function syncResetFiltersButton()');
    expect(dashboardSrc).toContain("resetFiltersToolbarBtn.classList.toggle('hidden', !hasActiveFilter)");
  });

  test('F15: adds #zero-conference-empty-state and hides KPI grid + participants card when no conference exists', () => {
    expect(dashboardSrc).toContain('id="zero-conference-empty-state"');
    expect(dashboardSrc).toContain('id="kpi-grid"');
    expect(dashboardSrc).toContain('id="empty-state-new-conference-btn"');
    expect(dashboardSrc).toContain('function syncConferenceSectionsVisibility(hasConference)');
  });

  test('F21: removes dead #alert-container markup and duplicate modal backdrop click listeners', () => {
    expect(dashboardSrc).not.toContain('id="alert-container"');
    expect(dashboardSrc).not.toContain('getElementById(\'alert-container\')');
    expect(dashboardSrc).not.toContain('if (e.target === toggleConferenceModal)');
    expect(dashboardSrc).not.toContain('if (e.target === participantModal)');
    expect(dashboardSrc).not.toContain('if (e.target === bulkEmailModal');
  });

  test('F7 & F8: defines dark/light pastel tokens, aligns primary button to teal accent, keeps scale(1.12), removes extra .btn', () => {
    [
      '--ux-emerald-soft-bg',
      '--ux-teal-soft-bg',
      '--ux-blue-soft-bg',
      '--ux-indigo-soft-bg',
      '--ux-amber-soft-bg',
      '--ux-red-soft-bg',
      '--ux-readonly-bg',
    ].forEach((token) => {
      expect(cssSrc).toContain(token);
    });
    expect(cssSrc).toContain('[data-theme="dark"] .bg-emerald-50');
    expect(cssSrc).toContain('[data-theme="dark"] .bg-blue-50\\/50');
    expect(cssSrc).toContain('[data-theme="dark"] .bg-indigo-50\\/50');
    expect(cssSrc).toContain('[data-theme="dark"] input[readonly]');
    expect(cssSrc).toContain('.admin-shell .admin-btn-primary');
    expect(cssSrc).toContain('scale(1.12)');
    expect(dashboardSrc).not.toContain('ux-btn-press btn h-10');
  });

  test('F4: externalizes org defaults via env with neutral multi-org fallbacks and KPI classification tooltips', () => {
    const originalEnv = { ...process.env };
    try {
      delete process.env.ORG_NAME;
      delete process.env.ORG_SHORT_NAME;
      delete process.env.ORG_LOGO;
      delete process.env.ORG_CONTACT_EMAIL;
      delete process.env.ORG_INTERNAL_LABEL;
      delete process.env.ORG_INTERNAL_SHORT_LABEL;
      delete process.env.ORG_INTERNAL_KEYWORD;

      expect(adminController._getOrgBrand()).toEqual({
        name: 'Quản Trị Hội Nghị',
        logo: '/images/HVQYicon.png',
        contactEmail: '',
        internalLabel: 'Đại biểu nội bộ',
        internalShortLabel: 'Nội bộ',
        internalKeyword: 'học viện',
      });

      process.env.ORG_NAME = 'Custom Conf Admin';
      process.env.ORG_LOGO = '/images/custom.png';
      process.env.ORG_CONTACT_EMAIL = 'admin@example.org';
      process.env.ORG_INTERNAL_LABEL = 'Đại biểu Nội bộ';
      process.env.ORG_INTERNAL_SHORT_LABEL = 'Nội bộ';
      process.env.ORG_INTERNAL_KEYWORD = 'Bệnh Viện A';

      expect(adminController._getOrgBrand()).toEqual({
        name: 'Custom Conf Admin',
        logo: '/images/custom.png',
        contactEmail: 'admin@example.org',
        internalLabel: 'Đại biểu Nội bộ',
        internalShortLabel: 'Nội bộ',
        internalKeyword: 'bệnh viện a',
      });
    } finally {
      process.env = originalEnv;
    }

    expect(controllerSrc).toContain('orgBrand.internalKeyword');
    expect(controllerSrc).toContain('res.locals.orgBrand = getOrgBrand();');
    expect(layoutSrc).toContain('layoutOrgBrand.logo');
    expect(layoutSrc).toContain('layoutOrgBrand.contactEmail');
    expect(dashboardSrc).toContain("title=\"Tính các đại biểu có đơn vị công tác chứa '<%= orgInternalKeyword %>'\"");
    expect(dashboardSrc).toContain("title=\"Tính các đại biểu có đơn vị công tác không chứa '<%= orgInternalKeyword %>'\"");
  });
});
