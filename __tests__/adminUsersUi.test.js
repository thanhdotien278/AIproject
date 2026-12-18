const fs = require('fs');
const path = require('path');

const {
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
} = require('../frontend/public/js/admin-users-ui');

describe('admin-users-ui helpers', () => {
  const sampleUsers = [
    {
      _id: '1',
      username: 'admin',
      fullName: 'Đỗ Tiến Thành',
      userPhone: '0900000001',
      email: 'admin@example.com',
      userRole: 'admin',
      shortBio: 'Trung tá, Giảng viên K60'
    },
    {
      _id: '2',
      username: 'rec1',
      fullName: 'Nguyễn Thị A',
      userPhone: '0986668888',
      email: 'rec1@vmmu.edu.vn',
      userRole: 'receptionist',
      shortBio: 'Thiếu tá, Cán bộ K60'
    },
    {
      _id: '3',
      username: 'staff_khoa',
      fullName: 'Trần Văn Bình',
      userPhone: '0912345678',
      email: 'binh@vmmu.edu.vn',
      userRole: 'staff',
      shortBio: 'Hỗ trợ điểm danh'
    }
  ];

  test('uses receptionist as safe default role and defines Vietnamese labels for all roles', () => {
    expect(DEFAULT_NEW_USER_ROLE).toBe('receptionist');
    expect(ROLE_ORDER).toEqual(['admin', 'manager', 'staff', 'receptionist', 'user']);
    ROLE_ORDER.forEach((roleKey) => {
      expect(ROLE_META[roleKey]).toBeDefined();
      expect(ROLE_META[roleKey].label).toBeTruthy();
      expect(ROLE_META[roleKey].description).toBeTruthy();
    });
    expect(getRoleMeta('admin').label).toBe('Quản trị viên');
    expect(getRoleMeta('unknown_role').key).toBe('user');
  });

  test('normalizeText removes Vietnamese diacritics including đ', () => {
    expect(normalizeText('Đỗ Tiến Thành')).toBe('do tien thanh');
    expect(normalizeText('Lễ Tân')).toBe('le tan');
    expect(normalizeText(null)).toBe('');
  });

  test('filterUsers filters by role and accent-insensitive query across fields', () => {
    expect(filterUsers(sampleUsers, { role: 'all', query: '' })).toHaveLength(3);
    expect(filterUsers(sampleUsers, { role: 'receptionist', query: '' }).map(u => u._id)).toEqual(['2']);
    expect(filterUsers(sampleUsers, { role: 'all', query: 'do tien' }).map(u => u._id)).toEqual(['1']);
    expect(filterUsers(sampleUsers, { role: 'all', query: '098666' }).map(u => u._id)).toEqual(['2']);
    expect(filterUsers(sampleUsers, { role: 'all', query: 'diem danh' }).map(u => u._id)).toEqual(['3']);
    expect(filterUsers(sampleUsers, { role: 'admin', query: 'rec1' })).toEqual([]);
  });

  test('highlightMatchParts splits matching segments without losing original Vietnamese characters', () => {
    const parts = highlightMatchParts('Đỗ Tiến Thành', 'tien');
    expect(parts.map(p => p.text).join('')).toBe('Đỗ Tiến Thành');
    expect(parts.some(p => p.match && p.text === 'Tiến')).toBe(true);

    const noQuery = highlightMatchParts('Nguyễn Thị A', '');
    expect(noQuery).toEqual([{ text: 'Nguyễn Thị A', match: false }]);
    const noMatch = highlightMatchParts('Nguyễn Thị A', 'xyz');
    expect(noMatch).toEqual([{ text: 'Nguyễn Thị A', match: false }]);
    expect(highlightMatchParts('', 'abc')).toEqual([]);
    expect(highlightMatchParts('aaab', 'aa')).toEqual([
      { text: 'aa', match: true },
      { text: 'ab', match: false }
    ]);
  });

  test('getInitials extracts 1-2 uppercase initials from fullName or username', () => {
    expect(getInitials('Đỗ Tiến Thành', 'admin')).toBe('ĐT');
    expect(getInitials('Nguyễn', 'n1')).toBe('NG');
    expect(getInitials('', 'rec1')).toBe('RE');
    expect(getInitials('', '')).toBe('U');
  });

  test('formatRelativeDate formats recent, yesterday, and older dates accurately', () => {
    const now = new Date('2026-12-17T12:00:00+07:00');
    expect(formatRelativeDate(null, now)).toEqual({ label: '—', full: '' });
    expect(formatRelativeDate('invalid-date', now)).toEqual({ label: '—', full: '' });

    expect(formatRelativeDate(new Date('2026-12-18T12:00:00+07:00'), now).label).toBe('18/12/2026');
    expect(formatRelativeDate(new Date('2026-12-17T11:59:40+07:00'), now).label).toBe('Vừa xong');
    expect(formatRelativeDate(new Date('2026-12-17T11:45:00+07:00'), now).label).toBe('15 phút trước');
    expect(formatRelativeDate(new Date('2026-12-17T09:00:00+07:00'), now).label).toBe('3 giờ trước');
    expect(formatRelativeDate(new Date('2026-12-16T15:00:00+07:00'), now).label).toBe('Hôm qua');
    expect(formatRelativeDate(new Date('2026-12-14T10:00:00+07:00'), now).label).toBe('3 ngày trước');
    expect(formatRelativeDate(new Date('2026-10-01T08:05:00+07:00'), now)).toEqual({
      label: '01/10/2026',
      full: '08:05 · 01/10/2026'
    });
  });

  test('computeUserMetrics computes role counts and percentages', () => {
    const metrics = computeUserMetrics([
      ...sampleUsers,
      { _id: '4', username: 'guest', userRole: 'other_role' }
    ]);
    expect(metrics.total).toBe(4);
    expect(metrics.leadershipCount).toBe(1);
    expect(metrics.leadershipPct).toBe(25);
    expect(metrics.operationsCount).toBe(2);
    expect(metrics.operationsPct).toBe(50);
    expect(metrics.byRole).toEqual({
      admin: 1,
      manager: 0,
      staff: 1,
      receptionist: 1,
      user: 1
    });

    expect(computeUserMetrics([]).leadershipPct).toBe(0);
  });

  test('validateUserPayload enforces required fields, email format, and bio limit', () => {
    const missingNew = validateUserPayload({
      isEdit: false,
      username: '  ',
      password: '',
      email: 'bad-email',
      shortBio: 'a'.repeat(201)
    });
    expect(missingNew.valid).toBe(false);
    expect(missingNew.errors.username).toBeTruthy();
    expect(missingNew.errors.password).toBeTruthy();
    expect(missingNew.errors.email).toBeTruthy();
    expect(missingNew.errors.shortBio).toBeTruthy();

    const whitespaceUsername = validateUserPayload({
      isEdit: true,
      username: 'user name',
      password: ''
    });
    expect(whitespaceUsername.valid).toBe(false);
    expect(whitespaceUsername.errors.username).toBeTruthy();

    const validEdit = validateUserPayload({
      isEdit: true,
      username: 'rec1',
      password: '',
      email: 'rec1@vmmu.edu.vn',
      shortBio: 'Cán bộ K60'
    });
    expect(validEdit).toEqual({ valid: true, errors: {} });
  });
});

describe('admin/users.ejs premium-ux & frontend-design integration', () => {
  const usersViewPath = path.join(__dirname, '..', 'frontend', 'views', 'admin', 'users.ejs');
  const usersViewSrc = fs.readFileSync(usersViewPath, 'utf8');

  test('loads admin-users-ui.js, defines reduced-motion guard, and keeps API endpoints', () => {
    expect(usersViewSrc).toContain('<script src="/js/admin-users-ui.js"></script>');
    expect(usersViewSrc).toContain('@media (prefers-reduced-motion: reduce)');
    expect(usersViewSrc).toContain('[data-theme="dark"] .users-ux-scope');
    expect(usersViewSrc).toContain('/admin/api/users');
  });

  test('includes required ARIA controls, search, privacy mask, role tabs, and mobile list', () => {
    expect(usersViewSrc).toContain('id="user-search-input"');
    expect(usersViewSrc).toContain('id="privacy-mask-toggle"');
    expect(usersViewSrc).toContain('role="switch"');
    expect(usersViewSrc).toContain('id="role-filter-tabs"');
    expect(usersViewSrc).toContain('role="tablist"');
    expect(usersViewSrc).toContain('id="users-mobile-list"');
    expect(usersViewSrc).toContain('id="initial-users-data"');
  });

  test('keeps root dialog overlays free of opacity-0 so adminModal focus/scroll lock works', () => {
    const userModalTag = usersViewSrc.match(/<div id="user-modal"[^>]*>/)?.[0] || '';
    const deleteModalTag = usersViewSrc.match(/<div id="delete-modal"[^>]*>/)?.[0] || '';
    expect(userModalTag).toContain('role="dialog"');
    expect(userModalTag).toContain('aria-modal="true"');
    expect(userModalTag).not.toContain('opacity-0');
    expect(deleteModalTag).toContain('role="dialog"');
    expect(deleteModalTag).toContain('aria-modal="true"');
    expect(deleteModalTag).not.toContain('opacity-0');
  });
});
