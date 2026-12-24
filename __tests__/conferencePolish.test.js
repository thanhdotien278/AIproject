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
const INPUT_CSS_PATH = path.join(
  __dirname,
  '..',
  'frontend',
  'public',
  'css',
  'src',
  'input.css'
);
const BUILT_CSS_PATH = path.join(
  __dirname,
  '..',
  'frontend',
  'public',
  'css',
  'styles.css'
);
const ADMIN_PREMIUM_CSS_PATH = path.join(
  __dirname,
  '..',
  'frontend',
  'public',
  'css',
  'admin-premium.css'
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

describe('Conferences polish (F5, F7 & HTML hygiene)', () => {
  const rawTemplate = fs.readFileSync(CONFERENCES_VIEW_PATH, 'utf8');
  const inputCss = fs.readFileSync(INPUT_CSS_PATH, 'utf8');
  const builtCss = fs.readFileSync(BUILT_CSS_PATH, 'utf8');
  const adminPremiumCss = fs.readFileSync(ADMIN_PREMIUM_CSS_PATH, 'utf8');

  const sampleConference = {
    _id: '64b000000000000000000701',
    name: 'Hội nghị Khoa học Toàn quốc 2026',
    code: 'KH26',
    startDate: new Date('2026-10-15T00:00:00.000Z'),
    endDate: new Date('2026-10-15T00:00:00.000Z'),
    time: '08:00 - 11:30',
    location: { name: 'Hội trường Trung tâm' },
    maxAttendees: 250,
    expectedParticipants: 180,
    isActive: true,
    documents: [{ _id: 'doc1' }],
    speakers: [{ _id: 'sp1' }],
    backgroundImageUrl: '/uploads/conference-backgrounds/hero.jpg'
  };

  test('unifies Teal focus/accent system across input.css, built styles.css, and conferences.ejs (F5)', () => {
    expect(inputCss).toMatch(/\.admin-btn-primary\s*\{[^}]*bg-teal-700[^}]*focus-visible:ring-teal-600/s);
    expect(inputCss).toMatch(/\.admin-btn-secondary\s*\{[^}]*focus-visible:ring-teal-600/s);
    expect(inputCss).toMatch(/\.admin-input\s*\{[^}]*focus:border-teal-600[^}]*focus:ring-teal-600\/20/s);
    expect(inputCss).toMatch(/\.conf-choice-card\.is-checked\s*\{[^}]*border-teal-700[^}]*bg-teal-50\/70[^}]*text-teal-950/s);

    expect(builtCss).toContain('.peer:focus-visible ~ .peer-focus-visible\\:ring-teal-600');

    // No conflicting Blue or Indigo interactive utilities remain in conferences.ejs
    expect(rawTemplate).not.toMatch(/\b(?:ring|bg|text|border)-blue-[0-9]+/);
    expect(rawTemplate).not.toMatch(/\b(?:ring|bg|text|border)-indigo-[0-9]+/);

    // All 3 sr-only file uploaders use Teal focus-visible rings
    const tealPeerRingMatches = rawTemplate.match(/peer-focus-visible:ring-teal-600/g) || [];
    expect(tealPeerRingMatches.length).toBe(3);

    // Secondary metadata badges use muted neutral slate pills while status badge keeps Teal
    const html = renderConferencesHtml({
      conferences: [sampleConference],
      participantCountByCode: { KH26: 48 }
    });
    expect(html).toContain('bg-teal-50 text-teal-700 border-teal-200');
    expect(html).toMatch(/bg-slate-100 text-slate-600 border border-slate-200">\s*1 tài liệu/);
    expect(html).toMatch(/bg-slate-100 text-slate-600 border border-slate-200">\s*1 diễn giả/);
    expect(html).toMatch(/bg-slate-100 text-slate-600 border border-slate-200">\s*Có hình nền/);
  });

  test('upgrades desktop table row Edit/Delete buttons with .ux-row-action-*, hit area, focus-visible, aria-label, and row hover (F7)', () => {
    const html = renderConferencesHtml({
      conferences: [sampleConference],
      participantCountByCode: { KH26: 48 }
    });

    const tableMatch = html.match(/<table id="conferences-table"[\s\S]*?<\/table>/);
    expect(tableMatch).not.toBeNull();
    const tableHtml = tableMatch[0];

    expect(tableHtml).toContain('hover:bg-slate-50/70 transition-colors');
    expect(tableHtml).toMatch(
      /<button type="button"[\s\S]*?class="[^"]*edit-conference-btn[^"]*ux-row-action-edit[^"]*min-h-\[34px\][^"]*px-2\.5[^"]*rounded-lg[^"]*focus-visible:ring-2[^"]*focus-visible:ring-offset-1[^"]*"[\s\S]*?aria-label="Sửa hội nghị Hội nghị Khoa học Toàn quốc 2026"/
    );
    expect(tableHtml).toMatch(
      /<button type="button"[\s\S]*?class="[^"]*delete-conference-btn[^"]*ux-row-action-delete[^"]*min-h-\[34px\][^"]*px-2\.5[^"]*rounded-lg[^"]*focus-visible:ring-2[^"]*focus-visible:ring-offset-1[^"]*"[\s\S]*?aria-label="Xóa hội nghị Hội nghị Khoa học Toàn quốc 2026"/
    );
  });

  test('covers Dark Mode surfaces, dividers, and modals in admin-premium.css (F5)', () => {
    [
      '[data-theme="dark"] .bg-white',
      '[data-theme="dark"] .bg-slate-50',
      '[data-theme="dark"] .bg-slate-50\\/50',
      '[data-theme="dark"] .bg-slate-100',
      '[data-theme="dark"] .border-gray-200',
      '[data-theme="dark"] .ux-modal-panel',
      '[data-theme="dark"] .ux-shell-header',
      '[data-theme="dark"] .ux-shell-sidebar'
    ].forEach((selector) => {
      expect(adminPremiumCss).toContain(selector);
    });
  });

  test('eliminates empty src="" preview <img> tags and clears preview images via removeAttribute("src")', () => {
    const html = renderConferencesHtml({ conferences: [sampleConference] });

    expect(html).not.toContain('src=""');
    expect(html).not.toMatch(/<img[^>]*id="conference-background-preview"/);
    expect(html).not.toMatch(/<img[^>]*id="speaker-avatar-preview"/);
    expect(html).toContain('id="conference-background-preview"');
    expect(html).toContain('id="speaker-avatar-preview"');
    expect(rawTemplate).toContain("existingImg.removeAttribute('src');");
    expect(rawTemplate).not.toContain("backgroundPreview.src = ''");
    expect(rawTemplate).not.toContain("speakerAvatarPreview.src = ''");
  });

  test('persists success toast in sessionStorage and preserves q/status filters across save reload (F3)', () => {
    expect(rawTemplate).toContain("const CONFERENCE_SAVED_TOAST_KEY = 'conference_saved_toast';");
    expect(rawTemplate).toContain('savePendingToast(buildConferenceSavedMessage({');
    expect(rawTemplate).toContain("persistConferenceFilterParams(searchInput ? searchInput.value : '', activeStatusFilter);");
    expect(rawTemplate).toContain('window.sessionStorage.setItem(CONFERENCE_SAVED_TOAST_KEY, message);');
    expect(rawTemplate).toContain('window.sessionStorage.getItem(CONFERENCE_SAVED_TOAST_KEY);');
    expect(rawTemplate).toContain('window.sessionStorage.removeItem(CONFERENCE_SAVED_TOAST_KEY);');
    expect(rawTemplate).toContain("notify(message, 'success');");
    expect(rawTemplate).toContain('restoreConferenceFiltersFromUrl();');
    expect(rawTemplate).toContain('restorePendingToast();');
    expect(rawTemplate).toContain("params.delete('action');");

    expect(rawTemplate).toMatch(/try\s*\{\s*window\.sessionStorage\.setItem\(CONFERENCE_SAVED_TOAST_KEY, message\);\s*\}\s*catch \(_\) \{\}/);
    expect(rawTemplate).toMatch(/try\s*\{\s*const message = window\.sessionStorage\.getItem\(CONFERENCE_SAVED_TOAST_KEY\);[\s\S]*?removeItem\(CONFERENCE_SAVED_TOAST_KEY\);[\s\S]*?\}\s*catch \(_\) \{\}/);
  });
});
