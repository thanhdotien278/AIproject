const fs = require('fs');
const path = require('path');
const ejs = require('ejs');

const CONFERENCES_VIEW_PATH = path.join(
  __dirname,
  '..',
  'frontend',
  'views',
  'admin',
  'conferences.ejs'
);
const ADMIN_LAYOUT_PATH = path.join(
  __dirname,
  '..',
  'frontend',
  'views',
  'layouts',
  'admin.ejs'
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

describe('Conferences mobile responsive adaptation (F2)', () => {
  const sampleConference = {
    _id: '64b000000000000000000101',
    name: 'Hội nghị Khoa học Y dược học Quân sự toàn quốc năm 2026 mở rộng',
    code: 'YDT1',
    startDate: new Date('2026-07-01T00:00:00.000Z'),
    endDate: new Date('2026-07-02T00:00:00.000Z'),
    time: '08:00 - 11:30 & 13:30 - 16:30',
    location: { name: 'Hội trường A1 - Khu giảng đường trung tâm' },
    maxAttendees: 200,
    expectedParticipants: 150,
    isActive: true,
    documents: [{ _id: 'doc1' }, { _id: 'doc2' }],
    speakers: [{ _id: 'sp1' }],
    backgroundImageUrl: '/uploads/bg.jpg'
  };

  test('hides desktop table below lg and renders #conferences-mobile-list article cards with >=44px touch targets', () => {
    const html = renderConferencesHtml({
      conferences: [sampleConference],
      participantCountByCode: { YDT1: 42 }
    });

    // Desktop table is wrapped in hidden lg:block
    expect(html).toMatch(/<div class="hidden lg:block[^"]*">[\s\S]*?<table id="conferences-table"/);

    // Mobile list is lg:hidden and renders semantic <article> cards
    const mobileListMatch = html.match(
      /<div id="conferences-mobile-list" class="lg:hidden[^"]*"[\s\S]*?<\/div>\s*<!-- Add\/Edit Conference Modal/
    );
    expect(mobileListMatch).not.toBeNull();
    const mobileHtml = mobileListMatch[0];

    expect(mobileHtml).toContain('<article');
    expect(mobileHtml).toContain('data-conference-id="64b000000000000000000101"');
    expect(mobileHtml).toContain(`data-conference-name="${sampleConference.name}"`);
    expect(mobileHtml).toContain('break-words');
    expect(mobileHtml).toContain('ux-font-mono');
    expect(mobileHtml).toContain('>YDT1<');
    expect(mobileHtml).toContain('Đang mở');
    expect(mobileHtml).toContain('2 tài liệu');
    expect(mobileHtml).toContain('1 diễn giả');
    expect(mobileHtml).toContain('Có hình nền');

    // Structured key-value metadata grid
    expect(mobileHtml).toContain('<dl');
    expect(mobileHtml).toContain('Lịch trình');
    expect(mobileHtml).toContain('01/07/2026 – 02/07/2026');
    expect(mobileHtml).toContain('Đăng ký / Sức chứa');
    expect(mobileHtml).toContain('>42<');
    expect(mobileHtml).toContain('>200<');
    expect(mobileHtml).toContain('Dự kiến: 150');
    expect(mobileHtml).toContain('Địa điểm');
    expect(mobileHtml).toContain('Hội trường A1 - Khu giảng đường trung tâm');

    // Bottom action bar: >=44px touch targets, clear gap, preserved hooks and data attributes
    expect(mobileHtml).toContain('gap-2.5');
    expect(mobileHtml).toMatch(
      /<button type="button"[\s\S]*?class="[^"]*edit-conference-btn[^"]*min-h-\[44px\][^"]*"[\s\S]*?data-id="64b000000000000000000101"[\s\S]*?data-conference-name="Hội nghị Khoa học Y dược học Quân sự toàn quốc năm 2026 mở rộng"/
    );
    expect(mobileHtml).toMatch(
      /<button type="button"[\s\S]*?class="[^"]*delete-conference-btn[^"]*min-h-\[44px\][^"]*"[\s\S]*?data-id="64b000000000000000000101"[\s\S]*?data-conference-name="Hội nghị Khoa học Y dược học Quân sự toàn quốc năm 2026 mở rộng"/
    );
  });

  test('renders responsive heading CTA with >=44px mobile touch target and single shared empty state', () => {
    const emptyHtml = renderConferencesHtml({ conferences: [] });

    expect(emptyHtml).toMatch(/<button type="button" id="add-conference-btn" class="admin-btn-primary[^"]*min-h-\[44px\]/);
    expect(emptyHtml).not.toContain('id="conferences-table"');
    expect(emptyHtml).not.toContain('id="conferences-mobile-list"');
    expect(emptyHtml).toContain('Chưa có hội nghị nào được tạo.');
    expect(emptyHtml).toMatch(/id="empty-add-conference-btn" class="[^"]*min-h-\[44px\]/);
    expect((emptyHtml.match(/id="empty-add-conference-btn"/g) || []).length).toBe(1);
  });

  test('resolves delete conference name from dataset without requiring a <tr> ancestor', () => {
    const rawTemplate = fs.readFileSync(CONFERENCES_VIEW_PATH, 'utf8');

    expect(rawTemplate).toContain("document.querySelectorAll('.edit-conference-btn')");
    expect(rawTemplate).toContain("document.querySelectorAll('.delete-conference-btn')");
    expect(rawTemplate).toContain('button.dataset.conferenceName');
    expect(rawTemplate).toContain("button.closest('[data-conference-name]')");
    expect(rawTemplate).not.toContain("button.closest('tr')");
    expect(rawTemplate).not.toContain("conferenceRow.querySelector('td')?.textContent");
  });

  test('admin layout mobile header avoids awkward single-line truncation at 390px', () => {
    const layoutSource = fs.readFileSync(ADMIN_LAYOUT_PATH, 'utf8');

    expect(layoutSource).toContain('text-sm sm:text-lg font-semibold leading-tight text-slate-900 line-clamp-2 sm:truncate');
    expect(layoutSource).toContain('title="<%= orgBrandName %>"');
  });
});
