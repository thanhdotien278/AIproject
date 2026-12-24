const fs = require('fs');
const path = require('path');
const ux = require('../frontend/public/js/admin-dashboard-ux');

describe('Admin Dashboard Session 4 Critique Bolder (F9)', () => {
  const dashboardSrc = fs.readFileSync(
    path.join(__dirname, '..', 'frontend', 'views', 'admin', 'dashboard.ejs'),
    'utf8'
  );
  const stylesSrc = fs.readFileSync(
    path.join(__dirname, '..', 'frontend', 'public', 'css', 'styles.css'),
    'utf8'
  );

  describe('computeConferenceOpsStatus', () => {
    const baseFrom = new Date('2026-12-24T01:00:00.000Z'); // 08:00 UTC+7

    test('reports closed gate when conference is inactive', () => {
      const result = ux.computeConferenceOpsStatus(
        {
          isActive: false,
          qrConfig: {
            availableFromAt: baseFrom.toISOString(),
            availableDurationMinutes: 60,
            rotationTtlSeconds: 30,
          },
        },
        new Date('2026-12-24T01:15:00.000Z')
      );

      expect(result.qr.state).toBe('closed');
      expect(result.qr.label).toBe('Cổng ĐK đã đóng');
      expect(result.qr.tone).toBe('muted');
      expect(result.qr.title).toContain('Khung QR:');
    });

    test('reports active dynamic QR within validity window with custom rotation TTL and tooltip', () => {
      const result = ux.computeConferenceOpsStatus(
        {
          isActive: true,
          qrConfig: {
            availableFromAt: baseFrom.toISOString(),
            availableDurationMinutes: 60,
            rotationTtlSeconds: 45,
          },
        },
        new Date('2026-12-24T01:30:00.000Z')
      );

      expect(result.qr.state).toBe('active');
      expect(result.qr.label).toBe('QR động 45s · Đang hiệu lực');
      expect(result.qr.tone).toBe('emerald');
      expect(result.qr.title).toContain('Khung hiệu lực QR:');
      expect(result.qr.title).toContain('45s');
    });

    test('reports upcoming and expired states outside QR validity window', () => {
      const conf = {
        isActive: true,
        qrConfig: {
          availableFromAt: baseFrom.toISOString(),
          availableDurationMinutes: 60,
          rotationTtlSeconds: 30,
        },
      };

      const upcoming = ux.computeConferenceOpsStatus(conf, new Date('2026-12-24T00:30:00.000Z'));
      expect(upcoming.qr.state).toBe('upcoming');
      expect(upcoming.qr.label).toBe('QR động 30s · Chưa đến giờ');
      expect(upcoming.qr.tone).toBe('amber');
      expect(upcoming.qr.title).toContain('Khung hiệu lực QR:');

      const expired = ux.computeConferenceOpsStatus(conf, new Date('2026-12-24T02:30:00.000Z'));
      expect(expired.qr.state).toBe('expired');
      expect(expired.qr.label).toBe('QR động 30s · Đã hết giờ');
      expect(expired.qr.tone).toBe('red');
      expect(expired.qr.title).toContain('đã kết thúc');
    });

    test('supports static fallback, missing window fallback, and legacy availableFromTime', () => {
      const staticQr = ux.computeConferenceOpsStatus({
        isActive: true,
        qrConfig: { enabled: false },
      });
      expect(staticQr.qr.state).toBe('static');
      expect(staticQr.qr.label).toBe('QR tĩnh · Đang mở');
      expect(staticQr.qr.tone).toBe('teal');

      const noWindow = ux.computeConferenceOpsStatus({
        isActive: true,
        qrConfig: { rotationTtlSeconds: 30 },
      });
      expect(noWindow.qr.state).toBe('open_no_window');
      expect(noWindow.qr.label).toBe('QR động 30s · Đang mở');

      // Legacy availableFromTime 08:00 Vietnam (01:00 UTC), duration 60m -> active at 01:20 UTC
      const legacy = ux.computeConferenceOpsStatus(
        {
          isActive: true,
          startDate: '2026-12-24T00:00:00.000Z',
          qrConfig: { availableFromTime: '08:00', availableDurationMinutes: 60, rotationTtlSeconds: 30 },
        },
        new Date('2026-12-24T01:20:00.000Z')
      );
      expect(legacy.qr.state).toBe('active');
    });

    test('reports real Wi-Fi/IP restriction states from qrConfig.requireWifi, wifiName, and allowedIps', () => {
      const withSsid = ux.computeConferenceOpsStatus({
        isActive: true,
        qrConfig: {
          requireWifi: true,
          wifiName: 'HVQY-HoiTruong',
          allowedIps: ['192.168.1.0/24'],
        },
      });
      expect(withSsid.wifi.enabled).toBe(true);
      expect(withSsid.wifi.label).toBe('Lọc Wi-Fi: HVQY-HoiTruong');
      expect(withSsid.wifi.tone).toBe('teal');
      expect(withSsid.wifi.title).toContain('HVQY-HoiTruong');
      expect(withSsid.wifi.title).toContain('192.168.1.0/24');

      const withIpsOnly = ux.computeConferenceOpsStatus({
        isActive: true,
        qrConfig: {
          requireWifi: true,
          wifiName: '',
          allowedIps: ['10.0.0.0/24', '192.168.10.5'],
        },
      });
      expect(withIpsOnly.wifi.enabled).toBe(true);
      expect(withIpsOnly.wifi.label).toBe('Lọc IP/Wi-Fi: Đang bật (2 dải)');

      const withDefaultIps = ux.computeConferenceOpsStatus({
        isActive: true,
        qrConfig: { requireWifi: true },
      });
      expect(withDefaultIps.wifi.label).toBe('Lọc IP/Wi-Fi: Đang bật');

      const openWifi = ux.computeConferenceOpsStatus({
        isActive: true,
        qrConfig: { requireWifi: false },
      });
      expect(openWifi.wifi.enabled).toBe(false);
      expect(openWifi.wifi.label).toBe('Lọc IP/Wi-Fi: Mở tự do');
      expect(openWifi.wifi.tone).toBe('muted');
    });
  });

  describe('computeRegistrationMomentum', () => {
    const now = new Date(2026, 11, 24, 10, 0, 0); // Local 24/12/2026 10:00

    test('computes expectedParticipants fill, overflow state, maxAttendees fallback, and empty target cleanly', () => {
      const normal = ux.computeRegistrationMomentum(
        [],
        { expectedParticipants: 200, maxAttendees: 300 },
        now,
        125
      );
      expect(normal.hasCapacityTarget).toBe(true);
      expect(normal.targetKind).toBe('expected');
      expect(normal.capacityPct).toBe(63);
      expect(normal.barPct).toBe(63);
      expect(normal.isOverflow).toBe(false);
      expect(normal.capacityLabel).toBe('125 / 200 dự kiến (63%)');

      const overflow = ux.computeRegistrationMomentum(
        [],
        { expectedParticipants: 200, maxAttendees: 300 },
        now,
        220
      );
      expect(overflow.isOverflow).toBe(true);
      expect(overflow.capacityPct).toBe(110);
      expect(overflow.barPct).toBe(100);
      expect(overflow.overflowLabel).toBe('Vượt dự kiến');
      expect(overflow.capacityLabel).toBe('220 / 200 dự kiến (110%)');

      const fallbackMax = ux.computeRegistrationMomentum(
        [],
        { expectedParticipants: 0, maxAttendees: 100 },
        now,
        30
      );
      expect(fallbackMax.hasCapacityTarget).toBe(true);
      expect(fallbackMax.targetKind).toBe('max');
      expect(fallbackMax.capacityLabel).toBe('30 / 100 tối đa (30%)');

      const noTarget = ux.computeRegistrationMomentum(
        [],
        { expectedParticipants: 0, maxAttendees: 0 },
        now,
        10
      );
      expect(noTarget.hasCapacityTarget).toBe(false);
      expect(noTarget.capacityLabel).toBe('');
    });

    test('computes recent 30m pace, today count, and idle fallback using registrationTime/registrationDate', () => {
      const recentParticipants = [
        { registrationDate: new Date(2026, 11, 24, 9, 50, 0).toISOString() },
        { registrationTime: new Date(2026, 11, 24, 9, 35, 0).toISOString() },
        { registrationDate: new Date(2026, 11, 24, 8, 0, 0).toISOString() },
        { registrationDate: new Date(2026, 11, 23, 15, 0, 0).toISOString() },
      ];
      const active = ux.computeRegistrationMomentum(recentParticipants, { expectedParticipants: 50 }, now);
      expect(active.recent30mCount).toBe(2);
      expect(active.todayCount).toBe(3);
      expect(active.momentumState).toBe('active');
      expect(active.momentumLabel).toBe('+2 trong 30 phút qua');
      expect(active.momentumTitle).toContain('Hôm nay: +3');

      const todayOnly = ux.computeRegistrationMomentum(
        [
          { registrationDate: new Date(2026, 11, 24, 7, 15, 0).toISOString() },
          { registrationDate: new Date(2026, 11, 24, 8, 20, 0).toISOString() },
        ],
        { expectedParticipants: 50 },
        now
      );
      expect(todayOnly.recent30mCount).toBe(0);
      expect(todayOnly.todayCount).toBe(2);
      expect(todayOnly.momentumState).toBe('today');
      expect(todayOnly.momentumLabel).toBe('Hôm nay: +2');

      const idle = ux.computeRegistrationMomentum(
        [{ registrationDate: new Date(2026, 11, 20, 9, 0, 0).toISOString() }],
        { expectedParticipants: 50 },
        now
      );
      expect(idle.recent30mCount).toBe(0);
      expect(idle.todayCount).toBe(0);
      expect(idle.momentumState).toBe('idle');
      expect(idle.momentumLabel).toBe('Chưa có đăng ký mới hôm nay');
    });
  });

  describe('dashboard.ejs SSR & client hydration hooks', () => {
    test('keeps #conference-info streamlined with conference code, full name, and quick actions (UI Canvas approved)', () => {
      const confInfoStart = dashboardSrc.indexOf('id="conference-info"');
      const kpiGridStart = dashboardSrc.indexOf('id="kpi-grid"');
      expect(confInfoStart).toBeGreaterThan(-1);
      expect(kpiGridStart).toBeGreaterThan(confInfoStart);

      const confInfoBlock = dashboardSrc.slice(confInfoStart, kpiGridStart);
      expect(confInfoBlock).toContain('id="conf-code"');
      expect(confInfoBlock).toContain('id="conf-name"');
      expect(confInfoBlock).toContain('id="copy-register-link-btn"');
      expect(confInfoBlock).toContain('id="open-qrcode-link"');
      expect(confInfoBlock).toContain('id="open-dashboard-link"');
      expect(confInfoBlock).not.toContain('id="conference-ops-status"');
      expect(confInfoBlock).not.toContain('id="conf-qr-status"');
      expect(confInfoBlock).not.toContain('id="conf-wifi-status"');
      expect(confInfoBlock).not.toContain('id="conf-location"');
    });

    test('renders capacity fill bar and live momentum indicator inside KPI Hero card', () => {
      const heroStart = dashboardSrc.indexOf('ux-kpi-hero');
      const secondaryStart = dashboardSrc.indexOf('<!-- Secondary KPIs -->');
      expect(heroStart).toBeGreaterThan(-1);
      expect(secondaryStart).toBeGreaterThan(heroStart);

      const heroBlock = dashboardSrc.slice(heroStart, secondaryStart);
      expect(heroBlock).toContain('id="kpi-recent-momentum"');
      expect(heroBlock).toContain('id="kpi-capacity-wrap"');
      expect(heroBlock).toContain('id="kpi-capacity-summary"');
      expect(heroBlock).toContain('id="kpi-capacity-overflow"');
      expect(heroBlock).toContain('id="kpi-capacity-bar"');
      expect(heroBlock).toContain('role="progressbar"');
    });

    test('wires UX.computeConferenceOpsStatus and UX.computeRegistrationMomentum for live updates', () => {
      expect(dashboardSrc).toContain('UX.computeConferenceOpsStatus(conference, new Date())');
      expect(dashboardSrc).toContain('UX.computeRegistrationMomentum(participants, conference, new Date(), totalOverride)');
      expect(dashboardSrc).toContain('updateConferenceOpsStatusDisplay(conference);');
      expect(dashboardSrc).toContain('updateRegistrationMomentumDisplay(');
      expect(dashboardSrc).toContain('updateConferenceOpsStatusDisplay(currentConferenceDetails);');
    });

    test('includes compiled Tailwind utilities used by F9 in styles.css', () => {
      expect(stylesSrc).toContain('.bg-emerald-600');
      expect(stylesSrc).toContain('.bg-amber-500');
      expect(stylesSrc).toContain('sm\\:ml-auto');
    });
  });
});
