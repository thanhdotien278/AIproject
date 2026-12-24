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
    [{ rank: 'Đại tá', academic: 'PGS. TS.', fullName: 'Đại biểu Demo A' }, 'Đại tá, PGS. TS. Đại biểu Demo A'],
    [{ rank: '3//', academic: 'PGS. TS.', fullName: 'Đại biểu Demo B' }, 'Thượng tá, PGS. TS. Đại biểu Demo B'],
    [{ rank: '3/', academic: 'Khác', fullName: 'Đại biểu Demo C' }, 'Thượng úy Đại biểu Demo C'],
    [{ rank: 'Thượng tá', academic: 'Cử nhân', fullName: 'Đại biểu Demo D' }, 'Thượng tá Đại biểu Demo D'],
    [{ rank: 'Đại úy', academic: 'ThS', fullName: 'ĐẠI BIỂU DEMO E' }, 'Đại úy, ThS. ĐẠI BIỂU DEMO E'],
    [{ rank: '1*', academic: '', fullName: 'Đại biểu Demo F' }, 'Thiếu tướng Đại biểu Demo F'],
    [{ rank: '', academic: 'PGS. TS.', fullName: 'Đại biểu Demo G' }, 'PGS. TS. Đại biểu Demo G'],
    [{ rank: '', academic: '', fullName: '' }, '—'],
  ])('formats participant display name for %p', (participant, expected) => {
    expect(formatParticipantDisplayName(participant, { formatAcademic: formatAcademicSelection }))
      .toBe(expected);
  });
});

describe('dashboard recent check-ins table', () => {
  test('only shows TT, Thời gian, Họ tên, Chức vụ, Đơn vị, and Đại biểu columns', () => {
    const source = fs.readFileSync(
      path.join(__dirname, '../frontend/components/RealTimeConferenceAnalyticsDashboard.jsx'),
      'utf8',
    );
    const tableMatch = source.match(/function RecentCheckInsTable[\s\S]*?<\/Card>/);
    expect(tableMatch).not.toBeNull();
    const tableSource = tableMatch[0];
    const headers = Array.from(tableSource.matchAll(/<th[^>]*>([^<]+)<\/th>/g)).map(m => m[1].trim());

    expect(headers).toEqual(['TT', 'Thời gian', 'Họ tên', 'Chức vụ', 'Đơn vị', 'Đại biểu']);
    expect(headers).not.toContain('Time');
    expect(headers).not.toContain('Type');
    expect(headers).not.toContain('Dịch vụ');
  });

  test('applies UI canvas layout edits for header, donut title, and QR cards', () => {
    const source = fs.readFileSync(
      path.join(__dirname, '../frontend/components/RealTimeConferenceAnalyticsDashboard.jsx'),
      'utf8',
    );

    expect(source).toContain('Khách trong và ngoài Học viện');
    expect(source).not.toContain('Nội bộ vs Bên ngoài');
    expect(source).toContain('Học viện Quân y');
    expect(source).toContain('Phóng to');
    expect(source).toContain('Thu gọn');
    expect(source).toContain('Xem tất cả');
    expect(source).not.toContain('<select');
    expect(source).not.toContain('Làm mới');

    const normalQrCard = source.match(/function CheckInQrCard[\s\S]*?function ZoomedQrPanel/);
    expect(normalQrCard).not.toBeNull();
    expect(normalQrCard[0]).not.toContain('Quét mã để check-in tham dự');

    const zoomedQrCard = source.match(/function ZoomedQrPanel[\s\S]*?function QuickSummaryCard/);
    expect(zoomedQrCard).not.toBeNull();
    expect(zoomedQrCard[0]).toContain('lg:col-span-2');
    expect(zoomedQrCard[0]).toContain('max-w-[520px]');
    expect(zoomedQrCard[0]).not.toContain('Tải QR code');

    const stylesCss = fs.readFileSync(
      path.join(__dirname, '../frontend/public/css/styles.css'),
      'utf8',
    );
    expect(stylesCss).toContain('.lg\\:grid-cols-3');
    expect(stylesCss).toContain('.lg\\:col-span-2');
    expect(stylesCss).toContain('.max-w-\\[520px\\]');
  });
});
