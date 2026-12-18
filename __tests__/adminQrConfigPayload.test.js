jest.mock('../backend/models/Participant', () => ({}));
jest.mock('../backend/models/User', () => ({}));
jest.mock('../backend/models/Conference', () => ({}));
jest.mock('../backend/models/Location', () => ({}));
jest.mock('nodemailer', () => ({ createTransport: jest.fn(() => ({})) }));
jest.mock('write-excel-file/universal', () => jest.fn());

const { _normalizeQrConfig, _resolveUpdatedQrConfig } = require('../backend/controllers/adminController');

function vietnamTimeIso(year, month, day, hour, minute) {
  return new Date(Date.UTC(year, month - 1, day, hour, minute) - 7 * 60 * 60 * 1000).toISOString();
}

describe('admin conference QR config payload', () => {
  test('edit conference payload persists availableFromAt from Vietnam local date and time', () => {
    const qrConfig = _normalizeQrConfig({
      qrConfig: {
        availableFromDate: '2026-07-01',
        availableFromTime: '07:45',
        availableDurationMinutes: '30',
        rotationTtlSeconds: '30',
      },
    });

    expect(qrConfig.availableFromAt).toBeInstanceOf(Date);
    expect(qrConfig.availableFromAt.toISOString()).toBe(vietnamTimeIso(2026, 7, 1, 7, 45));
    expect(qrConfig).not.toHaveProperty('availableFromTime');
  });

  test('syncs stale qrConfig when conference schedule changes without manual QR edits', () => {
    const existingConference = {
      startDate: new Date('2025-05-31T00:00:00.000Z'),
      endDate: new Date('2025-05-31T00:00:00.000Z'),
      time: '08:00 - 17:00',
      qrConfig: {
        availableFromAt: new Date(vietnamTimeIso(2025, 5, 31, 10, 45)),
        availableDurationMinutes: 30,
        rotationTtlSeconds: 30,
      },
    };
    const incomingQrConfig = _normalizeQrConfig({
      qrConfig: {
        availableFromDate: '2025-05-31',
        availableFromTime: '10:45',
        availableDurationMinutes: '30',
        rotationTtlSeconds: '30',
      },
    });

    const resolved = _resolveUpdatedQrConfig(
      existingConference,
      {
        startDate: '2026-12-16',
        endDate: '2026-12-17',
        time: '7:30-22:00',
      },
      incomingQrConfig,
    );

    expect(resolved.availableFromAt.toISOString()).toBe(vietnamTimeIso(2026, 12, 16, 7, 15));
    expect(resolved.availableDurationMinutes).toBe(2325);
  });

  test('preserves custom qrConfig when admin explicitly modifies QR availableFromAt', () => {
    const existingConference = {
      startDate: new Date('2025-05-31T00:00:00.000Z'),
      endDate: new Date('2025-05-31T00:00:00.000Z'),
      time: '08:00 - 17:00',
      qrConfig: {
        availableFromAt: new Date(vietnamTimeIso(2025, 5, 31, 10, 45)),
        availableDurationMinutes: 30,
        rotationTtlSeconds: 30,
      },
    };
    const incomingQrConfig = _normalizeQrConfig({
      qrConfig: {
        availableFromDate: '2026-12-17',
        availableFromTime: '20:00',
        availableDurationMinutes: '120',
        rotationTtlSeconds: '30',
      },
    });

    const resolved = _resolveUpdatedQrConfig(
      existingConference,
      {
        startDate: '2026-12-16',
        endDate: '2026-12-17',
        time: '7:30-22:00',
      },
      incomingQrConfig,
    );

    expect(resolved.availableFromAt.toISOString()).toBe(vietnamTimeIso(2026, 12, 17, 20, 0));
    expect(resolved.availableDurationMinutes).toBe('120');
  });

  test('keeps incoming qrConfig untouched when conference schedule did not change', () => {
    const existingConference = {
      startDate: new Date('2026-12-16T00:00:00.000Z'),
      endDate: new Date('2026-12-17T00:00:00.000Z'),
      time: '7:30-22:00',
      qrConfig: {
        availableFromAt: new Date(vietnamTimeIso(2025, 5, 31, 10, 45)),
        availableDurationMinutes: 30,
        rotationTtlSeconds: 30,
      },
    };
    const incomingQrConfig = _normalizeQrConfig({
      qrConfig: {
        availableFromDate: '2026-12-17',
        availableFromTime: '20:30',
        availableDurationMinutes: '90',
        rotationTtlSeconds: '30',
      },
    });

    const resolved = _resolveUpdatedQrConfig(
      existingConference,
      {
        startDate: '2026-12-16',
        endDate: '2026-12-17',
        time: '7:30-22:00',
      },
      incomingQrConfig,
    );

    expect(resolved).toBe(incomingQrConfig);
  });

  test('normalizes requireWifi, wifiName, and allowedIps including clearing values', () => {
    const enabled = _normalizeQrConfig({
      qrConfig: {
        requireWifi: 'true',
        wifiName: '  HVQY-HoiTruong  ',
        allowedIps: '192.168.1.0/24, 203.0.113.5',
      },
    });
    expect(enabled).toEqual({
      requireWifi: true,
      wifiName: 'HVQY-HoiTruong',
      allowedIps: ['192.168.1.0/24', '203.0.113.5'],
    });

    const disabled = _normalizeQrConfig({
      qrConfig: {
        requireWifi: 'false',
        wifiName: '',
        allowedIps: '',
      },
    });
    expect(disabled).toEqual({
      requireWifi: false,
      wifiName: '',
      allowedIps: [],
    });
  });
});
