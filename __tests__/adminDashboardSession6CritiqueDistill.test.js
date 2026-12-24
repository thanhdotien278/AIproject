const fs = require('fs');
const path = require('path');
const ux = require('../frontend/public/js/admin-dashboard-ux');

describe('Admin Dashboard Session 6 Critique Distill (F5, F7 desktop, F15, F16)', () => {
  const dashboardSrc = fs.readFileSync(
    path.join(__dirname, '..', 'frontend', 'views', 'admin', 'dashboard.ejs'),
    'utf8'
  );
  const cssSrc = fs.readFileSync(
    path.join(__dirname, '..', 'frontend', 'public', 'css', 'admin-premium.css'),
    'utf8'
  );

  describe('F5: remove duplicate Tất cả quick chip and turn Có phát biểu into a self-contained toggle', () => {
    test('removes data-quick-chip="all" and makes data-quick-chip="speech" an aria-pressed toggle chip', () => {
      const chipsStart = dashboardSrc.indexOf('id="quick-filter-chips"');
      const chipsEnd = dashboardSrc.indexOf('id="participants-count-summary"', chipsStart);
      expect(chipsStart).toBeGreaterThan(-1);
      expect(chipsEnd).toBeGreaterThan(chipsStart);
      const chipsBlock = dashboardSrc.slice(chipsStart, chipsEnd);

      expect(chipsBlock).not.toContain('data-quick-chip="all"');
      expect(chipsBlock).toMatch(/<button type="button" data-quick-chip="speech" aria-pressed="false" class="ux-chip">Có phát biểu<\/button>/);
      expect(chipsBlock).toContain('id="active-kpi-filter-pill"');

      expect(dashboardSrc).toContain("btn.setAttribute('aria-pressed', String(isActive));");
      expect(dashboardSrc).toContain("const currentlyActive = btn.getAttribute('aria-pressed') === 'true';");
      expect(dashboardSrc).toContain("applyQuickFilter(currentlyActive ? 'all' : chipKey);");
    });
  });

  describe('F7 (Desktop): declutter top header with accessible overflow menu isolating Help and Toggle Registration', () => {
    test('folds #dashboard-help-btn and #toggle-conference-btn into #conference-more-actions-menu with divider, ARIA menu semantics, and Escape/click-outside handling', () => {
      const confInfoIdx = dashboardSrc.indexOf('id="conference-info"');
      expect(confInfoIdx).toBeGreaterThan(-1);
      const topCommandBar = dashboardSrc.slice(0, confInfoIdx);

      expect(topCommandBar).toMatch(/id="conference-more-actions-btn"[\s\S]{0,240}aria-haspopup="menu"[\s\S]{0,120}aria-expanded="false"[\s\S]{0,120}aria-controls="conference-more-actions-menu"/);
      expect(topCommandBar).toMatch(/id="conference-more-actions-menu"[\s\S]{0,120}role="menu"/);

      const menuStart = topCommandBar.indexOf('id="conference-more-actions-menu"');
      expect(menuStart).toBeGreaterThan(-1);
      const menuBlock = topCommandBar.slice(menuStart);

      expect(menuBlock).toContain('id="dashboard-help-btn"');
      expect(menuBlock).toContain('id="toggle-conference-wrap"');
      expect(menuBlock).toContain('id="toggle-conference-btn"');
      expect(menuBlock).toContain('role="menuitem"');
      expect(menuBlock).toMatch(/id="toggle-conference-wrap"[^>]*border-t/);

      // Preserves primary header IDs outside menu
      expect(topCommandBar.slice(0, menuStart)).toContain('id="refresh-dashboard-btn"');
      expect(topCommandBar.slice(0, menuStart)).toContain('id="conference-select"');
      expect(topCommandBar.slice(0, menuStart)).toContain('id="new-conference-btn"');

      // Keyboard Escape + click-outside closing logic
      expect(dashboardSrc).toContain('function closeConferenceMoreActionsMenu(');
      expect(dashboardSrc).toContain("conferenceMoreActionsBtn.setAttribute('aria-expanded', 'false');");
      expect(dashboardSrc).toContain("conferenceMoreActionsBtn.setAttribute('aria-expanded', 'true');");
      expect(dashboardSrc).toContain('if (conferenceMoreActions && !conferenceMoreActions.contains(e.target))');
      expect(dashboardSrc).toContain("if (e.key === 'Escape' && conferenceMoreActionsMenu && !conferenceMoreActionsMenu.classList.contains('hidden'))");

      // Dark-mode-safe elevated overflow menu surface
      expect(cssSrc).toContain('.ux-overflow-menu');
      expect(cssSrc).toContain('#conference-more-actions-btn');
    });
  });

  describe('F15: structure Edit Participant Modal into 3 scannable sections and collapse unconfigured Cấp bậc when empty', () => {
    test('shouldExpandExtraParticipantFields opens only when conference enables rank or participant already has rank', () => {
      expect(ux.shouldExpandExtraParticipantFields({ registrationFields: ['name', 'email', 'workunit'] }, { rank: '' })).toBe(false);
      expect(ux.shouldExpandExtraParticipantFields({ registrationFields: ['name', 'email'] }, { rank: '   ' })).toBe(false);
      expect(ux.shouldExpandExtraParticipantFields(null, {})).toBe(false);
      expect(ux.shouldExpandExtraParticipantFields({ registrationFields: ['name', 'rank'] }, { rank: '' })).toBe(true);
      expect(ux.shouldExpandExtraParticipantFields({ registrationFields: ['name'] }, { rank: 'Thượng tá' })).toBe(true);
    });

    test('groups #edit-participant-form into 3 titled fieldsets with balanced grids and collapsed #edit-extra-fields-details', () => {
      const formStart = dashboardSrc.indexOf('id="edit-participant-form"');
      const formEnd = dashboardSrc.indexOf('</form>', formStart);
      expect(formStart).toBeGreaterThan(-1);
      expect(formEnd).toBeGreaterThan(formStart);
      const formBlock = dashboardSrc.slice(formStart, formEnd);

      const sec1Idx = formBlock.indexOf('id="edit-section-identity"');
      const sec2Idx = formBlock.indexOf('id="edit-section-professional"');
      const sec3Idx = formBlock.indexOf('id="edit-section-logistics"');
      expect(sec1Idx).toBeGreaterThan(-1);
      expect(sec2Idx).toBeGreaterThan(sec1Idx);
      expect(sec3Idx).toBeGreaterThan(sec2Idx);

      const sec1 = formBlock.slice(sec1Idx, sec2Idx);
      const sec2 = formBlock.slice(sec2Idx, sec3Idx);
      const sec3 = formBlock.slice(sec3Idx);

      // Section 1: 4 balanced fields
      expect(sec1).toContain('<legend');
      expect(sec1).toContain('Liên hệ &amp; Định danh');
      expect(sec1).toContain('id="participant-id-display"');
      expect(sec1).toContain('id="participant-name"');
      expect(sec1).toContain('id="participant-email"');
      expect(sec1).toContain('id="participant-phone"');

      // Section 2: 6 balanced primary fields + collapsed extra fields details containing rank
      expect(sec2).toContain('Công tác &amp; Chuyên môn');
      expect(sec2).toContain('id="participant-workunit"');
      expect(sec2).toContain('id="participant-position"');
      expect(sec2).toContain('id="participant-academic"');
      expect(sec2).toContain('id="participant-speciality"');
      expect(sec2).toContain('id="participant-target-audience"');
      expect(sec2).toContain('id="participant-role"');

      expect(sec2).toMatch(/<details id="edit-extra-fields-details"[^>]*>/);
      expect(sec2).not.toMatch(/<details id="edit-extra-fields-details"[^>]*\bopen\b/);
      expect(sec2).toContain('Trường bổ sung (không bắt buộc)');
      expect(sec2).toMatch(/<details id="edit-extra-fields-details"[\s\S]*?id="participant-rank" name="rank"[\s\S]*?<\/details>/);

      // Section 3: logistics checkboxes, Session 1 email status guard, feedback/questions, registration time
      expect(sec3).toContain('Hậu cần &amp; Ghi chú');
      expect(sec3).toContain('id="participant-speech"');
      expect(sec3).toContain('id="participant-lunch"');
      expect(sec3).toContain('id="participant-dinner"');
      expect(sec3).toContain('id="participant-transport"');
      expect(sec3).toContain('id="participant-email-sent-status-badge"');
      expect(sec3).toContain('id="participant-email-sent-override"');
      expect(sec3).toContain('id="participant-feedback"');
      expect(sec3).toContain('id="participant-questions"');
      expect(sec3).toContain('id="participant-registration-time"');

      // Auto-open wiring in openEditParticipantModal
      expect(dashboardSrc).toContain('UX.shouldExpandExtraParticipantFields(confForFields, participant)');
    });
  });

  describe('F16: upgrade Command Palette with 3 hall-ops actions and trimmed empty-query shortlist', () => {
    const sampleConferences = [
      { code: 'CF01', name: 'Hội nghị 1', isActive: false },
      { code: 'CF02', name: 'Hội nghị 2', isActive: false },
      { code: 'CF03', name: 'Hội nghị 3', isActive: false },
      { code: 'CF04', name: 'Hội nghị 4', isActive: true },
      { code: 'CF05', name: 'Hội nghị 5', isActive: false },
    ];
    const sampleParticipants = [
      { _id: 'p1', displayId: '0001', name: 'Nguyễn Văn A', email: 'a@example.org', workunit: 'Khoa Nội', emailSent: false },
      { _id: 'p2', displayId: '0002', name: 'Trần Thị B', email: 'b@example.org', workunit: 'Khoa Ngoại', emailSent: true },
    ];

    test('empty query returns <=4 high-frequency actions, <=3 recent/active conferences, and 0 participants', () => {
      const emptyAdmin = ux.buildCommandPaletteItems({
        query: '   ',
        isAdmin: true,
        activeCode: 'CF05',
        conferences: sampleConferences,
        participants: sampleParticipants,
      });

      expect(emptyAdmin.actions.length).toBeLessThanOrEqual(4);
      expect(emptyAdmin.actions.map((a) => a.id)).toEqual([
        'action-copy-link',
        'action-open-qrcode',
        'action-toggle-privacy',
        'action-bulk-email',
      ]);
      expect(emptyAdmin.conferences).toHaveLength(3);
      expect(emptyAdmin.conferences.map((c) => c.code)).toContain('CF05');
      expect(emptyAdmin.conferences.map((c) => c.code)).toContain('CF04');
      expect(emptyAdmin.participants).toEqual([]);

      const emptyUser = ux.buildCommandPaletteItems({
        query: '',
        isAdmin: false,
        conferences: sampleConferences,
        participants: sampleParticipants,
      });
      expect(emptyUser.actions.length).toBeLessThanOrEqual(4);
      expect(emptyUser.actions.map((a) => a.id)).not.toContain('action-bulk-email');
      expect(emptyUser.actions.map((a) => a.id)).not.toContain('action-toggle-conference');
      expect(emptyUser.participants).toEqual([]);
    });

    test('non-empty query surfaces all 3 new core hall-ops commands, matching conferences, and matching participants', () => {
      const qrResult = ux.buildCommandPaletteItems({ query: 'QR', isAdmin: true });
      expect(qrResult.actions.map((a) => a.id)).toContain('action-open-qrcode');
      expect(qrResult.actions.find((a) => a.id === 'action-open-qrcode').label).toBe('Mở mã QR hội trường');

      const statsResult = ux.buildCommandPaletteItems({ query: 'thống kê', isAdmin: false });
      expect(statsResult.actions.map((a) => a.id)).toContain('action-open-stats');
      expect(statsResult.actions.find((a) => a.id === 'action-open-stats').label).toBe('Xem thống kê công khai');

      const toggleAdminResult = ux.buildCommandPaletteItems({ query: 'đăng ký hội nghị', isAdmin: true });
      expect(toggleAdminResult.actions.map((a) => a.id)).toContain('action-toggle-conference');
      expect(toggleAdminResult.actions.find((a) => a.id === 'action-toggle-conference').label).toBe('Đóng / Mở đăng ký hội nghị');

      const toggleUserResult = ux.buildCommandPaletteItems({ query: 'đăng ký hội nghị', isAdmin: false });
      expect(toggleUserResult.actions.map((a) => a.id)).not.toContain('action-toggle-conference');

      const participantResult = ux.buildCommandPaletteItems({
        query: 'Nguyễn',
        isAdmin: true,
        conferences: sampleConferences,
        participants: sampleParticipants,
      });
      expect(participantResult.participants).toHaveLength(1);
      expect(participantResult.participants[0].participantId).toBe('p1');
    });

    test('dashboard.ejs wires the 3 new hall-ops actions in executeCommandPaletteItem', () => {
      expect(dashboardSrc).toContain("item.id === 'action-open-qrcode'");
      expect(dashboardSrc).toContain("item.id === 'action-open-stats'");
      expect(dashboardSrc).toContain("item.id === 'action-toggle-conference'");
      expect(dashboardSrc).toContain('toggleConferenceBtn?.click();');
    });
  });
});
