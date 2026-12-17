const fs = require('fs');
const path = require('path');
const timeUx = require('../frontend/public/js/conference-time-ux');

describe('Conference Time UX helper', () => {
  test('parses and formats conference time ranges cleanly', () => {
    expect(timeUx.parseTimeRange('08:00 - 11:30')).toEqual({
      start: '08:00',
      end: '11:30',
      hasValidRange: true,
      matchedCount: 2
    });
    expect(timeUx.parseTimeRange('9:05 - 17:00')).toEqual({
      start: '09:05',
      end: '17:00',
      hasValidRange: true,
      matchedCount: 2
    });
    expect(timeUx.parseTimeRange('08:00')).toEqual({
      start: '08:00',
      end: '',
      hasValidRange: false,
      matchedCount: 1
    });
    expect(timeUx.formatTimeRange('08:00', '11:30')).toBe('08:00 - 11:30');
    expect(timeUx.formatTimeRange('08:00', '')).toBe('');
  });

  test('computes Vietnamese duration, timeline span, QR auto-open time, and matching presets', () => {
    expect(timeUx.formatDurationVi('08:00', '11:30')).toEqual({
      valid: true,
      minutes: 210,
      label: '3 giờ 30 phút',
      shortLabel: '3g 30p'
    });
    expect(timeUx.formatDurationVi('13:30', '17:00').label).toBe('3 giờ 30 phút');
    expect(timeUx.formatDurationVi('17:00', '08:00').valid).toBe(false);

    const span = timeUx.computeTimelineSpan('08:00', '17:00');
    expect(span.valid).toBe(true);
    expect(span.leftPct).toBeCloseTo(12.5, 1);
    expect(span.widthPct).toBeCloseTo(56.25, 1);

    expect(timeUx.computeQrAutoOpenTime('08:00')).toBe('07:45');
    expect(timeUx.computeQrAutoOpenTime('00:05')).toBe('23:50');

    expect(timeUx.findMatchingPresetId('08:00', '11:30')).toBe('morning');
    expect(timeUx.findMatchingPresetId('08:15', '11:30')).toBeNull();
  });

  test('describes schedule context and validates single-day vs multi-day ranges', () => {
    const now = new Date('2026-12-18T02:00:00Z'); // 2026-12-18 09:00 +07
    const singleDay = timeUx.describeScheduleContext({
      startDate: '2026-12-19',
      endDate: '2026-12-19',
      startTime: '08:00',
      endTime: '11:30',
      now
    });
    expect(singleDay.valid).toBe(true);
    expect(singleDay.relativeDateLabel).toBe('Ngày mai');
    expect(singleDay.contextLabel).toBe('3 giờ 30 phút • 1 ngày');
    expect(singleDay.qrOpenTime).toBe('07:45');

    const invalidTimeSingleDay = timeUx.describeScheduleContext({
      startDate: '2026-12-19',
      endDate: '2026-12-19',
      startTime: '14:00',
      endTime: '12:00',
      now
    });
    expect(invalidTimeSingleDay.valid).toBe(false);
    expect(invalidTimeSingleDay.timeError).toContain('Giờ kết thúc');

    const multiDay = timeUx.describeScheduleContext({
      startDate: '2026-12-18',
      endDate: '2026-12-20',
      startTime: '08:00',
      endTime: '17:00',
      now
    });
    expect(multiDay.valid).toBe(true);
    expect(multiDay.daySpan).toBe(3);
    expect(multiDay.relativeDateLabel).toBe('Hôm nay');

    const invalidDates = timeUx.describeScheduleContext({
      startDate: '2026-12-20',
      endDate: '2026-12-18',
      startTime: '08:00',
      endTime: '17:00',
      now
    });
    expect(invalidDates.valid).toBe(false);
    expect(invalidDates.dateError).toContain('Ngày kết thúc');
  });
});

describe('Conference Modal Premium UX & Background Upload DOM Contracts', () => {
  const conferencesSrc = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'views', 'admin', 'conferences.ejs'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'public', 'css', 'admin-premium.css'), 'utf8');

  test('renders Premium UX time presets, dual time pickers, timeline bar, and background upload controls', () => {
    expect(conferencesSrc).toContain('<script src="/js/conference-time-ux.js"></script>');
    expect(conferencesSrc).toContain('id="conference-time-card"');
    expect(conferencesSrc).toContain('id="conference-time-start"');
    expect(conferencesSrc).toContain('id="conference-time-end"');
    expect(conferencesSrc).toContain('id="conference-time"');
    expect(conferencesSrc).toContain('id="conference-timeline-fill"');
    expect(conferencesSrc).toContain('id="conference-time-duration-pill"');
    expect(conferencesSrc).toContain('data-time-preset="morning"');
    expect(conferencesSrc).toContain('data-quick-date="today"');
    expect(conferencesSrc).toContain('id="conference-background-input"');
    expect(conferencesSrc).toContain('id="conference-background-preview"');
    expect(conferencesSrc).toContain('id="clear-conference-background-btn"');
  });

  test('defines Premium UX time card, GPU timeline transform, damped shake, and dark-mode date/time tokens', () => {
    expect(cssSrc).toContain('.ux-time-card');
    expect(cssSrc).toContain('.ux-timeline-fill');
    expect(cssSrc).toContain('@keyframes ux-shake-x');
    expect(cssSrc).toContain('.ux-shake-error');
    expect(cssSrc).toContain('input[type="date"]');
    expect(cssSrc).toContain('input[type="time"]');
    expect(cssSrc).toContain('@media (prefers-reduced-motion: reduce)');
  });
});
