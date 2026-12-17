describe('adminController.showDashboard default active conference', () => {
  afterEach(() => {
    jest.resetModules();
    jest.dontMock('../backend/models/Conference');
    jest.dontMock('../backend/models/Participant');
  });

  test('prioritizes isActive conference and filters initial participants by its code', async () => {
    jest.resetModules();

    const conferences = [
      { code: 'NCKH', name: 'Hội nghị NCKH', isActive: false },
      { code: 'YDT1', name: 'Hội nghị YDT1', isActive: true },
    ];
    const filteredParticipants = [
      { _id: 'p1', name: 'Nguyễn Văn A', conferenceCode: 'YDT1', emailSent: true, lunch: true, dinner: false, transport: false, workunit: 'Học viện Quân y' },
    ];

    const sortConferences = jest.fn().mockResolvedValue(conferences);
    const populateConferences = jest.fn().mockReturnValue({ sort: sortConferences });
    const Conference = {
      find: jest.fn().mockReturnValue({ populate: populateConferences }),
    };

    const sortParticipants = jest.fn().mockResolvedValue(filteredParticipants);
    const Participant = {
      find: jest.fn().mockReturnValue({ sort: sortParticipants }),
    };

    jest.doMock('../backend/models/Conference', () => Conference);
    jest.doMock('../backend/models/Participant', () => Participant);

    const adminController = require('../backend/controllers/adminController');
    const req = { session: { username: 'admin' } };
    const res = {
      render: jest.fn(),
      status: jest.fn().mockReturnThis(),
      send: jest.fn(),
    };

    await adminController.showDashboard(req, res);

    expect(Participant.find).toHaveBeenCalledWith({ conferenceCode: 'YDT1' });
    expect(res.render).toHaveBeenCalledWith(
      'admin/dashboard',
      expect.objectContaining({
        selectedConferenceCode: 'YDT1',
        participants: filteredParticipants,
        conferences,
        stats: expect.objectContaining({
          totalParticipants: 1,
          emailSentCount: 1,
          lunchCount: 1,
          hocVienCount: 1,
          donViNgoaiCount: 0,
        }),
      })
    );
  });
});
