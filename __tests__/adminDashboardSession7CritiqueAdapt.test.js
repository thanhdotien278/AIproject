const fs = require('fs');
const path = require('path');

describe('Admin Dashboard Session 7 Critique Adapt (F7 mobile, F17, F23)', () => {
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
  const stylesSrc = fs.readFileSync(
    path.join(__dirname, '..', 'frontend', 'public', 'css', 'styles.css'),
    'utf8'
  );

  describe('F7 (Mobile): compact horizontal KPI strip and elevated participants toolbar', () => {
    test('adapts the 5 secondary KPI cards into a mobile horizontal snap strip and preserves desktop grid', () => {
      const stripStart = dashboardSrc.indexOf('id="kpi-secondary-strip"');
      const participantsStart = dashboardSrc.indexOf('id="participants-card"');
      expect(stripStart).toBeGreaterThan(-1);
      expect(participantsStart).toBeGreaterThan(stripStart);
      const stripBlock = dashboardSrc.slice(stripStart, participantsStart);

      expect(stripBlock).toContain('ux-kpi-strip');
      expect(stripBlock).toContain('flex overflow-x-auto snap-x snap-mandatory gap-2');
      expect(stripBlock).toContain('sm:overflow-visible sm:grid sm:grid-cols-3 xl:grid-cols-5');

      const kpiButtons = stripBlock.match(/<button type="button" data-kpi-filter="[^"]+"(?:<%[\s\S]*?%>|[^>])*>/g) || [];
      expect(kpiButtons).toHaveLength(5);
      kpiButtons.forEach((btnTag) => {
        expect(btnTag).toContain('min-w-[144px]');
        expect(btnTag).toContain('shrink-0');
        expect(btnTag).toContain('snap-start');
        expect(btnTag).toContain('min-h-[44px]');
        expect(btnTag).toContain('sm:min-w-0');
        expect(btnTag).toContain('sm:shrink');
        expect(btnTag).not.toContain('col-span-2');
      });
    });

    test('keeps participants toolbar actions in a single scrollable mobile row and adds CSS strip & 44px touch rules', () => {
      const cardStart = dashboardSrc.indexOf('id="participants-card"');
      const searchStart = dashboardSrc.indexOf('id="participant-search"', cardStart);
      expect(cardStart).toBeGreaterThan(-1);
      expect(searchStart).toBeGreaterThan(cardStart);
      const toolbarHeaderBlock = dashboardSrc.slice(cardStart, searchStart);

      expect(toolbarHeaderBlock).toContain('id="participants-toolbar-actions"');
      expect(toolbarHeaderBlock).toContain('ux-mobile-scroll-strip');
      expect(toolbarHeaderBlock).toContain('flex flex-nowrap sm:flex-wrap');
      expect(toolbarHeaderBlock).toContain('overflow-x-auto sm:overflow-visible');

      expect(cssSrc).toContain('.ux-kpi-strip,');
      expect(cssSrc).toContain('.ux-mobile-scroll-strip');
      expect(cssSrc).toContain('touch-action: pan-x pan-y;');
      expect(cssSrc).toMatch(/@media \(max-width: 639px\), \(pointer: coarse\)[\s\S]*?\.ux-kpi-card,/);

      expect(stylesSrc).toContain('.snap-x');
      expect(stylesSrc).toContain('.snap-mandatory');
      expect(stylesSrc).toContain('.snap-start');
      expect(stylesSrc).toContain('sm\\:overflow-visible');
      expect(stylesSrc).toContain('sm\\:min-w-0');
    });
  });

  describe('F17: mobile header brand space, no duplicate mobile logout, and mobile drawer branding parity', () => {
    test('hides duplicate header logout below sm while keeping desktop header height and drawer logout intact', () => {
      const headerStart = layoutSrc.indexOf('<header');
      const headerEnd = layoutSrc.indexOf('</header>', headerStart);
      expect(headerStart).toBeGreaterThan(-1);
      expect(headerEnd).toBeGreaterThan(headerStart);
      const headerBlock = layoutSrc.slice(headerStart, headerEnd);

      expect(headerBlock).toContain('flex items-center flex-1 min-w-0');
      expect(headerBlock).toContain('id="admin-header-brand-title"');
      expect(headerBlock).toContain('py-2.5 sm:py-3');
      expect(headerBlock).toMatch(/<a href="\/admin\/logout"[^>]*class="[^"]*\bhidden sm:inline-flex\b[^"]*"/);
    });

    test('renders organization logo and ux-font-display title inside #mobile-drawer matching desktop sidebar', () => {
      const drawerStart = layoutSrc.indexOf('id="mobile-drawer"');
      const drawerEnd = layoutSrc.indexOf('</aside>', drawerStart);
      expect(drawerStart).toBeGreaterThan(-1);
      expect(drawerEnd).toBeGreaterThan(drawerStart);
      const drawerBlock = layoutSrc.slice(drawerStart, drawerEnd);

      expect(drawerBlock).toContain('<img src="<%= orgBrandLogo %>" alt="Logo <%= orgBrandName %>"');
      expect(drawerBlock).toContain('<span class="ux-font-display truncate">Quản Trị</span>');
      expect(drawerBlock).toContain('navItems.filter((item) => isAdmin || item.href !== \'/admin/users\')');
    });
  });

  describe('F23: mobile typography legibility floor (>= 12px) inside #conference-info', () => {
    test('removes text-[11px] from #conference-info SSR markup and client ops updater', () => {
      const confInfoStart = dashboardSrc.indexOf('id="conference-info"');
      const emptyStateStart = dashboardSrc.indexOf('id="zero-conference-empty-state"', confInfoStart);
      expect(confInfoStart).toBeGreaterThan(-1);
      expect(emptyStateStart).toBeGreaterThan(confInfoStart);
      const confInfoBlock = dashboardSrc.slice(confInfoStart, emptyStateStart);

      expect(confInfoBlock).not.toContain('text-[11px]');
      expect(confInfoBlock).toMatch(/id="copy-register-link-btn"[\s\S]{0,450}\btext-xs\b/);
      expect(confInfoBlock).toMatch(/id="open-qrcode-link"[\s\S]{0,450}\btext-xs\b/);
      expect(confInfoBlock).toMatch(/id="open-dashboard-link"[\s\S]{0,500}\btext-xs\b/);

      const updaterStart = dashboardSrc.indexOf('function updateConferenceOpsStatusDisplay(');
      const updaterEnd = dashboardSrc.indexOf('function updateRegistrationMomentumDisplay(', updaterStart);
      expect(updaterStart).toBeGreaterThan(-1);
      expect(updaterEnd).toBeGreaterThan(updaterStart);
      const updaterBlock = dashboardSrc.slice(updaterStart, updaterEnd);

      expect(updaterBlock).not.toContain('text-[11px]');
      expect(updaterBlock).toContain('rounded-full text-xs font-semibold');
    });
  });
});
