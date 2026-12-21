const { normalizeRank } = require('../../frontend/public/js/rank-normalization');
const { formatAcademicSelection } = require('../../frontend/public/js/academic-selection');

const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;
const ORGANIZATION_NAME = 'Học viện Quân y';
const SHEET_NAME = 'Participants';
const HEADER_BG_COLOR = '#1F3864';
const HEADER_TEXT_COLOR = '#FFFFFF';
const ZEBRA_BG_COLOR = '#F2F6FC';
const BORDER_COLOR = '#D9E1F2';
const TITLE_TEXT_COLOR = '#1F3864';
const SUBTITLE_TEXT_COLOR = '#333333';

const HEADERS = [
  'STT',
  'HỌ TÊN',
  'SĐT',
  'Cấp bậc',
  'Học hàm Học vị',
  'Chức vụ',
  'Đơn vị',
  'Đối tượng',
  'Email',
  'Tư cách',
  'Phát biểu',
  'Ăn Trưa',
  'Ăn tối',
  'Xe đưa đón',
  'Ngày đăng ký',
  'Đã gửi Email'
];

const COLUMN_WIDTHS = [8, 24, 15, 14, 16, 18, 34, 24, 32, 15, 12, 11, 11, 13, 22, 14];

function padTwo(value) {
  return String(value).padStart(2, '0');
}

function getVietnamDateParts(dateInput) {
  if (dateInput === null || dateInput === undefined || dateInput === '') {
    return null;
  }
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (!Number.isFinite(date.getTime())) {
    return null;
  }

  const shifted = new Date(date.getTime() + VIETNAM_OFFSET_MS);
  return {
    dd: padTwo(shifted.getUTCDate()),
    mm: padTwo(shifted.getUTCMonth() + 1),
    yyyy: String(shifted.getUTCFullYear()),
    hh: padTwo(shifted.getUTCHours()),
    mi: padTwo(shifted.getUTCMinutes()),
    ss: padTwo(shifted.getUTCSeconds())
  };
}

function formatVietnamExportDate(dateInput = new Date()) {
  const parts = getVietnamDateParts(dateInput);
  if (!parts) return '';
  return `Ngày ${parts.dd}/${parts.mm}/${parts.yyyy}`;
}

function formatVietnamRegistrationDate(dateInput) {
  const parts = getVietnamDateParts(dateInput);
  if (!parts) return '';
  return `${parts.dd}/${parts.mm}/${parts.yyyy}, ${parts.hh}:${parts.mi}:${parts.ss}`;
}

function resolveExportTitle({ conference, conferenceCode } = {}) {
  if (conference && typeof conference.name === 'string' && conference.name.trim()) {
    return conference.name.trim();
  }
  if (conferenceCode && conferenceCode !== 'all') {
    return `Danh sách đại biểu (${conferenceCode})`;
  }
  return 'Danh sách đại biểu các hội nghị';
}

function buildParticipantExcelPayload({
  participants = [],
  conference = null,
  conferenceCode = 'all',
  exportDate = new Date()
} = {}) {
  const titleRow = [
    {
      value: resolveExportTitle({ conference, conferenceCode }),
      type: String,
      columnSpan: 16,
      fontWeight: 'bold',
      fontSize: 15,
      textColor: TITLE_TEXT_COLOR,
      align: 'left',
      alignVertical: 'center',
      height: 28
    },
    ...Array(15).fill(null)
  ];

  const metaRow = [
    null,
    {
      value: ORGANIZATION_NAME,
      type: String,
      columnSpan: 4,
      fontWeight: 'bold',
      fontSize: 11,
      textColor: TITLE_TEXT_COLOR,
      align: 'left',
      alignVertical: 'center',
      height: 20
    },
    null,
    null,
    null,
    {
      value: formatVietnamExportDate(exportDate),
      type: String,
      columnSpan: 4,
      fontStyle: 'italic',
      fontSize: 11,
      textColor: SUBTITLE_TEXT_COLOR,
      align: 'left',
      alignVertical: 'center',
      height: 20
    },
    ...Array(10).fill(null)
  ];

  const spacerRow = [];

  const headerRow = HEADERS.map((headerText) => ({
    value: headerText,
    type: String,
    fontWeight: 'bold',
    textColor: HEADER_TEXT_COLOR,
    backgroundColor: HEADER_BG_COLOR,
    align: 'center',
    alignVertical: 'center',
    wrap: true,
    height: 28,
    borderColor: BORDER_COLOR,
    borderStyle: 'thin'
  }));

  const dataRows = participants.map((p, idx) => {
    // Khớp file mẫu: hàng dữ liệu đầu (Row 5) không tô nền, hàng chẵn (Row 6, 8, ...) tô #F2F6FC.
    const isStripedRow = idx % 2 === 1;
    const baseStyle = {
      type: String,
      alignVertical: 'center',
      height: 22,
      borderColor: BORDER_COLOR,
      borderStyle: 'thin',
      ...(isStripedRow ? { backgroundColor: ZEBRA_BG_COLOR } : {})
    };

    return [
      { ...baseStyle, value: String(p.participantId || 'N/A'), format: '@', align: 'center' },
      { ...baseStyle, value: String(p.name || ''), align: 'left' },
      { ...baseStyle, value: String(p.phone || ''), align: 'center' },
      { ...baseStyle, value: normalizeRank(p.rank), align: 'left' },
      { ...baseStyle, value: formatAcademicSelection(p.academic), align: 'left' },
      { ...baseStyle, value: String(p.position || ''), align: 'left' },
      { ...baseStyle, value: String(p.workunit || ''), align: 'left', wrap: true },
      { ...baseStyle, value: String(p.targetAudience || ''), align: 'left' },
      { ...baseStyle, value: String(p.email || ''), align: 'left' },
      { ...baseStyle, value: String(p.role || ''), align: 'center' },
      { ...baseStyle, value: p.speech ? 'Yes' : 'No', align: 'center' },
      { ...baseStyle, value: p.lunch ? 'Yes' : 'No', align: 'center' },
      { ...baseStyle, value: p.dinner ? 'Yes' : 'No', align: 'center' },
      { ...baseStyle, value: p.transport ? 'Yes' : 'No', align: 'center' },
      { ...baseStyle, value: formatVietnamRegistrationDate(p.registrationDate), align: 'center' },
      { ...baseStyle, value: p.emailSent ? 'Yes' : 'No', align: 'center' }
    ];
  });

  const sheetData = [titleRow, metaRow, spacerRow, headerRow, ...dataRows];

  const sheetOptions = {
    sheet: SHEET_NAME,
    columns: COLUMN_WIDTHS.map((width) => ({ width })),
    stickyRowsCount: 4,
    orientation: 'landscape',
    autoFilter: {
      from: { row: 4, column: 1 },
      to: { row: Math.max(4, 4 + participants.length), column: HEADERS.length }
    }
  };

  const globalOptions = {
    fontFamily: 'Arial',
    fontSize: 11
  };

  return { sheetData, sheetOptions, globalOptions };
}

module.exports = {
  VIETNAM_OFFSET_MS,
  ORGANIZATION_NAME,
  SHEET_NAME,
  HEADER_BG_COLOR,
  HEADER_TEXT_COLOR,
  ZEBRA_BG_COLOR,
  BORDER_COLOR,
  TITLE_TEXT_COLOR,
  SUBTITLE_TEXT_COLOR,
  HEADERS,
  COLUMN_WIDTHS,
  getVietnamDateParts,
  formatVietnamExportDate,
  formatVietnamRegistrationDate,
  resolveExportTitle,
  buildParticipantExcelPayload
};
