const fs = require('fs');
const path = require('path');

describe('Admin Dashboard Session 5 Critique Layout (F2, F3)', () => {
  const dashboardSrc = fs.readFileSync(
    path.join(__dirname, '..', 'frontend', 'views', 'admin', 'dashboard.ejs'),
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

  describe('F2: Logistics column pill wrapping and desktop table column budget', () => {
    test('adds whitespace-nowrap to logistics pills in SSR desktop table, JS renderParticipantsTable, and mobile cards', () => {
      const tableWrapperIdx = dashboardSrc.indexOf('id="participants-table-wrapper"');
      const paginationIdx = dashboardSrc.indexOf('id="participants-pagination"');
      expect(tableWrapperIdx).toBeGreaterThan(-1);
      expect(paginationIdx).toBeGreaterThan(tableWrapperIdx);
      const ssrDesktopBlock = dashboardSrc.slice(tableWrapperIdx, paginationIdx);

      expect(ssrDesktopBlock).toContain('min-w-[144px]');
      expect(ssrDesktopBlock).toContain('<div class="inline-flex flex-wrap gap-1">');
      expect(ssrDesktopBlock).toMatch(
        /<span class="[^"]*whitespace-nowrap[^"]*"><%= item %><\/span>/
      );

      const jsRendererIdx = dashboardSrc.indexOf('function renderParticipantsTable(');
      const jsRendererEndIdx = dashboardSrc.indexOf('addTableActionListeners();', jsRendererIdx);
      expect(jsRendererIdx).toBeGreaterThan(-1);
      expect(jsRendererEndIdx).toBeGreaterThan(jsRendererIdx);
      const jsRendererBlock = dashboardSrc.slice(jsRendererIdx, jsRendererEndIdx);

      expect(jsRendererBlock).toContain('<div class="inline-flex flex-wrap gap-1">');
      expect(jsRendererBlock).toMatch(
        /logisticsHtml = logistics\.length > 0[\s\S]{0,400}whitespace-nowrap[\s\S]{0,120}\$\{item\}/
      );
      expect(jsRendererBlock).toMatch(
        /mobileLogisticsHtml = logistics\.length > 0[\s\S]{0,400}whitespace-nowrap[\s\S]{0,120}\$\{item\}/
      );
      expect(jsRendererBlock).toContain('<td class="w-[150px] min-w-[144px] max-w-[152px] px-2 py-2 text-sm">${logisticsHtml}</td>');
    });

    test('gives Hậu cần header and cells bounded room while tightening adjacent columns to prevent overflow', () => {
      expect(dashboardSrc).toContain(
        '<th scope="col" class="w-[150px] min-w-[144px] max-w-[152px] px-2 py-2 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider whitespace-nowrap">Hậu cần</th>'
      );
      expect(dashboardSrc).toContain(
        '<td class="w-[150px] min-w-[144px] max-w-[152px] px-2 py-2 text-sm">'
      );
      expect(dashboardSrc).toContain('min-w-[92px] min-[1400px]:min-w-[118px]');
    });
  });

  describe('F3: Natural page scroll without 70vh nested scroll trap and sticky thead below admin header', () => {
    test('removes max-height: 70vh and overflow-y: auto from Desktop table wrapper and keeps horizontal fallback below xl', () => {
      expect(dashboardSrc).not.toContain('max-height: 70vh');
      expect(dashboardSrc).not.toContain('overflow-y: auto');
      expect(dashboardSrc).toContain(
        '<div id="participants-table-wrapper" class="hidden md:block overflow-x-auto w-full">'
      );
      expect(cssSrc).toMatch(
        /@media\s*\(min-width:\s*1280px\)\s*\{[\s\S]*?#participants-table-wrapper\s*\{[\s\S]*?overflow-x:\s*clip;/
      );
    });

    test('sticks thead cleanly beneath the 61px admin header with solid opaque Light and Dark backgrounds', () => {
      expect(dashboardSrc).toContain(
        '<thead class="bg-slate-50 sticky top-0 xl:top-[61px] z-[5]">'
      );
      expect(cssSrc).toMatch(
        /#participants-card thead th\s*\{[\s\S]*?background-color:\s*#f8fafc;/
      );
      expect(cssSrc).toContain('[data-theme="dark"] #participants-card thead th');
    });

    test('compiles new Tailwind layout utilities into styles.css', () => {
      expect(stylesSrc).toContain('xl\\:top-\\[61px\\]');
      expect(stylesSrc).toContain('min-w-\\[144px\\]');
      expect(stylesSrc).toContain('min-w-\\[92px\\]');
    });
  });
});
