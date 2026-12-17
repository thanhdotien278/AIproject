describe('admin send participant email', () => {
  function mockResponse() {
    return {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };
  }

  function loadController({ sendError, emailConfigured = true, participantFindError, conferenceUpdateError } = {}) {
    jest.resetModules();

    const participant = {
      _id: 'participant-mongo-id',
      name: 'Nguyễn Văn A',
      email: 'a@example.com',
      conferenceCode: 'CONF',
      emailSent: false,
      save: jest.fn().mockResolvedValue(),
    };
    const conference = { code: 'CONF', name: 'Hội nghị kiểm thử' };
    const sendRegistrationConfirmationEmail = sendError
      ? jest.fn().mockRejectedValue(sendError)
      : jest.fn().mockResolvedValue({ messageId: 'sent' });

    const Participant = {
      findById: participantFindError
        ? jest.fn().mockRejectedValue(participantFindError)
        : jest.fn().mockResolvedValue(participant),
      find: jest.fn().mockResolvedValue([participant]),
    };
    const Conference = {
      findOne: jest.fn().mockResolvedValue(conference),
      updateMany: conferenceUpdateError
        ? jest.fn().mockRejectedValue(conferenceUpdateError)
        : jest.fn().mockResolvedValue({}),
      find: jest.fn().mockRejectedValue(new Error('SECRET_DB_STACK')),
    };

    jest.doMock('../backend/models/Participant', () => Participant);
    jest.doMock('../backend/models/Conference', () => Conference);
    jest.doMock('../backend/services/registrationEmail', () => ({
      isRegistrationEmailConfigured: jest.fn(() => emailConfigured),
      sendRegistrationConfirmationEmail,
    }));

    const controller = require('../backend/controllers/adminController');
    return { controller, Participant, Conference, participant, conference, sendRegistrationConfirmationEmail };
  }

  afterEach(() => {
    jest.dontMock('../backend/models/Participant');
    jest.dontMock('../backend/models/Conference');
    jest.dontMock('../backend/services/registrationEmail');
  });

  test('loads conference from participant and marks sent after provider success', async () => {
    const { controller, Participant, Conference, participant, conference, sendRegistrationConfirmationEmail } = loadController();
    const res = mockResponse();

    await controller.sendEmail({ params: { participantId: 'participant-mongo-id' } }, res);

    expect(Participant.findById).toHaveBeenCalledWith('participant-mongo-id');
    expect(Conference.findOne).toHaveBeenCalledWith({ code: 'CONF' });
    expect(sendRegistrationConfirmationEmail).toHaveBeenCalledWith(participant, conference);
    expect(participant.emailSent).toBe(true);
    expect(participant.save).toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({ success: true, message: 'Đã gửi email xác nhận thành công.' });
  });

  test('does not mark sent when provider send fails', async () => {
    const { controller, participant, sendRegistrationConfirmationEmail } = loadController({
      sendError: new Error('smtp down: EAUTH 535'),
    });
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const res = mockResponse();

    await controller.sendEmail({ params: { participantId: 'participant-mongo-id' } }, res);

    expect(sendRegistrationConfirmationEmail).toHaveBeenCalled();
    expect(participant.emailSent).toBe(false);
    expect(participant.save).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message: 'Không thể gửi email xác nhận. Vui lòng thử lại hoặc kiểm tra cấu hình máy chủ thư.',
    });
    const payload = res.json.mock.calls[0][0];
    expect(JSON.stringify(payload)).not.toContain('smtp down');
  });

  test('returns Vietnamese 400 without leaking .env or env var names when email is unconfigured', async () => {
    const { controller } = loadController({ emailConfigured: false });

    const singleRes = mockResponse();
    await controller.sendEmail({ params: { participantId: 'participant-mongo-id' } }, singleRes);
    expect(singleRes.status).toHaveBeenCalledWith(400);
    const singlePayload = singleRes.json.mock.calls[0][0];
    expect(singlePayload.success).toBe(false);
    expect(singlePayload.message).toBe(
      'Hệ thống chưa cấu hình máy chủ gửi email. Vui lòng kiểm tra mục Cài Đặt hoặc liên hệ quản trị kỹ thuật.'
    );
    expect(singlePayload.message).not.toMatch(/\.env|EMAIL_USER|EMAIL_PASS/);

    const bulkRes = mockResponse();
    await controller.sendBulkEmails({ body: {} }, bulkRes);
    expect(bulkRes.status).toHaveBeenCalledWith(400);
    const bulkPayload = bulkRes.json.mock.calls[0][0];
    expect(bulkPayload.success).toBe(false);
    expect(bulkPayload.message).toBe(
      'Hệ thống chưa cấu hình máy chủ gửi email. Vui lòng kiểm tra mục Cài Đặt hoặc liên hệ quản trị kỹ thuật.'
    );
    expect(bulkPayload.message).not.toMatch(/\.env|EMAIL_USER|EMAIL_PASS/);
  });

  test('does not leak raw error.message on internal errors', async () => {
    const { controller } = loadController({
      participantFindError: new Error('RAW_MONGO_DETAIL'),
      conferenceUpdateError: new Error('RAW_CONF_DETAIL'),
    });
    jest.spyOn(console, 'error').mockImplementation(() => {});

    const dashRes = mockResponse();
    await controller.getDashboardData({ query: {} }, dashRes);
    expect(dashRes.status).toHaveBeenCalledWith(500);
    expect(dashRes.json).toHaveBeenCalledWith({
      success: false,
      message: 'Không thể tải dữ liệu bảng điều khiển. Vui lòng thử lại.',
    });
    expect(JSON.stringify(dashRes.json.mock.calls[0][0])).not.toContain('SECRET_DB_STACK');

    const confRes = mockResponse();
    await controller.activateConference({ params: { conferenceCode: 'CONF' } }, confRes);
    expect(confRes.status).toHaveBeenCalledWith(500);
    expect(confRes.json).toHaveBeenCalledWith({
      success: false,
      message: 'Không thể mở đăng ký cho hội nghị. Vui lòng thử lại.',
    });
    expect(JSON.stringify(confRes.json.mock.calls[0][0])).not.toContain('RAW_CONF_DETAIL');

    const partRes = mockResponse();
    await controller.updateParticipant(
      { params: { id: '507f1f77bcf86cd799439011' }, body: {} },
      partRes
    );
    expect(partRes.status).toHaveBeenCalledWith(500);
    expect(partRes.json).toHaveBeenCalledWith({
      success: false,
      message: 'Không thể cập nhật thông tin đại biểu. Vui lòng kiểm tra lại dữ liệu và thử lại.',
    });
    expect(JSON.stringify(partRes.json.mock.calls[0][0])).not.toContain('RAW_MONGO_DETAIL');
  });
});
