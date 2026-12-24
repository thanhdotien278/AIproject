const fs = require('fs');
const path = require('path');
const ejs = require('ejs');
const mongoose = require('mongoose');

const Conference = require('../backend/models/Conference');
const Participant = require('../backend/models/Participant');
const { createConferenceWizard } = require('../frontend/public/js/conference-wizard');

const CONFERENCES_VIEW_PATH = path.join(
  __dirname,
  '..',
  'frontend',
  'views',
  'admin',
  'conferences.ejs'
);

function renderConferencesHtml(locals = {}) {
  const rawTemplate = fs.readFileSync(CONFERENCES_VIEW_PATH, 'utf8');
  return ejs.render(
    rawTemplate,
    {
      contentFor: () => '',
      conferences: [],
      locations: [],
      participantCountByCode: {},
      success_msg: [],
      error_msg: [],
      error: [],
      ...locals
    },
    { filename: CONFERENCES_VIEW_PATH }
  );
}

describe('Conferences clarify: Wizard Navigation, Step 1 Streamlining & Dirty Guard (F6)', () => {
  const rawTemplate = fs.readFileSync(CONFERENCES_VIEW_PATH, 'utf8');
  const html = renderConferencesHtml();

  test('groups 3 numbered required steps separately from 2 icon-badged optional sections', () => {
    expect(html).toContain('Bắt buộc (3 bước)');
    expect(html).toContain('Tùy chọn bổ sung');

    expect(html).toContain('data-step-number="1"');
    expect(html).toContain('data-step-number="2"');
    expect(html).toContain('data-step-number="3"');
    expect(html).not.toContain('data-step-number="4"');
    expect(html).not.toContain('data-step-number="5"');

    expect(html).toContain('data-optional-icon="documents"');
    expect(html).toContain('data-optional-icon="speakers"');

    const wizard = createConferenceWizard();
    expect(wizard.getState().stepLabel).toBe('Bước 1 / 3');
    wizard.goNext();
    expect(wizard.getState().stepLabel).toBe('Bước 2 / 3');
    wizard.goNext();
    expect(wizard.getState().stepLabel).toBe('Bước 3 / 3');
    wizard.goToTab('documents');
    expect(wizard.getState().stepLabel).toBe('Tùy chọn • Tài liệu đính kèm');
    wizard.goToTab('speakers');
    expect(wizard.getState().stepLabel).toBe('Tùy chọn • Diễn giả');
  });

  test('renders #conference-prev-btn (Quay lại) in modal footer wired to conferenceWizard.goPrev()', () => {
    expect(html).toMatch(/<button type="button" id="conference-prev-btn"[^>]*>Quay lại<\/button>/);
    expect(rawTemplate).toContain("const prevStepBtn = document.getElementById('conference-prev-btn');");
    expect(rawTemplate).toContain("prevStepBtn.classList.toggle('hidden', !state.canGoPrev);");
    expect(rawTemplate).toContain('conferenceWizard.goPrev()');
  });

  test('collapses Step 1 secondary background & description fields inside native <details id="conference-step1-advanced">', () => {
    const detailsMatch = html.match(
      /<details id="conference-step1-advanced"[\s\S]*?<\/details>/
    );
    expect(detailsMatch).not.toBeNull();
    const detailsHtml = detailsMatch[0];

    expect(detailsHtml).toContain('Tùy chọn bổ sung: Hình nền trang chủ &amp; Mô tả');
    expect(detailsHtml).toContain('id="conference-background-input"');
    expect(detailsHtml).toContain('id="description"');
    expect(detailsHtml).not.toContain('id="max-attendees"');

    // Collapsed on Create, auto-opened on Edit when background or description exists
    expect(rawTemplate).toContain('step1AdvancedDetails.open = false;');
    expect(rawTemplate).toContain(
      'step1AdvancedDetails.open = Boolean(conf.backgroundImageUrl || (conf.description && String(conf.description).trim()));'
    );
  });

  test('guards unsaved changes with inline #conference-discard-confirm bar instead of window.confirm', () => {
    expect(html).toContain('id="conference-modal" data-static-backdrop="true"');
    expect(html).toContain('id="conference-discard-confirm"');
    expect(html).toContain('Bạn có thay đổi chưa lưu. Đóng mà không lưu?');
    expect(html).toContain('id="conference-discard-continue-btn"');
    expect(html).toContain('Tiếp tục chỉnh sửa');
    expect(html).toContain('id="conference-discard-confirm-btn"');
    expect(html).toContain('Bỏ thay đổi');

    expect(rawTemplate).toContain('let isConferenceFormDirty = false;');
    expect(rawTemplate).toContain('const requestCloseModal = () => {');
    expect(rawTemplate).toContain('if (isSavingConference) return;');
    expect(rawTemplate).toContain('if (!isConferenceFormDirty)');
    expect(rawTemplate).toContain('showDiscardConfirm();');
    expect(rawTemplate).not.toMatch(/\b(?:window\.)?confirm\s*\(/);
  });
});

describe('Conferences clarify: Multi-org Copy & Non-blocking targetAudience (F9)', () => {
  const rawTemplate = fs.readFileSync(CONFERENCES_VIEW_PATH, 'utf8');
  const html = renderConferencesHtml();

  test('eliminates dev URLs, technical file paths, internal Qime label, and local-org placeholders', () => {
    expect(html).not.toContain('localhost:3100');
    expect(html).not.toContain('/images/backdrop.jpg');
    expect(html).not.toContain('Qime');
    expect(html).not.toContain('khách tham quan');
    expect(html).not.toContain('HVQY-hoinghi');
    expect(html).not.toContain('Học viện Quân y');
    expect(html).not.toContain('Y dược học Quân sự');
    expect(html).not.toContain('160 Phùng Hưng');

    expect(html).toContain('Thay thế ảnh nền màn hình chiếu trang chủ (/)');
    expect(html).toContain('Ảnh nền mặc định của hệ thống');
    expect(html).toContain('Khung giờ / buổi tham dự');
    expect(html).toContain('Tài liệu đính kèm gửi đại biểu');
    expect(html).toContain('email xác nhận gửi đại biểu');
  });

  test('makes Step 2 targetAudience optional with neutral presets and custom org group input', () => {
    expect(html).toContain('Không giới hạn (mọi đại biểu)');
    expect(html).toContain('value="Cán bộ / Nhân sự"');
    expect(html).toContain('value="Chuyên gia / Báo cáo viên"');
    expect(html).toContain('value="Học viên / Sinh viên"');
    expect(html).toContain('value="Khách mời"');
    expect(html).toContain('id="custom-target-audience-input"');
    expect(html).toContain('id="add-custom-audience-btn"');
    expect(html).toContain('id="custom-target-audience-list"');

    // Does not force checking at least 1 military audience group to pass Step 2
    expect(rawTemplate).not.toContain('Vui lòng chọn ít nhất 1 đối tượng tham dự.');
    expect(html).not.toContain('value="Sĩ quan"');
    expect(html).not.toContain('value="Quân nhân chuyên nghiệp"');
  });

  test('Conference and Participant models accept empty, custom, and legacy targetAudience values', () => {
    const baseConference = {
      code: 'ORG1',
      name: 'Hội nghị Đa tổ chức',
      startDate: new Date('2026-09-10T00:00:00.000Z'),
      endDate: new Date('2026-09-10T00:00:00.000Z'),
      time: '08:00 - 11:30',
      location: new mongoose.Types.ObjectId(),
      maxAttendees: 150
    };

    // 0 target audiences (open to all)
    const openConf = new Conference({ ...baseConference, targetAudience: [] });
    expect(openConf.validateSync()).toBeUndefined();
    expect(openConf.targetAudience).toEqual([]);

    // Custom multi-org audience groups
    const customConf = new Conference({
      ...baseConference,
      code: 'ORG2',
      targetAudience: ['Cán bộ / Nhân sự', 'Bác sĩ nội trú', 'Đối tác doanh nghiệp']
    });
    expect(customConf.validateSync()).toBeUndefined();
    expect(customConf.targetAudience).toEqual([
      'Cán bộ / Nhân sự',
      'Bác sĩ nội trú',
      'Đối tác doanh nghiệp'
    ]);

    // Legacy military groups stay 100% backward compatible
    const legacyConf = new Conference({
      ...baseConference,
      code: 'ORG3',
      targetAudience: ['Sĩ quan', 'Học viên']
    });
    expect(legacyConf.validateSync()).toBeUndefined();

    // Participant accepts custom and legacy audience values
    const customParticipant = new Participant({
      participantId: '0001',
      conferenceCode: 'ORG2',
      name: 'Nguyễn Văn A',
      email: 'a@example.org',
      phone: '0912345678',
      targetAudience: 'Bác sĩ nội trú'
    });
    expect(customParticipant.validateSync()).toBeUndefined();

    const legacyParticipant = new Participant({
      participantId: '0002',
      conferenceCode: 'ORG3',
      name: 'Trần Văn B',
      email: 'b@example.org',
      phone: '0912345679',
      targetAudience: 'Sĩ quan'
    });
    expect(legacyParticipant.validateSync()).toBeUndefined();
  });

  test('adminController.createConference normalizes empty and custom targetAudience arrays cleanly', async () => {
    jest.resetModules();

    let savedConferenceDoc = null;
    const MockConference = jest.fn().mockImplementation((payload) => {
      savedConferenceDoc = payload;
      return {
        ...payload,
        save: jest.fn().mockResolvedValue(true)
      };
    });
    MockConference.findOne = jest.fn().mockResolvedValue(null);

    jest.doMock('../backend/models/Conference', () => MockConference);

    try {
      const adminController = require('../backend/controllers/adminController');
      const res = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn().mockReturnThis()
      };

      // Case 1: 0 targetAudience selected (undefined) -> saves []
      await adminController.createConference(
        {
          body: {
            code: 'OPN1',
            name: 'Hội nghị Mở',
            startDate: '2026-10-01',
            endDate: '2026-10-01',
            time: '08:00 - 11:30',
            location: new mongoose.Types.ObjectId().toString(),
            maxAttendees: '100',
            expectedParticipants: '0'
          },
          files: {},
          flash: jest.fn()
        },
        res
      );

      expect(res.status).toHaveBeenCalledWith(201);
      expect(savedConferenceDoc.targetAudience).toEqual([]);

      // Case 2: custom + duplicate + whitespace targetAudience -> trims & deduplicates
      await adminController.createConference(
        {
          body: {
            code: 'CST1',
            name: 'Hội nghị Tùy chỉnh',
            startDate: '2026-10-02',
            endDate: '2026-10-02',
            time: '08:00 - 11:30',
            location: new mongoose.Types.ObjectId().toString(),
            maxAttendees: '100',
            expectedParticipants: '0',
            targetAudience: ['  Khách mời  ', '', 'Đối tác', 'Khách mời']
          },
          files: {},
          flash: jest.fn()
        },
        res
      );

      expect(savedConferenceDoc.targetAudience).toEqual(['Khách mời', 'Đối tác']);
    } finally {
      jest.resetModules();
      jest.dontMock('../backend/models/Conference');
    }
  });
});

describe('Conferences clarify: QR WiFi plain copy & collapsible CIDR guidance (F4)', () => {
  const rawTemplate = fs.readFileSync(CONFERENCES_VIEW_PATH, 'utf8');
  const html = renderConferencesHtml();

  test('uses plain event-operations WiFi copy outside the advanced accordion and keeps technical CIDR guidance inside <details id="qr-wifi-advanced">', () => {
    expect(html).toContain('Chỉ cho phép đại biểu đang kết nối WiFi hội trường');
    expect(html).toContain('id="qr-wifi-name"');
    expect(html).toContain('id="qr-wifi-name-error"');

    const detailsMatch = html.match(/<details id="qr-wifi-advanced"[\s\S]*?<\/details>/);
    expect(detailsMatch).not.toBeNull();
    const detailsHtml = detailsMatch[0];

    expect(detailsHtml).toContain('Cấu hình mạng nâng cao (dành cho kỹ thuật)');
    expect(detailsHtml).toContain('focus-visible:ring-2');
    expect(detailsHtml).toContain('id="qr-allowed-ips"');
    expect(detailsHtml).toContain('id="qr-allowed-ips-error"');
    expect(detailsHtml).toContain('id="use-current-ip-btn"');
    expect(detailsHtml).toContain('192.168.1.0/24');
    expect(detailsHtml).toContain('LAN');
    expect(detailsHtml).toContain('IP public');
    expect(detailsHtml).toContain('cloud');

    // Keep technical jargon tucked inside <details>, not exposed in the primary WiFi card copy
    const wifiCardMatch = html.match(/<div id="qr-wifi-card"[\s\S]*?<\/details>/);
    expect(wifiCardMatch).not.toBeNull();
    const outsideDetailsHtml = wifiCardMatch[0].replace(detailsHtml, '');
    expect(outsideDetailsHtml).not.toContain('192.168.1.0/24');
    expect(outsideDetailsHtml).not.toContain('CIDR');
    expect(outsideDetailsHtml).not.toContain('LAN');
    expect(outsideDetailsHtml).not.toContain('IP public');
    expect(outsideDetailsHtml).not.toContain('cloud');

    // Auto-opens accordion when editing existing allowedIps or when validation fails
    expect(rawTemplate).toContain('qrWifiAdvancedDetails.open = Boolean(qrAllowedIpsInput && qrAllowedIpsInput.value.trim());');
    expect(rawTemplate).toContain('if (qrWifiAdvancedDetails) qrWifiAdvancedDetails.open = true;');
  });
});
