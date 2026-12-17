const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const {
  MAX_DOCUMENT_SIZE_BYTES,
  decodeOriginalFilename,
  isAllowedUploadCandidate,
  validateUploadedDocumentFile
} = require('../services/conferenceDocumentValidator');

const CONFERENCE_DOCUMENTS_DIR = path.resolve(__dirname, '../../uploads/conference-documents');
const CONFERENCE_SPEAKERS_DIR = path.resolve(__dirname, '../../frontend/public/uploads/conference-speakers');
const CONFERENCE_SPEAKER_AVATAR_URL_PREFIX = '/uploads/conference-speakers/';
const CONFERENCE_BACKGROUNDS_DIR = path.resolve(__dirname, '../../frontend/public/uploads/conference-backgrounds');
const CONFERENCE_BACKGROUND_URL_PREFIX = '/uploads/conference-backgrounds/';
const MAX_DOCUMENT_COUNT = 10;
const MAX_SPEAKER_AVATAR_COUNT = 30;
const MAX_SPEAKER_AVATAR_SIZE_BYTES = 5 * 1024 * 1024; // 5MB
const MAX_BACKGROUND_IMAGE_COUNT = 1;
const MAX_BACKGROUND_IMAGE_SIZE_BYTES = 10 * 1024 * 1024; // 10MB

const ALLOWED_SPEAKER_IMAGE_SPECS = {
  '.jpg': { type: 'jpeg', mimes: ['image/jpeg', 'image/pjpeg'] },
  '.jpeg': { type: 'jpeg', mimes: ['image/jpeg', 'image/pjpeg'] },
  '.png': { type: 'png', mimes: ['image/png'] },
  '.webp': { type: 'webp', mimes: ['image/webp'] },
  '.gif': { type: 'gif', mimes: ['image/gif'] }
};

function resolveStoredDocumentPath(storedName) {
  const safeName = path.basename(String(storedName || ''));
  if (!safeName || safeName === '.' || safeName === '..') {
    return null;
  }
  const resolvedPath = path.resolve(CONFERENCE_DOCUMENTS_DIR, safeName);
  if (!resolvedPath.startsWith(CONFERENCE_DOCUMENTS_DIR + path.sep)) {
    return null;
  }
  return resolvedPath;
}

function resolveStoredSpeakerAvatarPath(avatarUrlOrName) {
  let raw = String(avatarUrlOrName || '').trim();
  if (!raw) return null;

  if (raw.startsWith(CONFERENCE_SPEAKER_AVATAR_URL_PREFIX)) {
    raw = raw.slice(CONFERENCE_SPEAKER_AVATAR_URL_PREFIX.length);
  } else if (raw.startsWith('/')) {
    return null;
  }

  if (raw.includes('/') || raw.includes('\\') || raw.includes('..')) {
    return null;
  }

  const safeName = path.basename(raw);
  if (!safeName || safeName === '.' || safeName === '..') {
    return null;
  }
  const resolvedPath = path.resolve(CONFERENCE_SPEAKERS_DIR, safeName);
  if (!resolvedPath.startsWith(CONFERENCE_SPEAKERS_DIR + path.sep)) {
    return null;
  }
  return resolvedPath;
}

function resolveStoredBackgroundImagePath(imageUrlOrName) {
  let raw = String(imageUrlOrName || '').trim();
  if (!raw) return null;

  if (raw.startsWith(CONFERENCE_BACKGROUND_URL_PREFIX)) {
    raw = raw.slice(CONFERENCE_BACKGROUND_URL_PREFIX.length);
  } else if (raw.startsWith('/')) {
    return null;
  }

  if (raw.includes('/') || raw.includes('\\') || raw.includes('..')) {
    return null;
  }

  const safeName = path.basename(raw);
  if (!safeName || safeName === '.' || safeName === '..') {
    return null;
  }
  const resolvedPath = path.resolve(CONFERENCE_BACKGROUNDS_DIR, safeName);
  if (!resolvedPath.startsWith(CONFERENCE_BACKGROUNDS_DIR + path.sep)) {
    return null;
  }
  return resolvedPath;
}

async function unlinkIfExists(filePath) {
  if (!filePath) return;
  try {
    await fs.promises.unlink(filePath);
  } catch (err) {
    if (err.code !== 'ENOENT') {
      console.error('Error removing conference uploaded file:', err);
    }
  }
}

function getAllUploadedFiles(files) {
  if (!files) return [];
  if (Array.isArray(files)) return files;
  const result = [];
  if (Array.isArray(files.documents)) result.push(...files.documents);
  if (Array.isArray(files.speakerAvatars)) result.push(...files.speakerAvatars);
  if (Array.isArray(files.backgroundImage)) result.push(...files.backgroundImage);
  return result;
}

async function cleanupUploadedFiles(files) {
  const allFiles = getAllUploadedFiles(files);
  if (allFiles.length === 0) return;
  await Promise.all(allFiles.map(file => unlinkIfExists(file?.path)));
}

async function removeStoredDocumentFile(storedName) {
  const resolvedPath = resolveStoredDocumentPath(storedName);
  await unlinkIfExists(resolvedPath);
}

async function removeStoredSpeakerAvatarFile(avatarUrlOrName) {
  const resolvedPath = resolveStoredSpeakerAvatarPath(avatarUrlOrName);
  await unlinkIfExists(resolvedPath);
}

async function removeStoredBackgroundImageFile(imageUrlOrName) {
  const resolvedPath = resolveStoredBackgroundImagePath(imageUrlOrName);
  await unlinkIfExists(resolvedPath);
}

function isAllowedSpeakerImageCandidate(originalname, mimetype) {
  const decodedName = decodeOriginalFilename(originalname);
  const ext = path.extname(decodedName).toLowerCase();
  const spec = ALLOWED_SPEAKER_IMAGE_SPECS[ext];
  if (!spec) {
    return {
      allowed: false,
      message: 'Ảnh diễn giả chỉ hỗ trợ định dạng JPG, JPEG, PNG, WEBP hoặc GIF.'
    };
  }
  const normalizedMime = String(mimetype || '').toLowerCase().split(';')[0].trim();
  if (normalizedMime && !spec.mimes.includes(normalizedMime)) {
    return {
      allowed: false,
      message: 'Định dạng MIME của ảnh diễn giả không hợp lệ.'
    };
  }
  return { allowed: true, ext, expectedType: spec.type };
}

async function detectImageTypeFromFile(filePath) {
  const fd = await fs.promises.open(filePath, 'r');
  try {
    const header = Buffer.alloc(12);
    const { bytesRead } = await fd.read(header, 0, 12, 0);
    if (bytesRead >= 3 && header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff) {
      return 'jpeg';
    }
    if (
      bytesRead >= 8 &&
      header[0] === 0x89 &&
      header[1] === 0x50 &&
      header[2] === 0x4e &&
      header[3] === 0x47 &&
      header[4] === 0x0d &&
      header[5] === 0x0a &&
      header[6] === 0x1a &&
      header[7] === 0x0a
    ) {
      return 'png';
    }
    if (
      bytesRead >= 12 &&
      header.toString('ascii', 0, 4) === 'RIFF' &&
      header.toString('ascii', 8, 12) === 'WEBP'
    ) {
      return 'webp';
    }
    if (bytesRead >= 6) {
      const gifSig = header.toString('ascii', 0, 6);
      if (gifSig === 'GIF87a' || gifSig === 'GIF89a') {
        return 'gif';
      }
    }
    return null;
  } finally {
    await fd.close();
  }
}

async function validateUploadedSpeakerAvatarFile(file) {
  if (!file || !file.path) {
    return { valid: false, message: 'Không tìm thấy tệp ảnh diễn giả.' };
  }
  const decodedName = decodeOriginalFilename(file.originalname);
  const ext = path.extname(decodedName).toLowerCase();
  const spec = ALLOWED_SPEAKER_IMAGE_SPECS[ext];
  if (!spec) {
    return { valid: false, message: 'Ảnh diễn giả chỉ hỗ trợ định dạng JPG, JPEG, PNG, WEBP hoặc GIF.' };
  }

  let size = Number(file.size);
  if (!Number.isFinite(size) || size <= 0) {
    try {
      const stat = await fs.promises.stat(file.path);
      size = stat.size;
    } catch {
      size = 0;
    }
  }
  if (size <= 0) {
    return { valid: false, message: 'Tệp ảnh diễn giả bị rỗng.' };
  }
  if (size > MAX_SPEAKER_AVATAR_SIZE_BYTES) {
    return { valid: false, message: 'Kích thước mỗi ảnh diễn giả tối đa 5MB.' };
  }

  const detectedType = await detectImageTypeFromFile(file.path);
  if (!detectedType) {
    return { valid: false, message: 'Nội dung tệp không phải là ảnh hợp lệ.' };
  }
  if (detectedType !== spec.type) {
    return { valid: false, message: 'Phần mở rộng ảnh không khớp với nội dung thực tế của tệp.' };
  }

  const storedName = path.basename(String(file.filename || path.basename(file.path)));
  return {
    valid: true,
    avatarUrl: `${CONFERENCE_SPEAKER_AVATAR_URL_PREFIX}${storedName}`
  };
}

function isAllowedBackgroundImageCandidate(originalname, mimetype) {
  const decodedName = decodeOriginalFilename(originalname);
  const ext = path.extname(decodedName).toLowerCase();
  const spec = ALLOWED_SPEAKER_IMAGE_SPECS[ext];
  if (!spec) {
    return {
      allowed: false,
      message: 'Hình nền hội nghị chỉ hỗ trợ định dạng JPG, JPEG, PNG, WEBP hoặc GIF.'
    };
  }
  const normalizedMime = String(mimetype || '').toLowerCase().split(';')[0].trim();
  if (normalizedMime && !spec.mimes.includes(normalizedMime)) {
    return {
      allowed: false,
      message: 'Định dạng MIME của hình nền hội nghị không hợp lệ.'
    };
  }
  return { allowed: true, ext, expectedType: spec.type };
}

async function validateUploadedBackgroundImageFile(file) {
  if (!file || !file.path) {
    return { valid: false, message: 'Không tìm thấy tệp hình nền hội nghị.' };
  }
  const decodedName = decodeOriginalFilename(file.originalname);
  const ext = path.extname(decodedName).toLowerCase();
  const spec = ALLOWED_SPEAKER_IMAGE_SPECS[ext];
  if (!spec) {
    return { valid: false, message: 'Hình nền hội nghị chỉ hỗ trợ định dạng JPG, JPEG, PNG, WEBP hoặc GIF.' };
  }

  let size = Number(file.size);
  if (!Number.isFinite(size) || size <= 0) {
    try {
      const stat = await fs.promises.stat(file.path);
      size = stat.size;
    } catch {
      size = 0;
    }
  }
  if (size <= 0) {
    return { valid: false, message: 'Tệp hình nền hội nghị bị rỗng.' };
  }
  if (size > MAX_BACKGROUND_IMAGE_SIZE_BYTES) {
    return { valid: false, message: 'Kích thước hình nền hội nghị tối đa 10MB.' };
  }

  const detectedType = await detectImageTypeFromFile(file.path);
  if (!detectedType) {
    return { valid: false, message: 'Nội dung tệp không phải là ảnh hợp lệ.' };
  }
  if (detectedType !== spec.type) {
    return { valid: false, message: 'Phần mở rộng ảnh không khớp với nội dung thực tế của tệp.' };
  }

  const storedName = path.basename(String(file.filename || path.basename(file.path)));
  return {
    valid: true,
    backgroundImageUrl: `${CONFERENCE_BACKGROUND_URL_PREFIX}${storedName}`
  };
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    let targetDir = CONFERENCE_DOCUMENTS_DIR;
    if (file.fieldname === 'speakerAvatars') {
      targetDir = CONFERENCE_SPEAKERS_DIR;
    } else if (file.fieldname === 'backgroundImage') {
      targetDir = CONFERENCE_BACKGROUNDS_DIR;
    }
    fs.mkdir(targetDir, { recursive: true }, (err) => {
      cb(err, targetDir);
    });
  },
  filename: (req, file, cb) => {
    const decodedName = decodeOriginalFilename(file.originalname);
    const ext = path.extname(decodedName).toLowerCase();
    cb(null, `${crypto.randomUUID()}${ext}`);
  }
});

const fileFilter = (req, file, cb) => {
  const decodedName = decodeOriginalFilename(file.originalname);
  if (file.fieldname === 'speakerAvatars') {
    const check = isAllowedSpeakerImageCandidate(decodedName, file.mimetype);
    if (!check.allowed) {
      const err = new Error(check.message);
      err.code = 'INVALID_SPEAKER_IMAGE';
      return cb(err);
    }
    return cb(null, true);
  }
  if (file.fieldname === 'backgroundImage') {
    const check = isAllowedBackgroundImageCandidate(decodedName, file.mimetype);
    if (!check.allowed) {
      const err = new Error(check.message);
      err.code = 'INVALID_BACKGROUND_IMAGE';
      return cb(err);
    }
    return cb(null, true);
  }
  const check = isAllowedUploadCandidate(decodedName, file.mimetype);
  if (!check.allowed) {
    const err = new Error(check.message);
    err.code = 'INVALID_FILE_TYPE';
    return cb(err);
  }
  return cb(null, true);
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_DOCUMENT_SIZE_BYTES - 1,
    files: MAX_DOCUMENT_COUNT + MAX_SPEAKER_AVATAR_COUNT + MAX_BACKGROUND_IMAGE_COUNT
  }
});

function uploadConferenceDocuments(req, res, next) {
  upload.fields([
    { name: 'documents', maxCount: MAX_DOCUMENT_COUNT },
    { name: 'speakerAvatars', maxCount: MAX_SPEAKER_AVATAR_COUNT },
    { name: 'backgroundImage', maxCount: MAX_BACKGROUND_IMAGE_COUNT }
  ])(req, res, async (err) => {
    if (err) {
      await cleanupUploadedFiles(req.files);
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({
          success: false,
          message: 'Kích thước tệp tải lên vượt quá giới hạn cho phép.'
        });
      }
      if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') {
        return res.status(400).json({
          success: false,
          message: 'Số lượng tệp tải lên vượt quá giới hạn cho phép.'
        });
      }
      if (
        err.code === 'INVALID_FILE_TYPE' ||
        err.code === 'INVALID_SPEAKER_IMAGE' ||
        err.code === 'INVALID_BACKGROUND_IMAGE'
      ) {
        return res.status(400).json({
          success: false,
          message: err.message
        });
      }
      return res.status(400).json({
        success: false,
        message: 'Lỗi tải lên tệp đính kèm.'
      });
    }

    const docFiles = Array.isArray(req.files?.documents) ? req.files.documents : [];
    const avatarFiles = Array.isArray(req.files?.speakerAvatars) ? req.files.speakerAvatars : [];
    const backgroundFiles = Array.isArray(req.files?.backgroundImage) ? req.files.backgroundImage : [];

    if (docFiles.length === 0 && avatarFiles.length === 0 && backgroundFiles.length === 0) {
      return next();
    }

    try {
      for (const file of docFiles) {
        const result = await validateUploadedDocumentFile(file);
        if (!result.valid) {
          await cleanupUploadedFiles(req.files);
          const displayName = decodeOriginalFilename(file.originalname) || file.filename || 'tài liệu';
          return res.status(400).json({
            success: false,
            message: `${displayName}: ${result.message}`
          });
        }
        file.validatedDocument = result.document;
      }

      for (const file of avatarFiles) {
        const result = await validateUploadedSpeakerAvatarFile(file);
        if (!result.valid) {
          await cleanupUploadedFiles(req.files);
          const displayName = decodeOriginalFilename(file.originalname) || file.filename || 'ảnh diễn giả';
          return res.status(400).json({
            success: false,
            message: `${displayName}: ${result.message}`
          });
        }
        file.validatedAvatarUrl = result.avatarUrl;
      }

      for (const file of backgroundFiles) {
        const result = await validateUploadedBackgroundImageFile(file);
        if (!result.valid) {
          await cleanupUploadedFiles(req.files);
          const displayName = decodeOriginalFilename(file.originalname) || file.filename || 'hình nền hội nghị';
          return res.status(400).json({
            success: false,
            message: `${displayName}: ${result.message}`
          });
        }
        file.validatedBackgroundImageUrl = result.backgroundImageUrl;
      }

      return next();
    } catch (validationError) {
      await cleanupUploadedFiles(req.files);
      console.error('Error validating uploaded conference files:', validationError);
      return res.status(500).json({
        success: false,
        message: 'Không thể kiểm tra tệp tải lên.'
      });
    }
  });
}

module.exports = {
  CONFERENCE_DOCUMENTS_DIR,
  CONFERENCE_SPEAKERS_DIR,
  CONFERENCE_SPEAKER_AVATAR_URL_PREFIX,
  CONFERENCE_BACKGROUNDS_DIR,
  CONFERENCE_BACKGROUND_URL_PREFIX,
  MAX_DOCUMENT_COUNT,
  MAX_SPEAKER_AVATAR_COUNT,
  MAX_SPEAKER_AVATAR_SIZE_BYTES,
  MAX_BACKGROUND_IMAGE_COUNT,
  MAX_BACKGROUND_IMAGE_SIZE_BYTES,
  resolveStoredDocumentPath,
  resolveStoredSpeakerAvatarPath,
  resolveStoredBackgroundImagePath,
  getAllUploadedFiles,
  cleanupUploadedFiles,
  removeStoredDocumentFile,
  removeStoredSpeakerAvatarFile,
  removeStoredBackgroundImageFile,
  isAllowedSpeakerImageCandidate,
  isAllowedBackgroundImageCandidate,
  detectImageTypeFromFile,
  validateUploadedSpeakerAvatarFile,
  validateUploadedBackgroundImageFile,
  uploadConferenceDocuments
};
