const fs = require('fs');
const path = require('path');
const ux = require('../frontend/public/js/admin-dashboard-ux');

describe('Admin Dashboard Batch 4 Clarify (F9, F15, F23, F24)', () => {
  const dashboardSrc = fs.readFileSync(
    path.join(__dirname, '..', 'frontend', 'views', 'admin', 'dashboard.ejs'),
    'utf8'
  );

  test('F9: removes fake single-letter shortcut badges from command palette baseActions and hides empty badges', () => {
    const grouped = ux.buildCommandPaletteItems({
      query: '',
      isAdmin: true,
      conferences: [{ code: 'HN1', name: 'Hội nghị 1', isActive: true }],
      participants: [{ _id: 'p1', name: 'Nguyễn Văn A', emailSent: false }],
    });

    const fakeSingleLetters = new Set(['E', 'X', 'C', 'P', 'T', 'N']);
    grouped.actions.forEach((item) => {
      expect(fakeSingleLetters.has(item.shortcut)).toBe(false);
      expect(item.shortcut).toBe('');
    });

    expect(grouped.conferences[0].shortcut).toBe('Chuyển');
    expect(grouped.participants[0].shortcut).toBe('Chưa gửi');

    const searched = ux.buildCommandPaletteItems({
      query: 'Nguyễn',
      isAdmin: true,
      conferences: [{ code: 'HN1', name: 'Hội nghị 1', isActive: true }],
      participants: [{ _id: 'p1', name: 'Nguyễn Văn A', emailSent: false }],
    });
    expect(searched.participants[0].shortcut).toBe('Chưa gửi');

    expect(dashboardSrc).toContain("badge.classList.toggle('hidden', !nextText);");
    expect(dashboardSrc).toContain("${isActive || item.shortcut ? '' : 'hidden'}");
  });

  test('F15: syncs privacy toggle label and aria-label and shows notice inside participant edit modal when masked', () => {
    expect(dashboardSrc).toContain('data-privacy-label');
    expect(dashboardSrc).toContain('aria-label="Ẩn liên hệ (email và số điện thoại)"');
    expect(dashboardSrc).toContain("'Đang ẩn liên hệ — bấm để hiện lại'");
    expect(dashboardSrc).toContain("privacyMaskToggle.querySelector('[data-privacy-label]')");
    expect(dashboardSrc).toContain("privacyMasked ? 'Đang ẩn liên hệ' : 'Ẩn liên hệ'");

    expect(dashboardSrc).toContain('id="participant-modal-privacy-notice"');
    expect(dashboardSrc).toContain('Chế độ Ẩn liên hệ đang bật — thông tin email và SĐT của đại biểu này đang hiển thị rõ để chỉnh sửa.');
    expect(dashboardSrc).toContain("participantModalPrivacyNoticeEl.classList.toggle('hidden', !privacyMasked);");
    expect(dashboardSrc).toContain("participantModalPrivacyNoticeEl.classList.add('hidden');");
  });

  test('F23: defines formatActionError helper and applies it across dashboard actions', () => {
    expect(dashboardSrc).toContain('function formatActionError(status, fallbackMessage, actionHint)');
    expect(dashboardSrc).toContain('numericStatus === 401 || numericStatus === 403');
    expect(dashboardSrc).toContain('Phiên đăng nhập đã hết hạn hoặc không đủ quyền. Vui lòng tải lại trang và đăng nhập lại.');
    expect(dashboardSrc).toContain('Không thể kết nối máy chủ. Kiểm tra kết nối mạng và thử lại.');
    expect(dashboardSrc).toContain('numericStatus === 400 || numericStatus === 422');
    expect(dashboardSrc).toContain('Vui lòng kiểm tra lại dữ liệu đã nhập.');

    const usages = dashboardSrc.match(/formatActionError\(/g) || [];
    // 1 definition + calls across toggle conf, fetchDashboardData, sendSingleEmail, editParticipantForm, confirmBulkEmailBtn
    expect(usages.length).toBeGreaterThanOrEqual(10);
  });

  test('F24: adds contextual help button and accessible help modal covering all 4 operational topics', () => {
    expect(dashboardSrc).toContain('id="dashboard-help-btn"');
    expect(dashboardSrc).toContain('aria-label="Hướng dẫn vận hành & phím tắt"');
    expect(dashboardSrc).toContain('min-h-[36px]');
    expect(dashboardSrc).toContain('id="dashboard-help-modal"');
    expect(dashboardSrc).toContain('role="dialog"');
    expect(dashboardSrc).toContain('aria-modal="true"');
    expect(dashboardSrc).toContain('aria-labelledby="dashboard-help-modal-title"');
    expect(dashboardSrc).toContain('id="close-dashboard-help-btn"');
    expect(dashboardSrc).toContain('id="dashboard-help-close-footer"');
    expect(dashboardSrc).toContain('data-initial-focus');
    expect(dashboardSrc).toContain('window.adminModal.open(dashboardHelpModal, dashboardHelpBtn)');

    expect(dashboardSrc).toContain('<%= orgInternalKeyword %>');
    expect(dashboardSrc).toContain('Chế độ Ẩn liên hệ');
    expect(dashboardSrc).toContain('Gửi Email hàng loạt');
    expect(dashboardSrc).toContain('⌘K / Ctrl+K');
  });
});
