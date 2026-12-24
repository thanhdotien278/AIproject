const fs = require('fs');
const path = require('path');

describe('Admin Dashboard Batch 5 Adapt & Layout (F11, F14, F16, F17, F20)', () => {
  const dashboardSrc = fs.readFileSync(
    path.join(__dirname, '..', 'frontend', 'views', 'admin', 'dashboard.ejs'),
    'utf8'
  );
  const cssSrc = fs.readFileSync(
    path.join(__dirname, '..', 'frontend', 'public', 'css', 'admin-premium.css'),
    'utf8'
  );

  test('F11: allows resending email with confirmation modal and preserves enabled button state', () => {
    expect(dashboardSrc).not.toMatch(/send-email-btn[^>]*<%=\s*participant\.emailSent\s*\?\s*'disabled'/);
    expect(dashboardSrc).not.toMatch(/send-email-btn[^>]*\$\{\s*participant\.emailSent\s*\?\s*'disabled'/);
    expect(dashboardSrc).toContain('data-email-sent="<%= participant.emailSent ? \'true\' : \'false\' %>"');
    expect(dashboardSrc).toContain('data-email-sent="${participant.emailSent ? \'true\' : \'false\'}"');
    expect(dashboardSrc).toContain("participant.emailSent ? 'Gửi lại' : 'Gửi Email'");

    expect(dashboardSrc).toContain('function confirmAndResendEmail(participantId, participantName, button)');
    expect(dashboardSrc).toContain('id="resend-email-modal-title"');
    expect(dashboardSrc).toContain('data-modal-close data-initial-focus');
    expect(dashboardSrc).toContain('window.adminModal.open(confirmBox, button)');
    expect(dashboardSrc).toContain("if (this.dataset.emailSent === 'true')");

    expect(dashboardSrc).toContain("button.textContent = 'Gửi lại';");
    expect(dashboardSrc).toContain("button.dataset.emailSent = 'true';");
    expect(cssSrc).toContain('min-width: 84px;');
  });

  test('F14: replaces hardcoded military audience options with dynamic conference-based list and preserves dynamic option fallback', () => {
    const hardcodedMilitary = [
      'Sĩ quan',
      'Quân nhân chuyên nghiệp',
      'Viên chức quốc phòng',
      'Hạ sĩ quan binh sĩ',
    ];
    hardcodedMilitary.forEach((label) => {
      expect(dashboardSrc).not.toContain(`value="${label}"`);
    });

    expect(dashboardSrc).toContain('function populateTargetAudienceOptions(conference)');
    expect(dashboardSrc).toContain('populateTargetAudienceOptions(conference);');
    expect(dashboardSrc).toContain("const defaultNeutralAudiences = ['Cán bộ / Nhân sự', 'Chuyên gia / Báo cáo viên', 'Học viên / Sinh viên', 'Khách mời'];");
    expect(dashboardSrc).toContain("const DEFAULT_TARGET_AUDIENCES = ['Cán bộ / Nhân sự', 'Chuyên gia / Báo cáo viên', 'Học viên / Sinh viên', 'Khách mời'];");
    expect(dashboardSrc).toContain('initialConf.targetAudience');
    expect(dashboardSrc).toContain("dynamicOpt.dataset.dynamicOption = 'true';");
  });

  test('F16: keeps sticky thead with solid light/dark backgrounds and natural page scroll (updated by Session 5 F3)', () => {
    expect(dashboardSrc).toContain('id="participants-table-wrapper" class="hidden md:block overflow-x-auto w-full"');
    expect(dashboardSrc).not.toContain('max-height: 70vh; overflow-y: auto;');
    expect(dashboardSrc).toContain('<thead class="bg-slate-50 sticky top-0 xl:top-[61px] z-[5]">');
    expect(cssSrc).toContain('[data-theme="dark"] #participants-card thead');
    expect(cssSrc).toContain('background-color: var(--ux-bg-subtle) !important;');
  });

  test('F17: adds accessible column sorting for displayId and registrationTime plus / search shortcut', () => {
    expect(dashboardSrc).toContain('data-sort-by="displayId"');
    expect(dashboardSrc).toContain('data-sort-by="registrationTime"');
    expect(dashboardSrc).toContain('aria-sort="none"');
    expect(dashboardSrc).toContain("th.setAttribute('aria-sort', 'ascending')");
    expect(dashboardSrc).toContain("th.setAttribute('aria-sort', 'descending')");
    expect(dashboardSrc).toContain("th.setAttribute('aria-sort', 'none')");
    expect(dashboardSrc).toContain('function syncSortHeadersUI()');
    expect(dashboardSrc).toMatch(/if \(conferenceChanged\) \{[\s\S]*?clearParticipantFiltersState\(\);\s*sortBy = null;\s*sortDir = null;\s*syncSortHeadersUI\(\);/);

    expect(dashboardSrc).toContain("if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey)");
    expect(dashboardSrc).toContain("if (document.querySelector('[role=\"dialog\"]:not(.hidden)'))");
    expect(dashboardSrc).toContain('searchInput.focus();');
    expect(dashboardSrc).toContain('>/' + '</kbd> tìm nhanh đại biểu');
  });

  test('F20: adds external link cues for new-tab actions and 44px mobile touch targets', () => {
    const qrcodeIdx = dashboardSrc.indexOf('id="open-qrcode-link"');
    const dashboardIdx = dashboardSrc.indexOf('id="open-dashboard-link"');
    expect(qrcodeIdx).toBeGreaterThan(-1);
    expect(dashboardIdx).toBeGreaterThan(qrcodeIdx);

    const qrcodeBlock = dashboardSrc.slice(qrcodeIdx, dashboardIdx);
    const dashboardBlock = dashboardSrc.slice(dashboardIdx, dashboardIdx + 1800);
    expect(qrcodeBlock).toContain('<span class="sr-only">(mở tab mới)</span>');
    expect(dashboardBlock).toContain('<span class="sr-only">(mở tab mới)</span>');
    expect(qrcodeBlock).toContain('M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14');
    expect(dashboardBlock).toContain('M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14');

    const mobileMediaIdx = cssSrc.indexOf('@media (max-width: 639px), (pointer: coarse)');
    expect(mobileMediaIdx).toBeGreaterThan(-1);
    const mobileBlock = cssSrc.slice(mobileMediaIdx, mobileMediaIdx + 300);
    expect(mobileBlock).toContain('#reset-filters-btn');
    expect(mobileBlock).toContain('#kpi-pending-email-btn');
    expect(mobileBlock).toContain('min-height: 44px;');
  });
});
