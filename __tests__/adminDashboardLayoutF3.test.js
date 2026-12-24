const fs = require('fs');
const path = require('path');

describe('Admin Dashboard Layout Session 2 (F3)', () => {
  const dashboardSrc = fs.readFileSync(
    path.join(__dirname, '..', 'frontend', 'views', 'admin', 'dashboard.ejs'),
    'utf8'
  );

  test('groups page title, conference selector, status badge, and actions before #conference-info', () => {
    const confInfoIdx = dashboardSrc.indexOf('id="conference-info"');
    expect(confInfoIdx).toBeGreaterThan(-1);
    const topCommandBar = dashboardSrc.slice(0, confInfoIdx);

    expect(topCommandBar).toContain('Bảng Điều Khiển');
    expect(topCommandBar).toContain('id="conference-select"');
    expect(topCommandBar).toContain('id="conf-registration-status"');
    expect(topCommandBar).toContain('id="toggle-conference-btn"');
    expect(topCommandBar).toContain('id="new-conference-btn"');
    expect(topCommandBar).toContain('flex flex-col sm:flex-row sm:items-center');
    expect(topCommandBar).not.toContain('ml-auto');
  });

  test('inlines #quick-filter-chips on the search/tabs toolbar row without standalone Lọc nhanh label', () => {
    expect(dashboardSrc).not.toContain('Lọc nhanh:</span>');

    const tabsIdx = dashboardSrc.indexOf('id="email-filter-tabs"');
    const chipsIdx = dashboardSrc.indexOf('id="quick-filter-chips"');
    const summaryIdx = dashboardSrc.indexOf('id="participants-count-summary"');
    expect(tabsIdx).toBeGreaterThan(-1);
    expect(chipsIdx).toBeGreaterThan(tabsIdx);
    expect(summaryIdx).toBeGreaterThan(chipsIdx);

    expect(dashboardSrc).not.toContain('data-quick-chip="all"');
    expect(dashboardSrc).toContain('data-quick-chip="speech"');
    expect(dashboardSrc).toContain('id="active-kpi-filter-pill"');
    expect(dashboardSrc).toContain('id="active-kpi-filter-label"');
  });

  test('moves 0001 numbering note from participants header into #dashboard-help-modal', () => {
    const note = 'Mã đại biểu được đánh số riêng theo từng hội nghị, bắt đầu từ "0001".';
    const cardIdx = dashboardSrc.indexOf('id="participants-card"');
    const tableIdx = dashboardSrc.indexOf('id="participants-table-body"');
    const helpIdx = dashboardSrc.indexOf('id="dashboard-help-modal"');

    expect(cardIdx).toBeGreaterThan(-1);
    expect(tableIdx).toBeGreaterThan(cardIdx);
    expect(helpIdx).toBeGreaterThan(tableIdx);

    expect(dashboardSrc.slice(cardIdx, tableIdx)).not.toContain(note);
    expect(dashboardSrc.slice(helpIdx)).toContain(note);
  });

  test('widens secondary KPI columns and compacts header/table vertical rhythm', () => {
    expect(dashboardSrc).toContain('xl:col-span-3');
    expect(dashboardSrc).toContain('xl:col-span-9');
    expect(dashboardSrc).toContain('grid-cols-3 sm:flex sm:flex-wrap sm:items-center gap-1.5');
    expect(dashboardSrc).toContain('px-3 py-2 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider whitespace-nowrap');
    expect(dashboardSrc).toContain('px-3 py-2 whitespace-nowrap text-sm font-medium');
  });
});
