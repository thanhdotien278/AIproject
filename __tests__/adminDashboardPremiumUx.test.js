const fs = require('fs');
const path = require('path');
const ux = require('../frontend/public/js/admin-dashboard-ux');

describe('Admin Dashboard Premium UX & Design Helpers', () => {
  test('formatRelativeOrFullDate returns relative Vietnamese labels within 48h and full date older', () => {
    const now = new Date('2026-12-17T12:00:00Z');
    const justNow = new Date(now.getTime() - 20 * 1000);
    const minsAgo = new Date(now.getTime() - 15 * 60 * 1000);
    const hoursAgo = new Date(now.getTime() - 5 * 3600 * 1000);
    const yesterday = new Date(now.getTime() - 30 * 3600 * 1000);
    const older = new Date('2026-10-14T08:30:00Z');

    expect(ux.formatRelativeOrFullDate(justNow, now).primary).toBe('Vừa xong');
    expect(ux.formatRelativeOrFullDate(minsAgo, now).primary).toBe('15 phút trước');
    expect(ux.formatRelativeOrFullDate(hoursAgo, now).primary).toBe('5 giờ trước');
    expect(ux.formatRelativeOrFullDate(yesterday, now).primary).toMatch(/^Hôm qua \d{2}:\d{2}$/);
    expect(ux.formatRelativeOrFullDate(older, now).isRelative).toBe(false);
    expect(ux.formatRelativeOrFullDate(null, now)).toEqual({ primary: '-', full: '-', isRelative: false });
  });

  test('highlightMatchHtml escapes HTML before wrapping matched substring', () => {
    const xssInput = '<script>alert("x")</script> Nguyễn Văn A';
    const result = ux.highlightMatchHtml(xssInput, 'nguyễn');
    expect(result).not.toContain('<script>');
    expect(result).toContain('&lt;script&gt;');
    expect(result).toContain('<mark class="ux-match-highlight">Nguyễn</mark>');
  });

  test('computeMetricRatios computes percentages safely including zero total', () => {
    expect(ux.computeMetricRatios({ totalParticipants: 0, emailSentCount: 0 })).toEqual({
      total: 0,
      emailSent: 0,
      pendingEmailCount: 0,
      emailPct: 0,
      lunchPct: 0,
      dinnerPct: 0,
      transportPct: 0,
      hocVienPct: 0,
      donViNgoaiPct: 0,
    });

    const ratios = ux.computeMetricRatios({
      totalParticipants: 40,
      emailSentCount: 30,
      lunchCount: 20,
      dinnerCount: 10,
      transportCount: 8,
      hocVienCount: 24,
      donViNgoaiCount: 16,
    });
    expect(ratios.emailPct).toBe(75);
    expect(ratios.pendingEmailCount).toBe(10);
    expect(ratios.lunchPct).toBe(50);
    expect(ratios.hocVienPct).toBe(60);
    expect(ratios.donViNgoaiPct).toBe(40);
  });

  test('buildCommandPaletteItems splits results into actions, conferences, and participants groups', () => {
    const grouped = ux.buildCommandPaletteItems({
      query: 'ydt',
      activeCode: 'YDT1',
      conferences: [
        { code: 'YDT1', name: 'Hội nghị YDT1', isActive: true },
        { code: 'NCKH', name: 'Hội nghị NCKH', isActive: false },
      ],
      participants: [
        { _id: 'p1', displayId: '0001', name: 'Trần Minh', email: 'minh@ydt.vn', workunit: 'Học viện Quân y', emailSent: false },
        { _id: 'p2', displayId: '0002', name: 'Lê An', email: 'an@other.vn', workunit: 'Bệnh viện 103', emailSent: true },
      ],
      privacyMasked: false,
      theme: 'light',
    });

    expect(grouped.actions).toEqual([]);
    expect(grouped.conferences).toHaveLength(1);
    expect(grouped.conferences[0].code).toBe('YDT1');
    expect(grouped.participants).toHaveLength(1);
    expect(grouped.participants[0].participantId).toBe('p1');
  });
});

describe('Admin Dashboard Premium UX DOM & A11y Contracts', () => {
  const cssSrc = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'public', 'css', 'admin-premium.css'), 'utf8');
  const layoutSrc = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'views', 'layouts', 'admin.ejs'), 'utf8');
  const dashboardSrc = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'views', 'admin', 'dashboard.ejs'), 'utf8');

  test('defines semantic Light/Dark tokens and prefers-reduced-motion guard', () => {
    expect(cssSrc).toContain('[data-theme="light"]');
    expect(cssSrc).toContain('[data-theme="dark"]');
    expect(cssSrc).toContain('@media (prefers-reduced-motion: reduce)');
    expect(cssSrc).toContain('.ux-privacy-masked .ux-sensitive');
    expect(cssSrc).toContain('.ux-pending-badge');
    expect(cssSrc).toContain('.ux-kpi-card:hover');
    expect(cssSrc).toContain('.ux-kpi-card.is-active');
  });

  test('includes theme switch, privacy mask switch, sliding tabs, interactive KPI cards, and Command Palette dialog', () => {
    expect(layoutSrc).toContain('id="admin-theme-toggle"');
    expect(layoutSrc).toContain('role="switch"');
    expect(layoutSrc).toContain('admin-premium.css');
    expect(dashboardSrc).toContain('id="privacy-mask-toggle"');
    expect(dashboardSrc).toContain('id="email-filter-tabs"');
    expect(dashboardSrc).toContain('id="quick-filter-chips"');
    expect(dashboardSrc).toContain('id="admin-command-palette"');
    expect(dashboardSrc).toContain('id="cmd-palette-input"');
    ['lunch', 'dinner', 'transport', 'hocvien', 'donvingoai'].forEach((key) => {
      expect(dashboardSrc).toContain(`data-kpi-filter="${key}"`);
      expect(dashboardSrc).not.toContain(`data-quick-chip="${key}"`);
    });
    expect(dashboardSrc).not.toContain('data-quick-chip="all"');
    expect(dashboardSrc).toContain('data-quick-chip="speech"');
  });

  test('applies UI Canvas approved sidebar, footer, status code badge, and action button refinements', () => {
    expect(layoutSrc).toContain('/images/HVQYicon.png');
    expect(layoutSrc).toContain('id="desktop-sidebar"');
    expect(layoutSrc).toContain('id="sidebar-collapse-btn"');
    expect(layoutSrc).toContain('data-sidebar-collapsed');
    expect(layoutSrc).toContain("navItems.filter((item) => item.href !== '/admin/logout')");
    expect(layoutSrc).not.toContain('Thanhdt@vmmu.edu.vn');
    expect(layoutSrc).toContain('cleanOrgBrandEmail');

    expect(dashboardSrc).not.toContain('id="conference-status-badge"');
    expect(dashboardSrc).toContain('bg-emerald-100 text-emerald-800 border-emerald-200');
    expect(dashboardSrc).toContain('bg-red-100 text-red-800 border-red-200');
    expect(dashboardSrc).toContain('id="toggle-conference-btn"');
    expect(dashboardSrc).toContain('id="new-conference-btn"');
    expect(dashboardSrc).toContain('h-10');

    expect(cssSrc).toContain('.ux-sidebar-header');
    expect(cssSrc).toContain('position: sticky;');
    expect(cssSrc).toContain('height: 100vh;');
    expect(cssSrc).toContain('.ux-sidebar-toggle-btn:hover');
    expect(cssSrc).toContain('scale(1.12)');
    expect(cssSrc).toContain('body[data-sidebar-collapsed="true"]');
    expect(cssSrc).toContain('#participants-table-body .send-email-btn');
    expect(cssSrc).toContain('#copy-register-link-btn:hover');
    expect(cssSrc).toContain('#open-qrcode-link:hover');
    expect(cssSrc).toContain('#open-dashboard-link:hover');
  });
});
