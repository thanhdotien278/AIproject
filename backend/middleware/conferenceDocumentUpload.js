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
const MAX_DOCUMENT_COUNT = 10;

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

async function unlinkIfExists(filePath) {
  if (!filePath) return;
  try {
    await fs.promises.unlink(filePath);
  } catch (err) {
    if (err.code !== 'ENOENT') {
      console.error('Error removing conference document file:', err);
    }
  }
}

async function cleanupUploadedFiles(files) {
  if (!Array.isArray(files) || files.length === 0) return;
  await Promise.all(files.map(file => unlinkIfExists(file?.path)));
}

async function removeStoredDocumentFile(storedName) {
  const resolvedPath = resolveStoredDocumentPath(storedName);
  await unlinkIfExists(resolvedPath);
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    fs.mkdir(CONFERENCE_DOCUMENTS_DIR, { recursive: true }, (err) => {
      cb(err, CONFERENCE_DOCUMENTS_DIR);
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
    files: MAX_DOCUMENT_COUNT
  }
});

function uploadConferenceDocuments(req, res, next) {
  upload.array('documents', MAX_DOCUMENT_COUNT)(req, res, async (err) => {
    if (err) {
      await cleanupUploadedFiles(req.files);
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({
          success: false,
          message: 'Kích thước mỗi file tài liệu đính kèm phải nhỏ hơn 100MB.'
        });
      }
      if (err.code === 'LIMIT_FILE_COUNT') {
        return res.status(400).json({
          success: false,
          message: `Chỉ được tải lên tối đa ${MAX_DOCUMENT_COUNT} tài liệu mỗi lần.`
        });
      }
      if (err.code === 'INVALID_FILE_TYPE') {
        return res.status(400).json({
          success: false,
          message: err.message
        });
      }
      return res.status(400).json({
        success: false,
        message: 'Lỗi tải lên tài liệu đính kèm.'
      });
    }

    if (!Array.isArray(req.files) || req.files.length === 0) {
      return next();
    }

    try {
      for (const file of req.files) {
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
      return next();
    } catch (validationError) {
      await cleanupUploadedFiles(req.files);
      console.error('Error validating uploaded conference document:', validationError);
      return res.status(500).json({
        success: false,
        message: 'Không thể kiểm tra tệp tài liệu đính kèm.'
      });
    }
  });
}

module.exports = {
  CONFERENCE_DOCUMENTS_DIR,
  MAX_DOCUMENT_COUNT,
  resolveStoredDocumentPath,
  cleanupUploadedFiles,
  removeStoredDocumentFile,
  uploadConferenceDocuments
};
