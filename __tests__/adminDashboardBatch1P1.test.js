const fs = require('fs');
const path = require('path');
const ux = require('../frontend/public/js/admin-dashboard-ux');

describe('Admin Dashboard Batch 1 P1 Harden (F1, F2, F3, F6, F8, F10)', () => {
  const dashboardSrc = fs.readFileSync(
    path.join(__dirname, '..', 'frontend', 'views', 'admin', 'dashboard.ejs'),
    'utf8'
  );

  test('maskEmailAddress masks standard and short local parts safely', () => {
    expect(ux.maskEmailAddress('nguyenvana@vmmu.edu.vn')).toBe('ng***@vmmu.edu.vn');
    expect(ux.maskEmailAddress('ab@vmmu.edu.vn')).toBe('a***@vmmu.edu.vn');
    expect(ux.maskEmailAddress('a@example.com')).toBe('a***@example.com');
    expect(ux.maskEmailAddress('not-an-email')).toBe('••••••');
    expect(ux.maskEmailAddress('')).toBe('-');
    expect(ux.maskEmailAddress(null)).toBe('-');
  });

  test('F1: renders textual registration status badge alongside #conf-code without banned id', () => {
    expect(dashboardSrc).toContain('id="conf-registration-status"');
    expect(dashboardSrc).not.toContain('id="conference-status-badge"');
    expect(dashboardSrc).toContain('Đang mở');
    expect(dashboardSrc).toContain('Đã đóng');
    expect(dashboardSrc).toContain('const confRegistrationStatusEl = document.getElementById(\'conf-registration-status\');');
  });

  test('F2: clarifies #open-dashboard-link label when selected conference is closed while keeping href="/dashboard"', () => {
    expect(dashboardSrc).toContain('href="/dashboard"');
    expect(dashboardSrc).toContain('data-dashboard-link-label');
    expect(dashboardSrc).toContain('Thống kê hội nghị đang mở');
    expect(dashboardSrc).toContain('const openDashboardLink = document.getElementById(\'open-dashboard-link\');');
  });

  test('F3: resets filters only when conference changes, preserving filters on silent refresh', () => {
    expect(dashboardSrc).toContain('let lastLoadedConferenceCode = conferenceSelect ? conferenceSelect.value : \'\';');
    expect(dashboardSrc).toContain('function clearParticipantFiltersState()');
    expect(dashboardSrc).toContain('const conferenceChanged = Boolean(lastLoadedConferenceCode && lastLoadedConferenceCode !== conferenceCode);');
    expect(dashboardSrc).toContain('if (conferenceChanged) {');
    expect(dashboardSrc).toContain('clearParticipantFiltersState();');
  });

  test('F6: delete confirmation modal includes displayId, masked-aware email, and workunit', () => {
    expect(dashboardSrc).toContain('data-display-id=');
    expect(dashboardSrc).toContain('data-email=');
    expect(dashboardSrc).toContain('data-workunit=');
    expect(dashboardSrc).toContain('async function confirmAndDeleteParticipant(participantId, participantName, participantMeta = {})');
    expect(dashboardSrc).toContain('UX.maskEmailAddress ? UX.maskEmailAddress(participantMeta.email)');
    expect(dashboardSrc).toContain('Mã ĐB:');
    expect(dashboardSrc).toContain('Email:');
    expect(dashboardSrc).toContain('Đơn vị:');
  });

  test('F8: removes h2 tags from KPI numeric values and adds sr-only section heading', () => {
    expect(dashboardSrc).toContain('id="kpi-section-heading" class="sr-only"');
    expect(dashboardSrc).not.toMatch(/<h2[^>]*id="(total-registrations|lunch-count|dinner-count|transport-count|hocvien-count|donvingoai-count)"/);
  });

  test('F10: bulk email modal shows full conference name, sample preview, warning, progress live region, and partial failure alert', () => {
    expect(dashboardSrc).toContain('id="bulk-email-preview"');
    expect(dashboardSrc).toContain('id="bulk-email-warning"');
    expect(dashboardSrc).toMatch(/id="bulk-email-progress"[^>]*role="status"[^>]*aria-live="polite"/);
    expect(dashboardSrc).toContain('id="bulk-email-progress-text"');
    expect(dashboardSrc).toContain('bulkEmailElapsedTimer');
    expect(dashboardSrc).toContain('Number(result.failedCount) > 0');
  });
});
