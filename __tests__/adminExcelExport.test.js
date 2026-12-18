const fs = require('fs');

describe('adminController exportToExcel', () => {
  beforeEach(() => {
    jest.resetModules();
  });

  test('generates a valid XLSX file using write-excel-file and cleans it up after download', async () => {
    const sampleParticipants = [
      {
        participantId: '0001',
        name: 'Nguyen Van An',
        email: 'an@example.com',
        phone: '0900000001',
        workunit: 'Institute A',
        position: 'Researcher',
        rank: '',
        academic: 'TS.',
        targetAudience: 'Khách mời',
        role: 'Tham dự',
        speech: false,
        lunch: true,
        dinner: false,
        transport: true,
        registrationDate: new Date('2026-06-01T08:00:00.000Z'),
        emailSent: true,
        conferenceCode: 'CONF2026'
      }
    ];

    const sortMock = jest.fn().mockResolvedValue(sampleParticipants);
    const findMock = jest.fn().mockReturnValue({ sort: sortMock });

    jest.doMock('../backend/models/Participant', () => ({ find: findMock }));
    jest.doMock('../backend/models/User', () => ({}));
    jest.doMock('../backend/models/Conference', () => ({}));
    jest.doMock('../backend/models/Location', () => ({}));

    const adminController = require('../backend/controllers/adminController');

    let downloadedPath = null;
    let headerBytes = null;
    let downloadCallback = null;

    const req = { query: { conferenceCode: 'CONF2026' } };
    const res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
      download: jest.fn((filePath, cb) => {
        downloadedPath = filePath;
        const buf = fs.readFileSync(filePath);
        headerBytes = buf.subarray(0, 4);
        downloadCallback = cb;
      })
    };

    await adminController.exportToExcel(req, res);

    expect(findMock).toHaveBeenCalledWith({ conferenceCode: 'CONF2026' });
    expect(res.download).toHaveBeenCalledTimes(1);
    expect(downloadedPath).toMatch(/conference_participants_\d+\.xlsx$/);
    expect(headerBytes.equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]))).toBe(true);

    // Invoke download callback to trigger temp file cleanup
    downloadCallback(null);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(fs.existsSync(downloadedPath)).toBe(false);
  });
});
