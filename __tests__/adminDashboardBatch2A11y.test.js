const fs = require('fs');
const path = require('path');

describe('Admin Dashboard Batch 2 A11y & Modal Reliability (F12, F13, F18)', () => {
  const layoutSrc = fs.readFileSync(
    path.join(__dirname, '..', 'frontend', 'views', 'layouts', 'admin.ejs'),
    'utf8'
  );
  const dashboardSrc = fs.readFileSync(
    path.join(__dirname, '..', 'frontend', 'views', 'admin', 'dashboard.ejs'),
    'utf8'
  );

  test('F12: focusDialog honors [data-initial-focus] and dashboard modals mark preferred initial focus targets', () => {
    expect(layoutSrc).toContain("const preferred = dialog.querySelector('[data-initial-focus]');");
    expect(layoutSrc).toContain('if (preferred && focusables.includes(preferred)) {');
    expect(layoutSrc).toContain('preferred.focus();');

    expect(dashboardSrc).toMatch(/id="participant-name"[^>]*data-initial-focus/);
    expect(dashboardSrc).toMatch(/id="cancel-toggle-conf-btn"[^>]*data-initial-focus/);
    expect(dashboardSrc).toMatch(/id="cancel-bulk-email-btn"[^>]*data-initial-focus/);
    expect(dashboardSrc).toMatch(/data-modal-close[^>]*data-initial-focus[^>]*class="btn-cancel/);
    expect(dashboardSrc).toMatch(/id="cmd-palette-input"[\s\S]*?data-initial-focus/);
  });

  test('F13: edit, toggle-conference, and bulk-email modals expose inline role="alert" error regions wired via setModalInlineError', () => {
    expect(dashboardSrc).toMatch(/id="participant-modal-error"[^>]*role="alert"/);
    expect(dashboardSrc).toMatch(/id="toggle-conf-modal-error"[^>]*role="alert"/);
    expect(dashboardSrc).toMatch(/id="bulk-email-modal-error"[^>]*role="alert"/);
    expect(dashboardSrc).toContain('function setModalInlineError(el, message)');
    expect(dashboardSrc).toContain('setModalInlineError(participantModalErrorEl, message);');
    expect(dashboardSrc).toContain('setModalInlineError(toggleConfModalErrorEl, message);');
    expect(dashboardSrc).toContain('setModalInlineError(bulkEmailModalErrorEl, message);');
  });

  test('F18: Command Palette announces live result counts via aria-live="polite" status region', () => {
    expect(dashboardSrc).toMatch(/id="cmd-palette-status"[^>]*aria-live="polite"/);
    expect(dashboardSrc).toContain("const cmdPaletteStatus = document.getElementById('cmd-palette-status');");
    expect(dashboardSrc).toContain("cmdPaletteStatus.textContent = 'Không tìm thấy kết quả phù hợp.';");
    expect(dashboardSrc).toContain('cmdPaletteStatus.textContent = `Có ${cmdFlatItems.length} kết quả phù hợp.`;');
  });
});
