const fs = require('fs');
const path = require('path');
const ux = require('../frontend/public/js/admin-dashboard-ux');

describe('Admin Dashboard Session 1 Critique Harden (F1, F6, F18)', () => {
  const dashboardSrc = fs.readFileSync(
    path.join(__dirname, '..', 'frontend', 'views', 'admin', 'dashboard.ejs'),
    'utf8'
  );
  const cssSrc = fs.readFileSync(
    path.join(__dirname, '..', 'frontend', 'public', 'css', 'admin-premium.css'),
    'utf8'
  );

  describe('F1: 401 session expiry recovery & stale pagination/count cleanup', () => {
    test('resolveSafeLoginUrl only accepts safe same-origin relative paths', () => {
      expect(ux.resolveSafeLoginUrl('/admin/login')).toBe('/admin/login');
      expect(ux.resolveSafeLoginUrl('/admin/login?next=%2Fadmin%2Fdashboard')).toBe('/admin/login?next=%2Fadmin%2Fdashboard');
      expect(ux.resolveSafeLoginUrl('//evil.example/login')).toBe('/admin/login');
      expect(ux.resolveSafeLoginUrl('/\\evil.example')).toBe('/admin/login');
      expect(ux.resolveSafeLoginUrl('https://evil.example/admin/login')).toBe('/admin/login');
      expect(ux.resolveSafeLoginUrl('javascript:alert(1)')).toBe('/admin/login');
      expect(ux.resolveSafeLoginUrl('/admin/login\r\nX-Test: 1')).toBe('/admin/login');
      expect(ux.resolveSafeLoginUrl('')).toBe('/admin/login');
      expect(ux.resolveSafeLoginUrl(null)).toBe('/admin/login');
    });

    test('classifyDashboardFetchError distinguishes 401/authRequired from generic fetch failures', () => {
      expect(ux.classifyDashboardFetchError({ status: 401 })).toEqual({
        isAuthExpired: true,
        status: 401,
        loginUrl: '/admin/login',
        syncState: 'auth_expired',
        summaryText: 'Phiên đăng nhập đã hết hạn',
      });

      expect(ux.classifyDashboardFetchError({
        status: 200,
        authRequired: true,
        loginUrl: '/admin/login?reason=expired',
      })).toEqual({
        isAuthExpired: true,
        status: 200,
        loginUrl: '/admin/login?reason=expired',
        syncState: 'auth_expired',
        summaryText: 'Phiên đăng nhập đã hết hạn',
      });

      expect(ux.classifyDashboardFetchError({
        status: 401,
        authRequired: true,
        loginUrl: 'https://phish.example/login',
      }).loginUrl).toBe('/admin/login');

      expect(ux.classifyDashboardFetchError({ status: 500 })).toEqual({
        isAuthExpired: false,
        status: 500,
        loginUrl: '/admin/login',
        syncState: 'error',
        summaryText: 'Không thể tải danh sách đại biểu',
      });

      expect(ux.classifyDashboardFetchError({ status: 0 })).toEqual({
        isAuthExpired: false,
        status: 0,
        loginUrl: '/admin/login',
        syncState: 'error',
        summaryText: 'Không thể tải danh sách đại biểu',
      });
    });

    test('dashboard.ejs preserves 401 payload, renders relogin CTA on 401, and clears stale pagination/count', () => {
      expect(dashboardSrc).toContain('err.status = response.status;');
      expect(dashboardSrc).toContain('err.authRequired = Boolean(data.authRequired);');
      expect(dashboardSrc).toContain('err.loginUrl = data.loginUrl;');

      expect(dashboardSrc).toContain('id="relogin-dashboard-btn"');
      expect(dashboardSrc).toContain('id="relogin-dashboard-mobile-btn"');
      expect(dashboardSrc).toContain('>Đăng nhập lại</a>');
      expect(dashboardSrc).toContain('id="retry-dashboard-fetch-btn"');
      expect(dashboardSrc).toContain('id="retry-dashboard-fetch-mobile-btn"');

      expect(dashboardSrc).toContain("if (participantsPaginationEl) participantsPaginationEl.classList.add('hidden');");
      expect(dashboardSrc).toContain("if (participantsPaginationEl) participantsPaginationEl.classList.remove('hidden');");
      expect(dashboardSrc).toContain('if (prevPageBtn) prevPageBtn.disabled = true;');
      expect(dashboardSrc).toContain('if (nextPageBtn) nextPageBtn.disabled = true;');
      expect(dashboardSrc).toContain('if (pageSizeSelect) pageSizeSelect.disabled = true;');
      expect(dashboardSrc).toContain('if (countSummaryEl) countSummaryEl.textContent = classified.summaryText;');
    });
  });

  describe('F6: guard manual emailSent flag in Edit Participant Modal', () => {
    test('separates #participant-email-sent from registration options into collapsed <details> with read-only status badge', () => {
      const optionsStart = dashboardSrc.indexOf('Tùy chọn đăng ký');
      const optionsEnd = dashboardSrc.indexOf('Trạng thái email xác nhận');
      expect(optionsStart).toBeGreaterThan(-1);
      expect(optionsEnd).toBeGreaterThan(optionsStart);

      const registrationOptionsBlock = dashboardSrc.slice(optionsStart, optionsEnd);
      expect(registrationOptionsBlock).toContain('id="participant-speech"');
      expect(registrationOptionsBlock).toContain('id="participant-lunch"');
      expect(registrationOptionsBlock).toContain('id="participant-dinner"');
      expect(registrationOptionsBlock).toContain('id="participant-transport"');
      expect(registrationOptionsBlock).not.toContain('id="participant-email-sent"');

      expect(dashboardSrc).toContain('id="participant-email-sent-status-badge"');
      expect(dashboardSrc).toContain('Đã gửi email xác nhận');
      expect(dashboardSrc).toContain('Chưa gửi email xác nhận');

      expect(dashboardSrc).toMatch(/<details id="participant-email-sent-override"[^>]*>/);
      expect(dashboardSrc).not.toMatch(/<details id="participant-email-sent-override"[^>]*\bopen\b/);
      expect(dashboardSrc).toContain('Điều chỉnh trạng thái hệ thống (nâng cao)');
      expect(dashboardSrc).toContain('Chỉ thay đổi trạng thái đánh dấu trong hệ thống, không tự động gửi email.');
      expect(dashboardSrc).toMatch(/<details id="participant-email-sent-override"[\s\S]*?id="participant-email-sent" name="emailSent"[\s\S]*?<\/details>/);

      expect(dashboardSrc).toContain('syncParticipantEmailStatusBadge(emailSentFlag);');
      expect(dashboardSrc).toContain('if (participantEmailSentOverride) participantEmailSentOverride.open = false;');
      expect(dashboardSrc).toContain("['speech', 'lunch', 'dinner', 'transport', 'emailSent']");
    });
  });

  describe('F18: sync #realtime-sync-pill with fetch errors, last sync time, and manual refresh', () => {
    test('formatSyncTime formats HH:mm:ss cleanly and ignores invalid dates', () => {
      const sample = new Date(2026, 3, 24, 9, 5, 7);
      expect(ux.formatSyncTime(sample)).toBe('09:05:07');
      expect(ux.formatSyncTime('invalid-date')).toBe('');
      expect(ux.formatSyncTime(null)).toBe('');
    });

    test('sync pill reflects auth_expired, error, reconnecting, and online states with timestamp and manual refresh control', () => {
      expect(dashboardSrc).toContain('id="realtime-sync-pill"');
      expect(dashboardSrc).toContain('id="realtime-sync-dot"');
      expect(dashboardSrc).toContain('id="realtime-sync-label"');
      expect(dashboardSrc).toContain('id="realtime-sync-time"');

      expect(dashboardSrc).toContain("if (labelEl) labelEl.textContent = 'Hết phiên';");
      expect(dashboardSrc).toContain("realtimeSyncPill.classList.add('bg-red-50', 'text-red-800', 'border-red-200');");
      expect(dashboardSrc).toContain("if (realtimeSyncDot) realtimeSyncDot.classList.add('bg-red-500');");
      expect(dashboardSrc).toContain("if (labelEl) labelEl.textContent = 'Mất đồng bộ';");
      expect(dashboardSrc).toContain("if (labelEl) labelEl.textContent = 'Đang kết nối lại';");
      expect(dashboardSrc).toContain("if (labelEl) labelEl.textContent = 'Trực tuyến';");
      expect(dashboardSrc).toContain('lastSyncedAt = new Date();');

      expect(dashboardSrc).toMatch(/id="refresh-dashboard-btn"[\s\S]*?aria-label="Làm mới dữ liệu"/);
      expect(dashboardSrc).toMatch(/id="refresh-dashboard-btn"[\s\S]*?title="Làm mới dữ liệu"/);
      expect(dashboardSrc).toMatch(/<button type="button"[\s\S]*?id="refresh-dashboard-btn"/);
      expect(dashboardSrc).toContain('min-w-[44px] min-h-[44px]');
      expect(dashboardSrc).toContain("refreshDashboardBtn.setAttribute('aria-busy', 'true');");
      expect(dashboardSrc).toContain("if (refreshDashboardIcon) refreshDashboardIcon.classList.add('animate-spin');");
      expect(cssSrc).toContain('#refresh-dashboard-btn');
    });
  });
});
