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

    const actions = baseActions.filter((item) => {
      if (!isAdmin && adminOnlyActionIds.has(item.id)) return false;
      return matchesQuery([item.label, item.subtitle]);
    });

    const conferenceItems = conferences
      .filter((conf) => conf && conf.code && matchesQuery([conf.name, conf.code]))
      .slice(0, 6)
      .map((conf) => ({
        id: `conf-${conf.code}`,
        kind: 'conference',
        code: conf.code,
        label: conf.name || conf.code,
        subtitle: `${conf.code}${conf.isActive ? ' · Đang mở' : ''}${conf.code === activeCode ? ' · Đang xem' : ''}`,
        shortcut: conf.code === activeCode ? 'Đang chọn' : 'Chuyển',
      }));

    const participantItems = participants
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

  return {
    THEME_STORAGE_KEY,
    maskEmailAddress,
    escapeHtml,
    formatRelativeOrFullDate,
    highlightMatchHtml,
    computeMetricRatios,
    buildCommandPaletteItems,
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
  };
});
