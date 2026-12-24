(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.AdminDashboardUX = api;
  }
})(typeof window !== 'undefined' ? window : globalThis, function () {
  const THEME_STORAGE_KEY = 'vmmu-admin-theme';

  function maskEmailAddress(email) {
    const raw = String(email == null ? '' : email).trim();
    if (!raw) return '-';
    const atIndex = raw.indexOf('@');
    if (atIndex === -1) return '••••••';
    const local = raw.slice(0, atIndex);
    const domain = raw.slice(atIndex + 1);
    if (!local || !domain) return '••••••';
    const visible = local.length <= 2 ? local.slice(0, 1) : local.slice(0, 2);
    return `${visible}***@${domain}`;
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatFullDateTime(date) {
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  function formatRelativeOrFullDate(dateInput, nowInput) {
    if (!dateInput) {
      return { primary: '-', full: '-', isRelative: false };
    }
    const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
    if (Number.isNaN(date.getTime())) {
      return { primary: '-', full: '-', isRelative: false };
    }
    const now = nowInput instanceof Date ? nowInput : new Date(nowInput || Date.now());
    const full = formatFullDateTime(date);
    const diffMs = now.getTime() - date.getTime();
    const diffSec = Math.floor(diffMs / 1000);

    if (diffMs < 0 || diffMs > 48 * 3600 * 1000) {
      return { primary: full, full, isRelative: false };
    }

    if (diffSec < 60) {
      return { primary: 'Vừa xong', full, isRelative: true };
    }
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) {
      return { primary: `${diffMin} phút trước`, full, isRelative: true };
    }
    const diffHour = Math.floor(diffMin / 60);
    if (diffHour < 24) {
      return { primary: `${diffHour} giờ trước`, full, isRelative: true };
    }

    const pad = (n) => String(n).padStart(2, '0');
    return {
      primary: `Hôm qua ${pad(date.getHours())}:${pad(date.getMinutes())}`,
      full,
      isRelative: true,
    };
  }

  function highlightMatchHtml(text, query) {
    const raw = String(text == null ? '' : text);
    const q = String(query == null ? '' : query).trim();
    if (!q) {
      return escapeHtml(raw);
    }

    const lowerRaw = raw.toLowerCase();
    const lowerQuery = q.toLowerCase();
    const matchIndex = lowerRaw.indexOf(lowerQuery);
    if (matchIndex === -1) {
      return escapeHtml(raw);
    }

    const before = escapeHtml(raw.slice(0, matchIndex));
    const match = escapeHtml(raw.slice(matchIndex, matchIndex + q.length));
    const after = escapeHtml(raw.slice(matchIndex + q.length));
    return `${before}<mark class="ux-match-highlight">${match}</mark>${after}`;
  }

  function computeMetricRatios(stats) {
    const s = stats || {};
    const total = Number(s.totalParticipants) || 0;
    const emailSent = Number(s.emailSentCount) || 0;
    const lunch = Number(s.lunchCount) || 0;
    const dinner = Number(s.dinnerCount) || 0;
    const transport = Number(s.transportCount) || 0;
    const hocVien = Number(s.hocVienCount) || 0;
    const donViNgoai = Number(s.donViNgoaiCount) || 0;

    const toPct = (count) => {
      if (total <= 0) return 0;
      return Math.min(100, Math.max(0, Math.round((count / total) * 100)));
    };

    return {
      total,
      emailSent,
      pendingEmailCount: Math.max(0, total - emailSent),
      emailPct: toPct(emailSent),
      lunchPct: toPct(lunch),
      dinnerPct: toPct(dinner),
      transportPct: toPct(transport),
      hocVienPct: toPct(hocVien),
      donViNgoaiPct: toPct(donViNgoai),
    };
  }

  function buildCommandPaletteItems(options) {
    const opts = options || {};
    const q = String(opts.query || '').trim().toLowerCase();
    const conferences = Array.isArray(opts.conferences) ? opts.conferences : [];
    const participants = Array.isArray(opts.participants) ? opts.participants : [];
    const activeCode = opts.activeCode || '';
    const privacyMasked = Boolean(opts.privacyMasked);
    const isAdmin = opts.isAdmin !== false;
    const theme = opts.theme === 'dark' ? 'dark' : 'light';
    const adminOnlyActionIds = new Set([
      'action-bulk-email',
      'action-export-excel',
      'action-new-conference',
      'action-toggle-conference',
    ]);
    // Empty-query shortlist keeps <= 4 high-frequency actions, with safe copy first and bulk email last
    const featuredActionIds = new Set([
      'action-copy-link',
      'action-open-qrcode',
      'action-toggle-privacy',
      'action-bulk-email',
    ]);

    const baseActions = [
      {
        id: 'action-copy-link',
        kind: 'action',
        label: 'Sao chép đường dẫn đăng ký công khai',
        subtitle: 'Sao chép đường dẫn /register kèm mã hội nghị',
        shortcut: '',
      },
      {
        id: 'action-open-qrcode',
        kind: 'action',
        label: 'Mở mã QR hội trường',
        subtitle: 'Mở màn hình trình chiếu mã QR điểm danh (/qrcode)',
        shortcut: '',
      },
      {
        id: 'action-open-stats',
        kind: 'action',
        label: 'Xem thống kê công khai',
        subtitle: 'Mở bảng thống kê công khai hội trường (/dashboard)',
        shortcut: '',
      },
      {
        id: 'action-toggle-privacy',
        kind: 'action',
        label: privacyMasked ? 'Hiện thông tin liên hệ (Email/SĐT)' : 'Ẩn thông tin nhạy cảm (Email/SĐT)',
        subtitle: 'Chế độ bảo vệ màn hình nơi công cộng',
        shortcut: '',
      },
      {
        id: 'action-toggle-theme',
        kind: 'action',
        label: theme === 'dark' ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối',
        subtitle: 'Chuyển giao diện Sáng / Tối',
        shortcut: '',
      },
      {
        id: 'action-export-excel',
        kind: 'action',
        label: 'Xuất danh sách đại biểu ra Excel',
        subtitle: 'Tải tệp Excel (.xlsx) toàn bộ đại biểu hội nghị đang chọn',
        shortcut: '',
      },
      {
        id: 'action-new-conference',
        kind: 'action',
        label: 'Tạo hội nghị mới',
        subtitle: 'Mở trang quản lý hội nghị',
        shortcut: '',
      },
      {
        id: 'action-toggle-conference',
        kind: 'action',
        label: 'Đóng / Mở đăng ký hội nghị',
        subtitle: 'Chuyển trạng thái tiếp nhận đăng ký của hội nghị đang chọn',
        shortcut: '',
      },
      {
        id: 'action-bulk-email',
        kind: 'action',
        label: 'Gửi Email hàng loạt cho đại biểu chưa nhận',
        subtitle: 'Mở hộp thoại xác nhận gửi email',
        shortcut: '',
      },
    ];

    const matchesQuery = (fields) => {
      if (!q) return true;
      return fields.some((field) => String(field || '').toLowerCase().includes(q));
    };

    const actions = baseActions
      .filter((item) => {
        if (!isAdmin && adminOnlyActionIds.has(item.id)) return false;
        if (!q) return featuredActionIds.has(item.id);
        return matchesQuery([item.label, item.subtitle]);
      })
      .slice(0, q ? baseActions.length : 4);

    const matchedConferences = conferences.filter((conf) => conf && conf.code && matchesQuery([conf.name, conf.code]));
    const prioritizedConferences = !q && matchedConferences.length > 3
      ? [
          ...matchedConferences.filter((conf) => conf.code === activeCode),
          ...matchedConferences.filter((conf) => conf.code !== activeCode && conf.isActive),
          ...matchedConferences.filter((conf) => conf.code !== activeCode && !conf.isActive),
        ]
      : matchedConferences;

    const conferenceItems = prioritizedConferences
      .slice(0, q ? 6 : 3)
      .map((conf) => ({
        id: `conf-${conf.code}`,
        kind: 'conference',
        code: conf.code,
        label: conf.name || conf.code,
        subtitle: `${conf.code}${conf.isActive ? ' · Đang mở' : ''}${conf.code === activeCode ? ' · Đang xem' : ''}`,
        shortcut: conf.code === activeCode ? 'Đang chọn' : 'Chuyển',
      }));

    // Avoid dumping random participants before the user types a search query
    const participantItems = !q
      ? []
      : participants
          .filter((p) => p && p._id && matchesQuery([
            p.displayId,
            p.participantId,
            p.name,
            p.email,
            p.phone,
            p.workunit,
          ]))
          .slice(0, 6)
          .map((p) => {
            const code = p.displayId || p.participantId || 'N/A';
            const rawWorkunit = typeof p.workunit === 'string' ? p.workunit.trim() : '';
            const hasSensitiveWorkunit = rawWorkunit.includes('@') || /\d{7,}/.test(rawWorkunit.replace(/[\s.-]/g, ''));
            const subtitle = privacyMasked
              ? `${code} · ${rawWorkunit && !hasSensitiveWorkunit ? rawWorkunit : '••••••'}`
              : `${code} · ${p.workunit || p.email || '-'}`;
            return {
              id: `part-${p._id}`,
              kind: 'participant',
              participantId: p._id,
              label: p.name || 'Không rõ tên',
              subtitle,
              shortcut: p.emailSent ? 'Đã gửi' : 'Chưa gửi',
            };
          });

    return {
      actions,
      conferences: conferenceItems,
      participants: participantItems,
    };
  }

  function shouldExpandExtraParticipantFields(conference, participant) {
    const registrationFields = Array.isArray(conference && conference.registrationFields)
      ? conference.registrationFields
      : [];
    const hasConfiguredRank = registrationFields.includes('rank');
    const hasParticipantRank = Boolean(participant && String(participant.rank || '').trim());
    return hasConfiguredRank || hasParticipantRank;
  }

  function prefersReducedMotion() {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function animateRollingNumber(el, targetValue, duration = 480) {
    if (!el) return;
    const nextVal = Math.max(0, Math.round(Number(targetValue) || 0));
    const currentRaw = parseInt(String(el.textContent || '0').replace(/[^\d-]/g, ''), 10);
    const startVal = Number.isFinite(currentRaw) ? currentRaw : 0;

    if (el.dataset.uxAnimFrame) {
      cancelAnimationFrame(Number(el.dataset.uxAnimFrame));
      delete el.dataset.uxAnimFrame;
    }

    if (startVal === nextVal || prefersReducedMotion() || typeof requestAnimationFrame !== 'function') {
      el.textContent = String(nextVal);
      return;
    }

    const startTime = performance.now();
    const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);

    const step = (now) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const value = Math.round(startVal + (nextVal - startVal) * easeOutCubic(progress));
      el.textContent = String(value);
      if (progress < 1) {
        el.dataset.uxAnimFrame = String(requestAnimationFrame(step));
      } else {
        el.textContent = String(nextVal);
        delete el.dataset.uxAnimFrame;
      }
    };

    el.dataset.uxAnimFrame = String(requestAnimationFrame(step));
  }

  function getStoredTheme() {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'dark' || saved === 'light') return saved;
    } catch (_) {
      // Ignore storage access errors
    }
    return 'light';
  }

  function applyTheme(theme) {
    const resolved = theme === 'dark' ? 'dark' : 'light';
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', resolved);
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, resolved);
    } catch (_) {
      // Ignore storage access errors
    }
    return resolved;
  }

  function initAdminThemeToggle(buttonEl) {
    if (!buttonEl) return () => {};

    const syncButton = (theme) => {
      const isDark = theme === 'dark';
      buttonEl.setAttribute('aria-checked', String(isDark));
      const labelEl = buttonEl.querySelector('[data-theme-label]');
      if (labelEl) {
        labelEl.textContent = isDark ? 'Tối' : 'Sáng';
      }
    };

    const current = (typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme')) || getStoredTheme();
    syncButton(applyTheme(current));

    const toggle = () => {
      const active = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      syncButton(applyTheme(active));
      return active;
    };

    buttonEl.addEventListener('click', toggle);
    return toggle;
  }

  function clampPageNumber(page, totalItems, pageSize = 25) {
    const total = Number(totalItems) || 0;
    if (total <= 0) return 1;
    const safePageSize = Math.max(1, Math.floor(Number(pageSize) || 25));
    const totalPages = Math.max(1, Math.ceil(total / safePageSize));
    const parsed = Math.floor(Number(page) || 1);
    return Math.min(totalPages, Math.max(1, parsed));
  }

  function shouldDeferRealtimeTableRender(state) {
    const s = state || {};
    return (
      Number(s.currentPage) > 1 ||
      Boolean(s.isFocusInsideTable) ||
      Boolean(s.isModalOpen) ||
      Boolean(s.isScrolledIntoTable)
    );
  }

  function chunkItems(items, batchSize = 5) {
    if (!Array.isArray(items) || items.length === 0) return [];
    const safeBatchSize = Math.max(1, Math.floor(Number(batchSize) || 5));
    const chunks = [];
    for (let i = 0; i < items.length; i += safeBatchSize) {
      chunks.push(items.slice(i, i + safeBatchSize));
    }
    return chunks;
  }

  function resolveSafeLoginUrl(loginUrl, fallback = '/admin/login') {
    const raw = typeof loginUrl === 'string' ? loginUrl.trim() : '';
    if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\') || /[\r\n\t\0]/.test(raw)) {
      return fallback;
    }
    return raw;
  }

  function classifyDashboardFetchError(errorOrInfo) {
    const info = errorOrInfo || {};
    const status = Number(info.status) || 0;
    const isAuthExpired = status === 401 || Boolean(info.authRequired);
    return {
      isAuthExpired,
      status,
      loginUrl: resolveSafeLoginUrl(info.loginUrl),
      syncState: isAuthExpired ? 'auth_expired' : 'error',
      summaryText: isAuthExpired
        ? 'Phiên đăng nhập đã hết hạn'
        : 'Không thể tải danh sách đại biểu',
    };
  }

  function formatSyncTime(dateInput) {
    if (!dateInput) return '';
    const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
    if (Number.isNaN(date.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
  }

  function parseValidDate(input) {
    if (!input) return null;
    const d = input instanceof Date ? input : new Date(input);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  function deriveLegacyAvailableFromAt(startDate, availableFromTime) {
    const start = parseValidDate(startDate);
    const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(availableFromTime || '').trim());
    if (!start || !match) return null;
    const minutes = Number(match[1]) * 60 + Number(match[2]);
    // Match backend/services/qrConfigTime.js (UTC+7 Vietnam local schedule)
    const vietnamOffsetMs = 7 * 60 * 60 * 1000;
    return new Date(
      Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate(), 0, minutes, 0, 0) - vietnamOffsetMs
    );
  }

  function formatQrWindowRange(fromDate, untilDate) {
    if (!fromDate || !untilDate) return '';
    const pad = (n) => String(n).padStart(2, '0');
    const sameDay =
      fromDate.getFullYear() === untilDate.getFullYear() &&
      fromDate.getMonth() === untilDate.getMonth() &&
      fromDate.getDate() === untilDate.getDate();
    const fromTime = `${pad(fromDate.getHours())}:${pad(fromDate.getMinutes())}`;
    const untilTime = `${pad(untilDate.getHours())}:${pad(untilDate.getMinutes())}`;
    if (sameDay) {
      return `${fromTime}–${untilTime} ${pad(fromDate.getDate())}/${pad(fromDate.getMonth() + 1)}/${fromDate.getFullYear()}`;
    }
    return `${pad(fromDate.getDate())}/${pad(fromDate.getMonth() + 1)} ${fromTime} – ${pad(untilDate.getDate())}/${pad(untilDate.getMonth() + 1)} ${untilTime}`;
  }

  function computeConferenceOpsStatus(conference, nowInput) {
    const conf = conference || null;
    const now = parseValidDate(nowInput) || new Date();
    const nowMs = now.getTime();
    const qrConfig = (conf && conf.qrConfig && typeof conf.qrConfig === 'object') ? conf.qrConfig : {};

    const rawTtl = Number(qrConfig.rotationTtlSeconds);
    const rotationTtlSeconds = Number.isFinite(rawTtl) && rawTtl > 0 ? Math.round(rawTtl) : 30;
    const rawDuration = Number(qrConfig.availableDurationMinutes);
    const availableDurationMinutes = Number.isFinite(rawDuration) && rawDuration > 0 ? rawDuration : 30;

    const availableFromAt =
      parseValidDate(qrConfig.availableFromAt) ||
      deriveLegacyAvailableFromAt(conf && conf.startDate, qrConfig.availableFromTime);
    const availableUntilAt = availableFromAt
      ? new Date(availableFromAt.getTime() + availableDurationMinutes * 60 * 1000)
      : null;
    const windowText = formatQrWindowRange(availableFromAt, availableUntilAt);

    let qr;
    if (!conf || conf.isActive === false) {
      qr = {
        state: 'closed',
        label: 'Cổng ĐK đã đóng',
        tone: 'muted',
        title: windowText
          ? `Cổng đăng ký hội nghị đang đóng · Khung QR: ${windowText}`
          : 'Cổng đăng ký hội nghị đang đóng',
      };
    } else if (qrConfig.enabled === false || qrConfig.dynamicEnabled === false) {
      qr = {
        state: 'static',
        label: 'QR tĩnh · Đang mở',
        tone: 'teal',
        title: 'Mã QR tĩnh đang mở đăng ký',
      };
    } else if (!availableFromAt || !availableUntilAt) {
      qr = {
        state: 'open_no_window',
        label: `QR động ${rotationTtlSeconds}s · Đang mở`,
        tone: 'teal',
        title: `Mã QR động tự xoay mỗi ${rotationTtlSeconds} giây`,
      };
    } else if (nowMs < availableFromAt.getTime()) {
      qr = {
        state: 'upcoming',
        label: `QR động ${rotationTtlSeconds}s · Chưa đến giờ`,
        tone: 'amber',
        title: `Khung hiệu lực QR: ${windowText} · Xoay mỗi ${rotationTtlSeconds}s`,
      };
    } else if (nowMs > availableUntilAt.getTime()) {
      qr = {
        state: 'expired',
        label: `QR động ${rotationTtlSeconds}s · Đã hết giờ`,
        tone: 'red',
        title: `Khung hiệu lực QR đã kết thúc (${windowText}) · Xoay mỗi ${rotationTtlSeconds}s`,
      };
    } else {
      qr = {
        state: 'active',
        label: `QR động ${rotationTtlSeconds}s · Đang hiệu lực`,
        tone: 'emerald',
        title: `Khung hiệu lực QR: ${windowText} · Xoay mỗi ${rotationTtlSeconds}s`,
      };
    }

    const requireWifi = Boolean(qrConfig.requireWifi);
    const wifiName = String(qrConfig.wifiName || '').trim();
    const allowedIps = Array.isArray(qrConfig.allowedIps)
      ? qrConfig.allowedIps.map((ip) => String(ip || '').trim()).filter(Boolean)
      : [];

    const wifi = requireWifi
      ? {
          enabled: true,
          tone: 'teal',
          label: wifiName
            ? `Lọc Wi-Fi: ${wifiName}`
            : allowedIps.length > 0
              ? `Lọc IP/Wi-Fi: Đang bật (${allowedIps.length} dải)`
              : 'Lọc IP/Wi-Fi: Đang bật',
          title: `Chỉ cho phép check-in qua Wi-Fi/IP nội bộ${wifiName ? ` (${wifiName})` : ''}${allowedIps.length > 0 ? ` · ${allowedIps.join(', ')}` : ' · Dải IP nội bộ mặc định'}`,
          wifiName,
          allowedIpCount: allowedIps.length,
        }
      : {
          enabled: false,
          tone: 'muted',
          label: 'Lọc IP/Wi-Fi: Mở tự do',
          title: 'Không giới hạn Wi-Fi/IP nội bộ — đại biểu có thể quét bằng 4G/5G hoặc mạng ngoài',
          wifiName: '',
          allowedIpCount: 0,
        };

    return {
      qr: {
        ...qr,
        rotationTtlSeconds,
        availableFromAt,
        availableUntilAt,
        windowText,
      },
      wifi,
    };
  }

  function computeRegistrationMomentum(participants, conference, nowInput, totalOverride) {
    const list = Array.isArray(participants) ? participants : [];
    const total =
      totalOverride !== undefined && totalOverride !== null && Number.isFinite(Number(totalOverride))
        ? Math.max(0, Math.round(Number(totalOverride)))
        : list.length;

    const conf = conference || null;
    const expected = Number(conf && conf.expectedParticipants);
    const maxAttendees = Number(conf && conf.maxAttendees);

    let target = 0;
    let targetKind = null;
    let targetUnit = '';
    let overflowLabel = '';
    if (Number.isFinite(expected) && expected > 0) {
      target = Math.round(expected);
      targetKind = 'expected';
      targetUnit = 'dự kiến';
      overflowLabel = 'Vượt dự kiến';
    } else if (Number.isFinite(maxAttendees) && maxAttendees > 0) {
      target = Math.round(maxAttendees);
      targetKind = 'max';
      targetUnit = 'tối đa';
      overflowLabel = 'Vượt tối đa';
    }

    const hasCapacityTarget = target > 0;
    const capacityPct = hasCapacityTarget ? Math.round((total / target) * 100) : 0;
    const barPct = hasCapacityTarget ? Math.min(100, Math.max(0, capacityPct)) : 0;
    const isOverflow = hasCapacityTarget && total > target;
    const capacityLabel = hasCapacityTarget ? `${total} / ${target} ${targetUnit} (${capacityPct}%)` : '';
    const capacityTitle = hasCapacityTarget
      ? (isOverflow
          ? `Đã vượt mức ${targetUnit} ${total - target} đại biểu`
          : `Còn ${Math.max(0, target - total)} chỗ so với mức ${targetUnit}`)
      : '';

    const now = parseValidDate(nowInput) || new Date();
    const nowMs = now.getTime();
    const thirtyMinMs = 30 * 60 * 1000;
    let recent30mCount = 0;
    let todayCount = 0;

    for (let i = 0; i < list.length; i += 1) {
      const p = list[i];
      if (!p) continue;
      const d = parseValidDate(p.registrationTime || p.registrationDate || p.createdAt);
      if (!d) continue;
      const diffMs = nowMs - d.getTime();
      if (diffMs >= 0 && diffMs <= thirtyMinMs) {
        recent30mCount += 1;
      }
      if (
        d.getTime() <= nowMs &&
        d.getFullYear() === now.getFullYear() &&
        d.getMonth() === now.getMonth() &&
        d.getDate() === now.getDate()
      ) {
        todayCount += 1;
      }
    }

    let momentumState = 'idle';
    let momentumLabel = 'Chưa có đăng ký mới hôm nay';
    let momentumTitle = 'Chưa ghi nhận lượt đăng ký mới trong ngày hôm nay';
    if (recent30mCount > 0) {
      momentumState = 'active';
      momentumLabel = `+${recent30mCount} trong 30 phút qua`;
      momentumTitle = todayCount > recent30mCount
        ? `+${recent30mCount} trong 30 phút qua · Hôm nay: +${todayCount}`
        : `+${recent30mCount} đại biểu đăng ký trong 30 phút qua`;
    } else if (todayCount > 0) {
      momentumState = 'today';
      momentumLabel = `Hôm nay: +${todayCount}`;
      momentumTitle = `Có ${todayCount} đại biểu đăng ký trong hôm nay`;
    }

    return {
      total,
      hasCapacityTarget,
      target,
      targetKind,
      capacityPct,
      barPct,
      isOverflow,
      overflowLabel: isOverflow ? overflowLabel : '',
      capacityLabel,
      capacityTitle,
      recent30mCount,
      todayCount,
      momentumState,
      momentumLabel,
      momentumTitle,
    };
  }

  function compareParticipants(a, b, sortBy, sortDir) {
    if (!sortBy || (sortDir !== 'asc' && sortDir !== 'desc')) return 0;
    const factor = sortDir === 'asc' ? 1 : -1;
    const left = a || {};
    const right = b || {};

    if (sortBy === 'displayId' || sortBy === 'code') {
      const idA = String(left.displayId || left.participantId || '').trim();
      const idB = String(right.displayId || right.participantId || '').trim();
      return idA.localeCompare(idB, 'vi', { numeric: true, sensitivity: 'base' }) * factor;
    }

    if (sortBy === 'registrationTime' || sortBy === 'date') {
      const timeA = new Date(left.registrationTime || left.registrationDate || left.createdAt || 0).getTime() || 0;
      const timeB = new Date(right.registrationTime || right.registrationDate || right.createdAt || 0).getTime() || 0;
      return (timeA - timeB) * factor;
    }

    if (sortBy === 'name') {
      const nameA = String(left.name || '').trim();
      const nameB = String(right.name || '').trim();
      return nameA.localeCompare(nameB, 'vi', { sensitivity: 'base' }) * factor;
    }

    if (sortBy === 'workunit') {
      const unitA = String(left.workunit || '').trim();
      const unitB = String(right.workunit || '').trim();
      return unitA.localeCompare(unitB, 'vi', { sensitivity: 'base' }) * factor;
    }

    return 0;
  }

  function pruneSelectedIds(selectedIds, participants) {
    const validIds = new Set(
      (Array.isArray(participants) ? participants : [])
        .map((p) => (p && p._id != null ? String(p._id) : ''))
        .filter(Boolean)
    );
    const next = new Set();
    if (!selectedIds) return next;
    const iterable = selectedIds instanceof Set
      ? selectedIds
      : (Array.isArray(selectedIds) ? selectedIds : []);
    for (const rawId of iterable) {
      const id = String(rawId == null ? '' : rawId);
      if (id && validIds.has(id)) {
        next.add(id);
      }
    }
    return next;
  }

  function computePageSelectionState(selectedIds, pageParticipants) {
    const selectedSet = selectedIds instanceof Set
      ? selectedIds
      : new Set(Array.isArray(selectedIds) ? selectedIds.map(String) : []);
    const pageIds = (Array.isArray(pageParticipants) ? pageParticipants : [])
      .map((p) => {
        if (typeof p === 'string') return p;
        return p && p._id != null ? String(p._id) : '';
      })
      .filter(Boolean);
    let selectedOnPage = 0;
    for (let i = 0; i < pageIds.length; i += 1) {
      if (selectedSet.has(pageIds[i])) selectedOnPage += 1;
    }
    const totalOnPage = pageIds.length;
    const allSelected = totalOnPage > 0 && selectedOnPage === totalOnPage;
    const someSelected = selectedOnPage > 0;
    return {
      totalOnPage,
      selectedOnPage,
      allSelected,
      someSelected,
      isIndeterminate: someSelected && !allSelected,
    };
  }

  function buildSelectedExportUrl(conferenceCode, selectedIds, maxIds = 200) {
    const safeMax = Math.max(1, Math.floor(Number(maxIds) || 200));
    const seen = new Set();
    const validIds = [];
    const iterable = selectedIds instanceof Set
      ? selectedIds
      : (Array.isArray(selectedIds) ? selectedIds : []);
    for (const rawId of iterable) {
      const id = String(rawId == null ? '' : rawId).trim();
      if (!/^[a-f\d]{24}$/i.test(id) || seen.has(id)) continue;
      seen.add(id);
      validIds.push(id);
    }
    const truncated = validIds.length > safeMax;
    const exportedIds = truncated ? validIds.slice(0, safeMax) : validIds;
    const params = [];
    const code = String(conferenceCode || '').trim();
    if (code) {
      params.push(`conferenceCode=${encodeURIComponent(code)}`);
    }
    if (exportedIds.length > 0) {
      params.push(`ids=${encodeURIComponent(exportedIds.join(','))}`);
    }
    return {
      url: `/admin/export${params.length ? '?' + params.join('&') : ''}`,
      validIds: exportedIds,
      totalValidCount: validIds.length,
      truncated,
    };
  }

  return {
    THEME_STORAGE_KEY,
    maskEmailAddress,
    escapeHtml,
    formatRelativeOrFullDate,
    highlightMatchHtml,
    computeMetricRatios,
    buildCommandPaletteItems,
    shouldExpandExtraParticipantFields,
    animateRollingNumber,
    getStoredTheme,
    applyTheme,
    initAdminThemeToggle,
    clampPageNumber,
    shouldDeferRealtimeTableRender,
    chunkItems,
    resolveSafeLoginUrl,
    classifyDashboardFetchError,
    formatSyncTime,
    computeConferenceOpsStatus,
    computeRegistrationMomentum,
    compareParticipants,
    pruneSelectedIds,
    computePageSelectionState,
    buildSelectedExportUrl,
  };
});
