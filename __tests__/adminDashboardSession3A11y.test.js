const fs = require('fs');
const path = require('path');
const ux = require('../frontend/public/js/admin-dashboard-ux');

describe('Admin Dashboard Session 3: A11y, safety guards & polish (F6, F9, F10, F12, F16, F22, F23)', () => {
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

  test('F6: enforces 44px touch targets for modal closes, mobile tabs/chips/pagination, and pending email button', () => {
    ['close-modal', 'close-toggle-conf-modal', 'close-bulk-email-modal', 'close-cmd-palette'].forEach((id) => {
      expect(dashboardSrc).toMatch(new RegExp(`id="${id}"[^>]*min-w-\\[44px\\][^>]*min-h-\\[44px\\]`));
    });
    expect(dashboardSrc).toMatch(/id="kpi-pending-email-btn"[^>]*py-1\.5 px-1\.5 -my-1/);
    expect(cssSrc).toContain('@media (max-width: 639px), (pointer: coarse)');
    expect(cssSrc).toContain('#prev-page-btn');
    expect(cssSrc).toContain('#next-page-btn');
    expect(cssSrc).toContain('#participants-page-size');
    expect(cssSrc).toContain('min-height: 44px;');
    expect(cssSrc).toContain('scale(1.5)');
  });

  test('F9: adds skip link, hides sr-only select from Tab, adds ARIA progressbars and WAI-ARIA tab keyboard navigation', () => {
    expect(layoutSrc).toContain('href="#main-content"');
    expect(layoutSrc).toContain('Chuyển đến nội dung chính');
    expect(layoutSrc).toContain('<main id="main-content"');

    expect(dashboardSrc).toMatch(/id="filter-email-status"[^>]*tabindex="-1"[^>]*aria-hidden="true"/);
    ['ArrowLeft', 'ArrowRight', 'Home', 'End'].forEach((key) => {
      expect(dashboardSrc).toContain(`e.key === '${key}'`);
    });

    [
      'kpi-email-progress-bar',
      'lunch-ratio-bar',
      'dinner-ratio-bar',
      'transport-ratio-bar',
      'hocvien-ratio-bar',
      'donvingoai-ratio-bar',
    ].forEach((barId) => {
      expect(dashboardSrc).toMatch(new RegExp(`id="${barId}"[^>]*role="progressbar"[^>]*aria-valuemin="0"[^>]*aria-valuemax="100"[^>]*aria-valuenow="`));
    });
    expect(dashboardSrc).toContain("el.setAttribute('aria-valuenow', String(pctVal))");
  });

  test('F10: debounces participant search (180ms) and conditionally disables stagger animation on filter/search', () => {
    expect(dashboardSrc).toContain('searchDebounceTimer');
    expect(dashboardSrc).toContain('}, 180);');
    expect(dashboardSrc).toContain('function renderParticipantsTable(participants, { stagger = false } = {})');
    expect(dashboardSrc).toContain('renderParticipantsTable(currentParticipants, { stagger: false });');
    expect(dashboardSrc).toContain('renderParticipantsTable(currentParticipants, { stagger: !silent });');
  });

  test('F12: guards unsaved participant edits and locks modal controls while PUT request is in flight', () => {
    expect(dashboardSrc).toContain('let isEditFormDirty = false;');
    expect(dashboardSrc).toContain('let isSavingParticipant = false;');
    expect(dashboardSrc).toContain("Bạn có thay đổi chưa lưu. Bạn có chắc muốn đóng mà không lưu?");
    expect(dashboardSrc).toContain('data-static-backdrop="true"');
    expect(dashboardSrc).toContain("participantModal.dataset.staticBackdrop = 'true'");
    expect(dashboardSrc).toContain('if (closeModalBtn) closeModalBtn.disabled = true;');
    expect(dashboardSrc).toContain('if (closeModalFooterBtn) closeModalFooterBtn.disabled = true;');
  });

  test('F16: implements Command Palette combobox ARIA, scrollIntoView active option update, and silent fetch when empty', () => {
    expect(dashboardSrc).toMatch(/id="cmd-palette-input"[^>]*role="combobox"[^>]*aria-expanded="true"[^>]*aria-controls="cmd-palette-list"[^>]*aria-activedescendant=""/);
    expect(dashboardSrc).toContain('id="cmd-palette-list"');
    expect(dashboardSrc).toContain('role="group" aria-labelledby="${labelId}"');
    expect(dashboardSrc).toContain('id="cmd-opt-${globalIdx}"');
    expect(dashboardSrc).toContain("activeEl.scrollIntoView({ block: 'nearest' })");
    expect(dashboardSrc).toContain('function updateCommandPaletteActiveOption()');
    expect(dashboardSrc).toContain('if (currentParticipants.length === 0 && conferenceSelect && conferenceSelect.value)');
  });

  test('F23: persists privacy mask and masks participant contact details in Command Palette when enabled', () => {
    expect(dashboardSrc).toContain("const PRIVACY_MASK_STORAGE_KEY = 'vmmu-admin-privacy-masked';");
    expect(dashboardSrc).toContain('title="Chỉ làm mờ hiển thị trên màn hình này"');

    const maskedWithEmailAsWorkunit = ux.buildCommandPaletteItems({
      query: '',
      participants: [
        { _id: 'p1', displayId: '0001', name: 'Nguyễn A', email: 'secret@vmmu.edu.vn', phone: '0912345678', workunit: '' },
        { _id: 'p2', displayId: '0002', name: 'Trần B', email: 'b@vmmu.edu.vn', phone: '0987654321', workunit: 'Khoa Nội' },
        { _id: 'p3', displayId: '0003', name: 'Lê C', email: 'c@vmmu.edu.vn', phone: '0909123456', workunit: '0909123456' },
      ],
      privacyMasked: true,
    });
    expect(maskedWithEmailAsWorkunit.participants[0].subtitle).toBe('0001 · ••••••');
    expect(maskedWithEmailAsWorkunit.participants[1].subtitle).toBe('0002 · Khoa Nội');
    expect(maskedWithEmailAsWorkunit.participants[2].subtitle).toBe('0003 · ••••••');
    expect(JSON.stringify(maskedWithEmailAsWorkunit.participants)).not.toContain('secret@vmmu.edu.vn');
    expect(JSON.stringify(maskedWithEmailAsWorkunit.participants)).not.toContain('0909123456');

    const unmasked = ux.buildCommandPaletteItems({
      query: '',
      participants: [
        { _id: 'p1', displayId: '0001', name: 'Nguyễn A', email: 'secret@vmmu.edu.vn', workunit: '' },
      ],
      privacyMasked: false,
    });
    expect(unmasked.participants[0].subtitle).toBe('0001 · secret@vmmu.edu.vn');
  });

  test('F22 & Polish: refreshes relative timestamps every 60s and removes border-l-4 from active sidebar nav items', () => {
    expect(dashboardSrc).toContain('data-timestamp=');
    expect(dashboardSrc).toContain('function refreshRelativeTimestamps()');
    expect(dashboardSrc).toContain('setInterval(refreshRelativeTimestamps, 60000);');

    expect(layoutSrc).not.toContain('border-l-4 border-teal-600 rounded-r-xl');
    expect(layoutSrc).toContain('rounded-xl ring-1 ring-teal-200/80');
  });
});
