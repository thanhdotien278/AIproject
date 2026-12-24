const fs = require('fs');
const path = require('path');

describe('Admin Dashboard Batch 3 Distill (F7, F21)', () => {
  const dashboardSrc = fs.readFileSync(
    path.join(__dirname, '..', 'frontend', 'views', 'admin', 'dashboard.ejs'),
    'utf8'
  );

  test('F7: preserves 5 clickable KPI filters, keeps only all & speech quick chips, and renders #active-kpi-filter-pill', () => {
    const kpiKeys = ['lunch', 'dinner', 'transport', 'hocvien', 'donvingoai'];
    kpiKeys.forEach((key) => {
      expect(dashboardSrc).toContain(`data-kpi-filter="${key}"`);
      expect(dashboardSrc).not.toContain(`data-quick-chip="${key}"`);
    });

    expect(dashboardSrc).toContain('id="quick-filter-chips"');
    expect(dashboardSrc).not.toContain('data-quick-chip="all"');
    expect(dashboardSrc).toContain('data-quick-chip="speech"');
    expect(dashboardSrc).toContain('id="active-kpi-filter-pill"');
    expect(dashboardSrc).toContain('id="active-kpi-filter-label"');
    expect(dashboardSrc).toContain('function syncActiveKpiFilterPill(activeKey)');
    expect(dashboardSrc).toContain('syncActiveKpiFilterPill(activeKey);');
    expect(dashboardSrc).toContain('syncKpiCardsUI(\'all\');');
    expect(dashboardSrc).toMatch(/activeKpiFilterPill\.addEventListener\('click',\s*\(\)\s*=>\s*\{\s*applyQuickFilter\('all'\);\s*\}\);/);
  });

  test('F21: removes legacy hidden #filter-email-status select and all emailStatusFilter references', () => {
    expect(dashboardSrc).not.toContain('id="filter-email-status"');
    expect(dashboardSrc).not.toContain('for="filter-email-status"');
    expect(dashboardSrc).not.toContain('emailStatusFilter');
    expect(dashboardSrc).toContain('id="email-filter-tabs"');
    expect(dashboardSrc).toContain("let selectedEmailFilter = 'all';");
  });
});
