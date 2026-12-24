const fs = require('fs');
const path = require('path');
const ux = require('../frontend/public/js/admin-dashboard-ux');

describe('Admin Dashboard Contrast & Core A11y Session 5 (F4, F5, F12, F14, F15, F25, F26)', () => {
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
  const uxSrc = fs.readFileSync(
    path.join(__dirname, '..', 'frontend', 'public', 'js', 'admin-dashboard-ux.js'),
    'utf8'
  );

  test('F4 & F25: enforces Dark Mode hover contrast overrides, color-scheme, and removes bounce overshoot easing', () => {
    expect(cssSrc).toContain('color-scheme: light;');
    expect(cssSrc).toContain('color-scheme: dark;');
    expect(cssSrc).toContain('[data-theme="dark"] .hover\\:text-slate-900:hover');
    expect(cssSrc).toContain('[data-theme="dark"] .hover\\:text-indigo-900:hover');
    expect(cssSrc).toContain('[data-theme="dark"] .hover\\:text-blue-800:hover');
    expect(cssSrc).toContain('[data-theme="dark"] .hover\\:text-red-900:hover');
    expect(cssSrc).not.toContain('cubic-bezier(0.22, 1.16, 0.36, 1)');
  });

  test('F5: theme switch renders Sun/Moon icons with 44px mobile touch target and omits invalid aria-pressed on role="switch"', () => {
    expect(layoutSrc).toContain('data-theme-icon="light"');
    expect(layoutSrc).toContain('data-theme-icon="dark"');
    expect(layoutSrc).toMatch(/id="admin-theme-toggle"[\s\S]*?min-h-\[44px\]/);
    expect(uxSrc).not.toContain("buttonEl.setAttribute('aria-pressed'");
  });

  test('F14 & F26: removes pulsing dot animation and syncs realtime dot color on disconnect/connect', () => {
    expect(dashboardSrc).toContain('id="realtime-sync-dot"');
    expect(dashboardSrc).not.toContain('bg-emerald-500 animate-pulse');
    expect(dashboardSrc).toContain("realtimeSyncDot.classList.add('bg-amber-500')");
    expect(dashboardSrc).toContain("realtimeSyncDot.classList.add('bg-emerald-500')");
  });

  test('F15: adds participant-scoped aria-labels, aria-live count summary, and mobile drawer Tab focus trap', () => {
    expect(dashboardSrc).toContain('aria-label="Chi tiết / Sửa <%= participant.name %>"');
    expect(dashboardSrc).toContain('aria-label="Xóa đại biểu <%= participant.name %>"');
    expect(dashboardSrc).toContain('aria-label="Chi tiết / Sửa ${escapedName}"');
    expect(dashboardSrc).toContain('aria-label="Xóa đại biểu ${escapedName}"');
    expect(dashboardSrc).toMatch(/id="participants-count-summary"[^>]*aria-live="polite"/);
    expect(layoutSrc).toMatch(/id="mobile-drawer"[\s\S]*if \(event\.key === 'Tab'\)/);
  });

  test('F12: places safe action first and defers bulk email action to end of command palette actions', () => {
    const grouped = ux.buildCommandPaletteItems({ query: '', isAdmin: true });
    expect(grouped.actions[0].id).toBe('action-copy-link');
    expect(grouped.actions[grouped.actions.length - 1].id).toBe('action-bulk-email');
  });

  test('Polish: removes resting will-change and debug console.log, enforces 32px sort buttons and 44px mobile controls', () => {
    expect(cssSrc).not.toContain('will-change: transform;');
    expect(cssSrc).toContain('#dashboard-help-btn');
    expect(cssSrc).toContain('#conference-select');
    expect(cssSrc).toContain('header a[href="/admin/logout"]');
    expect(dashboardSrc).toContain('data-sort-by="displayId" class="inline-flex items-center gap-1 min-h-[32px]');
    expect(dashboardSrc).toContain('data-sort-by="registrationTime" class="inline-flex items-center gap-1 min-h-[32px]');
    expect(dashboardSrc).not.toContain('console.log(');
  });
});
