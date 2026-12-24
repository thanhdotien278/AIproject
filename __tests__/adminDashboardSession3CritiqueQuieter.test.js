const fs = require('fs');
const path = require('path');

describe('Admin Dashboard Session 3 Quieter Destructive Hierarchy (F8)', () => {
  const dashboardSrc = fs.readFileSync(
    path.join(__dirname, '..', 'frontend', 'views', 'admin', 'dashboard.ejs'),
    'utf8'
  );
  const cssSrc = fs.readFileSync(
    path.join(__dirname, '..', 'frontend', 'public', 'css', 'admin-premium.css'),
    'utf8'
  );

  test('F8.1: desktop row delete button is a quiet neutral ghost icon at rest with accessible label/title and red hover/focus', () => {
    const deleteRuleMatch = cssSrc.match(/\.ux-row-action-delete\s*\{([\s\S]*?)\}/);
    expect(deleteRuleMatch).not.toBeNull();
    const deleteRuleBody = deleteRuleMatch[1];
    expect(deleteRuleBody).toContain('color: var(--ux-text-muted);');
    expect(deleteRuleBody).toContain('border: 1px solid transparent;');
    expect(deleteRuleBody).toContain('background-color: transparent;');
    expect(deleteRuleBody).not.toContain('--ux-danger-text');
    expect(deleteRuleBody).not.toContain('--ux-danger-border');

    expect(cssSrc).toMatch(
      /\.ux-row-action-delete:hover:not\(:disabled\),\s*\.ux-row-action-delete:focus-visible\s*\{[\s\S]*?color:\s*var\(--ux-danger-hover-text\);[\s\S]*?border-color:\s*var\(--ux-danger-border\);[\s\S]*?background-color:\s*var\(--ux-danger-hover-bg\);/
    );

    const editRuleMatch = cssSrc.match(/\.ux-row-action-edit\s*\{([\s\S]*?)\}/);
    expect(editRuleMatch).not.toBeNull();
    expect(editRuleMatch[1]).toContain('background-color: var(--ux-bg-subtle);');
    expect(editRuleMatch[1]).toContain('border: 1px solid var(--ux-border-subtle);');

    const emailRuleMatch = cssSrc.match(/\.ux-row-action-email\s*\{([\s\S]*?)\}/);
    expect(emailRuleMatch).not.toBeNull();
    expect(emailRuleMatch[1]).toContain('background-color: var(--ux-teal-soft-bg);');
    expect(emailRuleMatch[1]).toContain('border: 1px solid var(--ux-teal-soft-border);');

    expect(dashboardSrc).toMatch(
      /aria-label="Xóa đại biểu <%= participant\.name %>" title="Xóa đại biểu" class="ux-btn-press delete-participant-btn ux-row-action-delete inline-flex items-center justify-center min-w-\[36px\] min-h-\[36px\][^"]*"[\s\S]{0,350}?><svg/
    );
    expect(dashboardSrc).toMatch(
      /aria-label="Xóa đại biểu \$\{escapedName\}" title="Xóa đại biểu" class="ux-btn-press delete-participant-btn ux-row-action-delete inline-flex items-center justify-center min-w-\[36px\] min-h-\[36px\][^"]*"[\s\S]{0,350}?><svg/
    );
  });

  test('F8.2: separates #toggle-conference-btn from #new-conference-btn on mobile (no 50/50 grid-cols-2) with quiet resting outline and 44px touch height', () => {
    const confInfoIdx = dashboardSrc.indexOf('id="conference-info"');
    expect(confInfoIdx).toBeGreaterThan(-1);
    const topCommandBar = dashboardSrc.slice(0, confInfoIdx);

    expect(topCommandBar).not.toContain('grid-cols-2');
    expect(topCommandBar).toContain('id="conference-header-actions"');
    expect(topCommandBar).toContain('id="toggle-conference-wrap"');

    const newConfIdx = topCommandBar.indexOf('id="new-conference-btn"');
    const toggleWrapIdx = topCommandBar.indexOf('id="toggle-conference-wrap"');
    const toggleBtnIdx = topCommandBar.indexOf('id="toggle-conference-btn"');
    expect(newConfIdx).toBeGreaterThan(-1);
    expect(toggleWrapIdx).toBeGreaterThan(newConfIdx);
    expect(toggleBtnIdx).toBeGreaterThan(toggleWrapIdx);

    expect(topCommandBar).toMatch(/id="toggle-conference-wrap"[^>]*border-t/);
    expect(topCommandBar).toMatch(/id="toggle-conference-btn"[\s\S]{0,260}min-h-\[44px\]/);
    expect(dashboardSrc).toContain("if (toggleConferenceWrap) toggleConferenceWrap.classList.add('hidden');");
    expect(dashboardSrc).toContain("toggleConferenceWrap.classList.remove('hidden');");

    const dangerOutlineMatch = cssSrc.match(/\.ux-btn-danger-outline\s*\{([\s\S]*?)\}/);
    expect(dangerOutlineMatch).not.toBeNull();
    expect(dangerOutlineMatch[1]).toContain('background-color: transparent;');
    expect(dangerOutlineMatch[1]).toContain('border: 1px solid var(--ux-border-strong);');
    expect(dangerOutlineMatch[1]).toContain('color: var(--ux-text-secondary);');
    expect(dangerOutlineMatch[1]).not.toContain('--ux-danger-text');
    expect(dangerOutlineMatch[1]).not.toContain('--ux-danger-border');

    expect(cssSrc).toMatch(
      /\.ux-btn-danger-outline:hover:not\(:disabled\),\s*\.ux-btn-danger-outline:focus-visible\s*\{[\s\S]*?background-color:\s*var\(--ux-danger-hover-bg\);[\s\S]*?border-color:\s*var\(--ux-danger\);[\s\S]*?color:\s*var\(--ux-danger-hover-text\);/
    );
  });
});
