const fs = require('fs');
const path = require('path');

const MAX_DOCUMENT_SIZE_BYTES = 100 * 1024 * 1024; // 100MB (strictly < 100MB)
const MAX_CENTRAL_DIRECTORY_BYTES = 16 * 1024 * 1024;
const MAX_OLE2_DIR_SECTORS = 128;

const ALLOWED_DOCUMENT_TYPES = {
  pdf: {
    extension: '.pdf',
    canonicalMime: 'application/pdf',
    acceptedMimes: ['application/pdf', 'application/x-pdf', 'application/octet-stream']
  },
  doc: {
    extension: '.doc',
    canonicalMime: 'application/msword',
    acceptedMimes: ['application/msword', 'application/vnd.ms-word', 'application/octet-stream']
  },
  docx: {
    extension: '.docx',
    canonicalMime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    acceptedMimes: [
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/zip',
      'application/octet-stream'
    ]
  },
  ppt: {
    extension: '.ppt',
    canonicalMime: 'application/vnd.ms-powerpoint',
    acceptedMimes: [
      'application/vnd.ms-powerpoint',
      'application/mspowerpoint',
      'application/powerpoint',
      'application/octet-stream'
    ]
  },
  pptx: {
    extension: '.pptx',
    canonicalMime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    acceptedMimes: [
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'application/zip',
      'application/octet-stream'
    ]
  }
};

const PDF_MAGIC = Buffer.from('%PDF-');
const ZIP_LOCAL_FILE_MAGIC = Buffer.from([0x50, 0x4b, 0x03, 0x04]);
const OLE2_MAGIC = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);

/**
 * Khôi phục tên file tiếng Việt bị lỗi mojibake khi Multer/Busboy đọc header dạng latin1.
 */
function decodeOriginalFilename(rawName) {
  const base = path.basename(String(rawName || '')).replace(/[\x00-\x1f\x7f]/g, '').trim();
  if (!base) return '';

  let hasHighByte = false;
  for (let i = 0; i < base.length; i += 1) {
    const code = base.charCodeAt(i);
    if (code > 0xff) {
      return base;
    }
    if (code >= 0x80) {
      hasHighByte = true;
    }
  }

  if (!hasHighByte) {
    return base;
  }

  const decoded = Buffer.from(base, 'latin1').toString('utf8');
  if (!decoded.includes('\uFFFD') && Buffer.from(decoded, 'utf8').toString('latin1') === base) {
    return decoded;
  }
  return base;
}

function getNormalizedExtension(filename) {
  const ext = path.extname(String(filename || '')).toLowerCase().replace(/^\./, '');
  return ext;
}

/**
 * Lọc sơ bộ ở Multer fileFilter trước khi kiểm tra sâu nội dung file trên đĩa.
 */
function isAllowedUploadCandidate(originalname, mimetype) {
  const decodedName = decodeOriginalFilename(originalname);
  const ext = getNormalizedExtension(decodedName);
  const typeSpec = ALLOWED_DOCUMENT_TYPES[ext];
  if (!typeSpec) {
    return {
      allowed: false,
      message: 'Chỉ hỗ trợ tải lên các file PDF, PPT, PPTX, DOC, DOCX.'
    };
  }

  if (mimetype) {
    const cleanMime = String(mimetype).split(';')[0].trim().toLowerCase();
    if (cleanMime && !typeSpec.acceptedMimes.includes(cleanMime)) {
      return {
        allowed: false,
        message: 'Kiểu MIME của file không phù hợp với định dạng tài liệu cho phép.'
      };
    }
  }

  return { allowed: true, ext };
}

async function readRange(handle, offset, length) {
  if (length <= 0) return Buffer.alloc(0);
  const buf = Buffer.allocUnsafe(length);
  const { bytesRead } = await handle.read(buf, 0, length, offset);
  return bytesRead === length ? buf : buf.subarray(0, bytesRead);
}

/**
 * Kiểm tra cấu trúc ZIP Central Directory để phân biệt chính xác DOCX / PPTX với ZIP/XLSX/JAR khác.
 */
async function detectOoxmlType(handle, fileSize) {
  const tailLength = Math.min(fileSize, 65557);
  const tailStart = fileSize - tailLength;
  const tailBuf = await readRange(handle, tailStart, tailLength);

  let eocdPos = -1;
  for (let i = tailBuf.length - 22; i >= 0; i -= 1) {
    if (tailBuf.readUInt32LE(i) === 0x06054b50) {
      const commentLen = tailBuf.readUInt16LE(i + 20);
      if (i + 22 + commentLen === tailBuf.length) {
        eocdPos = i;
        break;
      }
    }
  }

  if (eocdPos < 0) return null;

  let cdSize = tailBuf.readUInt32LE(eocdPos + 12);
  let cdOffset = tailBuf.readUInt32LE(eocdPos + 16);

  if (cdSize === 0xffffffff || cdOffset === 0xffffffff) {
    const locatorPos = eocdPos - 20;
    if (locatorPos < 0 || tailBuf.readUInt32LE(locatorPos) !== 0x07064b50) {
      return null;
    }
    const zip64EocdOffsetBig = tailBuf.readBigUInt64LE(locatorPos + 8);
    if (zip64EocdOffsetBig > BigInt(Number.MAX_SAFE_INTEGER)) return null;
    const zip64EocdOffset = Number(zip64EocdOffsetBig);
    if (zip64EocdOffset + 56 > fileSize) return null;

    const zip64Eocd = await readRange(handle, zip64EocdOffset, 56);
    if (zip64Eocd.length < 56 || zip64Eocd.readUInt32LE(0) !== 0x06064b50) return null;

    const cdSizeBig = zip64Eocd.readBigUInt64LE(40);
    const cdOffsetBig = zip64Eocd.readBigUInt64LE(48);
    if (cdSizeBig > BigInt(MAX_CENTRAL_DIRECTORY_BYTES) || cdOffsetBig > BigInt(fileSize)) {
      return null;
    }
    cdSize = Number(cdSizeBig);
    cdOffset = Number(cdOffsetBig);
  }

  if (cdOffset >= fileSize || cdSize === 0 || cdSize > MAX_CENTRAL_DIRECTORY_BYTES || cdOffset + cdSize > fileSize) {
    return null;
  }

  const cdBuf = await readRange(handle, cdOffset, cdSize);
  let offset = 0;
  let hasContentTypes = false;
  let hasWordDoc = false;
  let hasPptPres = false;
  let hasWorkbook = false;

  while (offset + 46 <= cdBuf.length) {
    if (cdBuf.readUInt32LE(offset) !== 0x02014b50) break;

    const fileNameLen = cdBuf.readUInt16LE(offset + 28);
    const extraLen = cdBuf.readUInt16LE(offset + 30);
    const commentLen = cdBuf.readUInt16LE(offset + 32);
    const nameStart = offset + 46;
    const nextOffset = nameStart + fileNameLen + extraLen + commentLen;
    if (nextOffset > cdBuf.length) break;

    const entryName = cdBuf.subarray(nameStart, nameStart + fileNameLen).toString('utf8').toLowerCase();
    if (entryName === '[content_types].xml') hasContentTypes = true;
    else if (entryName === 'word/document.xml') hasWordDoc = true;
    else if (entryName === 'ppt/presentation.xml') hasPptPres = true;
    else if (entryName === 'xl/workbook.xml') hasWorkbook = true;

    offset = nextOffset;
  }

  if (!hasContentTypes || hasWorkbook) return null;
  if (hasWordDoc && !hasPptPres) return 'docx';
  if (hasPptPres && !hasWordDoc) return 'pptx';
  return null;
}

/**
 * Đọc Directory Stream của file OLE2 Compound File để phân biệt chính xác DOC / PPT.
 */
async function detectOle2Type(handle, fileSize, headerBuf) {
  if (headerBuf.length < 512) return null;

  const sectorShift = headerBuf.readUInt16LE(30);
  if (sectorShift !== 9 && sectorShift !== 12) return null;
  const sectorSize = 1 << sectorShift;
  const entriesPerSector = sectorSize / 128;
  const fatEntriesPerSector = sectorSize / 4;

  const firstDirSector = headerBuf.readUInt32LE(48);
  const difat = [];
  for (let i = 0; i < 109; i += 1) {
    const secId = headerBuf.readUInt32LE(76 + i * 4);
    if (secId < 0xfffffffc) {
      difat.push(secId);
    }
  }

  const fatCache = new Map();
  const getNextSector = async (secId) => {
    const fatIndex = Math.floor(secId / fatEntriesPerSector);
    const fatSectorId = difat[fatIndex];
    if (fatSectorId === undefined) return 0xfffffffe;

    let fatBuf = fatCache.get(fatSectorId);
    if (!fatBuf) {
      const fatOffset = (fatSectorId + 1) * sectorSize;
      if (fatOffset + sectorSize > fileSize) return 0xfffffffe;
      fatBuf = await readRange(handle, fatOffset, sectorSize);
      fatCache.set(fatSectorId, fatBuf);
    }

    const entryOffset = (secId % fatEntriesPerSector) * 4;
    if (entryOffset + 4 > fatBuf.length) return 0xfffffffe;
    return fatBuf.readUInt32LE(entryOffset);
  };

  let currentSector = firstDirSector;
  const visited = new Set();
  let hasWordDocument = false;
  let hasPowerPointDocument = false;
  let hasWorkbook = false;

  while (currentSector < 0xfffffffc && visited.size < MAX_OLE2_DIR_SECTORS) {
    if (visited.has(currentSector)) break;
    visited.add(currentSector);

    const dirOffset = (currentSector + 1) * sectorSize;
    if (dirOffset + 128 > fileSize) break;

    const dirBuf = await readRange(handle, dirOffset, Math.min(sectorSize, fileSize - dirOffset));
    const entryCount = Math.floor(dirBuf.length / 128);

    for (let i = 0; i < entryCount; i += 1) {
      const entry = dirBuf.subarray(i * 128, (i + 1) * 128);
      const nameByteLen = entry.readUInt16LE(64);
      const objType = entry.readUInt8(66);

      if (objType === 2 && nameByteLen >= 2 && nameByteLen <= 64) {
        const streamName = entry.subarray(0, nameByteLen - 2).toString('utf16le');
        if (streamName === 'WordDocument') hasWordDocument = true;
        else if (streamName === 'PowerPoint Document') hasPowerPointDocument = true;
        else if (streamName === 'Workbook' || streamName === 'Book') hasWorkbook = true;
      }
    }

    currentSector = await getNextSector(currentSector);
  }

  if (hasWorkbook) return null;
  if (hasWordDocument && !hasPowerPointDocument) return 'doc';
  if (hasPowerPointDocument && !hasWordDocument) return 'ppt';
  return null;
}

/**
 * Nhận diện loại tài liệu thực tế dựa trên magic bytes và cấu trúc container.
 */
async function detectDocumentTypeFromFile(filePath) {
  let handle;
  try {
    handle = await fs.promises.open(filePath, 'r');
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size <= 0) {
      return null;
    }

    const headerBuf = await readRange(handle, 0, Math.min(512, stat.size));
    if (headerBuf.length >= PDF_MAGIC.length && headerBuf.subarray(0, PDF_MAGIC.length).equals(PDF_MAGIC)) {
      return 'pdf';
    }

    if (headerBuf.length >= ZIP_LOCAL_FILE_MAGIC.length && headerBuf.subarray(0, ZIP_LOCAL_FILE_MAGIC.length).equals(ZIP_LOCAL_FILE_MAGIC)) {
      return await detectOoxmlType(handle, stat.size);
    }

    if (headerBuf.length >= OLE2_MAGIC.length && headerBuf.subarray(0, OLE2_MAGIC.length).equals(OLE2_MAGIC)) {
      return await detectOle2Type(handle, stat.size, headerBuf);
    }

    return null;
  } finally {
    if (handle) {
      await handle.close();
    }
  }
}

/**
 * Kiểm tra toàn diện file đã upload: dung lượng < 100MB, phần mở rộng và nội dung thực tế.
 */
async function validateUploadedDocumentFile(file) {
  if (!file || !file.path) {
    return { valid: false, message: 'Không tìm thấy file tài liệu để kiểm tra.' };
  }

  const originalName = decodeOriginalFilename(file.originalname) || file.filename || 'document';
  const ext = getNormalizedExtension(originalName);
  const size = Number(file.size);

  if (!Number.isFinite(size) || size <= 0) {
    return { valid: false, message: 'File tài liệu rỗng hoặc không hợp lệ.' };
  }

  if (size >= MAX_DOCUMENT_SIZE_BYTES) {
    return { valid: false, message: 'Kích thước file đính kèm phải nhỏ hơn 100MB.' };
  }

  if (!ALLOWED_DOCUMENT_TYPES[ext]) {
    return { valid: false, message: 'Chỉ hỗ trợ file PDF, PPT, PPTX, DOC, DOCX.' };
  }

  const detectedType = await detectDocumentTypeFromFile(file.path);
  if (!detectedType) {
    return {
      valid: false,
      message: 'Loại file thực tế không hợp lệ. Chỉ chấp nhận file PDF, PPT, PPTX, DOC, DOCX hợp lệ.'
    };
  }

  if (detectedType !== ext) {
    return {
      valid: false,
      message: 'Phần mở rộng của file không khớp với định dạng nội dung thực tế.'
    };
  }

  return {
    valid: true,
    document: {
      originalName,
      storedName: file.filename,
      mimeType: ALLOWED_DOCUMENT_TYPES[detectedType].canonicalMime,
      extension: `.${detectedType}`,
      size
    }
  };
}

module.exports = {
  MAX_DOCUMENT_SIZE_BYTES,
  ALLOWED_DOCUMENT_TYPES,
  decodeOriginalFilename,
  isAllowedUploadCandidate,
  detectDocumentTypeFromFile,
  validateUploadedDocumentFile
};
