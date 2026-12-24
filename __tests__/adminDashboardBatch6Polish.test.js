const fs = require('fs');
const path = require('path');

describe('Admin Dashboard Batch 6 Polish (F4, F5, F19, F22)', () => {
  const cssSrc = fs.readFileSync(
    path.join(__dirname, '..', 'frontend', 'public', 'css', 'admin-premium.css'),
    'utf8'
  );
  const layoutSrc = fs.readFileSync(
    path.join(__dirname, '..', 'frontend', 'views', 'layouts', 'admin.ejs'),
    'utf8'
  );
  const dashboardSrc = fs.readFileSync(
    path.join(__dirname, '..', 'frontend', 'views', 'admin', 'dashboard.ejs'),
    'utf8'
  );

  test('F4: replaces window.confirm in requestCloseParticipantModal with inline unsaved banner', () => {
    expect(dashboardSrc).not.toContain('window.confirm(');
    expect(dashboardSrc).toContain('id="participant-unsaved-banner"');
    expect(dashboardSrc).toContain('id="participant-unsaved-keep-btn"');
    expect(dashboardSrc).toContain('id="participant-unsaved-discard-btn"');
    expect(dashboardSrc).toContain('Bạn có thay đổi chưa lưu. Bạn có chắc muốn đóng mà không lưu?');
    expect(dashboardSrc).toContain('Tiếp tục sửa');
    expect(dashboardSrc).toContain('Bỏ thay đổi');
    expect(dashboardSrc).toContain('if (participantUnsavedKeepBtn) participantUnsavedKeepBtn.focus();');
    expect(dashboardSrc).toContain('function hideParticipantUnsavedBanner()');
  });

  test('F5: adds dark mode overrides for .bg-red-50 and hover utility classes', () => {
    expect(cssSrc).toContain('[data-theme="dark"] .bg-red-50,');
    [
      '.hover\\:bg-red-50:hover',
      '.hover\\:bg-slate-50:hover',
      '.hover\\:bg-slate-100:hover',
      '.hover\\:bg-gray-50:hover',
      '.hover\\:bg-teal-100:hover',
      '.hover\\:bg-blue-50:hover',
      '.hover\\:bg-blue-100:hover',
      '.hover\\:bg-blue-100\\/70:hover',
      '.hover\\:bg-indigo-50:hover',
      '.hover\\:bg-indigo-100\\/70:hover',
    ].forEach((selector) => {
      expect(cssSrc).toContain(`[data-theme="dark"] ${selector}`);
    });
    expect(cssSrc).toContain('var(--ux-bg-hover)');
    expect(cssSrc).toContain('var(--ux-red-soft-bg)');
    expect(cssSrc).toContain('var(--ux-teal-soft-bg)');
    expect(cssSrc).toContain('var(--ux-blue-soft-bg)');
    expect(cssSrc).toContain('var(--ux-indigo-soft-bg)');
  });

  test('F19: adapts command palette shortcut hint by OS and omits dangling separator when orgBrandEmail is empty/none', () => {
    expect(layoutSrc).toContain('data-shortcut-kbd');
    expect(layoutSrc).toContain('/mac|iphone|ipad|ipod/i.test(navigator.platform || navigator.userAgent || \'\')');
    expect(layoutSrc).toContain("const shortcutLabel = isApple ? '⌘K' : 'Ctrl+K';");
    expect(layoutSrc).toContain("openCmdBtn.setAttribute('aria-label', `Mở bảng lệnh nhanh (${shortcutLabel})`)");
    expect(layoutSrc).toContain("cleanOrgBrandEmail.toLowerCase() !== 'none'");
  });

  test('F22: tones down sidebar toggle hover scale to 1.12 and prevents SSR->JS date flash/jitter', () => {
    expect(cssSrc).toContain('transform: translateY(-50%) scale(1.12);');
    expect(cssSrc).not.toContain('scale(1.5)');
    expect(dashboardSrc).toMatch(/refreshRelativeTimestamps\(\);\s*setInterval\(refreshRelativeTimestamps, 60000\);/);
    const minWMatches = dashboardSrc.match(/min-w-\[118px\]/g) || [];
    expect(minWMatches.length).toBeGreaterThanOrEqual(3);
  });
});
