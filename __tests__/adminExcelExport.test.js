const fs = require('fs');
const { unzipSync, strFromU8 } = require('fflate');

const EXPECTED_HEADERS = [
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

const COLUMNS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P'];

function decodeXmlEntities(text) {
  return String(text)
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function parseSharedStrings(xml) {
  const strings = [];
  const siRegex = /<si[^>]*>([\s\S]*?)<\/si>/g;
  let match;
  while ((match = siRegex.exec(xml)) !== null) {
    const tRegex = /<t[^>]*>([\s\S]*?)<\/t>/g;
    let tMatch;
    let combined = '';
    while ((tMatch = tRegex.exec(match[1])) !== null) {
      combined += decodeXmlEntities(tMatch[1]);
    }
    strings.push(combined);
  }
  return strings;
}

function parseCells(sheetXml, sharedStrings) {
  const cells = {};
  const cellRegex = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
  let match;
  while ((match = cellRegex.exec(sheetXml)) !== null) {
    const attrs = match[1];
    const body = match[2] || '';
    const refMatch = /\br="([A-Z]+\d+)"/.exec(attrs);
    if (!refMatch) continue;
    const styleMatch = /\bs="(\d+)"/.exec(attrs);
    const typeMatch = /\bt="([^"]+)"/.exec(attrs);
    const vMatch = /<v>([\s\S]*?)<\/v>/.exec(body);

    let value = null;
    if (vMatch) {
      value = typeMatch && typeMatch[1] === 's'
        ? sharedStrings[Number(vMatch[1])]
        : decodeXmlEntities(vMatch[1]);
    }

    cells[refMatch[1]] = {
      value,
      styleIndex: styleMatch ? Number(styleMatch[1]) : null,
      type: typeMatch ? typeMatch[1] : null
    };
  }
  return cells;
}

function parseStyles(stylesXml) {
  const fills = [];
  const fillsSection = /<fills[^>]*>([\s\S]*?)<\/fills>/.exec(stylesXml);
  if (fillsSection) {
    const fillRegex = /<fill>([\s\S]*?)<\/fill>/g;
    let match;
    while ((match = fillRegex.exec(fillsSection[1])) !== null) {
      const fgMatch = /<fgColor[^>]*rgb="([^"]+)"/.exec(match[1]);
      fills.push(fgMatch ? fgMatch[1] : null);
    }
  }

  const fonts = [];
  const fontsSection = /<fonts[^>]*>([\s\S]*?)<\/fonts>/.exec(stylesXml);
  if (fontsSection) {
    const fontRegex = /<font>([\s\S]*?)<\/font>/g;
    let match;
    while ((match = fontRegex.exec(fontsSection[1])) !== null) {
      const colorMatch = /<color[^>]*rgb="([^"]+)"/.exec(match[1]);
      fonts.push({
        bold: /<b\s*\/>/.test(match[1]),
        color: colorMatch ? colorMatch[1] : null
      });
    }
  }

  const cellXfs = [];
  const xfsSection = /<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/.exec(stylesXml);
  if (xfsSection) {
    const xfRegex = /<xf\b([^>]*?)(?:\/>|>[\s\S]*?<\/xf>)/g;
    let match;
    while ((match = xfRegex.exec(xfsSection[1])) !== null) {
      const attrs = match[1];
      const numFmtId = /numFmtId="(\d+)"/.exec(attrs);
      const fillId = /fillId="(\d+)"/.exec(attrs);
      const fontId = /fontId="(\d+)"/.exec(attrs);
      cellXfs.push({
        numFmtId: numFmtId ? Number(numFmtId[1]) : 0,
        fillId: fillId ? Number(fillId[1]) : 0,
        fontId: fontId ? Number(fontId[1]) : 0
      });
    }
  }

  return { fills, fonts, cellXfs };
}

function readXlsxXml(buffer) {
  const files = unzipSync(new Uint8Array(buffer));
  const workbookXml = strFromU8(files['xl/workbook.xml']);
  const sheetXml = strFromU8(files['xl/worksheets/sheet1.xml']);
  const sharedStringsXml = files['xl/sharedStrings.xml']
    ? strFromU8(files['xl/sharedStrings.xml'])
    : '';
  const stylesXml = strFromU8(files['xl/styles.xml']);
  const sharedStrings = parseSharedStrings(sharedStringsXml);
  const cells = parseCells(sheetXml, sharedStrings);
  const styles = parseStyles(stylesXml);

  return { workbookXml, sheetXml, sharedStringsXml, stylesXml, sharedStrings, cells, styles };
}

function setupExportMocks({ participants = [], conference = null } = {}) {
  const sortMock = jest.fn().mockResolvedValue(participants);
  const findMock = jest.fn().mockReturnValue({ sort: sortMock });
  const findOneConferenceMock = jest.fn().mockResolvedValue(conference);

  jest.doMock('../backend/models/Participant', () => ({ find: findMock }));
  jest.doMock('../backend/models/User', () => ({}));
  jest.doMock('../backend/models/Conference', () => ({ findOne: findOneConferenceMock }));
  jest.doMock('../backend/models/Location', () => ({}));

  const adminController = require('../backend/controllers/adminController');
  return { adminController, findMock, findOneConferenceMock };
}

async function runExport(adminController, query = {}) {
  let downloadedPath = null;
  let fileBuffer = null;
  let downloadCallback = null;

  const req = { query };
  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
    download: jest.fn((filePath, cb) => {
      downloadedPath = filePath;
      fileBuffer = fs.readFileSync(filePath);
      downloadCallback = cb;
    })
  };

  await adminController.exportToExcel(req, res);

  return { res, downloadedPath, fileBuffer, downloadCallback };
}

describe('adminController exportToExcel', () => {
  beforeEach(() => {
    jest.resetModules();
  });

  test('exports a formatted XLSX matching the sample template and cleans up the temp file', async () => {
    // Synthetic demo data only; dummy phone numbers are deliberately non-dialable.
    const sampleParticipants = [
      {
        participantId: '0091',
        name: 'Đại biểu Demo A',
        phone: '0000000001',
        rank: '3//',
        academic: 'PGS, TS',
        position: 'Chức vụ Demo A',
        workunit: 'Đơn vị Demo A',
        targetAudience: '',
        email: 'demo-a@example.com',
        role: 'Tham dự',
        speech: true,
        lunch: false,
        dinner: true,
        transport: false,
        registrationDate: new Date('2026-12-30T17:01:00.000Z'),
        emailSent: true,
        conferenceCode: 'DEMO2026'
      },
      {
        participantId: '0092',
        name: 'Đại biểu Demo B',
        phone: '0000000002',
        rank: 'Đại tá',
        academic: 'PGS.',
        position: 'Chức vụ Demo B',
        workunit: 'Đơn vị Demo B',
        targetAudience: '',
        email: 'demo-b@example.com',
        role: 'Tham dự',
        speech: false,
        lunch: true,
        dinner: true,
        transport: true,
        registrationDate: new Date('2026-12-31T17:00:00.000Z'),
        emailSent: true,
        conferenceCode: 'DEMO2026'
      }
    ];

    const { adminController, findMock, findOneConferenceMock } = setupExportMocks({
      participants: sampleParticipants,
      conference: {
        code: 'DEMO2026',
        name: 'Hội nghị Demo 2026'
      }
    });

    const { res, downloadedPath, fileBuffer, downloadCallback } = await runExport(
      adminController,
      { conferenceCode: 'DEMO2026' }
    );

    expect(findMock).toHaveBeenCalledWith({ conferenceCode: 'DEMO2026' });
    expect(findOneConferenceMock).toHaveBeenCalledWith({ code: 'DEMO2026' });
    expect(res.download).toHaveBeenCalledTimes(1);
    expect(downloadedPath).toMatch(/conference_participants_\d+\.xlsx$/);
    expect(fileBuffer.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]))).toBe(true);

    const { workbookXml, sheetXml, cells, styles } = readXlsxXml(fileBuffer);

    expect(workbookXml).toContain('name="Participants"');
    expect(sheetXml).toMatch(/<pane\b[^>]*ySplit="4"[^>]*topLeftCell="A5"[^>]*state="frozen"\s*\/>/);
    expect(sheetXml).toContain('<mergeCell ref="A1:P1"/>');
    expect(sheetXml).toContain('<mergeCell ref="B2:E2"/>');
    expect(sheetXml).toContain('<mergeCell ref="F2:I2"/>');
    expect(sheetXml).toContain('<autoFilter ref="A4:P6"/>');

    expect(cells.A1.value).toBe('Hội nghị Demo 2026');
    expect(cells.B2.value).toBe('Học viện Quân y');
    expect(cells.F2.value).toMatch(/^Ngày \d{2}\/\d{2}\/\d{4}$/);

    // Row 3 must stay empty as a spacer row
    expect(sheetXml).toMatch(/<row r="3"\s*(?:\/>|><\/row>)/);

    // Row 4 headers A4:P4 and header styling (#1F3864 fill, white bold text)
    EXPECTED_HEADERS.forEach((header, idx) => {
      const ref = `${COLUMNS[idx]}4`;
      expect(cells[ref].value).toBe(header);
      const xf = styles.cellXfs[cells[ref].styleIndex];
      expect(styles.fills[xf.fillId]).toBe('FF1F3864');
      expect(styles.fonts[xf.fontId].bold).toBe(true);
      expect(styles.fonts[xf.fontId].color).toBe('FFFFFFFF');
    });

    // Data rows values, text format '@' on STT, Vietnam time (UTC+7), and zebra striping
    expect(cells.A5.value).toBe('0091');
    expect(cells.A6.value).toBe('0092');
    expect(styles.cellXfs[cells.A5.styleIndex].numFmtId).toBe(49);
    expect(styles.cellXfs[cells.A6.styleIndex].numFmtId).toBe(49);

    expect(cells.B5.value).toBe('Đại biểu Demo A');
    expect(cells.B6.value).toBe('Đại biểu Demo B');
    expect(cells.C5.value).toBe('0000000001');
    expect(cells.C6.value).toBe('0000000002');
    expect(cells.F5.value).toBe('Chức vụ Demo A');
    expect(cells.F6.value).toBe('Chức vụ Demo B');
    expect(cells.G5.value).toBe('Đơn vị Demo A');
    expect(cells.G6.value).toBe('Đơn vị Demo B');
    expect(cells.D5.value).toBe('Thượng tá');
    expect(cells.E5.value).toBe('PGS. TS.');
    expect(cells.I5.value).toBe('demo-a@example.com');
    expect(cells.I6.value).toBe('demo-b@example.com');
    expect(cells.K5.value).toBe('Yes');
    expect(cells.L5.value).toBe('No');
    expect(cells.O5.value).toBe('31/12/2026, 00:01:00');
    expect(cells.O6.value).toBe('01/01/2027, 00:00:00');

    // Row 5 (odd data row) has no zebra fill; Row 6 (even data row, including blank H6) has #F2F6FC
    COLUMNS.forEach((col) => {
      const row5Xf = styles.cellXfs[cells[`${col}5`].styleIndex];
      const row6Xf = styles.cellXfs[cells[`${col}6`].styleIndex];
      expect(styles.fills[row5Xf.fillId]).not.toBe('FFF2F6FC');
      expect(styles.fills[row6Xf.fillId]).toBe('FFF2F6FC');
    });

    // Cleanup temp file after download callback
    downloadCallback(null);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(fs.existsSync(downloadedPath)).toBe(false);
  });

  test('uses fallback title and skips Conference.findOne when conferenceCode is all', async () => {
    const { adminController, findMock, findOneConferenceMock } = setupExportMocks({
      participants: []
    });

    const { downloadedPath, fileBuffer, downloadCallback } = await runExport(adminController, {
      conferenceCode: 'all'
    });

    expect(findMock).toHaveBeenCalledWith({});
    expect(findOneConferenceMock).not.toHaveBeenCalled();

    const { sheetXml, cells } = readXlsxXml(fileBuffer);
    expect(cells.A1.value).toBe('Danh sách đại biểu các hội nghị');
    expect(sheetXml).toContain('<autoFilter ref="A4:P4"/>');

    downloadCallback(null);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(fs.existsSync(downloadedPath)).toBe(false);
  });
});
