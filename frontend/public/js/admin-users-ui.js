(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.AdminUsersUI = api;
  }
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  const ROLE_ORDER = ['admin', 'manager', 'staff', 'receptionist', 'user'];
  const DEFAULT_NEW_USER_ROLE = 'receptionist';

  const ROLE_META = {
    admin: {
      key: 'admin',
      label: 'Quản trị viên',
      shortLabel: 'Quản trị',
      description: 'Toàn quyền quản trị hệ thống, hội nghị, người dùng và cài đặt.',
      tone: 'emerald'
    },
    manager: {
      key: 'manager',
      label: 'Quản lý',
      shortLabel: 'Quản lý',
      description: 'Quản lý hội nghị, diễn giả, đại biểu và xuất báo cáo.',
      tone: 'blue'
    },
    staff: {
      key: 'staff',
      label: 'Nhân sự',
      shortLabel: 'Nhân sự',
      description: 'Hỗ trợ quản lý danh sách đại biểu, gửi email và điểm danh.',
      tone: 'amber'
    },
    receptionist: {
      key: 'receptionist',
      label: 'Lễ tân',
      shortLabel: 'Lễ tân',
      description: 'Tiếp đón, tra cứu thông tin và điểm danh đại biểu tại sự kiện.',
      tone: 'teal'
    },
    user: {
      key: 'user',
      label: 'Người dùng',
      shortLabel: 'Người dùng',
      description: 'Quyền xem thông tin cơ bản, không có quyền thay đổi cấu hình.',
      tone: 'slate'
    }
  };

  function getRoleMeta(role) {
    if (role && Object.prototype.hasOwnProperty.call(ROLE_META, role)) {
      return ROLE_META[role];
    }
    return ROLE_META.user;
  }

  function normalizeText(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .trim();
  }

  function normalizeChar(ch) {
    return ch
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd');
  }

  function filterUsers(users, options) {
    const list = Array.isArray(users) ? users : [];
    const opts = options || {};
    const role = opts.role || 'all';
    const normalizedQuery = normalizeText(opts.query || '');

    return list.filter((user) => {
      if (!user) return false;
      const userRole = user.userRole || 'user';
      if (role !== 'all' && userRole !== role) {
        return false;
      }
      if (!normalizedQuery) {
        return true;
      }
      const roleLabel = getRoleMeta(userRole).label;
      const haystack = [
        user.username,
        user.fullName,
        user.userPhone,
        user.email,
        user.shortBio,
        roleLabel,
        userRole
      ]
        .map(normalizeText)
        .join(' ');
      return haystack.includes(normalizedQuery);
    });
  }

  function highlightMatchParts(text, query) {
    const raw = text === null || text === undefined ? '' : String(text);
    if (!raw) return [];
    const normQuery = normalizeText(query);
    if (!normQuery) {
      return [{ text: raw, match: false }];
    }

    // Map each normalized character back to its original character index in `raw`
    const chars = Array.from(raw);
    let normStr = '';
    const charIndexMap = [];

    for (let i = 0; i < chars.length; i++) {
      const piece = normalizeChar(chars[i]);
      for (let j = 0; j < piece.length; j++) {
        normStr += piece[j];
        charIndexMap.push(i);
      }
    }

    const ranges = [];
    let searchFrom = 0;
    while (searchFrom <= normStr.length - normQuery.length) {
      const found = normStr.indexOf(normQuery, searchFrom);
      if (found === -1) break;
      const origStart = charIndexMap[found];
      const origEnd = charIndexMap[found + normQuery.length - 1] + 1;
      if (ranges.length > 0 && origStart <= ranges[ranges.length - 1][1]) {
        ranges[ranges.length - 1][1] = Math.max(ranges[ranges.length - 1][1], origEnd);
      } else {
        ranges.push([origStart, origEnd]);
      }
      searchFrom = found + normQuery.length;
    }

    if (ranges.length === 0) {
      return [{ text: raw, match: false }];
    }

    const parts = [];
    let cursor = 0;
    for (const [start, end] of ranges) {
      if (start > cursor) {
        parts.push({ text: chars.slice(cursor, start).join(''), match: false });
      }
      parts.push({ text: chars.slice(start, end).join(''), match: true });
      cursor = end;
    }
    if (cursor < chars.length) {
      parts.push({ text: chars.slice(cursor).join(''), match: false });
    }
    return parts;
  }

  function getInitials(fullName, username) {
    const cleanName = typeof fullName === 'string' ? fullName.trim() : '';
    if (cleanName) {
      const words = cleanName.split(/\s+/).filter(Boolean);
      if (words.length >= 2) {
        const first = Array.from(words[0])[0] || '';
        const last = Array.from(words[words.length - 1])[0] || '';
        return (first + last).toUpperCase();
      }
      const chars = Array.from(words[0]);
      return chars.slice(0, 2).join('').toUpperCase();
    }
    const cleanUser = typeof username === 'string' ? username.trim() : '';
    if (cleanUser) {
      return Array.from(cleanUser).slice(0, 2).join('').toUpperCase();
    }
    return 'U';
  }

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function formatRelativeDate(dateInput, nowInput) {
    if (!dateInput) {
      return { label: '—', full: '' };
    }
    const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
    if (Number.isNaN(date.getTime())) {
      return { label: '—', full: '' };
    }

    const now = nowInput instanceof Date ? nowInput : new Date(nowInput || Date.now());
    const fullDate = `${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}/${date.getFullYear()}`;
    const full = `${pad2(date.getHours())}:${pad2(date.getMinutes())} · ${fullDate}`;

    const diffMs = now.getTime() - date.getTime();
    if (diffMs < 0) {
      return { label: fullDate, full };
    }

    const diffMinutes = Math.floor(diffMs / 60000);
    if (diffMinutes < 1) {
      return { label: 'Vừa xong', full };
    }
    if (diffMinutes < 60) {
      return { label: `${diffMinutes} phút trước`, full };
    }

    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startOfDate = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
    const dayDiff = Math.round((startOfToday - startOfDate) / 86400000);

    if (dayDiff === 0) {
      const diffHours = Math.floor(diffMs / 3600000);
      return { label: `${Math.max(1, diffHours)} giờ trước`, full };
    }
    if (dayDiff === 1) {
      return { label: 'Hôm qua', full };
    }
    if (dayDiff < 7) {
      return { label: `${dayDiff} ngày trước`, full };
    }
    return { label: fullDate, full };
  }

  function computeUserMetrics(users) {
    const list = Array.isArray(users) ? users : [];
    const byRole = {
      admin: 0,
      manager: 0,
      staff: 0,
      receptionist: 0,
      user: 0
    };

    for (const item of list) {
      if (!item) continue;
      const key = Object.prototype.hasOwnProperty.call(byRole, item.userRole) ? item.userRole : 'user';
      byRole[key] += 1;
    }

    const total = list.length;
    const leadershipCount = byRole.admin + byRole.manager;
    const operationsCount = byRole.staff + byRole.receptionist;
    const leadershipPct = total > 0 ? Math.round((leadershipCount / total) * 100) : 0;
    const operationsPct = total > 0 ? Math.round((operationsCount / total) * 100) : 0;

    return {
      total,
      byRole,
      leadershipCount,
      leadershipPct,
      operationsCount,
      operationsPct
    };
  }

  function validateUserPayload(payload) {
    const data = payload || {};
    const errors = {};
    const username = typeof data.username === 'string' ? data.username.trim() : '';
    const password = typeof data.password === 'string' ? data.password : '';
    const email = typeof data.email === 'string' ? data.email.trim() : '';
    const shortBio = typeof data.shortBio === 'string' ? data.shortBio : '';

    if (!username) {
      errors.username = 'Vui lòng nhập tên đăng nhập.';
    } else if (/\s/.test(username)) {
      errors.username = 'Tên đăng nhập không được chứa khoảng trắng.';
    }

    if (!data.isEdit && !password) {
      errors.password = 'Vui lòng nhập mật khẩu cho tài khoản mới.';
    }

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors.email = 'Địa chỉ email không hợp lệ.';
    }

    if (shortBio.length > 200) {
      errors.shortBio = 'Giới thiệu ngắn không được vượt quá 200 ký tự.';
    }

    return {
      valid: Object.keys(errors).length === 0,
      errors
    };
  }

  return {
    ROLE_ORDER,
    DEFAULT_NEW_USER_ROLE,
    ROLE_META,
    getRoleMeta,
    normalizeText,
    filterUsers,
    highlightMatchParts,
    getInitials,
    formatRelativeDate,
    computeUserMetrics,
    validateUserPayload
  };
});
