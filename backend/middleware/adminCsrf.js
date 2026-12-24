const crypto = require('crypto');

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const INVALID_CSRF_MESSAGE = 'CSRF token không hợp lệ hoặc đã hết hạn. Vui lòng tải lại trang.';

function generateCsrfToken() {
  return crypto.randomBytes(32).toString('hex');
}

function isApiRequest(req) {
  const reqPath = String(req.path || '');
  const originalUrl = String(req.originalUrl || '');
  const acceptHeader = String(req.headers?.accept || '').toLowerCase();
  const contentType = String(req.headers?.['content-type'] || '').toLowerCase();
  const xRequestedWith = String(req.headers?.['x-requested-with'] || '').toLowerCase();
  const method = String(req.method || 'GET').toUpperCase();
  return (
    reqPath.startsWith('/api/') ||
    originalUrl.startsWith('/admin/api/') ||
    Boolean(req.xhr) ||
    xRequestedWith === 'xmlhttprequest' ||
    contentType.includes('application/json') ||
    (acceptHeader.includes('application/json') && !acceptHeader.includes('text/html')) ||
    method === 'PUT' ||
    method === 'DELETE'
  );
}

function tokensMatch(expected, submitted) {
  if (typeof expected !== 'string' || typeof submitted !== 'string') return false;
  if (!expected || !submitted) return false;
  const expectedBuffer = Buffer.from(expected, 'utf8');
  const submittedBuffer = Buffer.from(submitted, 'utf8');
  if (expectedBuffer.length !== submittedBuffer.length) return false;
  return crypto.timingSafeEqual(expectedBuffer, submittedBuffer);
}

function ensureCsrfToken(req, res, next) {
  if (req.session && !req.session.csrfToken) {
    req.session.csrfToken = generateCsrfToken();
  }
  if (res && res.locals) {
    res.locals.csrfToken = req.session?.csrfToken || '';
  }
  return next();
}

function verifyCsrfToken(req, res, next) {
  if (SAFE_METHODS.has(String(req.method || 'GET').toUpperCase())) {
    return next();
  }

  const submittedToken = req.headers?.['x-csrf-token'] || req.body?._csrf;
  if (!tokensMatch(req.session?.csrfToken, submittedToken)) {
    if (isApiRequest(req)) {
      return res.status(403).json({
        success: false,
        message: INVALID_CSRF_MESSAGE
      });
    }
    return res.status(403).send(INVALID_CSRF_MESSAGE);
  }

  return next();
}

module.exports = {
  generateCsrfToken,
  ensureCsrfToken,
  verifyCsrfToken
};
