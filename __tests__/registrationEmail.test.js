describe('registration confirmation email', () => {
  beforeEach(() => {
    jest.resetModules();
    jest.doMock('nodemailer', () => ({
      createTransport: jest.fn(() => ({ sendMail: jest.fn() })),
    }));
  });

  afterEach(() => {
    jest.dontMock('nodemailer');
  });

  test('builds the Vietnamese confirmation used by registration and admin sends', () => {
    const { buildRegistrationConfirmationEmail } = require('../backend/services/registrationEmail');

    const email = buildRegistrationConfirmationEmail(
      {
        name: 'Nguyễn Văn A',
        email: 'a@example.com',
        phone: '0900000000',
        workunit: 'Học viện Quân y',
        lunch: true,
      },
      {
        name: 'Hội nghị kiểm thử',
        registrationFields: ['name', 'email', 'phone', 'workunit', 'lunch'],
      },
      { attachments: [{ filename: 'tailieu.pdf', path: '/tmp/tailieu.pdf' }] },
    );

    expect(email.subject).toBe('Xác nhận đăng ký tham dự Hội nghị kiểm thử');
    expect(email.html).toContain('Kính gửi Ông/Bà Nguyễn Văn A');
    expect(email.html).toContain('Đơn vị công tác: Học viện Quân y');
    expect(email.html).toContain('Đăng ký ăn trưa: Có');
    expect(email.html).toContain('Vui lòng kiểm tra các tài liệu quan trọng được đính kèm trong email này.');
    expect(email.html).toContain('Tài liệu hội nghị - Dropbox');
    expect(email.html).not.toContain('Registration Confirmation');
    expect(email.attachments).toHaveLength(1);
  });
});
