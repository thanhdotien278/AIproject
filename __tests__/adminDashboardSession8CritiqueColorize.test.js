const fs = require('fs');
const path = require('path');

describe('Admin Dashboard Session 8 Critique Colorize (F14 & Dark KPI Tracks)', () => {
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

  const kpiStart = dashboardSrc.indexOf('id="kpi-grid"');
  const secondaryCommentStart = dashboardSrc.indexOf('<!-- Secondary KPIs -->');
  const stripStart = dashboardSrc.indexOf('id="kpi-secondary-strip"');
  const participantsStart = dashboardSrc.indexOf('id="participants-card"');

  const kpiBlock = dashboardSrc.slice(kpiStart, participantsStart);
  const heroBlock = dashboardSrc.slice(kpiStart, secondaryCommentStart);
  const stripBlock = dashboardSrc.slice(stripStart, participantsStart);

  test('F14: removes repetitive resting "Lọc nhanh →" text while preserving quiet filter cue, tooltips, and active state', () => {
    expect(secondaryCommentStart).toBeGreaterThan(kpiStart);
    expect(stripStart).toBeGreaterThan(secondaryCommentStart);
    expect(participantsStart).toBeGreaterThan(stripStart);

    expect(stripBlock).not.toContain('Lọc nhanh');
    expect(stripBlock).not.toContain('ux-kpi-arrow');

    const ctaIcons = stripBlock.match(/class="ux-kpi-filter-icon /g) || [];
    expect(ctaIcons).toHaveLength(5);

    const kpiButtons = stripBlock.match(/<button type="button" data-kpi-filter="[^"]+"(?:<%[\s\S]*?%>|[^>])*>/g) || [];
    expect(kpiButtons).toHaveLength(5);
    kpiButtons.forEach((btnTag) => {
      expect(btnTag).toContain('aria-pressed="false"');
      expect(btnTag).toContain('title="');
    });

    const syncFnStart = dashboardSrc.indexOf('function syncKpiCardsUI(');
    const syncFnEnd = dashboardSrc.indexOf('function applyQuickFilter(', syncFnStart);
    expect(syncFnStart).toBeGreaterThan(-1);
    expect(syncFnEnd).toBeGreaterThan(syncFnStart);
    const syncFnBlock = dashboardSrc.slice(syncFnStart, syncFnEnd);
    expect(syncFnBlock).not.toContain('Lọc nhanh');
    expect(dashboardSrc).toContain('const KPI_RESTING_CTA_HTML =');
    expect(dashboardSrc).toContain('const KPI_ACTIVE_CTA_HTML =');
    expect(dashboardSrc).toContain('Đang lọc');

    expect(cssSrc).toContain('.ux-kpi-filter-icon');
    expect(cssSrc).toContain('.ux-kpi-cta-hint');
    expect(cssSrc).toContain('.ux-kpi-card:hover .ux-kpi-cta-hint');
    expect(cssSrc).toContain('.ux-kpi-card:focus-visible .ux-kpi-cta-hint');
  });

  test('F14: decouples secondary logistics KPI bars from warning amber/red and rainbow hues into cohesive teal/slate palette', () => {
    [
      'bg-amber-',
      'bg-orange-',
      'bg-red-',
      'bg-sky-',
      'bg-indigo-',
      'bg-emerald-',
      'bg-purple-',
      'bg-pink-',
    ].forEach((disallowed) => {
      expect(stripBlock).not.toContain(disallowed);
    });

    expect(stripBlock).toMatch(/id="lunch-ratio-bar"(?:<%[\s\S]*?%>|[^>])*bg-teal-600\/80/);
    expect(stripBlock).toMatch(/id="dinner-ratio-bar"(?:<%[\s\S]*?%>|[^>])*bg-teal-500\/80/);
    expect(stripBlock).toMatch(/id="transport-ratio-bar"(?:<%[\s\S]*?%>|[^>])*bg-slate-500\/80/);
    expect(stripBlock).toMatch(/id="hocvien-ratio-bar"(?:<%[\s\S]*?%>|[^>])*bg-teal-700\/80/);
    expect(stripBlock).toMatch(/id="donvingoai-ratio-bar"(?:<%[\s\S]*?%>|[^>])*bg-slate-600\/80/);

    // Real warning/alert amber remains reserved for genuine operational alerts in Hero card
    expect(heroBlock).toContain('bg-amber-500');
    expect(heroBlock).toContain('text-amber-700');

    // Compiled Tailwind classes exist in styles.css
    [
      'bg-teal-600\\/80',
      'bg-teal-500\\/80',
      'bg-teal-700\\/80',
      'bg-slate-500\\/80',
      'bg-slate-600\\/80',
    ].forEach((utility) => {
      expect(stylesSrc).toContain(utility);
    });
  });

  test('Dark Mode: applies .ux-kpi-track across all 7 KPI progress tracks with raised dark-mode contrast tokens', () => {
    const tracks = kpiBlock.match(/class="ux-kpi-track /g) || [];
    expect(tracks).toHaveLength(7);

    expect(cssSrc).toContain('--ux-kpi-track-bg:');
    expect(cssSrc).toContain('--ux-kpi-track-ring:');
    expect(cssSrc).toMatch(/\[data-theme="dark"\][\s\S]*?--ux-kpi-track-bg:\s*rgba\(148,\s*163,\s*184,\s*0\.24\)/);
    expect(cssSrc).toContain('[data-theme="dark"] .ux-kpi-track');
    expect(cssSrc).toContain('[data-theme="dark"] .ux-kpi-track .bg-teal-700\\/80');
    expect(cssSrc).toContain('[data-theme="dark"] .ux-kpi-track .bg-slate-600\\/80');
  });
});
