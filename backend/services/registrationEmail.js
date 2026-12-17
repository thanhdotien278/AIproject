const fs = require('fs').promises;
const path = require('path');
const nodemailer = require('nodemailer');
const { resolveStoredDocumentPath } = require('../middleware/conferenceDocumentUpload');

const DOCUMENTS_URL = 'https://www.dropbox.com/scl/fo/0nw2t52pl79wcw265sbwt/AOd0TgYzqKsF-F_GVh7VtAM?rlkey=bwhbinla2xy225l2pad63nrk0&st=cfehaqz2&dl=0';
const DEFAULT_REGISTRATION_FIELDS = ['name', 'email', 'phone'];

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const transporter = nodemailer.createTransport({
  service: process.env.EMAIL_SERVICE || 'gmail',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS
  }
});

function isRegistrationEmailConfigured() {
  return Boolean(process.env.EMAIL_USER && process.env.EMAIL_PASS);
}

async function getRegistrationEmailAttachments(conference = null) {
  const attachments = [];

  if (conference && Array.isArray(conference.documents) && conference.documents.length > 0) {
    for (const doc of conference.documents) {
      const filePath = resolveStoredDocumentPath(doc?.storedName);
      if (!filePath) continue;
      try {
        await fs.access(filePath);
        attachments.push({
          filename: doc.originalName || path.basename(filePath),
          path: filePath,
          ...(doc.mimeType ? { contentType: doc.mimeType } : {})
        });
      } catch (accessError) {
        if (accessError.code !== 'ENOENT') {
          console.error('Error accessing conference document:', accessError);
        }
      }
    }
    return attachments;
  }

  const downloadsPath = path.join(__dirname, '../../frontend/public/downloads');

  try {
    const files = await fs.readdir(downloadsPath);
    files.forEach(file => {
      if (file !== '.gitignore' && file !== '.DS_Store') {
        attachments.push({
          filename: file,
          path: path.join(downloadsPath, file)
        });
      }
    });
  } catch (attachError) {
    if (attachError.code !== 'ENOENT') {
      console.error('Error reading attachments directory:', attachError);
    }
  }

  return attachments;
}

function buildRegistrationConfirmationEmail(participant, conference, options = {}) {
  const registrationFields = options.registrationFields || conference.registrationFields || DEFAULT_REGISTRATION_FIELDS;
  const attachments = options.attachments || [];
  const conferenceDocs = Array.isArray(conference?.documents) ? conference.documents : [];
  const documentsSectionHtml = conferenceDocs.length > 0
    ? `
        <p><strong>Tài liệu hội nghị đính kèm:</strong></p>
        <ul>
          ${conferenceDocs.map(doc => `<li>${escapeHtml(doc.originalName || doc.storedName)}</li>`).join('')}
        </ul>
      `
    : `
        <p><strong>Link để tải tài liệu hội nghị:</strong><br>
        <a href="${DOCUMENTS_URL}" target="_blank" style="color: #007bff; text-decoration: none;">
        Tài liệu hội nghị - Dropbox
        </a></p>
      `;

  return {
    from: process.env.EMAIL_USER,
    to: participant.email,
    subject: `Xác nhận đăng ký tham dự ${conference.name}`,
    html: `
        <p>Kính gửi Ông/Bà ${participant.name},</p>
        <p>Chúng tôi xác nhận bạn đã đăng ký thành công tham dự hội nghị <strong>${conference.name}</strong>.</p>
        <p><strong>Thông tin đăng ký của bạn:</strong></p>
        <ul>
          <li>Họ và tên: ${participant.name}</li>
          <li>Email: ${participant.email}</li>
          <li>Điện thoại: ${participant.phone}</li>
          ${registrationFields.includes('workunit') && participant.workunit ? `<li>Đơn vị công tác: ${participant.workunit}</li>` : ''}
          ${registrationFields.includes('rank') && participant.rank ? `<li>Cấp bậc: ${participant.rank}</li>` : ''}
          ${registrationFields.includes('academic') && participant.academic ? `<li>Học hàm/Học vị: ${participant.academic}</li>` : ''}
          ${registrationFields.includes('position') && participant.position ? `<li>Chức vụ: ${participant.position}</li>` : ''}
          ${registrationFields.includes('speciality') && participant.speciality ? `<li>Chuyên ngành: ${participant.speciality}</li>` : ''}
          ${registrationFields.includes('targetAudience') && participant.targetAudience ? `<li>Đối tượng: ${participant.targetAudience}</li>` : ''}
          ${registrationFields.includes('address') && participant.address ? `<li>Địa chỉ: ${participant.address}</li>` : ''}
          ${registrationFields.includes('age') && participant.age ? `<li>Tuổi: ${participant.age}</li>` : ''}
          ${registrationFields.includes('business') && participant.business ? `<li>Lĩnh vực: ${participant.business}</li>` : ''}
          ${registrationFields.includes('nationality') && participant.nationality ? `<li>Quốc tịch: ${participant.nationality}</li>` : ''}
          ${registrationFields.includes('role') && participant.role ? `<li>Vai trò tham dự: ${participant.role}</li>` : ''}
          ${registrationFields.includes('speech') ? `<li>Đăng ký phát biểu: ${participant.speech ? 'Có' : 'Không'}</li>` : ''}
          ${registrationFields.includes('lunch') ? `<li>Đăng ký ăn trưa: ${participant.lunch ? 'Có' : 'Không'}</li>` : ''}
          ${registrationFields.includes('dinner') ? `<li>Đăng ký ăn tối: ${participant.dinner ? 'Có' : 'Không'}</li>` : ''}
          ${registrationFields.includes('transport') ? `<li>Đăng ký xe đưa đón: ${participant.transport ? 'Có' : 'Không'}</li>` : ''}
          ${registrationFields.includes('qime') ? `<li>Đã cài Qime: ${participant.qime ? 'Có' : 'Không'}</li>` : ''}
          ${registrationFields.includes('feedback') && participant.feedback ? `<li>Góp ý: ${participant.feedback}</li>` : ''}
          ${registrationFields.includes('questions') && participant.questions ? `<li>Câu hỏi cho BTC: ${participant.questions}</li>` : ''}
          ${registrationFields.includes('source') && participant.source ? `<li>Nguồn biết đến hội nghị: ${participant.source}</li>` : ''}
        </ul>
        <p>Chúng tôi rất mong được đón tiếp bạn tại sự kiện.</p>
        ${attachments.length > 0 ? '<p><strong>Vui lòng kiểm tra các tài liệu quan trọng được đính kèm trong email này.</strong></p>' : ''}
        ${documentsSectionHtml}
        <p>Trân trọng,<br>Ban tổ chức ${conference.name}</p>
      `,
    attachments
  };
}

async function sendRegistrationConfirmationEmail(participant, conference, options = {}) {
  if (!isRegistrationEmailConfigured()) {
    const error = new Error('Email not configured. Please set EMAIL_USER and EMAIL_PASS in .env');
    error.code = 'EMAIL_NOT_CONFIGURED';
    throw error;
  }

  const attachments = options.attachments || await getRegistrationEmailAttachments(conference);
  const mailOptions = buildRegistrationConfirmationEmail(participant, conference, {
    ...options,
    attachments
  });

  return transporter.sendMail(mailOptions);
}

module.exports = {
  buildRegistrationConfirmationEmail,
  getRegistrationEmailAttachments,
  isRegistrationEmailConfigured,
  sendRegistrationConfirmationEmail
};
