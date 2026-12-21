const fs = require('fs');
const path = require('path');
const {
  normalizeRank,
  formatRankAndAcademic,
  formatParticipantDisplayName,
} = require('../frontend/public/js/rank-normalization');
const { formatAcademicSelection } = require('../frontend/public/js/academic-selection');

describe('rank normalization helper', () => {
  test.each([
    ['1/', 'Thiếu úy'],
    ['2/', 'Trung úy'],
    ['3/', 'Thượng úy'],
    ['4/', 'Đại úy'],
    ['1//', 'Thiếu tá'],
    ['2//', 'Trung tá'],
    ['3//', 'Thượng tá'],
    ['4//', 'Đại tá'],
    ['1*', 'Thiếu tướng'],
    ['2*', 'Trung tướng'],
    ['3*', 'Thượng tướng'],
    ['4*', 'Đại tướng'],
    ['1 /', 'Thiếu úy'],
    ['3 //', 'Thượng tá'],
    ['1 *', 'Thiếu tướng'],
    ['*', 'Thiếu tướng'],
    ['**', 'Trung tướng'],
    ['***', 'Thượng tướng'],
    ['****', 'Đại tướng'],
    ['3//.', 'Thượng tá'],
  ])('normalizes shorthand rank %p to %s', (input, expected) => {
    expect(normalizeRank(input)).toBe(expected);
  });

  test.each([
    ['Thiếu uý', 'Thiếu úy'],
    ['THIẾU ÚY', 'Thiếu úy'],
    ['thieu uy', 'Thiếu úy'],
    ['Trung   tá', 'Trung tá'],
    ['đại tá.', 'Đại tá'],
    ['thiếu tướng', 'Thiếu tướng'],
    ['Dai tuong', 'Đại tướng'],
    ['daita', 'Đại tá'],
  ])('normalizes full rank variant %p to %s', (input, expected) => {
    expect(normalizeRank(input)).toBe(expected);
  });

  test.each([
    ['Học viên', 'Học viên'],
    ['Thượng sĩ', 'Thượng sĩ'],
    ['Dân sự', 'Dân sự'],
    ['', ''],
    [null, ''],
  ])('preserves non-officer or empty rank %p as %p', (input, expected) => {
    expect(normalizeRank(input)).toBe(expected);
  });

  test('formats rank and academic in order "Quân hàm, Học hàm. Học vị."', () => {
    expect(formatRankAndAcademic('Đại tá', 'PGS. TS.', { formatAcademic: formatAcademicSelection }))
      .toBe('Đại tá, PGS. TS.');
    expect(formatRankAndAcademic('3//', 'TS, PGS', { formatAcademic: formatAcademicSelection }))
      .toBe('Thượng tá, PGS. TS.');
    expect(formatRankAndAcademic('1/', '', { formatAcademic: formatAcademicSelection }))
      .toBe('Thiếu úy');
    expect(formatRankAndAcademic('', 'TS, PGS', { formatAcademic: formatAcademicSelection }))
      .toBe('PGS. TS.');
    expect(formatRankAndAcademic('', '', { formatAcademic: formatAcademicSelection }))
      .toBe('');
  });

  test.each([
    [{ rank: 'Đại tá', academic: 'PGS. TS.', fullName: 'Nguyễn Văn A' }, 'Đại tá, PGS. TS. Nguyễn Văn A'],
    [{ rank: '3//', academic: 'PGS. TS.', fullName: 'Nguyen anh' }, 'Thượng tá, PGS. TS. Nguyen anh'],
    [{ rank: '3/', academic: 'Khác', fullName: 'Nguyễn Lê Thanh Thư' }, 'Thượng úy Nguyễn Lê Thanh Thư'],
    [{ rank: 'Đại úy', academic: 'ThS', fullName: 'TẠ VĂN PHƯƠNG' }, 'Đại úy, ThS. TẠ VĂN PHƯƠNG'],
    [{ rank: '1*', academic: '', fullName: 'Trần Văn C' }, 'Thiếu tướng Trần Văn C'],
    [{ rank: '', academic: 'PGS. TS.', fullName: 'Lê Văn D' }, 'PGS. TS. Lê Văn D'],
    [{ rank: '', academic: '', fullName: '' }, '—'],
  ])('formats participant display name for %p', (participant, expected) => {
    expect(formatParticipantDisplayName(participant, { formatAcademic: formatAcademicSelection }))
      .toBe(expected);
  });
});

describe('dashboard recent check-ins table', () => {
  test('only shows Họ tên, Chức vụ, Đơn vị, and Đại biểu columns', () => {
    const source = fs.readFileSync(
      path.join(__dirname, '../frontend/components/RealTimeConferenceAnalyticsDashboard.jsx'),
      'utf8',
    );
    const tableMatch = source.match(/function RecentCheckInsTable[\s\S]*?<\/Card>/);
    expect(tableMatch).not.toBeNull();
    const tableSource = tableMatch[0];
    const headers = Array.from(tableSource.matchAll(/<th[^>]*>([^<]+)<\/th>/g)).map(m => m[1].trim());

    expect(headers).toEqual(['Họ tên', 'Chức vụ', 'Đơn vị', 'Đại biểu']);
    expect(headers).not.toContain('TT');
    expect(headers).not.toContain('Time');
    expect(headers).not.toContain('Type');
    expect(headers).not.toContain('Dịch vụ');
  });
});
