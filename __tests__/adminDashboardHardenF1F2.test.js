const fs = require('fs');
const path = require('path');
const ux = require('../frontend/public/js/admin-dashboard-ux');

describe('Admin Dashboard Harden Session 1 (F1 & F2)', () => {
  const dashboardSrc = fs.readFileSync(
    path.join(__dirname, '..', 'frontend', 'views', 'admin', 'dashboard.ejs'),
    'utf8'
  );

  describe('AdminDashboardUX helpers', () => {
    test('clampPageNumber clamps pages safely across boundaries', () => {
      expect(ux.clampPageNumber(3, 0, 25)).toBe(1);
      expect(ux.clampPageNumber(0, 60, 25)).toBe(1);
      expect(ux.clampPageNumber(-2, 60, 25)).toBe(1);
      expect(ux.clampPageNumber(2, 60, 25)).toBe(2);
      expect(ux.clampPageNumber(5, 60, 25)).toBe(3);
      expect(ux.clampPageNumber('abc', 60, 25)).toBe(1);
      expect(ux.clampPageNumber(2, 60, 0)).toBe(2);
    });

    test('shouldDeferRealtimeTableRender defers when user is interacting or beyond page 1', () => {
      expect(ux.shouldDeferRealtimeTableRender({})).toBe(false);
      expect(ux.shouldDeferRealtimeTableRender({ currentPage: 1 })).toBe(false);
      expect(ux.shouldDeferRealtimeTableRender({ currentPage: 2 })).toBe(true);
      expect(ux.shouldDeferRealtimeTableRender({ isFocusInsideTable: true })).toBe(true);
      expect(ux.shouldDeferRealtimeTableRender({ isModalOpen: true })).toBe(true);
      expect(ux.shouldDeferRealtimeTableRender({ isScrolledIntoTable: true })).toBe(true);
    });

    test('chunkItems splits arrays into bounded batches', () => {
      expect(ux.chunkItems([], 5)).toEqual([]);
      expect(ux.chunkItems(null, 5)).toEqual([]);
      expect(ux.chunkItems([1, 2, 3, 4, 5, 6, 7], 5)).toEqual([
        [1, 2, 3, 4, 5],
        [6, 7],
      ]);
      expect(ux.chunkItems([1, 2, 3], 0)).toEqual([[1, 2, 3]]);
    });
  });

  describe('adminController.sendBulkEmails batch & failedItems support', () => {
    function createRes() {
      return {
        status: jest.fn().mockReturnThis(),
        json: jest.fn(),
      };
    }

    function loadController({ participants = [], conference = { code: 'C1', name: 'Conf 1' }, failEmail = null } = {}) {
      jest.resetModules();

      const Participant = {
        find: jest.fn().mockResolvedValue(participants),
      };
      const Conference = {
        findOne: jest.fn().mockResolvedValue(conference),
      };
      const sendRegistrationConfirmationEmail = jest.fn(async (participant) => {
        if (failEmail && participant.email === failEmail) {
          throw new Error('RAW_SMTP_535_SECRET');
        }
        return { messageId: 'ok' };
      });

      jest.doMock('../backend/models/Participant', () => Participant);
      jest.doMock('../backend/models/Conference', () => Conference);
      jest.doMock('../backend/services/registrationEmail', () => ({
        isRegistrationEmailConfigured: jest.fn(() => true),
        sendRegistrationConfirmationEmail,
      }));

      const controller = require('../backend/controllers/adminController');
      return { controller, Participant, sendRegistrationConfirmationEmail };
    }

    afterEach(() => {
      jest.dontMock('../backend/models/Participant');
      jest.dontMock('../backend/models/Conference');
      jest.dontMock('../backend/services/registrationEmail');
    });

    test('rejects with 400 when participantIds array has no valid ObjectIds', async () => {
      const { controller, Participant } = loadController();
      const res = createRes();

      await controller.sendBulkEmails({ body: { conferenceCode: 'C1', participantIds: ['bad-id', ''] } }, res);

      expect(Participant.find).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({
        success: false,
        message: 'Danh sách đại biểu cần gửi email không hợp lệ.',
      });
    });

    test('filters by valid participantIds and returns safe failedItems alongside failedEmails', async () => {
      const id1 = '507f1f77bcf86cd799439011';
      const id2 = '507f1f77bcf86cd799439012';
      const p1 = { _id: id1, name: 'Nguyễn Văn A', email: 'a@example.com', conferenceCode: 'C1', emailSent: false, save: jest.fn().mockResolvedValue() };
      const p2 = { _id: id2, name: 'Trần Thị B', email: 'b@example.com', conferenceCode: 'C1', emailSent: false, save: jest.fn().mockResolvedValue() };
      const { controller, Participant } = loadController({ participants: [p1, p2], failEmail: 'b@example.com' });
      const res = createRes();

      await controller.sendBulkEmails(
        { body: { conferenceCode: 'C1', participantIds: [id1, id2, 'invalid-id', id1] } },
        res
      );

      expect(Participant.find).toHaveBeenCalledWith({
        emailSent: false,
        conferenceCode: 'C1',
        _id: { $in: [id1, id2] },
      });
      expect(p1.emailSent).toBe(true);
      expect(p1.save).toHaveBeenCalled();
      expect(p2.emailSent).toBe(false);
      expect(p2.save).not.toHaveBeenCalled();

      expect(res.status).toHaveBeenCalledWith(200);
      const payload = res.json.mock.calls[0][0];
      expect(payload.sentCount).toBe(1);
      expect(payload.failedCount).toBe(1);
      expect(payload.failedEmails).toEqual(['b@example.com']);
      expect(payload.failedItems).toEqual([
        {
          id: id2,
          name: 'Trần Thị B',
          email: 'b@example.com',
          reason: 'Không thể gửi email xác nhận',
        },
      ]);
      expect(JSON.stringify(payload)).not.toContain('RAW_SMTP_535_SECRET');
    });

    test('remains backward-compatible when participantIds is omitted', async () => {
      const p1 = { _id: '507f1f77bcf86cd799439011', name: 'A', email: 'a@example.com', conferenceCode: 'C1', emailSent: false, save: jest.fn().mockResolvedValue() };
      const { controller, Participant } = loadController({ participants: [p1] });
      const res = createRes();

      await controller.sendBulkEmails({ body: { conferenceCode: 'C1' } }, res);

      expect(Participant.find).toHaveBeenCalledWith({ emailSent: false, conferenceCode: 'C1' });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json.mock.calls[0][0].failedItems).toEqual([]);
    });
  });

  describe('dashboard.ejs F1 & F2 markup and behavior wiring', () => {
    test('F1: exposes deferred realtime updates banner and preserves page on silent refresh', () => {
      expect(dashboardSrc).toContain('id="realtime-updates-banner"');
      expect(dashboardSrc).toContain('id="apply-realtime-updates-btn"');
      expect(dashboardSrc).toContain('UX.clampPageNumber');
      expect(dashboardSrc).toContain('UX.shouldDeferRealtimeTableRender');
      expect(dashboardSrc).toContain('currentPage = (conferenceChanged || !silent)');
    });

    test('F2: uses determinate bulk email progress bar, stop button, failed list, and retry action', () => {
      expect(dashboardSrc).toContain('id="bulk-email-progress-bar"');
      expect(dashboardSrc).toContain('role="progressbar"');
      expect(dashboardSrc).not.toMatch(/bg-teal-600 animate-pulse/);
      expect(dashboardSrc).toContain('id="bulk-email-result-summary"');
      expect(dashboardSrc).toContain('id="bulk-email-failed-list"');
      expect(dashboardSrc).toContain('id="retry-failed-bulk-emails-btn"');
      expect(dashboardSrc).toContain('Dừng gửi');
      expect(dashboardSrc).toContain('BULK_EMAIL_BATCH_SIZE = 5');
      expect(dashboardSrc).toContain('participantIds: batch.map(item => item.id)');
    });
  });
});
