const fs = require('fs');
const path = require('path');
const ejs = require('ejs');

const Conference = require('../backend/models/Conference');
const Participant = require('../backend/models/Participant');
const Location = require('../backend/models/Location');
const adminController = require('../backend/controllers/adminController');

const CONFERENCES_VIEW_PATH = path.join(
  __dirname,
  '..',
  'frontend',
  'views',
  'admin',
  'conferences.ejs'
);

function renderConferencesTableHtml(locals = {}) {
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

describe('Conferences table compact layout (F1)', () => {
  test('renders 6 compact desktop columns without legacy 9-column headers', () => {
    const html = renderConferencesTableHtml({
      conferences: [
        {
          _id: '64b000000000000000000010',
          name: 'Hội nghị Khoa học Y dược học Quân sự toàn quốc năm 2026 mở rộng',
          code: 'YDT1',
          startDate: new Date('2026-07-01T00:00:00.000Z'),
          endDate: new Date('2026-07-01T10:00:00.000Z'),
          time: '08:00 - 11:30 & 13:30 - 16:30',
          location: { name: 'Hội trường A1 - Khu giảng đường trung tâm' },
          maxAttendees: 200,
          expectedParticipants: 150,
          isActive: true,
          documents: [{ _id: 'doc1' }],
          speakers: [{ _id: 'sp1' }, { _id: 'sp2' }],
          backgroundImageUrl: '/uploads/bg.jpg'
        }
      ],
      participantCountByCode: { YDT1: 42 }
    });

    const tableMatch = html.match(/<table id="conferences-table"[\s\S]*?<\/table>/);
    expect(tableMatch).not.toBeNull();
    const tableHtml = tableMatch[0];

    const headerLabels = Array.from(tableHtml.matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/g)).map((m) =>
      m[1].trim()
    );
    expect(headerLabels).toEqual([
      'Hội Nghị',
      'Mã',
      'Lịch Trình',
      'Địa Điểm',
      'Đăng Ký / Sức Chứa',
      'Thao Tác'
    ]);

    expect(tableHtml).toContain('w-full table-auto');
    expect(tableHtml).toContain('px-4 py-3.5');
    expect(tableHtml).not.toContain('px-6 py-4');
    expect(tableHtml).toContain('whitespace-normal break-words');
    expect(tableHtml).toContain('ux-font-mono');
    expect(tableHtml).toContain('42');
    expect(tableHtml).toContain('200');
    expect(tableHtml).toContain('Dự kiến: 150');
  });

  test('deduplicates same VN calendar day and formats multi-day ranges as dd/mm/yyyy', () => {
    const html = renderConferencesTableHtml({
      conferences: [
        {
          _id: '64b000000000000000000011',
          name: 'Hội nghị 1 ngày',
          code: 'ONE1',
          // Both instants fall on 01/07/2026 in UTC+7 (VN time)
          startDate: new Date('2026-06-30T17:00:00.000Z'),
          endDate: new Date('2026-07-01T16:59:59.000Z'),
          time: '08:00 - 11:30',
          location: { name: 'Hội trường A' },
          maxAttendees: 100,
          expectedParticipants: 0
        },
        {
          _id: '64b000000000000000000012',
          name: 'Hội nghị nhiều ngày',
          code: 'MUL2',
          startDate: new Date('2026-07-05T00:00:00.000Z'),
          endDate: new Date('2026-07-07T00:00:00.000Z'),
          time: '08:00 - 16:30',
          location: { name: 'Hội trường B' },
          maxAttendees: 120,
          expectedParticipants: 0
        }
      ]
    });

    expect(html).toContain('>01/07/2026<');
    expect(html).not.toContain('01/07/2026 – 01/07/2026');
    expect(html).toContain('>05/07/2026 – 07/07/2026<');
    expect(html).not.toContain('Dự kiến: 0');
  });

  test('preserves row data attributes and edit/delete action hooks', () => {
    const html = renderConferencesTableHtml({
      conferences: [
        {
          _id: '64b000000000000000000099',
          name: 'Hội nghị Tim mạch',
          code: 'TM01',
          startDate: new Date('2026-08-09T00:00:00.000Z'),
          endDate: new Date('2026-08-09T00:00:00.000Z'),
          time: '08:30 - 11:30',
          location: null,
          maxAttendees: 80,
          expectedParticipants: 0
        }
      ]
    });

    expect(html).toContain('data-conference-id="64b000000000000000000099"');
    expect(html).toContain('data-conference-name="Hội nghị Tim mạch"');
    expect(html).toMatch(/class="[^"]*edit-conference-btn[^"]*"[^>]*data-id="64b000000000000000000099"/);
    expect(html).toMatch(/class="[^"]*delete-conference-btn[^"]*"[^>]*data-id="64b000000000000000000099"/);
    expect(html).toContain('Chưa có');
  });

  test('shows direct Sửa/Xóa actions alongside registration toggle without Mở QR, Dashboard, or overflow menu', () => {
    const html = renderConferencesTableHtml({
      conferences: [
        {
          _id: '64b000000000000000000123',
          name: 'Hội nghị Distill',
          code: 'DS01',
          startDate: new Date('2026-09-01T00:00:00.000Z'),
          endDate: new Date('2026-09-01T00:00:00.000Z'),
          time: '08:00 - 11:30',
          location: { name: 'Hội trường C' },
          maxAttendees: 100,
          isActive: true
        }
      ],
      userRole: 'admin'
    });

    const tableHtml = html.match(/<table id="conferences-table"[\s\S]*?<\/table>/)?.[0] || '';
    const mobileHtml = html.match(
      /<div id="conferences-mobile-list"[\s\S]*?<\/div>\s*<!-- Add\/Edit Conference Modal/
    )?.[0] || '';

    [tableHtml, mobileHtml].forEach((section) => {
      expect(section).not.toContain('conference-qr-link');
      expect(section).not.toContain('conference-dashboard-link');
      expect(section).not.toContain('conference-action-menu');
      expect(section).toMatch(/class="[^"]*toggle-registration-btn[^"]*"/);
      expect(section).toMatch(/class="[^"]*edit-conference-btn[^"]*"[\s\S]*?>\s*Sửa\s*<\/button>/);
      expect(section).toMatch(/class="[^"]*delete-conference-btn[^"]*"[\s\S]*?>\s*Xóa\s*<\/button>/);
    });

    // Mobile action buttons keep >=44px touch targets
    expect(mobileHtml).toMatch(/class="[^"]*edit-conference-btn[^"]*min-h-\[44px\]/);
    expect(mobileHtml).toMatch(/class="[^"]*delete-conference-btn[^"]*min-h-\[44px\]/);
  });

  test('showConferencesPage aggregates participant counts per conference code', async () => {
    const mockConferences = [
      { _id: '1', code: 'YDT1', name: 'Conf 1' },
      { _id: '2', code: 'YDT2', name: 'Conf 2' }
    ];
    const mockLocations = [{ _id: 'loc1', name: 'Hội trường A1' }];

    const confSort = jest.fn().mockResolvedValue(mockConferences);
    const confPopulate = jest.fn().mockReturnValue({ sort: confSort });
    const confFindSpy = jest.spyOn(Conference, 'find').mockReturnValue({ populate: confPopulate });

    const locSort = jest.fn().mockResolvedValue(mockLocations);
    const locFindSpy = jest.spyOn(Location, 'find').mockReturnValue({ sort: locSort });

    const aggregateSpy = jest
      .spyOn(Participant, 'aggregate')
      .mockResolvedValue([{ _id: 'YDT1', count: 17 }]);

    const req = { session: { username: 'admin' }, flash: jest.fn() };
    const res = { render: jest.fn(), redirect: jest.fn() };

    try {
      await adminController.showConferencesPage(req, res);

      expect(aggregateSpy).toHaveBeenCalledWith([
        { $match: { conferenceCode: { $in: ['YDT1', 'YDT2'] } } },
        { $group: { _id: '$conferenceCode', count: { $sum: 1 } } }
      ]);
      expect(res.render).toHaveBeenCalledWith(
        'admin/conferences',
        expect.objectContaining({
          conferences: mockConferences,
          locations: mockLocations,
          participantCountByCode: { YDT1: 17 }
        })
      );
    } finally {
      confFindSpy.mockRestore();
      locFindSpy.mockRestore();
      aggregateSpy.mockRestore();
    }
  });
});
