const fs = require('fs');
const os = require('os');
const path = require('path');

const {
  MAX_DOCUMENT_SIZE_BYTES,
  decodeOriginalFilename,
  isAllowedUploadCandidate,
  detectDocumentTypeFromFile,
  validateUploadedDocumentFile
} = require('../backend/services/conferenceDocumentValidator');
const {
  CONFERENCE_DOCUMENTS_DIR,
  resolveStoredDocumentPath
} = require('../backend/middleware/conferenceDocumentUpload');

function buildZipBuffer(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const dataBuf = Buffer.from(entry.data || '', 'utf8');

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(0, 8);
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(0, 14);
    localHeader.writeUInt32LE(dataBuf.length, 18);
    localHeader.writeUInt32LE(dataBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, dataBuf);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(0, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(0, 16);
    centralHeader.writeUInt32LE(dataBuf.length, 20);
    centralHeader.writeUInt32LE(dataBuf.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + dataBuf.length;
  }

  const centralDirBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDirBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDirBuf, eocd]);
}

function buildOle2Buffer(streamName) {
  const sectorSize = 512;
  const header = Buffer.alloc(sectorSize, 0xff);
  Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]).copy(header, 0);
  header.writeUInt16LE(0x003e, 24);
  header.writeUInt16LE(0x0003, 26);
  header.writeUInt16LE(0xfffe, 28);
  header.writeUInt16LE(9, 30); // 512 bytes sector
  header.writeUInt16LE(6, 32);
  header.writeUInt32LE(1, 44); // 1 FAT sector
  header.writeUInt32LE(1, 48); // first directory sector = 1
  header.writeUInt32LE(4096, 56);
  header.writeUInt32LE(0xfffffffe, 60);
  header.writeUInt32LE(0, 64);
  header.writeUInt32LE(0xfffffffe, 68);
  header.writeUInt32LE(0, 72);
  header.writeUInt32LE(0, 76); // DIFAT[0] = sector 0 (FAT)

  const fatSector = Buffer.alloc(sectorSize, 0xff);
  fatSector.writeUInt32LE(0xfffffffd, 0); // sector 0 = FAT
  fatSector.writeUInt32LE(0xfffffffe, 4); // sector 1 = ENDOFCHAIN (directory)

  const dirSector = Buffer.alloc(sectorSize, 0);
  // Entry 0: Root Entry
  const rootName = Buffer.from('Root Entry\0', 'utf16le');
  rootName.copy(dirSector, 0);
  dirSector.writeUInt16LE(rootName.length, 64);
  dirSector.writeUInt8(5, 66);

  // Entry 1: Target stream
  const entryOffset = 128;
  const streamBuf = Buffer.from(`${streamName}\0`, 'utf16le');
  streamBuf.copy(dirSector, entryOffset);
  dirSector.writeUInt16LE(streamBuf.length, entryOffset + 64);
  dirSector.writeUInt8(2, entryOffset + 66);

  return Buffer.concat([header, fatSector, dirSector]);
}

describe('conference document validator', () => {
  let tmpDir;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'conf-doc-test-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  function writeTempFile(name, buffer) {
    const filePath = path.join(tmpDir, name);
    fs.writeFileSync(filePath, buffer);
    return filePath;
  }

  test('detects genuine PDF, DOCX, PPTX, DOC, and PPT content', async () => {
    const pdfPath = writeTempFile('sample.pdf', Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n'));
    const docxPath = writeTempFile('sample.docx', buildZipBuffer([
      { name: '[Content_Types].xml', data: '<Types/>' },
      { name: 'word/document.xml', data: '<w:document/>' }
    ]));
    const pptxPath = writeTempFile('sample.pptx', buildZipBuffer([
      { name: '[Content_Types].xml', data: '<Types/>' },
      { name: 'ppt/presentation.xml', data: '<p:presentation/>' }
    ]));
    const docPath = writeTempFile('sample.doc', buildOle2Buffer('WordDocument'));
    const pptPath = writeTempFile('sample.ppt', buildOle2Buffer('PowerPoint Document'));

    await expect(detectDocumentTypeFromFile(pdfPath)).resolves.toBe('pdf');
    await expect(detectDocumentTypeFromFile(docxPath)).resolves.toBe('docx');
    await expect(detectDocumentTypeFromFile(pptxPath)).resolves.toBe('pptx');
    await expect(detectDocumentTypeFromFile(docPath)).resolves.toBe('doc');
    await expect(detectDocumentTypeFromFile(pptPath)).resolves.toBe('ppt');
  });

  test('rejects spoofed extensions, plain zip/xlsx/xls files, and mismatched types', async () => {
    const fakePdf = writeTempFile('fake.pdf', Buffer.from('<html>not a pdf</html>'));
    const fakeDocx = writeTempFile('plain.docx', buildZipBuffer([{ name: 'hello.txt', data: 'hi' }]));
    const xlsxAsDocx = writeTempFile('sheet.docx', buildZipBuffer([
      { name: '[Content_Types].xml', data: '<Types/>' },
      { name: 'xl/workbook.xml', data: '<workbook/>' }
    ]));
    const xlsAsDoc = writeTempFile('sheet.doc', buildOle2Buffer('Workbook'));
    const pdfNamedDocx = writeTempFile('wrong.docx', Buffer.from('%PDF-1.4\n...'));

    await expect(detectDocumentTypeFromFile(fakePdf)).resolves.toBeNull();
    await expect(detectDocumentTypeFromFile(fakeDocx)).resolves.toBeNull();
    await expect(detectDocumentTypeFromFile(xlsxAsDocx)).resolves.toBeNull();
    await expect(detectDocumentTypeFromFile(xlsAsDoc)).resolves.toBeNull();

    const mismatchResult = await validateUploadedDocumentFile({
      originalname: 'wrong.docx',
      filename: 'stored.docx',
      path: pdfNamedDocx,
      size: fs.statSync(pdfNamedDocx).size
    });
    expect(mismatchResult.valid).toBe(false);
    expect(mismatchResult.message).toContain('không khớp');
  });

  test('enforces size strictly under 100MB and non-empty', async () => {
    const pdfPath = writeTempFile('valid.pdf', Buffer.from('%PDF-1.7\ncontent'));

    const emptyResult = await validateUploadedDocumentFile({
      originalname: 'empty.pdf',
      filename: 'stored-empty.pdf',
      path: pdfPath,
      size: 0
    });
    expect(emptyResult.valid).toBe(false);

    const exact100MbResult = await validateUploadedDocumentFile({
      originalname: 'exact100.pdf',
      filename: 'stored-100.pdf',
      path: pdfPath,
      size: MAX_DOCUMENT_SIZE_BYTES
    });
    expect(exact100MbResult.valid).toBe(false);
    expect(exact100MbResult.message).toContain('100MB');

    const under100MbResult = await validateUploadedDocumentFile({
      originalname: 'almost100.pdf',
      filename: 'stored-almost.pdf',
      path: pdfPath,
      size: MAX_DOCUMENT_SIZE_BYTES - 1
    });
    expect(under100MbResult.valid).toBe(true);
    expect(under100MbResult.document.extension).toBe('.pdf');
  });

  test('decodes Vietnamese filenames from latin1 mojibake and filters upload candidates', () => {
    const original = 'Tài liệu hội nghị 2026.pdf';
    const mojibake = Buffer.from(original, 'utf8').toString('latin1');
    expect(decodeOriginalFilename(mojibake)).toBe(original);
    expect(decodeOriginalFilename(original)).toBe(original);

    expect(isAllowedUploadCandidate('chuong-trinh.pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation').allowed).toBe(true);
    expect(isAllowedUploadCandidate('virus.exe', 'application/x-msdownload').allowed).toBe(false);
    expect(isAllowedUploadCandidate('script.pdf', 'text/html').allowed).toBe(false);
  });

  test('prevents path traversal when resolving stored document path', () => {
    expect(resolveStoredDocumentPath('../secret.txt')).toBe(path.join(CONFERENCE_DOCUMENTS_DIR, 'secret.txt'));
    expect(resolveStoredDocumentPath('')).toBeNull();
    expect(resolveStoredDocumentPath('.')).toBeNull();
    expect(resolveStoredDocumentPath('..')).toBeNull();
  });
});

describe('conference documents email integration', () => {
  beforeEach(() => {
    jest.resetModules();
    jest.doMock('nodemailer', () => ({
      createTransport: jest.fn(() => ({ sendMail: jest.fn() }))
    }));
  });

  afterEach(() => {
    jest.dontMock('nodemailer');
  });

  test('attaches conference-specific documents when present on conference', async () => {
    fs.mkdirSync(CONFERENCE_DOCUMENTS_DIR, { recursive: true });
    const storedName = `test-email-doc-${Date.now()}.pdf`;
    const filePath = path.join(CONFERENCE_DOCUMENTS_DIR, storedName);
    fs.writeFileSync(filePath, Buffer.from('%PDF-1.7\nemail attachment'));

    try {
      const {
        getRegistrationEmailAttachments,
        buildRegistrationConfirmationEmail
      } = require('../backend/services/registrationEmail');

      const conference = {
        name: 'Hội nghị Khoa học',
        registrationFields: ['name', 'email', 'phone'],
        documents: [
          {
            originalName: 'Kỷ yếu <2026>.pdf',
            storedName,
            mimeType: 'application/pdf',
            extension: '.pdf',
            size: 24
          }
        ]
      };

      const attachments = await getRegistrationEmailAttachments(conference);
      expect(attachments).toHaveLength(1);
      expect(attachments[0]).toEqual({
        filename: 'Kỷ yếu <2026>.pdf',
        path: filePath,
        contentType: 'application/pdf'
      });

      const email = buildRegistrationConfirmationEmail(
        { name: 'Nguyễn Văn A', email: 'a@example.com', phone: '0900000000' },
        conference,
        { attachments }
      );
      expect(email.html).toContain('Tài liệu hội nghị đính kèm:');
      expect(email.html).toContain('Kỷ yếu &lt;2026&gt;.pdf');
      expect(email.html).not.toContain('Tài liệu hội nghị - Dropbox');
    } finally {
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    }
  });
});

describe('adminController conference documents lifecycle', () => {
  afterEach(() => {
    jest.resetModules();
    jest.dontMock('../backend/models/Participant');
    jest.dontMock('../backend/models/User');
    jest.dontMock('../backend/models/Conference');
    jest.dontMock('../backend/models/Location');
    jest.dontMock('nodemailer');
    jest.dontMock('write-excel-file/universal');
  });

  test('saves uploaded documents on create and cleans up uploaded files on duplicate code', async () => {
    jest.resetModules();
    fs.mkdirSync(CONFERENCE_DOCUMENTS_DIR, { recursive: true });
    const tempUpload = path.join(CONFERENCE_DOCUMENTS_DIR, `dup-cleanup-${Date.now()}.pdf`);
    fs.writeFileSync(tempUpload, Buffer.from('%PDF-1.7\ndup'));

    const savedConferences = [];
    const ConferenceMock = jest.fn().mockImplementation((data) => {
      const instance = {
        ...data,
        save: jest.fn().mockResolvedValue()
      };
      savedConferences.push(instance);
      return instance;
    });
    ConferenceMock.findOne = jest.fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ code: 'DUP1' });

    jest.doMock('../backend/models/Participant', () => ({}));
    jest.doMock('../backend/models/User', () => ({}));
    jest.doMock('../backend/models/Conference', () => ConferenceMock);
    jest.doMock('../backend/models/Location', () => ({}));
    jest.doMock('nodemailer', () => ({ createTransport: jest.fn(() => ({})) }));
    jest.doMock('write-excel-file/universal', () => jest.fn());

    const adminController = require('../backend/controllers/adminController');

    const res1 = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    await adminController.createConference({
      body: {
        code: 'CONF',
        name: 'Hội nghị A',
        startDate: '2026-12-20',
        endDate: '2026-12-20',
        time: '08:00 - 11:00',
        location: '507f1f77bcf86cd799439011',
        targetAudience: ['Sĩ quan']
      },
      files: [{
        path: tempUpload,
        validatedDocument: {
          originalName: 'chuong-trinh.pdf',
          storedName: path.basename(tempUpload),
          mimeType: 'application/pdf',
          extension: '.pdf',
          size: 13
        }
      }],
      flash: jest.fn()
    }, res1);

    expect(res1.status).toHaveBeenCalledWith(201);
    expect(savedConferences[0].documents).toHaveLength(1);
    expect(savedConferences[0].documents[0].originalName).toBe('chuong-trinh.pdf');

    const res2 = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    await adminController.createConference({
      body: {
        code: 'DUP1',
        name: 'Hội nghị trùng',
        startDate: '2026-12-20',
        endDate: '2026-12-20',
        time: '08:00 - 11:00',
        location: '507f1f77bcf86cd799439011'
      },
      files: [{ path: tempUpload }],
      flash: jest.fn()
    }, res2);

    expect(res2.status).toHaveBeenCalledWith(400);
    expect(fs.existsSync(tempUpload)).toBe(false);
  });

  test('removes deleted documents on update and cleans up remaining files on deleteConference', async () => {
    jest.resetModules();
    fs.mkdirSync(CONFERENCE_DOCUMENTS_DIR, { recursive: true });
    const oldStoredName = `old-doc-${Date.now()}.pdf`;
    const keptStoredName = `kept-doc-${Date.now()}.pdf`;
    const oldPath = path.join(CONFERENCE_DOCUMENTS_DIR, oldStoredName);
    const keptPath = path.join(CONFERENCE_DOCUMENTS_DIR, keptStoredName);
    fs.writeFileSync(oldPath, Buffer.from('%PDF-1.7\nold'));
    fs.writeFileSync(keptPath, Buffer.from('%PDF-1.7\nkept'));

    const conferenceDoc = {
      _id: '507f1f77bcf86cd799439011',
      code: 'CONF',
      name: 'Hội nghị B',
      startDate: new Date('2026-12-20'),
      endDate: new Date('2026-12-20'),
      time: '08:00 - 11:00',
      location: '507f1f77bcf86cd799439012',
      maxAttendees: 100,
      documents: [
        { _id: 'doc-1', originalName: 'old.pdf', storedName: oldStoredName, mimeType: 'application/pdf', extension: '.pdf', size: 12 },
        { _id: 'doc-2', originalName: 'kept.pdf', storedName: keptStoredName, mimeType: 'application/pdf', extension: '.pdf', size: 13 }
      ],
      save: jest.fn().mockResolvedValue()
    };

    const ConferenceMock = {
      findById: jest.fn().mockResolvedValue(conferenceDoc),
      findByIdAndDelete: jest.fn().mockResolvedValue(conferenceDoc)
    };
    const ParticipantMock = {
      countDocuments: jest.fn().mockResolvedValue(0)
    };

    jest.doMock('../backend/models/Participant', () => ParticipantMock);
    jest.doMock('../backend/models/User', () => ({}));
    jest.doMock('../backend/models/Conference', () => ConferenceMock);
    jest.doMock('../backend/models/Location', () => ({}));
    jest.doMock('nodemailer', () => ({ createTransport: jest.fn(() => ({})) }));
    jest.doMock('write-excel-file/universal', () => jest.fn());

    const adminController = require('../backend/controllers/adminController');

    const updateRes = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    await adminController.updateConference({
      params: { id: '507f1f77bcf86cd799439011' },
      body: {
        name: 'Hội nghị B',
        removeDocumentIds: ['doc-1']
      },
      files: [],
      flash: jest.fn()
    }, updateRes);

    expect(updateRes.status).toHaveBeenCalledWith(200);
    expect(conferenceDoc.documents.map(d => d._id)).toEqual(['doc-2']);
    expect(fs.existsSync(oldPath)).toBe(false);
    expect(fs.existsSync(keptPath)).toBe(true);

    const deleteRes = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    await adminController.deleteConference({
      params: { id: '507f1f77bcf86cd799439011' },
      flash: jest.fn()
    }, deleteRes);

    expect(deleteRes.status).toHaveBeenCalledWith(200);
    expect(fs.existsSync(keptPath)).toBe(false);
  });
});
