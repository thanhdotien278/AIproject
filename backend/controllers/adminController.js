const Participant = require('../models/Participant');
const User = require('../models/User');
const Conference = require('../models/Conference');
const writeXlsxFile = require('write-excel-file/universal');
const path = require('path');
const fs = require('fs');
const Location = require('../models/Location');
const mongoose = require('mongoose');
const { deriveScheduleQrWindow, parseVietnamDateTimeInput } = require('../services/qrConfigTime');
const { normalizeRank } = require('../../frontend/public/js/rank-normalization');
const { formatAcademicSelection } = require('../../frontend/public/js/academic-selection');
const { buildParticipantExcelPayload } = require('../services/participantExcelExport');
const { detectWifiAllowedIp } = require('../middleware/ipFilter');
const { generateCsrfToken } = require('../middleware/adminCsrf');
const {
  isRegistrationEmailConfigured,
  sendRegistrationConfirmationEmail
} = require('../services/registrationEmail');
const {
  CONFERENCE_SPEAKER_AVATAR_URL_PREFIX,
  CONFERENCE_BACKGROUND_URL_PREFIX,
  cleanupUploadedFiles,
  removeStoredDocumentFile,
  removeStoredSpeakerAvatarFile,
  removeStoredBackgroundImageFile,
  resolveStoredDocumentPath
} = require('../middleware/conferenceDocumentUpload');

function extractDocumentFiles(files) {
  if (!files) return [];
  if (Array.isArray(files)) return files;
  return Array.isArray(files.documents) ? files.documents : [];
}

function extractSpeakerAvatarFiles(files) {
  if (!files || Array.isArray(files)) return [];
  return Array.isArray(files.speakerAvatars) ? files.speakerAvatars : [];
}

function extractBackgroundImageFile(files) {
  if (!files || Array.isArray(files)) return null;
  return Array.isArray(files.backgroundImage) && files.backgroundImage[0]
    ? files.backgroundImage[0]
    : null;
}

function resolveUploadedBackgroundImageUrl(file) {
  if (!file) return '';
  return file.validatedBackgroundImageUrl
    || (file.filename ? `${CONFERENCE_BACKGROUND_URL_PREFIX}${file.filename}` : '');
}

function extractUploadedDocuments(files) {
  return extractDocumentFiles(files).map(file => file?.validatedDocument).filter(Boolean);
}

function isValidIsoDateString(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || '').trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function parseConferenceSpeakers(rawSpeakersPayload, existingSpeakers = [], uploadedAvatarFiles = []) {
  if (rawSpeakersPayload === undefined) {
    return {
      provided: false,
      speakers: Array.isArray(existingSpeakers) ? existingSpeakers : [],
      avatarsToRemove: []
    };
  }

  let items = rawSpeakersPayload;
  if (typeof rawSpeakersPayload === 'string') {
    const trimmed = rawSpeakersPayload.trim();
    if (!trimmed) {
      items = [];
    } else {
      try {
        items = JSON.parse(trimmed);
      } catch {
        return { error: 'Dữ liệu danh sách diễn giả không hợp lệ.' };
      }
    }
  }

  if (!Array.isArray(items)) {
    return { error: 'Dữ liệu danh sách diễn giả không hợp lệ.' };
  }

  const existingById = new Map();
  (Array.isArray(existingSpeakers) ? existingSpeakers : []).forEach((speaker) => {
    if (speaker && speaker._id) {
      existingById.set(String(speaker._id), speaker);
    }
  });

  const usedAvatarIndices = new Set();
  const nextSpeakers = [];

  for (let i = 0; i < items.length; i += 1) {
    const item = items[i] || {};
    const fullName = String(item.fullName || '').trim();
    const workUnit = String(item.workUnit || '').trim();
    const speechTitle = String(item.speechTitle || '').trim();
    const speechTime = String(item.speechTime || '').trim();
    const speechDate = String(item.speechDate || '').trim();

    if (!fullName || !workUnit) {
      return {
        error: `Diễn giả #${i + 1}: Vui lòng nhập đầy đủ họ tên và đơn vị công tác.`
      };
    }

    if (speechDate && !isValidIsoDateString(speechDate)) {
      return {
        error: `Diễn giả #${i + 1}: Ngày phát biểu không hợp lệ (YYYY-MM-DD).`
      };
    }

    const rawId = item.id || item._id;
    const matchedExisting = rawId ? existingById.get(String(rawId)) : null;

    let avatarUrl = matchedExisting ? String(matchedExisting.avatarUrl || '') : '';
    if (item.removeAvatar === true) {
      avatarUrl = '';
    }

    if (item.avatarFileIndex !== undefined && item.avatarFileIndex !== null && item.avatarFileIndex !== '') {
      const idx = Number(item.avatarFileIndex);
      if (
        !Number.isInteger(idx) ||
        idx < 0 ||
        idx >= uploadedAvatarFiles.length ||
        usedAvatarIndices.has(idx)
      ) {
        return {
          error: `Diễn giả #${i + 1}: Tệp ảnh đại diện không hợp lệ.`
        };
      }
      usedAvatarIndices.add(idx);
      const uploadedFile = uploadedAvatarFiles[idx];
      avatarUrl = uploadedFile.validatedAvatarUrl
        || (uploadedFile.filename ? `${CONFERENCE_SPEAKER_AVATAR_URL_PREFIX}${uploadedFile.filename}` : '');
    }

    const speakerEntry = {
      fullName,
      workUnit,
      speechTitle,
      speechTime,
      speechDate,
      avatarUrl
    };
    if (matchedExisting && matchedExisting._id) {
      speakerEntry._id = matchedExisting._id;
    }
    nextSpeakers.push(speakerEntry);
  }

  const retainedAvatarUrls = new Set(
    nextSpeakers.map(s => s.avatarUrl).filter(Boolean)
  );
  const avatarsToRemove = [];
  (Array.isArray(existingSpeakers) ? existingSpeakers : []).forEach((speaker) => {
    const oldUrl = String(speaker?.avatarUrl || '').trim();
    if (oldUrl && !retainedAvatarUrls.has(oldUrl)) {
      avatarsToRemove.push(oldUrl);
    }
  });

  return {
    provided: true,
    speakers: nextSpeakers,
    avatarsToRemove
  };
}

function normalizeStringArray(value) {
  if (value === undefined || value === null) return [];
  const items = Array.isArray(value) ? value : [value];
  return items.map(item => String(item || '').trim()).filter(Boolean);
}

function parseExpectedParticipants(value) {
  if (value === undefined || value === null || String(value).trim() === '') {
    return { value: 0 };
  }

  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return { error: 'Tổng số người tham gia dự kiến phải là số không âm.' };
  }

  return { value: parsed };
}

function parseBooleanFlag(value) {
  if (value === undefined) return undefined;
  if (typeof value === 'boolean') return value;
  const normalized = String(value).trim().toLowerCase();
  if (['true', '1', 'on', 'yes'].includes(normalized)) return true;
  if (['false', '0', 'off', 'no', ''].includes(normalized)) return false;
  return undefined;
}

function parseAllowedIps(value) {
  if (value === undefined) return undefined;
  if (Array.isArray(value)) {
    return value.map(item => String(item || '').trim()).filter(Boolean);
  }
  return String(value || '')
    .split(/[\s,;]+/)
    .map(item => item.trim())
    .filter(Boolean);
}

function normalizeQrConfig(body) {
  const source = body.qrConfig || {};
  const availableFromDate = source.availableFromDate ?? body['qrConfig[availableFromDate]'];
  const availableFromTime = source.availableFromTime ?? body['qrConfig[availableFromTime]'];
  const rawRequireWifi = source.requireWifi ?? body['qrConfig[requireWifi]'];
  const rawWifiName = source.wifiName ?? body['qrConfig[wifiName]'];
  const rawAllowedIps = source.allowedIps ?? body['qrConfig[allowedIps]'];
  const qrConfig = {
    availableFromAt: source.availableFromAt ?? body['qrConfig[availableFromAt]'],
    availableDurationMinutes: source.availableDurationMinutes ?? body['qrConfig[availableDurationMinutes]'],
    rotationTtlSeconds: source.rotationTtlSeconds ?? body['qrConfig[rotationTtlSeconds]']
  };

  if (availableFromDate || availableFromTime) {
    qrConfig.availableFromAt = parseVietnamDateTimeInput(availableFromDate, availableFromTime) || new Date('invalid');
  }

  Object.keys(qrConfig).forEach(key => {
    if (qrConfig[key] === undefined || qrConfig[key] === '') delete qrConfig[key];
  });

  const requireWifi = parseBooleanFlag(rawRequireWifi);
  if (requireWifi !== undefined) {
    qrConfig.requireWifi = requireWifi;
  }
  if (rawWifiName !== undefined) {
    qrConfig.wifiName = String(rawWifiName).trim();
  }
  if (rawAllowedIps !== undefined) {
    qrConfig.allowedIps = parseAllowedIps(rawAllowedIps);
  }

  return Object.keys(qrConfig).length ? qrConfig : undefined;
}

function resolveUpdatedQrConfig(existingConference, nextSchedule, incomingQrConfig) {
  const prevStartMs = existingConference.startDate ? new Date(existingConference.startDate).getTime() : NaN;
  const prevEndMs = existingConference.endDate ? new Date(existingConference.endDate).getTime() : NaN;
  const prevTime = String(existingConference.time || '').trim();

  const nextStartMs = nextSchedule.startDate ? new Date(nextSchedule.startDate).getTime() : NaN;
  const nextEndMs = nextSchedule.endDate ? new Date(nextSchedule.endDate).getTime() : NaN;
  const nextTime = String(nextSchedule.time || '').trim();

  const scheduleChanged = prevStartMs !== nextStartMs || prevEndMs !== nextEndMs || prevTime !== nextTime;
  const prevQrFromMs = existingConference.qrConfig?.availableFromAt
    ? new Date(existingConference.qrConfig.availableFromAt).getTime()
    : NaN;
  const prevQrDuration = Number(existingConference.qrConfig?.availableDurationMinutes);

  const incomingQrFromMs = incomingQrConfig?.availableFromAt
    ? new Date(incomingQrConfig.availableFromAt).getTime()
    : NaN;
  const incomingQrDuration = incomingQrConfig?.availableDurationMinutes !== undefined
    ? Number(incomingQrConfig.availableDurationMinutes)
    : NaN;

  const qrFromUnchanged = Number.isFinite(prevQrFromMs) && incomingQrFromMs === prevQrFromMs;
  const qrDurationUnchanged = !Number.isFinite(incomingQrDuration) || incomingQrDuration === prevQrDuration;

  if (scheduleChanged && (incomingQrConfig === undefined || qrFromUnchanged)) {
    const derived = deriveScheduleQrWindow(nextSchedule.startDate, nextSchedule.endDate, nextSchedule.time);
    if (derived) {
      const existingQrObj = existingConference.qrConfig?.toObject
        ? existingConference.qrConfig.toObject()
        : (existingConference.qrConfig || {});
      const merged = incomingQrConfig ? { ...existingQrObj, ...incomingQrConfig } : { ...existingQrObj };
      merged.availableFromAt = derived.availableFromAt;
      if (qrDurationUnchanged) {
        merged.availableDurationMinutes = derived.availableDurationMinutes;
      }
      return merged;
    }
  }

  return incomingQrConfig;
}

const getOrgBrand = () => ({
  name: process.env.ORG_NAME || process.env.ORG_SHORT_NAME || 'Quản Trị Hội Nghị',
  logo: process.env.ORG_LOGO || '/images/HVQYicon.png',
  contactEmail: String(process.env.ORG_CONTACT_EMAIL || '').trim(),
  internalLabel: process.env.ORG_INTERNAL_LABEL || 'Đại biểu nội bộ',
  internalShortLabel: process.env.ORG_INTERNAL_SHORT_LABEL || 'Nội bộ',
  internalKeyword: (process.env.ORG_INTERNAL_KEYWORD || 'học viện').toLowerCase(),
});

exports._getOrgBrand = getOrgBrand;
exports._normalizeQrConfig = normalizeQrConfig;
exports._resolveUpdatedQrConfig = resolveUpdatedQrConfig;

function isApiRequest(req) {
  const reqPath = String(req.path || '');
  const originalUrl = String(req.originalUrl || '');
  const acceptHeader = String(req.headers?.accept || '').toLowerCase();
  const xRequestedWith = String(req.headers?.['x-requested-with'] || '').toLowerCase();
  const method = String(req.method || 'GET').toUpperCase();
  return (
    reqPath.startsWith('/api/') ||
    originalUrl.startsWith('/admin/api/') ||
    Boolean(req.xhr) ||
    xRequestedWith === 'xmlhttprequest' ||
    (acceptHeader.includes('application/json') && !acceptHeader.includes('text/html')) ||
    method === 'PUT' ||
    method === 'DELETE'
  );
}

function rejectUnauthenticated(req, res) {
  if (isApiRequest(req)) {
    return res.status(401).json({
      success: false,
      authRequired: true,
      loginUrl: '/admin/login',
      message: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'
    });
  }

  return res.redirect('/admin/login');
}

// Auth middleware
exports.isAuthenticated = async (req, res, next) => {
  if (!req.session || !req.session.isAuthenticated) {
    return rejectUnauthenticated(req, res);
  }

  try {
    const query = req.session.userId
      ? User.findById(req.session.userId)
      : User.findOne({ username: req.session.username });
    // Support lightweight test mocks that return a resolved value without .select().
    const user = query && typeof query.select === 'function'
      ? await query.select('_id username userRole isAdmin sessionVersion')
      : await query;

    const sessionVersionMismatch = (user?.sessionVersion || 0) !== (req.session.sessionVersion || 0);
    const usernameMismatch = Boolean(req.session.username && user?.username !== req.session.username);

    if (!user || usernameMismatch || sessionVersionMismatch) {
      req.session.isAuthenticated = false;
      if (typeof req.session.destroy === 'function') {
        req.session.destroy(() => {});
      }
      return rejectUnauthenticated(req, res);
    }

    req.currentUser = user;
    res.locals.username = user.username;
    res.locals.userRole = user.userRole;
    res.locals.orgBrand = getOrgBrand();
    return next();
  } catch (error) {
    console.error('Authentication check error:', error);
    if (isApiRequest(req)) {
      return res.status(500).json({
        success: false,
        message: 'Không thể xác thực phiên đăng nhập.'
      });
    }
    return res.redirect('/admin/login');
  }
};

exports.requireRole = (...allowedRoles) => (req, res, next) => {
  const role = req.currentUser?.userRole || req.session?.userRole;
  if (allowedRoles.includes(role)) {
    return next();
  }

  const message = 'Bạn không có quyền thực hiện thao tác này.';
  if (isApiRequest(req)) {
    return res.status(403).json({
      success: false,
      message
    });
  }

  return res.status(403).send(message);
};

exports.getClientIp = (req, res) => {
  const ip = detectWifiAllowedIp(req);
  if (!ip) {
    return res.status(400).json({
      success: false,
      message: 'Không phát hiện được dải IP WiFi hiện tại. Vui lòng nhập thủ công.',
    });
  }
  return res.json({
    success: true,
    ip,
  });
};

// Show login page
exports.showLoginPage = (req, res) => {
  res.render('admin/login', {
    layout: false
  });
};

function regenerateSession(req) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((err) => {
      if (err) return reject(err);
      return resolve();
    });
  });
}

function saveSession(req) {
  if (typeof req.session.save !== 'function') {
    return Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    req.session.save((err) => {
      if (err) return reject(err);
      return resolve();
    });
  });
}

// Process login
exports.login = async (req, res) => {
  try {
    const { username, password } = req.body;

    // Find user by username
    const user = await User.findOne({ username });
    if (!user) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    // Compare password
    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    // Regenerate before setting auth state to prevent session fixation
    await regenerateSession(req);

    // Issue a fresh CSRF token bound to the regenerated session
    req.session.csrfToken = generateCsrfToken();
    req.session.isAuthenticated = true;
    req.session.userId = String(user._id);
    req.session.username = user.username;
    req.session.userRole = user.userRole;
    req.session.sessionVersion = user.sessionVersion || 0;

    await saveSession(req);

    res.status(200).json({ success: true, redirectUrl: '/admin/dashboard' });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ success: false, message: 'An error occurred during login' });
  }
};

// Logout
exports.logout = (req, res) => {
  req.session.destroy();
  res.redirect('/admin/login');
};

// Show dashboard
exports.showDashboard = async (req, res) => {
  try {
    // Fetch conferences and honor ?conferenceCode=... if valid, otherwise default to active (or first)
    const conferences = await Conference.find().populate('location').sort({ createdAt: -1 });
    const requestedCode = String(req.query?.conferenceCode || '').trim().toUpperCase();
    const requestedConference = requestedCode
      ? conferences.find(c => String(c.code || '').toUpperCase() === requestedCode)
      : null;
    const selectedConference = requestedConference || conferences.find(c => c.isActive) || conferences[0] || null;
    const selectedConferenceCode = selectedConference ? selectedConference.code : null;
    const participantQuery = selectedConferenceCode ? { conferenceCode: selectedConferenceCode } : {};
    const participants = await Participant.find(participantQuery).sort({ registrationDate: -1 });

    // Calculate participant statistics
    const totalParticipants = participants.length;
    // Remove old attendance stats
    // const inPersonCount = participants.filter(p => p.attendanceType === 'in-person').length;
    // const virtualCount = participants.filter(p => p.attendanceType === 'virtual').length;
    const emailSentCount = participants.filter(p => p.emailSent).length;

    // Calculate new stats
    const orgBrand = getOrgBrand();
    const lunchCount = participants.filter(p => p.lunch === true).length;
    const dinnerCount = participants.filter(p => p.dinner === true).length;
    const transportCount = participants.filter(p => p.transport === true).length;
    const hocVienCount = participants.filter(p => p.workunit && p.workunit.toLowerCase().includes(orgBrand.internalKeyword)).length;
    const donViNgoaiCount = totalParticipants - hocVienCount;

    // Group participants by organization
    const organizationCounts = {};
    participants.forEach(p => {
      const org = p.organization || 'Not Specified';
      organizationCounts[org] = (organizationCounts[org] || 0) + 1;
    });

    // Sort organizations by participant count
    const topOrganizations = Object.entries(organizationCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, count]) => ({ name, count }));

    const dashboardTitle = selectedConferenceCode
      ? `Bảng Điều Khiển (${selectedConferenceCode}) — ${orgBrand.name}`
      : `Bảng Điều Khiển — ${orgBrand.name}`;

    res.render('admin/dashboard', {
      title: dashboardTitle,
      participants,
      conferences,
      selectedConferenceCode,
      orgBrand,
      username: req.session.username,
      userRole: req.currentUser?.userRole || req.session?.userRole || 'user',
      layout: 'layouts/admin',
      currentPath: '/admin/dashboard',
      stats: {
        totalParticipants,
        // Remove old attendance stats
        // inPersonCount,
        // virtualCount,
        emailSentCount, // Keep email sent count
        // Add new stats
        lunchCount,
        dinnerCount,
        transportCount,
        hocVienCount,
        donViNgoaiCount,
        topOrganizations // Keep top orgs for now
      }
    });
  } catch (error) {
    console.error('Error fetching dashboard data:', error);
    res.status(500).send('Error loading dashboard');
  }
};

// Export participants to Excel
const MAX_EXPORT_PARTICIPANT_IDS = 500;
const OBJECT_ID_HEX_REGEX = /^[a-f\d]{24}$/i;

exports.exportToExcel = async (req, res) => {
  try {
    const conferenceCode = req.query.conferenceCode || 'all';
    const query = conferenceCode !== 'all' ? { conferenceCode } : {};

    const rawIds = req.query.ids;
    if (rawIds !== undefined && rawIds !== null && String(rawIds).trim() !== '') {
      const idTokens = (Array.isArray(rawIds) ? rawIds : String(rawIds).split(','))
        .map(item => String(item || '').trim())
        .filter(Boolean);
      const seen = new Set();
      const validIds = [];
      for (const id of idTokens) {
        if (!OBJECT_ID_HEX_REGEX.test(id) || seen.has(id)) continue;
        seen.add(id);
        validIds.push(id);
        if (validIds.length >= MAX_EXPORT_PARTICIPANT_IDS) break;
      }

      if (validIds.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'Danh sách đại biểu cần xuất Excel không hợp lệ.'
        });
      }
      query._id = { $in: validIds };
    }

    const participants = await Participant.find(query).sort({ registrationDate: -1 });
    const conference = conferenceCode !== 'all' && typeof Conference.findOne === 'function'
      ? await Conference.findOne({ code: conferenceCode })
      : null;

    const { sheetData, sheetOptions, globalOptions } = buildParticipantExcelPayload({
      participants,
      conference,
      conferenceCode
    });

    // Generate Excel file
    const filename = `conference_participants_${Date.now()}.xlsx`;
    const filePath = path.join(__dirname, '../../frontend/public/downloads', filename);

    // Ensure directory exists
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    // Write file
    const excelOutput = await writeXlsxFile(sheetData, sheetOptions, globalOptions);
    const excelBuffer = Buffer.from(await excelOutput.toArrayBuffer());
    await fs.promises.writeFile(filePath, excelBuffer);

    // Send file
    res.download(filePath, (err) => {
      if (err) {
        console.error('Error sending file:', err);
      }

      // Delete file after sending
      fs.promises.unlink(filePath).catch(() => {});
    });
  } catch (error) {
    console.error('Error exporting to Excel:', error);
    res.status(500).json({ success: false, message: 'Error exporting data' });
  }
};

// Send confirmation email to a single participant
exports.sendEmail = async (req, res) => {
  try {
    const { participantId } = req.params;

    const participant = await Participant.findById(participantId);
    if (!participant) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy thông tin đại biểu.' });
    }

    const conference = await Conference.findOne({ code: participant.conferenceCode });
    if (!conference) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy thông tin hội nghị của đại biểu này.' });
    }

    // Check if email configuration exists
    if (!isRegistrationEmailConfigured()) {
      return res.status(400).json({
        success: false,
        message: 'Hệ thống chưa cấu hình máy chủ gửi email. Vui lòng kiểm tra mục Cài Đặt hoặc liên hệ quản trị kỹ thuật.'
      });
    }

    // Send email
    await sendRegistrationConfirmationEmail(participant, conference);

    // Update participant record
    participant.emailSent = true;
    await participant.save();

    res.status(200).json({ success: true, message: 'Đã gửi email xác nhận thành công.' });
  } catch (error) {
    console.error('Error sending email:', error);
    res.status(500).json({ success: false, message: 'Không thể gửi email xác nhận. Vui lòng thử lại hoặc kiểm tra cấu hình máy chủ thư.' });
  }
};

// Send emails to all participants
const MAX_BULK_EMAIL_BATCH_SIZE = 50;

exports.sendBulkEmails = async (req, res) => {
  try {
    const query = { emailSent: false };
    const conferenceCode = req.body?.conferenceCode;
    if (conferenceCode && conferenceCode !== 'all') {
      query.conferenceCode = conferenceCode;
    }

    if (Array.isArray(req.body?.participantIds)) {
      const seen = new Set();
      const validParticipantIds = [];
      for (const rawId of req.body.participantIds) {
        const id = String(rawId == null ? '' : rawId).trim();
        if (!id || seen.has(id) || !mongoose.Types.ObjectId.isValid(id)) continue;
        seen.add(id);
        validParticipantIds.push(id);
        if (validParticipantIds.length >= MAX_BULK_EMAIL_BATCH_SIZE) break;
      }

      if (validParticipantIds.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'Danh sách đại biểu cần gửi email không hợp lệ.'
        });
      }
      query._id = { $in: validParticipantIds };
    }

    const participants = await Participant.find(query);

    if (participants.length === 0) {
      return res.status(200).json({
        success: true,
        message: 'Không có đại biểu nào đang chờ gửi email.',
        sentCount: 0,
        failedCount: 0,
        totalCount: 0,
        failedEmails: [],
        failedItems: []
      });
    }

    // Check if email configuration exists
    if (!isRegistrationEmailConfigured()) {
      return res.status(400).json({
        success: false,
        message: 'Hệ thống chưa cấu hình máy chủ gửi email. Vui lòng kiểm tra mục Cài Đặt hoặc liên hệ quản trị kỹ thuật.'
      });
    }

    // Send emails to each participant
    let successCount = 0;
    const failedEmails = [];
    const failedItems = [];
    const conferencesByCode = {};
    for (const participant of participants) {
      try {
        if (!conferencesByCode[participant.conferenceCode]) {
          conferencesByCode[participant.conferenceCode] = await Conference.findOne({ code: participant.conferenceCode });
        }
        const conference = conferencesByCode[participant.conferenceCode];
        if (!conference) {
          console.error(`Conference not found for ${participant.email}`);
          failedEmails.push(participant.email);
          failedItems.push({
            id: String(participant._id || ''),
            name: participant.name || '',
            email: participant.email || '',
            reason: 'Không tìm thấy cấu hình hội nghị'
          });
          continue;
        }

        await sendRegistrationConfirmationEmail(participant, conference);

        // Update participant record
        participant.emailSent = true;
        await participant.save();

        successCount++;
      } catch (error) {
        console.error(`Error sending email to ${participant.email}:`, error);
        failedEmails.push(participant.email);
        failedItems.push({
          id: String(participant._id || ''),
          name: participant.name || '',
          email: participant.email || '',
          reason: 'Không thể gửi email xác nhận'
        });
        // Continue with next participant
      }
    }

    res.status(200).json({
      success: true,
      message: `Đã gửi thành công ${successCount}/${participants.length} email xác nhận.`,
      sentCount: successCount,
      failedCount: failedEmails.length,
      totalCount: participants.length,
      failedEmails,
      failedItems
    });
  } catch (error) {
    console.error('Error sending bulk emails:', error);
    res.status(500).json({ success: false, message: 'Đã xảy ra lỗi khi gửi email hàng loạt. Vui lòng thử lại sau.' });
  }
};

function normalizeTargetAudience(rawValue) {
  const rawList = Array.isArray(rawValue)
    ? rawValue
    : (rawValue ? [rawValue] : []);
  return [...new Set(
    rawList
      .map((item) => String(item || '').trim())
      .filter(Boolean)
  )];
}

// Create new conference
exports.createConference = async (req, res) => {
  try {
    // Extract registration fields
    let registrationFields = req.body.registrationFields || [];
    // Handle single value vs array from form submission
    if (req.body.registrationFields && !Array.isArray(req.body.registrationFields)) {
      registrationFields = [req.body.registrationFields];
    } else if (!req.body.registrationFields) {
      registrationFields = [];
    }

    // Extract target audience (optional, multi-organization)
    const targetAudience = normalizeTargetAudience(req.body.targetAudience);

    // Make sure required fields are always included
    const requiredFields = ['name', 'email', 'phone'];
    requiredFields.forEach(field => {
      if (!registrationFields.includes(field)) {
        registrationFields.push(field);
      }
    });
    // Remove duplicates
    registrationFields = [...new Set(registrationFields)];

    // Check for conference code uniqueness
    const conferenceCodeUpper = req.body.code.toUpperCase();
    const existingConference = await Conference.findOne({ code: conferenceCodeUpper });
    if (existingConference) {
      await cleanupUploadedFiles(req.files);
      return res.status(400).json({
        success: false,
        message: 'Mã hội nghị này đã tồn tại. Vui lòng chọn mã khác.'
      });
    }

    const expectedParticipantsResult = parseExpectedParticipants(req.body.expectedParticipants);
    if (expectedParticipantsResult.error) {
      await cleanupUploadedFiles(req.files);
      return res.status(400).json({
        success: false,
        message: expectedParticipantsResult.error
      });
    }

    const qrConfig = normalizeQrConfig(req.body);
    const uploadedDocuments = extractUploadedDocuments(req.files);
    const uploadedBackgroundFile = extractBackgroundImageFile(req.files);
    const backgroundImageUrl = resolveUploadedBackgroundImageUrl(uploadedBackgroundFile);
    const speakersResult = parseConferenceSpeakers(
      req.body.speakersPayload,
      [],
      extractSpeakerAvatarFiles(req.files)
    );
    if (speakersResult.error) {
      await cleanupUploadedFiles(req.files);
      return res.status(400).json({
        success: false,
        message: speakersResult.error
      });
    }

    // Create a new conference document
    const conference = new Conference({
      code: conferenceCodeUpper,
      name: req.body.name,
      startDate: req.body.startDate,
      endDate: req.body.endDate,
      time: req.body.time,
      location: req.body.location,
      mainSpeaker: req.body.mainSpeaker || '',
      maxAttendees: parseInt(req.body.maxAttendees) || 100,
      expectedParticipants: expectedParticipantsResult.value,
      description: req.body.description || '',
      backgroundImageUrl,
      targetAudience: targetAudience,
      registrationFields: registrationFields,
      qrConfig,
      documents: uploadedDocuments,
      speakers: speakersResult.provided ? speakersResult.speakers : []
    });

    // Save the conference to the database
    await conference.save();

    // Redirect with flash message on success
    req.flash('success_msg', 'Hội nghị đã được tạo thành công!');
    // For AJAX response (frontend currently reloads, but keeps this structure)
    // Sending a success status might be enough if frontend handles reload
    res.status(201).json({
        success: true,
        message: 'Hội nghị đã được tạo thành công!'
        // redirectUrl: '/admin/conferences' // Or let frontend handle reload
    });
    // If not using AJAX fetch on frontend:
    // res.redirect('/admin/conferences');

  } catch (error) {
    await cleanupUploadedFiles(req.files);
    console.error('Detailed error creating conference:', error);
    let errorMessage = 'Lỗi tạo hội nghị: ';
    if (error.name === 'ValidationError') {
        let errors = Object.values(error.errors).map(el => el.message);
        errorMessage += errors.join(', ');
    } else {
         errorMessage += (error.message || 'Lỗi không xác định');
    }
    // Send JSON error response for fetch API
    res.status(400).json({
      success: false,
      message: errorMessage
    });
    // If not using AJAX on frontend:
    // req.flash('error_msg', errorMessage);
    // res.redirect('/admin/conferences');
  }
};

// Get all conferences
exports.getConferences = async (req, res) => {
  try {
    const conferences = await Conference.find().populate('location').sort({ createdAt: -1 });
    res.status(200).json({
      success: true,
      conferences
    });
  } catch (error) {
    console.error('Error fetching conferences:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching conferences'
    });
  }
};

// Show settings page
exports.showSettings = async (req, res) => {
  try {
    // Get the current user
    const user = await User.findOne({ username: req.session.username });

    if (!user) {
      req.flash('error', 'User not found');
      return res.redirect('/admin/dashboard');
    }

    res.render('admin/settings', {
      username: user.username,
      fullName: user.fullName || '',
      email: user.email || '',
      bio: user.bio || '',
      currentPath: '/admin/settings',
      layout: 'layouts/admin'
    });
  } catch (error) {
    console.error('Error getting settings:', error);
    req.flash('error', 'An error occurred while getting settings');
    res.redirect('/admin/dashboard');
  }
};

// Update admin settings
exports.updateSettings = async (req, res) => {
  try {
    const { fullName, email, bio, currentPassword, password } = req.body;

    // Get the current user
    const user = await User.findOne({ username: req.session.username });

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    // Update basic user info
    user.fullName = fullName || user.fullName;
    user.email = email || user.email;
    user.bio = bio || user.bio;

    // If password is being changed, verify the current password first
    let passwordChanged = false;
    if (password && currentPassword) {
      const isMatch = await user.comparePassword(currentPassword);

      if (!isMatch) {
        return res.status(400).json({ success: false, message: 'Current password is incorrect' });
      }

      user.password = password;
      // Bump sessionVersion so other active sessions are invalidated while this one stays valid.
      user.sessionVersion = (user.sessionVersion || 0) + 1;
      passwordChanged = true;
    }

    await user.save();

    if (passwordChanged && req.session) {
      req.session.sessionVersion = user.sessionVersion;
    }

    res.status(200).json({ success: true, message: 'Settings updated successfully' });
  } catch (error) {
    console.error('Error updating settings:', error);
    res.status(500).json({ success: false, message: 'An error occurred while updating settings' });
  }
};

// Get all locations
exports.getLocations = async (req, res) => {
  try {
    const locations = await Location.find().sort({ name: 1 });
    res.status(200).json({
      success: true,
      locations
    });
  } catch (error) {
    console.error('Error fetching locations:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching locations'
    });
  }
};

// Create new location
exports.createLocation = async (req, res) => {
  try {
    const { name, address, capacity } = req.body;

    // Check if required fields are provided
    if (!name) {
      return res.status(400).json({
        success: false,
        message: 'Location name is required'
      });
    }

    // Check if location with the same name already exists
    const existingLocation = await Location.findOne({ name });
    if (existingLocation) {
      return res.status(400).json({
        success: false,
        message: 'A location with this name already exists'
      });
    }

    // Create and save new location
    const location = new Location({
      name,
      address,
      capacity: capacity || 0
    });

    await location.save();

    res.status(201).json({
      success: true,
      message: 'Location created successfully',
      location
    });
  } catch (error) {
    console.error('Error creating location:', error);
    res.status(500).json({
      success: false,
      message: 'Error creating location'
    });
  }
};

// Update location
exports.updateLocation = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, address, capacity } = req.body;

    // Check if location exists
    const location = await Location.findById(id);
    if (!location) {
      return res.status(404).json({
        success: false,
        message: 'Location not found'
      });
    }

    // Check if updating with a name that already exists in another location
    if (name && name !== location.name) {
      const existingLocation = await Location.findOne({ name });
      if (existingLocation) {
        return res.status(400).json({
          success: false,
          message: 'A location with this name already exists'
        });
      }
    }

    // Update fields
    if (name) location.name = name;
    if (address !== undefined) location.address = address;
    if (capacity !== undefined) location.capacity = capacity;

    await location.save();

    res.status(200).json({
      success: true,
      message: 'Location updated successfully',
      location
    });
  } catch (error) {
    console.error('Error updating location:', error);
    res.status(500).json({
      success: false,
      message: 'Error updating location'
    });
  }
};

// Delete location
exports.deleteLocation = async (req, res) => {
  try {
    const { id } = req.params;

    // Check if location exists
    const location = await Location.findById(id);
    if (!location) {
      return res.status(404).json({
        success: false,
        message: 'Location not found'
      });
    }

    // Check if location is in use by any conference
    const conferenceUsingLocation = await Conference.findOne({ location: id });
    if (conferenceUsingLocation) {
      return res.status(400).json({
        success: false,
        message: 'Cannot delete location because it is in use by at least one conference'
      });
    }

    // Delete location
    await Location.findByIdAndDelete(id);

    res.status(200).json({
      success: true,
      message: 'Location deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting location:', error);
    res.status(500).json({
      success: false,
      message: 'Error deleting location'
    });
  }
};

// Show users page
exports.showUsers = async (req, res) => {
  try {
    // Fetch all users from database
    const users = await User.find().sort({ createdAt: -1 });

    res.render('admin/users', {
      users,
      username: req.session.username,
      layout: 'layouts/admin',
      currentPath: '/admin/users'
    });
  } catch (error) {
    console.error('Error fetching users data:', error);
    res.status(500).send('Error loading users');
  }
};

// Get all users (API)
exports.getUsers = async (req, res) => {
  try {
    const users = await User.find().sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      users
    });
  } catch (error) {
    console.error('Error fetching users:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching users'
    });
  }
};

// Create new user
exports.createUser = async (req, res) => {
  try {
    const { username, password, fullName, email, userPhone, userRole, shortBio } = req.body;

    // Validate required fields
    if (!username || !password) {
      return res.status(400).json({
        success: false,
        message: 'Username and password are required'
      });
    }

    // Check if user with the same username already exists
    const existingUser = await User.findOne({ username });
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: 'A user with this username already exists'
      });
    }

    // Create new user
    const normalizedRole = userRole || 'user';
    const user = new User({
      username,
      password,
      fullName: fullName || '',
      email: email || '',
      userPhone: userPhone || '',
      userRole: normalizedRole,
      shortBio: shortBio || '',
      isAdmin: normalizedRole === 'admin'
    });

    await user.save();

    res.status(201).json({
      success: true,
      message: 'User created successfully',
      user: {
        _id: user._id,
        username: user.username,
        fullName: user.fullName,
        email: user.email,
        userPhone: user.userPhone,
        userRole: user.userRole,
        shortBio: user.shortBio,
        isAdmin: user.isAdmin,
        createdAt: user.createdAt
      }
    });
  } catch (error) {
    console.error('Error creating user:', error);
    res.status(500).json({
      success: false,
      message: 'Error creating user: ' + (error.message || 'Unknown error')
    });
  }
};

// Update user
exports.updateUser = async (req, res) => {
  try {
    const { id } = req.params;
    const { username, password, fullName, email, userPhone, userRole, shortBio } = req.body;

    // Find the user
    const user = await User.findById(id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    let shouldInvalidateSessions = false;

    // Check if updating with a username that already exists
    if (username && username !== user.username) {
      const existingUser = await User.findOne({ username });

      if (existingUser) {
        return res.status(400).json({
          success: false,
          message: 'A user with this username already exists'
        });
      }

      user.username = username;
      shouldInvalidateSessions = true;
    }

    // Update fields if provided
    if (password) {
      user.password = password;
      shouldInvalidateSessions = true;
    }
    if (fullName !== undefined) user.fullName = fullName;
    if (email !== undefined) user.email = email;
    if (userPhone !== undefined) user.userPhone = userPhone;
    if (userRole) {
      if (userRole !== user.userRole) {
        shouldInvalidateSessions = true;
      }
      user.userRole = userRole;
      user.isAdmin = userRole === 'admin';
    }
    if (shortBio !== undefined) user.shortBio = shortBio;

    if (shouldInvalidateSessions) {
      user.sessionVersion = (user.sessionVersion || 0) + 1;
    }

    await user.save();

    res.status(200).json({
      success: true,
      message: 'User updated successfully',
      user: {
        _id: user._id,
        username: user.username,
        fullName: user.fullName,
        email: user.email,
        userPhone: user.userPhone,
        userRole: user.userRole,
        shortBio: user.shortBio,
        isAdmin: user.isAdmin,
        updatedAt: user.updatedAt
      }
    });
  } catch (error) {
    console.error('Error updating user:', error);
    res.status(500).json({
      success: false,
      message: 'Error updating user: ' + (error.message || 'Unknown error')
    });
  }
};

// Delete user
exports.deleteUser = async (req, res) => {
  try {
    const { id } = req.params;

    // Check if user exists
    const user = await User.findById(id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    // Don't allow deleting the currently logged in user
    if (
      (req.session.userId && String(user._id) === String(req.session.userId)) ||
      user.username === req.session.username
    ) {
      return res.status(400).json({
        success: false,
        message: 'You cannot delete your own account'
      });
    }

    await User.findByIdAndDelete(id);

    res.status(200).json({
      success: true,
      message: 'User deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting user:', error);
    res.status(500).json({
      success: false,
      message: 'Error deleting user'
    });
  }
};

// Show Conferences Page
exports.showConferencesPage = async (req, res) => {
  try {
    const conferences = await Conference.find()
      .populate('location') // Populate location details
      .sort({ createdAt: -1 });

    // Aggregate actual registration counts per conference in one query for table display
    const conferenceCodes = conferences.map((conf) => conf.code).filter(Boolean);
    let participantCountByCode = {};
    if (conferenceCodes.length > 0 && typeof Participant.aggregate === 'function') {
      const counts = await Participant.aggregate([
        { $match: { conferenceCode: { $in: conferenceCodes } } },
        { $group: { _id: '$conferenceCode', count: { $sum: 1 } } }
      ]);
      participantCountByCode = counts.reduce((acc, item) => {
        if (item && item._id) {
          acc[item._id] = item.count || 0;
        }
        return acc;
      }, {});
    }

    // Fetch all locations for the "Add/Edit Conference" modal dropdown
    const locations = await Location.find().sort({ name: 1 });

    res.render('admin/conferences', {
      layout: 'layouts/admin',
      username: req.session.username,
      userRole: req.currentUser?.userRole || req.session?.userRole || 'user',
      currentPath: '/admin/conferences',
      conferences: conferences,
      participantCountByCode: participantCountByCode,
      locations: locations, // Pass locations for the modal
      title: 'Quản lý Hội Nghị'
    });
  } catch (error) {
    console.error('Error fetching conferences page data:', error);
    req.flash('error_msg', 'Không thể tải trang quản lý hội nghị.');
    res.redirect('/admin/dashboard');
  }
};

// Get specific conference details (for editing)
exports.getConferenceDetails = async (req, res) => {
  try {
    const { id } = req.params;
    // Validate if ID is a valid MongoDB ObjectId
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'ID Hội nghị không hợp lệ' });
    }

    const conference = await Conference.findById(id).populate('location');

    if (!conference) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy hội nghị' });
    }

    res.status(200).json({ success: true, conference: conference });

  } catch (error) {
    console.error('Error fetching conference details:', error);
    res.status(500).json({ success: false, message: 'Lỗi khi lấy thông tin hội nghị' });
  }
};

// Update Conference
exports.updateConference = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      await cleanupUploadedFiles(req.files);
      return res.status(400).json({ success: false, message: 'ID Hội nghị không hợp lệ' });
    }

    const conference = await Conference.findById(id);
    if (!conference) {
      await cleanupUploadedFiles(req.files);
      return res.status(404).json({ success: false, message: 'Không tìm thấy hội nghị' });
    }

    // Extract and process registration fields
    let registrationFields = req.body.registrationFields || [];
    if (req.body.registrationFields && !Array.isArray(req.body.registrationFields)) {
      registrationFields = [req.body.registrationFields];
    } else if (!req.body.registrationFields) {
      registrationFields = [];
    }
    const requiredFields = ['name', 'email', 'phone'];
    requiredFields.forEach(field => {
      if (!registrationFields.includes(field)) {
        registrationFields.push(field);
      }
    });
    registrationFields = [...new Set(registrationFields)];

    // Extract and process target audience (optional, multi-organization)
    const targetAudience = normalizeTargetAudience(req.body.targetAudience);

    const incomingQrConfig = normalizeQrConfig(req.body);
    const resolvedQrConfig = resolveUpdatedQrConfig(
      conference,
      {
        startDate: req.body.startDate || conference.startDate,
        endDate: req.body.endDate || conference.endDate,
        time: req.body.time || conference.time,
      },
      incomingQrConfig,
    );

    // Update conference properties (cannot update code)
    conference.name = req.body.name || conference.name;
    conference.startDate = req.body.startDate || conference.startDate;
    conference.endDate = req.body.endDate || conference.endDate;
    conference.time = req.body.time || conference.time;
    conference.location = req.body.location || conference.location;
    conference.mainSpeaker = req.body.mainSpeaker || conference.mainSpeaker;
    conference.maxAttendees = parseInt(req.body.maxAttendees) || conference.maxAttendees;
    const expectedParticipantsResult = parseExpectedParticipants(req.body.expectedParticipants);
    if (expectedParticipantsResult.error) {
      await cleanupUploadedFiles(req.files);
      return res.status(400).json({
        success: false,
        message: expectedParticipantsResult.error
      });
    }
    conference.expectedParticipants = expectedParticipantsResult.value;
    conference.description = req.body.description || conference.description;
    conference.targetAudience = targetAudience; // Update target audience
    conference.registrationFields = registrationFields; // Update the fields
    if (resolvedQrConfig !== undefined) {
      conference.qrConfig = resolvedQrConfig;
    }

    const speakersResult = parseConferenceSpeakers(
      req.body.speakersPayload,
      Array.isArray(conference.speakers) ? conference.speakers : [],
      extractSpeakerAvatarFiles(req.files)
    );
    if (speakersResult.error) {
      await cleanupUploadedFiles(req.files);
      return res.status(400).json({
        success: false,
        message: speakersResult.error
      });
    }
    if (speakersResult.provided) {
      conference.speakers = speakersResult.speakers;
    }

    const previousBackgroundUrl = String(conference.backgroundImageUrl || '').trim();
    const uploadedBackgroundFile = extractBackgroundImageFile(req.files);
    const shouldRemoveBackground = parseBooleanFlag(req.body.removeBackgroundImage) === true;
    let nextBackgroundUrl = previousBackgroundUrl;
    if (uploadedBackgroundFile) {
      nextBackgroundUrl = resolveUploadedBackgroundImageUrl(uploadedBackgroundFile);
    } else if (shouldRemoveBackground) {
      nextBackgroundUrl = '';
    }
    conference.backgroundImageUrl = nextBackgroundUrl;

    const removeIds = new Set(normalizeStringArray(req.body.removeDocumentIds));
    const existingDocs = Array.isArray(conference.documents) ? conference.documents : [];
    const docsToRemove = existingDocs.filter(doc => removeIds.has(String(doc._id)));
    const keptDocs = existingDocs.filter(doc => !removeIds.has(String(doc._id)));
    conference.documents = [...keptDocs, ...extractUploadedDocuments(req.files)];

    // Save the updated conference
    await conference.save();

    const fileRemovals = [
      ...docsToRemove.map(doc => removeStoredDocumentFile(doc.storedName)),
      ...speakersResult.avatarsToRemove.map(avatarUrl => removeStoredSpeakerAvatarFile(avatarUrl))
    ];
    if (previousBackgroundUrl && previousBackgroundUrl !== nextBackgroundUrl) {
      fileRemovals.push(removeStoredBackgroundImageFile(previousBackgroundUrl));
    }
    await Promise.all(fileRemovals);

    req.flash('success_msg', 'Hội nghị đã được cập nhật thành công!');
    res.status(200).json({
        success: true,
        message: 'Hội nghị đã được cập nhật thành công!'
        // redirectUrl: '/admin/conferences'
    });

  } catch (error) {
    await cleanupUploadedFiles(req.files);
    console.error('Detailed error updating conference:', error);
    let errorMessage = 'Lỗi cập nhật hội nghị: ';
    if (error.name === 'ValidationError') {
        let errors = Object.values(error.errors).map(el => el.message);
        errorMessage += errors.join(', ');
    } else {
         errorMessage += (error.message || 'Lỗi không xác định');
    }
    res.status(400).json({
      success: false,
      message: errorMessage
    });
  }
};

// Delete Conference
exports.deleteConference = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'ID Hội nghị không hợp lệ' });
    }

    const conference = await Conference.findById(id);
    if (!conference) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy hội nghị' });
    }

    // Check if participants are registered for this conference
    const participantCount = await Participant.countDocuments({ conferenceCode: conference.code });

    if (participantCount > 0) {
      return res.status(400).json({
        success: false,
        message: `Không thể xóa hội nghị này vì có ${participantCount} người đã đăng ký.`
      });
    }

    // Delete the conference if no participants are linked
    await Conference.findByIdAndDelete(id);

    if (Array.isArray(conference.documents) && conference.documents.length > 0) {
      await Promise.all(conference.documents.map(doc => removeStoredDocumentFile(doc.storedName)));
    }
    if (Array.isArray(conference.speakers) && conference.speakers.length > 0) {
      await Promise.all(conference.speakers.map(speaker => removeStoredSpeakerAvatarFile(speaker.avatarUrl)));
    }
    if (conference.backgroundImageUrl) {
      await removeStoredBackgroundImageFile(conference.backgroundImageUrl);
    }

    req.flash('success_msg', 'Hội nghị đã được xóa thành công!');
    res.status(200).json({
      success: true,
      message: 'Hội nghị đã được xóa thành công!'
    });

  } catch (error) {
    console.error('Error deleting conference:', error);
    res.status(500).json({
      success: false,
      message: 'Lỗi xóa hội nghị: ' + (error.message || 'Lỗi không xác định')
    });
  }
};

exports.downloadConferenceDocument = async (req, res) => {
  try {
    const { id, docId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id) || !mongoose.Types.ObjectId.isValid(docId)) {
      return res.status(400).json({ success: false, message: 'Mã tài liệu không hợp lệ' });
    }

    const conference = await Conference.findById(id);
    if (!conference) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy hội nghị' });
    }

    const doc = (conference.documents || []).find(item => String(item._id) === docId);
    if (!doc) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy tài liệu đính kèm' });
    }

    const filePath = resolveStoredDocumentPath(doc.storedName);
    if (!filePath || !fs.existsSync(filePath)) {
      return res.status(404).json({ success: false, message: 'File tài liệu không tồn tại trên hệ thống' });
    }

    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.download(filePath, doc.originalName);
  } catch (error) {
    console.error('Error downloading conference document:', error);
    return res.status(500).json({
      success: false,
      message: 'Không thể tải xuống tài liệu đính kèm.'
    });
  }
};

// API route to get dashboard data
exports.getDashboardData = async (req, res) => {
  try {
    const { conferenceCode } = req.query;

    let conferenceDetails = null;
    let query = {};

    if (conferenceCode && conferenceCode !== 'all') {
      query.conferenceCode = conferenceCode;

      conferenceDetails = await Conference.findOne({ code: conferenceCode }).populate('location');
      if (conferenceDetails) {
        // Format dates for display
        const startDate = new Date(conferenceDetails.startDate);
        const endDate = new Date(conferenceDetails.endDate);
        const options = { year: 'numeric', month: 'long', day: 'numeric' };
        conferenceDetails.formattedDates = `${startDate.toLocaleDateString('vi-VN', options)} - ${endDate.toLocaleDateString('vi-VN', options)}`;
      }
    }

    // Sort by registration time descending for consistent ordering
    const participants = await Participant.find(query).sort({ registrationTime: -1 });

    const orgBrand = getOrgBrand();
    const totalParticipants = participants.length;
    const emailSentCount = participants.filter(p => p.emailSent).length;
    const lunchCount = participants.filter(p => p.lunch === true).length;
    const dinnerCount = participants.filter(p => p.dinner === true).length;
    const transportCount = participants.filter(p => p.transport === true).length;
    const hocVienCount = participants.filter(p => p.workunit && p.workunit.toLowerCase().includes(orgBrand.internalKeyword)).length;
    const donViNgoaiCount = totalParticipants - hocVienCount;

    const participantsWithFormattedId = participants.map(p => {
      // Use the participantId field directly (it should be already formatted as a 4-digit string)
      const displayId = p.participantId || 'N/A';
      return {
        ...p.toObject(), // Spread the rest of the participant data
        displayId: displayId // This will be used in the dashboard table
      };
    });

    // Get all conferences with their active status for UI display
    const allConferences = await Conference.find().select('code name isActive').sort({ createdAt: -1 });

    const responseData = {
      success: true,
      participants: participantsWithFormattedId, // Send participants with the new displayId
      conferenceDetails: conferenceDetails ? conferenceDetails.toObject() : null,
      conferences: allConferences, // Include all conferences with active status
      conferenceCode: conferenceCode || 'all', // Return the selected code for confirmation
      stats: {
        totalParticipants,
        emailSentCount,
        lunchCount,
        dinnerCount,
        transportCount,
        hocVienCount,
        donViNgoaiCount
      }
    };

    res.json(responseData);

  } catch (error) {
    console.error('Error fetching API dashboard data:', error);
    res.status(500).json({
      success: false,
      message: 'Không thể tải dữ liệu bảng điều khiển. Vui lòng thử lại.'
    });
  }
};

// Activate Conference
exports.activateConference = async (req, res) => {
  try {
    const { conferenceCode } = req.params;

    if (!conferenceCode) {
      return res.status(400).json({
        success: false,
        message: 'Thiếu mã hội nghị.'
      });
    }

    // Deactivate all conferences first
    await Conference.updateMany({}, { isActive: false });

    // Find and activate the selected conference
    const conference = await Conference.findOne({ code: conferenceCode });

    if (!conference) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy hội nghị.'
      });
    }

    conference.isActive = true;
    await conference.save();

    res.status(200).json({
      success: true,
      message: `Đã mở đăng ký cho hội nghị "${conference.name}" thành công.`
    });
  } catch (error) {
    console.error('Error activating conference:', error);
    res.status(500).json({
      success: false,
      message: 'Không thể mở đăng ký cho hội nghị. Vui lòng thử lại.'
    });
  }
};

// Deactivate Conference
exports.deactivateConference = async (req, res) => {
  try {
    const { conferenceCode } = req.params;

    if (!conferenceCode) {
      return res.status(400).json({
        success: false,
        message: 'Thiếu mã hội nghị.'
      });
    }

    // Find and deactivate the selected conference
    const conference = await Conference.findOne({ code: conferenceCode });

    if (!conference) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy hội nghị.'
      });
    }

    if (!conference.isActive) {
      return res.status(400).json({
        success: false,
        message: 'Hội nghị này hiện đã đóng đăng ký.'
      });
    }

    conference.isActive = false;
    await conference.save();

    res.status(200).json({
      success: true,
      message: `Đã đóng đăng ký cho hội nghị "${conference.name}" thành công.`
    });
  } catch (error) {
    console.error('Error deactivating conference:', error);
    res.status(500).json({
      success: false,
      message: 'Không thể đóng đăng ký cho hội nghị. Vui lòng thử lại.'
    });
  }
};

// Get participant details (for editing)
exports.getParticipantDetails = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: 'Mã đại biểu không hợp lệ.'
      });
    }

    const participant = await Participant.findById(id);
    if (!participant) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy thông tin đại biểu.'
      });
    }

    res.status(200).json({
      success: true,
      participant
    });
  } catch (error) {
    console.error('Error fetching participant details:', error);
    res.status(500).json({
      success: false,
      message: 'Không thể tải thông tin chi tiết đại biểu. Vui lòng thử lại.'
    });
  }
};

// Update participant
exports.updateParticipant = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: 'Mã đại biểu không hợp lệ.'
      });
    }

    // Find participant first to verify it exists
    const participant = await Participant.findById(id);
    if (!participant) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy thông tin đại biểu.'
      });
    }

    // Create updated data object (preserving the participantId)
    const updatedData = { ...req.body };

    // Never change participantId or conferenceCode through update
    delete updatedData.participantId;
    delete updatedData.conferenceCode;
    delete updatedData._id;

    if (updatedData.rank !== undefined) {
      updatedData.rank = normalizeRank(updatedData.rank);
    }

    if (typeof updatedData.email === 'string') {
      const normalizedEmail = updatedData.email.trim().toLowerCase();
      updatedData.email = normalizedEmail;
      if (normalizedEmail && typeof Participant.findOne === 'function') {
        const duplicate = await Participant.findOne({
          _id: { $ne: id },
          conferenceCode: participant.conferenceCode,
          email: normalizedEmail
        });
        if (duplicate) {
          return res.status(400).json({
            success: false,
            message: 'Email này đã được đăng ký bởi đại biểu khác trong cùng hội nghị.'
          });
        }
      }
    }

    // Handle boolean fields properly
    ['speech', 'lunch', 'dinner', 'transport', 'emailSent'].forEach(field => {
      if (updatedData[field] !== undefined) {
        updatedData[field] = updatedData[field] === true || updatedData[field] === 'true';
      }
    });

    // Update the participant
    const updatedParticipant = await Participant.findByIdAndUpdate(
      id,
      { $set: updatedData },
      { new: true, runValidators: true }
    );

    res.status(200).json({
      success: true,
      message: 'Đã cập nhật thông tin đại biểu thành công.',
      participant: updatedParticipant
    });
  } catch (error) {
    console.error('Error updating participant:', error);
    if (error && error.name === 'ValidationError') {
      return res.status(400).json({
        success: false,
        message: 'Dữ liệu đại biểu không hợp lệ. Vui lòng kiểm tra lại các trường thông tin.'
      });
    }
    res.status(500).json({
      success: false,
      message: 'Không thể cập nhật thông tin đại biểu. Vui lòng kiểm tra lại dữ liệu và thử lại.'
    });
  }
};

// Delete participant
exports.deleteParticipant = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: 'Mã đại biểu không hợp lệ.'
      });
    }

    const participant = await Participant.findById(id);
    if (!participant) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy thông tin đại biểu.'
      });
    }

    // We don't reassign IDs, just delete the participant
    await Participant.findByIdAndDelete(id);

    res.status(200).json({
      success: true,
      message: 'Đã xóa đại biểu thành công.'
    });
  } catch (error) {
    console.error('Error deleting participant:', error);
    res.status(500).json({
      success: false,
      message: 'Không thể xóa đại biểu. Vui lòng thử lại.'
    });
  }
};
