(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.__conferenceTimeUx = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const DEFAULT_MORNING_SESSION = { start: '08:00', end: '11:30' };
  const DEFAULT_AFTERNOON_SESSION = { start: '13:30', end: '16:30' };

  const TIME_PRESETS = [
    {
      id: 'full-day',
      label: 'Cả ngày (2 ca)',
      start: '08:00',
      end: '16:30',
      morning: { enabled: true, start: '08:00', end: '11:30' },
      afternoon: { enabled: true, start: '13:30', end: '16:30' }
    },
    {
      id: 'morning',
      label: 'Ca sáng',
      start: '08:00',
      end: '11:30',
      morning: { enabled: true, start: '08:00', end: '11:30' },
      afternoon: { enabled: false, start: '13:30', end: '16:30' }
    },
    {
      id: 'afternoon',
      label: 'Ca chiều',
      start: '13:30',
      end: '16:30',
      morning: { enabled: false, start: '08:00', end: '11:30' },
      afternoon: { enabled: true, start: '13:30', end: '16:30' }
    },
    {
      id: 'early-morning',
      label: 'Sáng sớm',
      start: '07:30',
      end: '11:30',
      morning: { enabled: true, start: '07:30', end: '11:30' },
      afternoon: { enabled: false, start: '13:30', end: '16:30' }
    }
  ];

  const DEFAULT_TIME_PRESET_ID = 'full-day';
  const HH_MM_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;
  const ALL_HH_MM_PATTERN = /\b([01]?\d|2[0-3]):([0-5]\d)\b/g;
  const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
  const TIMELINE_START_MINUTES = 6 * 60; // 06:00
  const TIMELINE_END_MINUTES = 22 * 60; // 22:00
  const TIMELINE_SPAN_MINUTES = TIMELINE_END_MINUTES - TIMELINE_START_MINUTES;

  function pad2(num) {
    return String(num).padStart(2, '0');
  }

  function toMinutes(hhmm) {
    const match = HH_MM_PATTERN.exec(String(hhmm || '').trim());
    if (!match) return null;
    return Number(match[1]) * 60 + Number(match[2]);
  }

  function parseTimeRange(rawTime) {
    const matches = Array.from(String(rawTime || '').matchAll(ALL_HH_MM_PATTERN));
    if (matches.length === 0) {
      return { start: '', end: '', hasValidRange: false, matchedCount: 0 };
    }
    const start = `${pad2(Number(matches[0][1]))}:${matches[0][2]}`;
    const end = matches.length >= 2 ? `${pad2(Number(matches[1][1]))}:${matches[1][2]}` : '';
    const startMinutes = toMinutes(start);
    const endMinutes = toMinutes(end);
    const hasValidRange = startMinutes !== null && endMinutes !== null && endMinutes > startMinutes;
    return {
      start,
      end,
      hasValidRange,
      matchedCount: matches.length
    };
  }

  function formatTimeRange(startTime, endTime) {
    const start = String(startTime || '').trim();
    const end = String(endTime || '').trim();
    if (!HH_MM_PATTERN.test(start) || !HH_MM_PATTERN.test(end)) {
      return '';
    }
    return `${start} - ${end}`;
  }

  function formatMinutesVi(totalMinutes) {
    if (!Number.isFinite(totalMinutes) || totalMinutes <= 0) {
      return { valid: false, minutes: 0, label: '', shortLabel: '' };
    }
    const hours = Math.floor(totalMinutes / 60);
    const mins = totalMinutes % 60;
    const parts = [];
    const shortParts = [];
    if (hours > 0) {
      parts.push(`${hours} giờ`);
      shortParts.push(`${hours}g`);
    }
    if (mins > 0) {
      parts.push(`${mins} phút`);
      shortParts.push(`${mins}p`);
    }
    return {
      valid: true,
      minutes: totalMinutes,
      label: parts.join(' '),
      shortLabel: shortParts.join(' ')
    };
  }

  function formatDurationVi(startTime, endTime) {
    const startMinutes = toMinutes(startTime);
    const endMinutes = toMinutes(endTime);
    if (startMinutes === null || endMinutes === null || endMinutes <= startMinutes) {
      return { valid: false, minutes: 0, label: '', shortLabel: '' };
    }
    return formatMinutesVi(endMinutes - startMinutes);
  }

  function formatSessionRanges({ morning = {}, afternoon = {} } = {}) {
    const parts = [];
    if (morning && morning.enabled) {
      const mRange = formatTimeRange(morning.start, morning.end);
      if (mRange) parts.push(`Sáng ${mRange}`);
    }
    if (afternoon && afternoon.enabled) {
      const aRange = formatTimeRange(afternoon.start, afternoon.end);
      if (aRange) parts.push(`Chiều ${aRange}`);
    }
    return parts.join(' | ');
  }

  function parseSessionRanges(rawTime) {
    const text = String(rawTime || '').trim();
    const matches = Array.from(text.matchAll(ALL_HH_MM_PATTERN))
      .map((m) => `${pad2(Number(m[1]))}:${m[2]}`);

    if (matches.length >= 4) {
      return {
        morning: { enabled: true, start: matches[0], end: matches[1] },
        afternoon: { enabled: true, start: matches[2], end: matches[3] },
        matchedCount: matches.length,
        isLegacyFallback: false,
        rawTime: text
      };
    }

    if (matches.length >= 2) {
      const isAfternoonOnly = /chi[eề]u/i.test(text) || (toMinutes(matches[0]) !== null && toMinutes(matches[0]) >= 12 * 60);
      if (isAfternoonOnly) {
        return {
          morning: { enabled: false, start: DEFAULT_MORNING_SESSION.start, end: DEFAULT_MORNING_SESSION.end },
          afternoon: { enabled: true, start: matches[0], end: matches[1] },
          matchedCount: matches.length,
          isLegacyFallback: false,
          rawTime: text
        };
      }
      return {
        morning: { enabled: true, start: matches[0], end: matches[1] },
        afternoon: { enabled: false, start: DEFAULT_AFTERNOON_SESSION.start, end: DEFAULT_AFTERNOON_SESSION.end },
        matchedCount: matches.length,
        isLegacyFallback: false,
        rawTime: text
      };
    }

    return {
      morning: { enabled: true, start: DEFAULT_MORNING_SESSION.start, end: DEFAULT_MORNING_SESSION.end },
      afternoon: { enabled: true, start: DEFAULT_AFTERNOON_SESSION.start, end: DEFAULT_AFTERNOON_SESSION.end },
      matchedCount: matches.length,
      isLegacyFallback: text.length > 0,
      rawTime: text
    };
  }

  function findMatchingSessionPresetId({ morning = {}, afternoon = {} } = {}) {
    const mEnabled = Boolean(morning && morning.enabled);
    const aEnabled = Boolean(afternoon && afternoon.enabled);
    const mStart = String((morning && morning.start) || '').trim();
    const mEnd = String((morning && morning.end) || '').trim();
    const aStart = String((afternoon && afternoon.start) || '').trim();
    const aEnd = String((afternoon && afternoon.end) || '').trim();

    const found = TIME_PRESETS.find((preset) => {
      if (Boolean(preset.morning.enabled) !== mEnabled || Boolean(preset.afternoon.enabled) !== aEnabled) {
        return false;
      }
      if (mEnabled && (preset.morning.start !== mStart || preset.morning.end !== mEnd)) {
        return false;
      }
      if (aEnabled && (preset.afternoon.start !== aStart || preset.afternoon.end !== aEnd)) {
        return false;
      }
      return true;
    });

    return found ? found.id : null;
  }

  function describeSessionsContext({ startDate = '', endDate = '', morning = {}, afternoon = {}, now = new Date() } = {}) {
    const startMs = parseIsoDateUtcMs(startDate);
    const endMs = parseIsoDateUtcMs(endDate);
    const hasDates = startMs !== null && endMs !== null;
    const isMultiDay = hasDates && endMs > startMs;
    const dateError = hasDates && endMs < startMs
      ? 'Ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu.'
      : '';

    const daySpan = hasDates && endMs >= startMs
      ? Math.round((endMs - startMs) / 86400000) + 1
      : (startMs !== null ? 1 : 0);

    const morningEnabled = Boolean(morning && morning.enabled);
    const afternoonEnabled = Boolean(afternoon && afternoon.enabled);
    const mStart = String((morning && morning.start) || '').trim();
    const mEnd = String((morning && morning.end) || '').trim();
    const aStart = String((afternoon && afternoon.start) || '').trim();
    const aEnd = String((afternoon && afternoon.end) || '').trim();
    const mStartMin = morningEnabled ? toMinutes(mStart) : null;
    const mEndMin = morningEnabled ? toMinutes(mEnd) : null;
    const aStartMin = afternoonEnabled ? toMinutes(aStart) : null;
    const aEndMin = afternoonEnabled ? toMinutes(aEnd) : null;

    let timeError = '';
    if (!morningEnabled && !afternoonEnabled) {
      timeError = 'Vui lòng chọn ít nhất 1 ca làm việc (Sáng hoặc Chiều).';
    } else if (
      (morningEnabled && (mStartMin === null || mEndMin === null))
      || (afternoonEnabled && (aStartMin === null || aEndMin === null))
    ) {
      timeError = 'Vui lòng chọn đầy đủ giờ bắt đầu và giờ kết thúc cho ca đang bật.';
    } else if (
      (morningEnabled && mEndMin <= mStartMin)
      || (afternoonEnabled && aEndMin <= aStartMin)
    ) {
      timeError = 'Giờ kết thúc của từng ca phải sau giờ bắt đầu.';
    } else if (morningEnabled && afternoonEnabled && aStartMin < mEndMin) {
      timeError = 'Giờ bắt đầu ca chiều phải sau hoặc bằng giờ kết thúc ca sáng.';
    }

    const emptyDuration = { valid: false, minutes: 0, label: '', shortLabel: '' };
    const emptyTimeline = { valid: false, leftPct: 0, widthPct: 0 };
    const morningDuration = morningEnabled ? formatDurationVi(mStart, mEnd) : emptyDuration;
    const afternoonDuration = afternoonEnabled ? formatDurationVi(aStart, aEnd) : emptyDuration;
    const totalMinutes = (morningDuration.valid ? morningDuration.minutes : 0)
      + (afternoonDuration.valid ? afternoonDuration.minutes : 0);
    const totalDuration = formatMinutesVi(totalMinutes);
    const morningTimeline = morningEnabled ? computeTimelineSpan(mStart, mEnd) : emptyTimeline;
    const afternoonTimeline = afternoonEnabled ? computeTimelineSpan(aStart, aEnd) : emptyTimeline;
    const firstStartTime = morningEnabled ? mStart : (afternoonEnabled ? aStart : '');
    const lastEndTime = afternoonEnabled ? aEnd : (morningEnabled ? mEnd : '');
    const qrOpenTime = computeQrAutoOpenTime(firstStartTime);
    const relativeDateLabel = getRelativeDateLabel(startDate, now);
    const activeShiftCount = (morningEnabled ? 1 : 0) + (afternoonEnabled ? 1 : 0);

    const contextParts = [];
    if (totalDuration.valid) {
      contextParts.push(activeShiftCount === 2 ? `${totalDuration.label} (2 ca)` : totalDuration.label);
    }
    if (daySpan > 0) {
      contextParts.push(`${daySpan} ngày`);
    }

    return {
      valid: !dateError && !timeError,
      dateError,
      timeError,
      daySpan,
      isMultiDay,
      activeShiftCount,
      morningDuration,
      afternoonDuration,
      totalDuration,
      morningTimeline,
      afternoonTimeline,
      firstStartTime,
      lastEndTime,
      qrOpenTime,
      relativeDateLabel,
      contextLabel: contextParts.join(' • ')
    };
  }

  function computeTimelineSpan(startTime, endTime) {
    const startMinutes = toMinutes(startTime);
    const endMinutes = toMinutes(endTime);
    if (startMinutes === null || endMinutes === null || endMinutes <= startMinutes) {
      return { valid: false, leftPct: 0, widthPct: 0 };
    }
    const clampedStart = Math.max(TIMELINE_START_MINUTES, Math.min(TIMELINE_END_MINUTES, startMinutes));
    const clampedEnd = Math.max(clampedStart, Math.min(TIMELINE_END_MINUTES, endMinutes));
    const leftPct = ((clampedStart - TIMELINE_START_MINUTES) / TIMELINE_SPAN_MINUTES) * 100;
    const widthPct = ((clampedEnd - clampedStart) / TIMELINE_SPAN_MINUTES) * 100;
    return {
      valid: widthPct > 0,
      leftPct: Number(leftPct.toFixed(2)),
      widthPct: Number(widthPct.toFixed(2))
    };
  }

  function computeQrAutoOpenTime(startTime) {
    const startMinutes = toMinutes(startTime);
    if (startMinutes === null) return '';
    const openMinutes = (startMinutes - 15 + 24 * 60) % (24 * 60);
    const hours = Math.floor(openMinutes / 60);
    const mins = openMinutes % 60;
    return `${pad2(hours)}:${pad2(mins)}`;
  }

  function parseIsoDateUtcMs(isoDate) {
    const match = ISO_DATE_PATTERN.exec(String(isoDate || '').trim());
    if (!match) return null;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const utcMs = Date.UTC(year, month - 1, day);
    const dt = new Date(utcMs);
    if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== month - 1 || dt.getUTCDate() !== day) {
      return null;
    }
    return utcMs;
  }

  function getTodayVietnamIsoDate(now = new Date()) {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).formatToParts(now instanceof Date ? now : new Date(now));
    const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
    return `${map.year}-${map.month}-${map.day}`;
  }

  function getRelativeDateLabel(startDate, now = new Date()) {
    const startMs = parseIsoDateUtcMs(startDate);
    if (startMs === null) return '';
    const todayIso = getTodayVietnamIsoDate(now);
    const todayMs = parseIsoDateUtcMs(todayIso);
    if (todayMs === null) return '';
    const diffDays = Math.round((startMs - todayMs) / 86400000);
    if (diffDays === 0) return 'Hôm nay';
    if (diffDays === 1) return 'Ngày mai';
    if (diffDays > 1) return `Còn ${diffDays} ngày`;
    if (diffDays === -1) return 'Hôm qua';
    return `Đã qua ${Math.abs(diffDays)} ngày`;
  }

  function describeScheduleContext({ startDate = '', endDate = '', startTime = '', endTime = '', now = new Date() } = {}) {
    const startMs = parseIsoDateUtcMs(startDate);
    const endMs = parseIsoDateUtcMs(endDate);
    const hasDates = startMs !== null && endMs !== null;
    const isMultiDay = hasDates && endMs > startMs;
    const dateError = hasDates && endMs < startMs
      ? 'Ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu.'
      : '';

    const daySpan = hasDates && endMs >= startMs
      ? Math.round((endMs - startMs) / 86400000) + 1
      : (startMs !== null ? 1 : 0);

    const startMinutes = toMinutes(startTime);
    const endMinutes = toMinutes(endTime);
    let timeError = '';

    if (startMinutes === null || endMinutes === null) {
      timeError = 'Vui lòng chọn đầy đủ giờ bắt đầu và giờ kết thúc.';
    } else if (!isMultiDay && endMinutes <= startMinutes) {
      timeError = 'Giờ kết thúc phải sau giờ bắt đầu.';
    }

    const duration = formatDurationVi(startTime, endTime);
    const timeline = computeTimelineSpan(startTime, endTime);
    const qrOpenTime = computeQrAutoOpenTime(startTime);
    const relativeDateLabel = getRelativeDateLabel(startDate, now);

    const contextParts = [];
    if (duration.valid) {
      contextParts.push(duration.label);
    }
    if (daySpan > 0) {
      contextParts.push(`${daySpan} ngày`);
    }

    return {
      valid: !dateError && !timeError,
      dateError,
      timeError,
      daySpan,
      isMultiDay,
      duration,
      timeline,
      qrOpenTime,
      relativeDateLabel,
      contextLabel: contextParts.join(' • ')
    };
  }

  function findMatchingPresetId(startTime, endTime) {
    const s = String(startTime || '').trim();
    const e = String(endTime || '').trim();
    const found = TIME_PRESETS.find((p) => p.start === s && p.end === e);
    return found ? found.id : null;
  }

  return {
    TIME_PRESETS,
    DEFAULT_TIME_PRESET_ID,
    DEFAULT_MORNING_SESSION,
    DEFAULT_AFTERNOON_SESSION,
    toMinutes,
    parseTimeRange,
    formatTimeRange,
    formatMinutesVi,
    formatDurationVi,
    formatSessionRanges,
    parseSessionRanges,
    computeTimelineSpan,
    computeQrAutoOpenTime,
    getTodayVietnamIsoDate,
    getRelativeDateLabel,
    describeScheduleContext,
    describeSessionsContext,
    findMatchingPresetId,
    findMatchingSessionPresetId
  };
});
