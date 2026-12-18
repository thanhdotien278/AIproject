const fs = require('fs');
const os = require('os');
const path = require('path');
const mongoose = require('mongoose');

const Conference = require('../backend/models/Conference');
const {
  CONFERENCE_SPEAKERS_DIR,
  CONFERENCE_SPEAKER_AVATAR_URL_PREFIX,
  MAX_SPEAKER_AVATAR_SIZE_BYTES,
  resolveStoredSpeakerAvatarPath,
  validateUploadedSpeakerAvatarFile
} = require('../backend/middleware/conferenceDocumentUpload');

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
const JPEG_MAGIC = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);

describe('Conference speakers schema', () => {
  const baseConference = {
    code: 'SPK1',
    name: 'Hội nghị Khoa học',
    startDate: new Date('2026-12-20T00:00:00Z'),
    endDate: new Date('2026-12-20T00:00:00Z'),
    time: '08:00 - 11:00',
    location: new mongoose.Types.ObjectId(),
    maxAttendees: 100
  };

  test('defaults speakers to empty array and accepts valid speakers', () => {
    const confDefault = new Conference(baseConference);
    expect(confDefault.speakers).toEqual([]);
    expect(confDefault.validateSync()).toBeUndefined();

    const confWithSpeakers = new Conference({
      ...baseConference,
      speakers: [
        {
          fullName: 'GS.TS. Nguyễn Văn A',
          workUnit: 'Học viện Quân y',
          speechTitle: 'Ứng dụng AI trong Y học',
          speechTime: '08:30 - 09:00',
          speechDate: '2026-12-20',
          avatarUrl: '/uploads/conference-speakers/a.png'
        }
      ]
    });
    expect(confWithSpeakers.validateSync()).toBeUndefined();
    expect(confWithSpeakers.speakers).toHaveLength(1);
    expect(confWithSpeakers.speakers[0].fullName).toBe('GS.TS. Nguyễn Văn A');
    expect(confWithSpeakers.speakers[0].workUnit).toBe('Học viện Quân y');
    expect(confWithSpeakers.speakers[0].speechTitle).toBe('Ứng dụng AI trong Y học');
    expect(confWithSpeakers.speakers[0].speechTime).toBe('08:30 - 09:00');
    expect(confWithSpeakers.speakers[0].speechDate).toBe('2026-12-20');
  });

  test('rejects speaker missing fullName or workUnit', () => {
    const missingName = new Conference({
      ...baseConference,
      speakers: [{ workUnit: 'Bệnh viện 103' }]
    });
    expect(missingName.validateSync()).toBeDefined();

    const missingUnit = new Conference({
      ...baseConference,
      speakers: [{ fullName: 'TS. Trần Thị B' }]
    });
    expect(missingUnit.validateSync()).toBeDefined();
  });
});

describe('conference speaker avatar validator & path safety', () => {
  let tmpDir;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'conf-spk-test-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  test('accepts genuine PNG/JPEG images and rejects spoofed/SVG/oversized files', async () => {
    const pngPath = path.join(tmpDir, 'avatar.png');
    const jpgPath = path.join(tmpDir, 'avatar.jpg');
    const spoofedPngPath = path.join(tmpDir, 'fake.png');
    const svgPath = path.join(tmpDir, 'icon.svg');

    fs.writeFileSync(pngPath, PNG_MAGIC);
    fs.writeFileSync(jpgPath, JPEG_MAGIC);
    fs.writeFileSync(spoofedPngPath, Buffer.from('<script>alert(1)</script>'));
    fs.writeFileSync(svgPath, Buffer.from('<svg></svg>'));

    const validPng = await validateUploadedSpeakerAvatarFile({
      originalname: 'speaker.png',
      filename: 'stored-1.png',
      path: pngPath,
      size: PNG_MAGIC.length
    });
    expect(validPng.valid).toBe(true);
    expect(validPng.avatarUrl).toBe(`${CONFERENCE_SPEAKER_AVATAR_URL_PREFIX}stored-1.png`);

    const validJpg = await validateUploadedSpeakerAvatarFile({
      originalname: 'speaker.jpg',
      filename: 'stored-2.jpg',
      path: jpgPath,
      size: JPEG_MAGIC.length
    });
    expect(validJpg.valid).toBe(true);

    const fakeResult = await validateUploadedSpeakerAvatarFile({
      originalname: 'fake.png',
      filename: 'stored-fake.png',
      path: spoofedPngPath,
      size: 25
    });
    expect(fakeResult.valid).toBe(false);

    const svgResult = await validateUploadedSpeakerAvatarFile({
      originalname: 'icon.svg',
      filename: 'stored-icon.svg',
      path: svgPath,
      size: 11
    });
    expect(svgResult.valid).toBe(false);

    const oversizedResult = await validateUploadedSpeakerAvatarFile({
      originalname: 'big.png',
      filename: 'stored-big.png',
      path: pngPath,
      size: MAX_SPEAKER_AVATAR_SIZE_BYTES + 1
    });
    expect(oversizedResult.valid).toBe(false);
  });

  test('prevents path traversal in resolveStoredSpeakerAvatarPath', () => {
    expect(resolveStoredSpeakerAvatarPath('/uploads/conference-speakers/abc.png'))
      .toBe(path.join(CONFERENCE_SPEAKERS_DIR, 'abc.png'));
    expect(resolveStoredSpeakerAvatarPath('/uploads/conference-speakers/../secret.png')).toBeNull();
    expect(resolveStoredSpeakerAvatarPath('/etc/passwd')).toBeNull();
    expect(resolveStoredSpeakerAvatarPath('..\\secret.png')).toBeNull();
    expect(resolveStoredSpeakerAvatarPath('')).toBeNull();
  });
});

describe('adminController conference speakers lifecycle', () => {
  afterEach(() => {
    jest.resetModules();
    jest.dontMock('../backend/models/Participant');
    jest.dontMock('../backend/models/User');
    jest.dontMock('../backend/models/Conference');
    jest.dontMock('../backend/models/Location');
    jest.dontMock('nodemailer');
    jest.dontMock('write-excel-file/universal');
  });

  test('saves speakers with uploaded avatars on create and cleans up files on duplicate code or missing fields', async () => {
    jest.resetModules();
    fs.mkdirSync(CONFERENCE_SPEAKERS_DIR, { recursive: true });
    const avatar1 = `test-spk-create-${Date.now()}-1.png`;
    const avatar2 = `test-spk-create-${Date.now()}-2.png`;
    const avatar1Path = path.join(CONFERENCE_SPEAKERS_DIR, avatar1);
    const avatar2Path = path.join(CONFERENCE_SPEAKERS_DIR, avatar2);
    fs.writeFileSync(avatar1Path, PNG_MAGIC);
    fs.writeFileSync(avatar2Path, PNG_MAGIC);

    try {
      const savedConferences = [];
      const ConferenceMock = jest.fn().mockImplementation((data) => {
        const instance = {
          ...data,
          save: jest.fn().mockResolvedValue()
        };
        savedConferences.push(instance);
        return instance;
      });
      ConferenceMock.findOne = jest.fn()
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ code: 'DUP1' });

      jest.doMock('../backend/models/Participant', () => ({}));
      jest.doMock('../backend/models/User', () => ({}));
      jest.doMock('../backend/models/Conference', () => ConferenceMock);
      jest.doMock('../backend/models/Location', () => ({}));
      jest.doMock('nodemailer', () => ({ createTransport: jest.fn(() => ({})) }));
      jest.doMock('write-excel-file/universal', () => jest.fn());

      const adminController = require('../backend/controllers/adminController');

      const res1 = { status: jest.fn().mockReturnThis(), json: jest.fn() };
      await adminController.createConference({
        body: {
          code: 'SPK1',
          name: 'Hội nghị Diễn giả',
          startDate: '2026-12-20',
          endDate: '2026-12-20',
          time: '08:00 - 11:00',
          location: '507f1f77bcf86cd799439011',
          targetAudience: ['Sĩ quan'],
          speakersPayload: JSON.stringify([
            {
              fullName: 'GS.TS. Nguyễn Văn A',
              workUnit: 'Học viện Quân y',
              speechTitle: 'Báo cáo khai mạc',
              speechTime: '08:00 - 08:30',
              speechDate: '2026-12-20',
              avatarFileIndex: 0
            }
          ])
        },
        files: {
          documents: [],
          speakerAvatars: [{
            path: avatar1Path,
            filename: avatar1,
            validatedAvatarUrl: `${CONFERENCE_SPEAKER_AVATAR_URL_PREFIX}${avatar1}`
          }]
        },
        flash: jest.fn()
      }, res1);

      expect(res1.status).toHaveBeenCalledWith(201);
      expect(savedConferences[0].speakers).toEqual([
        {
          fullName: 'GS.TS. Nguyễn Văn A',
          workUnit: 'Học viện Quân y',
          speechTitle: 'Báo cáo khai mạc',
          speechTime: '08:00 - 08:30',
          speechDate: '2026-12-20',
          avatarUrl: `${CONFERENCE_SPEAKER_AVATAR_URL_PREFIX}${avatar1}`
        }
      ]);

      const resDup = { status: jest.fn().mockReturnThis(), json: jest.fn() };
      await adminController.createConference({
        body: {
          code: 'DUP1',
          name: 'Hội nghị trùng',
          startDate: '2026-12-20',
          endDate: '2026-12-20',
          time: '08:00 - 11:00',
          location: '507f1f77bcf86cd799439011',
          speakersPayload: JSON.stringify([
            { fullName: 'TS. Lê Thị B', workUnit: 'Bệnh viện 108', avatarFileIndex: 0 }
          ])
        },
        files: {
          documents: [],
          speakerAvatars: [{
            path: avatar2Path,
            filename: avatar2,
            validatedAvatarUrl: `${CONFERENCE_SPEAKER_AVATAR_URL_PREFIX}${avatar2}`
          }]
        },
        flash: jest.fn()
      }, resDup);

      expect(resDup.status).toHaveBeenCalledWith(400);
      expect(fs.existsSync(avatar2Path)).toBe(false);

      // Invalid speechDate (e.g. 2026-02-31) must fail and clean up uploaded avatar
      const avatar3 = `test-spk-invalid-date-${Date.now()}.png`;
      const avatar3Path = path.join(CONFERENCE_SPEAKERS_DIR, avatar3);
      fs.writeFileSync(avatar3Path, PNG_MAGIC);
      const resInvalidDate = { status: jest.fn().mockReturnThis(), json: jest.fn() };
      await adminController.createConference({
        body: {
          code: 'SPK9',
          name: 'Hội nghị Ngày sai',
          startDate: '2026-12-20',
          endDate: '2026-12-20',
          time: '08:00 - 11:00',
          location: '507f1f77bcf86cd799439011',
          speakersPayload: JSON.stringify([
            { fullName: 'TS. Lê Thị B', workUnit: 'Bệnh viện 108', speechDate: '2026-02-31', avatarFileIndex: 0 }
          ])
        },
        files: {
          documents: [],
          speakerAvatars: [{
            path: avatar3Path,
            filename: avatar3,
            validatedAvatarUrl: `${CONFERENCE_SPEAKER_AVATAR_URL_PREFIX}${avatar3}`
          }]
        },
        flash: jest.fn()
      }, resInvalidDate);
      expect(resInvalidDate.status).toHaveBeenCalledWith(400);
      expect(fs.existsSync(avatar3Path)).toBe(false);
    } finally {
      if (fs.existsSync(avatar1Path)) fs.unlinkSync(avatar1Path);
      if (fs.existsSync(avatar2Path)) fs.unlinkSync(avatar2Path);
    }
  });

  test('preserves speakers when speakersPayload omitted, removes replaced avatars on update, and deletes avatars on deleteConference', async () => {
    jest.resetModules();
    fs.mkdirSync(CONFERENCE_SPEAKERS_DIR, { recursive: true });
    const oldAvatar = `test-spk-old-${Date.now()}.png`;
    const keptAvatar = `test-spk-kept-${Date.now()}.png`;
    const newAvatar = `test-spk-new-${Date.now()}.png`;
    const oldAvatarPath = path.join(CONFERENCE_SPEAKERS_DIR, oldAvatar);
    const keptAvatarPath = path.join(CONFERENCE_SPEAKERS_DIR, keptAvatar);
    const newAvatarPath = path.join(CONFERENCE_SPEAKERS_DIR, newAvatar);
    fs.writeFileSync(oldAvatarPath, PNG_MAGIC);
    fs.writeFileSync(keptAvatarPath, PNG_MAGIC);
    fs.writeFileSync(newAvatarPath, PNG_MAGIC);

    try {
      const conferenceDoc = {
        _id: '507f1f77bcf86cd799439011',
        code: 'SPK2',
        name: 'Hội nghị B',
        startDate: new Date('2026-12-20'),
        endDate: new Date('2026-12-20'),
        time: '08:00 - 11:00',
        location: '507f1f77bcf86cd799439012',
        maxAttendees: 100,
        documents: [],
        speakers: [
          {
            _id: 'spk-1',
            fullName: 'PGS.TS. Phạm Văn C',
            workUnit: 'Đơn vị 1',
            avatarUrl: `${CONFERENCE_SPEAKER_AVATAR_URL_PREFIX}${oldAvatar}`
          },
          {
            _id: 'spk-2',
            fullName: 'TS. Hoàng Thị D',
            workUnit: 'Đơn vị 2',
            avatarUrl: `${CONFERENCE_SPEAKER_AVATAR_URL_PREFIX}${keptAvatar}`
          }
        ],
        save: jest.fn().mockResolvedValue()
      };

      const ConferenceMock = {
        findById: jest.fn().mockResolvedValue(conferenceDoc),
        findByIdAndDelete: jest.fn().mockResolvedValue(conferenceDoc)
      };
      const ParticipantMock = {
        countDocuments: jest.fn().mockResolvedValue(0)
      };

      jest.doMock('../backend/models/Participant', () => ParticipantMock);
      jest.doMock('../backend/models/User', () => ({}));
      jest.doMock('../backend/models/Conference', () => ConferenceMock);
      jest.doMock('../backend/models/Location', () => ({}));
      jest.doMock('nodemailer', () => ({ createTransport: jest.fn(() => ({})) }));
      jest.doMock('write-excel-file/universal', () => jest.fn());

      const adminController = require('../backend/controllers/adminController');

      // 1. Update without speakersPayload keeps existing speakers intact
      const resNoPayload = { status: jest.fn().mockReturnThis(), json: jest.fn() };
      await adminController.updateConference({
        params: { id: '507f1f77bcf86cd799439011' },
        body: { name: 'Hội nghị B' },
        files: { documents: [], speakerAvatars: [] },
        flash: jest.fn()
      }, resNoPayload);
      expect(resNoPayload.status).toHaveBeenCalledWith(200);
      expect(conferenceDoc.speakers).toHaveLength(2);
      expect(fs.existsSync(oldAvatarPath)).toBe(true);

      // 2. Update replacing spk-1's avatar and keeping spk-2 removes oldAvatar from disk
      const resUpdateSpeakers = { status: jest.fn().mockReturnThis(), json: jest.fn() };
      await adminController.updateConference({
        params: { id: '507f1f77bcf86cd799439011' },
        body: {
          name: 'Hội nghị B',
          speakersPayload: JSON.stringify([
            { id: 'spk-1', fullName: 'PGS.TS. Phạm Văn C', workUnit: 'Đơn vị 1 mới', avatarFileIndex: 0 },
            { id: 'spk-2', fullName: 'TS. Hoàng Thị D', workUnit: 'Đơn vị 2' }
          ])
        },
        files: {
          documents: [],
          speakerAvatars: [{
            path: newAvatarPath,
            filename: newAvatar,
            validatedAvatarUrl: `${CONFERENCE_SPEAKER_AVATAR_URL_PREFIX}${newAvatar}`
          }]
        },
        flash: jest.fn()
      }, resUpdateSpeakers);

      expect(resUpdateSpeakers.status).toHaveBeenCalledWith(200);
      expect(conferenceDoc.speakers[0].avatarUrl).toBe(`${CONFERENCE_SPEAKER_AVATAR_URL_PREFIX}${newAvatar}`);
      expect(conferenceDoc.speakers[1].avatarUrl).toBe(`${CONFERENCE_SPEAKER_AVATAR_URL_PREFIX}${keptAvatar}`);
      expect(fs.existsSync(oldAvatarPath)).toBe(false);
      expect(fs.existsSync(keptAvatarPath)).toBe(true);

      // 3. Delete conference removes remaining speaker avatars
      const resDelete = { status: jest.fn().mockReturnThis(), json: jest.fn() };
      await adminController.deleteConference({
        params: { id: '507f1f77bcf86cd799439011' },
        flash: jest.fn()
      }, resDelete);

      expect(resDelete.status).toHaveBeenCalledWith(200);
      expect(fs.existsSync(newAvatarPath)).toBe(false);
      expect(fs.existsSync(keptAvatarPath)).toBe(false);
    } finally {
      if (fs.existsSync(oldAvatarPath)) fs.unlinkSync(oldAvatarPath);
      if (fs.existsSync(keptAvatarPath)) fs.unlinkSync(keptAvatarPath);
      if (fs.existsSync(newAvatarPath)) fs.unlinkSync(newAvatarPath);
    }
  });
});
