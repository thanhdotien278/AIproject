const fs = require('fs');
const path = require('path');

describe('Admin Dashboard Hardening (F1, F2, F3, F4, F6, F10, F11, F12, F31)', () => {
  const dashboardPath = path.join(__dirname, '..', 'frontend', 'views', 'admin', 'dashboard.ejs');
  const layoutPath = path.join(__dirname, '..', 'frontend', 'views', 'layouts', 'admin.ejs');
  const inputCssPath = path.join(__dirname, '..', 'frontend', 'public', 'css', 'src', 'input.css');

  const dashboardSrc = fs.readFileSync(dashboardPath, 'utf8');
  const layoutSrc = fs.readFileSync(layoutPath, 'utf8');
  const inputCssSrc = fs.readFileSync(inputCssPath, 'utf8');

  test('F1: confirmAndDeleteParticipant escapes participantName and sets aria-labelledby', () => {
    expect(dashboardSrc).toContain('aria-labelledby\', \'delete-participant-modal-title\'');
    expect(dashboardSrc).toContain('id="delete-participant-modal-title"');
    expect(dashboardSrc).toContain('escapeHtml(participantName)');
    expect(dashboardSrc).not.toContain('<strong>${participantName}</strong>');
    expect(dashboardSrc).toContain('window.adminModal.open(confirmBox)');
  });

  test('F3: adminModal implements focus entry, Tab focus trap, and body overflow-hidden scroll lock', () => {
    expect(layoutSrc).toContain("document.body.classList.toggle('overflow-hidden', hasOpenDialog())");
    expect(layoutSrc).toContain("if (event.key === 'Tab')");
    expect(layoutSrc).toContain('focusDialog(');
    expect(layoutSrc).toContain('tabindex');
    expect(dashboardSrc).toContain('window.adminModal.open(participantModal)');
    expect(dashboardSrc).toContain('window.adminModal.open(toggleConferenceModal, toggleConferenceBtn)');
    expect(dashboardSrc).toContain('window.adminModal.open(bulkEmailModal, sendBulkEmailsBtn)');
    expect(dashboardSrc).not.toContain("if (participantModal && !participantModal.classList.contains('hidden')) closeModal();");
  });

  test('F4: toggle conference modal prevents double-click and backdrop/Escape close during request', () => {
    expect(dashboardSrc).toContain('let isTogglingConference = false;');
    expect(dashboardSrc).toContain('if (isTogglingConference) return;');
    expect(dashboardSrc).toContain("toggleConferenceModal.dataset.staticBackdrop = 'true'");
    expect(dashboardSrc).toContain('delete toggleConferenceModal.dataset.staticBackdrop');
    expect(dashboardSrc).toContain('cancelToggleConfBtn.disabled = true');
    expect(dashboardSrc).toContain('closeToggleConfModalBtn.disabled = true');
  });

  test('F6: edit participant modal preserves dynamic targetAudience option', () => {
    expect(dashboardSrc).toContain('option[data-dynamic-option="true"]');
    expect(dashboardSrc).toContain("dynamicOpt.dataset.dynamicOption = 'true'");
  });

  test('F10: eliminates double-fetch on connect, SSR-renders metadata/summary, and provides retry button', () => {
    expect(dashboardSrc).toContain('let hasConnectedOnce = false;');
    expect(dashboardSrc).toContain('fetchDashboardData(conferenceSelect.value, { silent: true })');
    expect(dashboardSrc).toContain('id="retry-dashboard-fetch-btn"');
    expect(dashboardSrc).toContain('initialConf ? \'\' : \'hidden\'');
    expect(dashboardSrc).toContain("activeConfCode ? '?conferenceCode=' + encodeURIComponent(activeConfCode) : ''");
    expect(dashboardSrc).toContain('Math.max(1, Math.ceil(initialParticipantsList.length / 25))');
  });

  test('F31: .admin-input uses placeholder-slate-500 for WCAG AA contrast', () => {
    expect(inputCssSrc).toContain('placeholder-slate-500');
    expect(inputCssSrc).not.toContain('placeholder-slate-400');
  });

  test('F2: provides mobile card list (#participants-mobile-list), hidden md:block table wrapper, and [data-id] wiring', () => {
    expect(dashboardSrc).toContain('id="participants-mobile-list"');
    expect(dashboardSrc).toContain('class="hidden md:block overflow-x-auto w-full"');
    expect(dashboardSrc).toContain('participants.slice(0, 25).forEach');
    expect(dashboardSrc).toContain("this.closest('[data-id]')");
    expect(dashboardSrc).toContain("document.querySelectorAll('.email-status-' + participantId)");
  });

  test('F11: #admin-toast-container uses left-4 right-4 sm:left-auto to prevent 390px clipping', () => {
    expect(layoutSrc).toContain('id="admin-toast-container"');
    expect(layoutSrc).toContain('left-4 right-4 sm:left-auto');
  });

  test('F12: row action buttons enforce touch targets and focus-visible rings', () => {
    expect(dashboardSrc).toContain('min-h-[44px]');
    expect(dashboardSrc).toContain('min-h-[36px]');
    expect(dashboardSrc).toContain('focus-visible:ring-2');
  });

  test('F9: compact #conference-info strip includes #conf-code, #copy-register-link-btn, #open-qrcode-link, and #open-dashboard-link without tall heading', () => {
    expect(dashboardSrc).toContain('id="conf-code"');
    expect(dashboardSrc).toContain('id="copy-register-link-btn"');
    expect(dashboardSrc).toContain('id="open-qrcode-link"');
    expect(dashboardSrc).toContain("href=\"/qrcode<%= initialConf && initialConf.code ? '?code=' + encodeURIComponent(initialConf.code) : '' %>\"");
    expect(dashboardSrc).toContain('openQrcodeLink.href');
    expect(dashboardSrc).toContain('id="open-dashboard-link"');
    expect(dashboardSrc).toContain('href="/dashboard"');
    expect(dashboardSrc).not.toContain('Thông Tin Hội Nghị');
  });

  test('scroll lock only triggers for visible admin modal overlays and syncs on resize', () => {
    expect(layoutSrc).toContain("el.matches('[role=\"dialog\"][aria-modal=\"true\"]')");
    expect(layoutSrc).toContain("el.classList.contains('fixed')");
    expect(layoutSrc).toContain("el.classList.contains('inset-0')");
    expect(layoutSrc).toContain('isElementVisible(el)');
    expect(layoutSrc).toContain('style.display === \'none\'');
    expect(layoutSrc).toContain('style.visibility === \'hidden\'');
    expect(layoutSrc).toContain('el.getBoundingClientRect()');
    expect(layoutSrc).toContain('Boolean(mobileDrawer && isElementVisible(mobileDrawer))');
    expect(layoutSrc).toContain("window.addEventListener('resize', syncBodyScrollLock)");
  });
});
