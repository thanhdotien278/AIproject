const fs = require('fs');
const path = require('path');

describe('Admin Dashboard Colorize Session 3 (F7)', () => {
  const dashboardSrc = fs.readFileSync(
    path.join(__dirname, '..', 'frontend', 'views', 'admin', 'dashboard.ejs'),
    'utf8'
  );
  const cssSrc = fs.readFileSync(
    path.join(__dirname, '..', 'frontend', 'public', 'css', 'admin-premium.css'),
    'utf8'
  );

  test('demotes destructive toggle to danger outline, Export Excel to secondary, and unifies primary CTA on teal', () => {
    expect(dashboardSrc).toContain('ux-btn-danger-outline');
    expect(dashboardSrc).not.toMatch(/id="toggle-conference-btn"[\s\S]{0,400}bg-red-600/);
    expect(dashboardSrc).not.toContain('admin-btn-success');
    expect(dashboardSrc).toContain('id="send-bulk-emails" class="ux-btn-press admin-btn-primary"');
    expect(dashboardSrc).not.toContain("confirmToggleConfBtn.className = 'btn ");
    expect(dashboardSrc).toContain("confirmToggleConfBtn.className = 'ux-btn-press admin-btn-danger'");
    expect(dashboardSrc).toContain("confirmToggleConfBtn.className = 'ux-btn-press admin-btn-primary'");
  });

  test('replaces scattered row action Tailwind colors with semantic .ux-row-action-* classes and Light/Dark tokens', () => {
    expect(dashboardSrc).toContain('ux-row-action-edit');
    expect(dashboardSrc).toContain('ux-row-action-email');
    expect(dashboardSrc).toContain('ux-row-action-email-sent');
    expect(dashboardSrc).toContain('ux-row-action-delete');
    expect(dashboardSrc).not.toContain('hover:text-indigo-900');
    expect(dashboardSrc).not.toContain('hover:text-blue-800');
    expect(dashboardSrc).not.toContain('hover:text-red-900');

    [
      '--ux-danger-text',
      '--ux-danger-hover-text',
      '--ux-row-edit-text',
      '--ux-row-edit-hover-text',
      '--ux-row-email-text',
      '--ux-row-email-hover-text',
      '.ux-btn-danger-outline',
      '.ux-row-action-edit',
      '.ux-row-action-email',
      '.ux-row-action-email-sent',
      '.ux-row-action-delete',
    ].forEach((token) => {
      expect(cssSrc).toContain(token);
    });
  });
});
