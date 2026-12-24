const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ejs = require('ejs');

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

function loadDeleteGuardrailHelpers() {
  const rawTemplate = fs.readFileSync(CONFERENCES_VIEW_PATH, 'utf8');
  const requiresMatch = rawTemplate.match(/const requiresDeleteCodeGuard = [\s\S]*?\);/);
  const matchesMatch = rawTemplate.match(/const doesDeleteCodeMatch = [\s\S]*?\};/);
  if (!requiresMatch || !matchesMatch) {
    throw new Error('Could not locate delete guardrail helpers in conferences.ejs');
  }

  const sandbox = {};
  vm.runInNewContext(
    `${requiresMatch[0]}\n${matchesMatch[0]}\nthis.requiresDeleteCodeGuard = requiresDeleteCodeGuard;\nthis.doesDeleteCodeMatch = doesDeleteCodeMatch;`,
    sandbox
  );
  return sandbox;
}

describe('Conferences hardening: Safe Delete Modal (F3) & Edit Loading State (F10)', () => {
  const activeWithDocs = {
    _id: '64b000000000000000000301',
    name: 'Hội nghị Khoa học Y dược 2026',
    code: 'YDT1',
    startDate: new Date('2026-07-01T00:00:00.000Z'),
    endDate: new Date('2026-07-01T00:00:00.000Z'),
    time: '08:00 - 11:30',
    location: { name: 'Hội trường A1' },
    maxAttendees: 200,
    expectedParticipants: 150,
    isActive: true,
    documents: [{ _id: 'd1' }, { _id: 'd2' }, { _id: 'd3' }],
    speakers: []
  };

  const closedEmpty = {
    _id: '64b000000000000000000302',
    name: 'Hội thảo Tim mạch Can thiệp',
    code: 'TM02',
    startDate: new Date('2026-08-12T00:00:00.000Z'),
    endDate: new Date('2026-08-12T00:00:00.000Z'),
    time: '13:30 - 16:30',
    location: { name: 'Giảng đường B2' },
    maxAttendees: 120,
    expectedParticipants: 0,
    isActive: false,
    documents: [],
    speakers: []
  };

  test('renders registered and document impact data attributes symmetrically on desktop rows and mobile cards', () => {
    const html = renderConferencesHtml({
      conferences: [activeWithDocs, closedEmpty],
      participantCountByCode: { YDT1: 27, TM02: 0 },
      userRole: 'admin'
    });

    const tableHtml = html.match(/<table id="conferences-table"[\s\S]*?<\/table>/)?.[0] || '';
    const mobileHtml = html.match(
      /<div id="conferences-mobile-list"[\s\S]*?<\/div>\s*<!-- Add\/Edit Conference Modal/
    )?.[0] || '';

    [tableHtml, mobileHtml].forEach((section) => {
      expect(section).toContain('data-conference-status="active"');
      expect(section).toContain('data-conference-registered="27"');
      expect(section).toContain('data-conference-documents="3"');
      expect(section).toContain('data-conference-status="closed"');
      expect(section).toContain('data-conference-registered="0"');
      expect(section).toContain('data-conference-documents="0"');
    });
  });

  test('renders accessible #delete-conference-modal with active warning, impact summary, code guard, and inline error', () => {
    const html = renderConferencesHtml({
      conferences: [activeWithDocs],
      participantCountByCode: { YDT1: 12 }
    });

    expect(html).toMatch(
      /<div id="delete-conference-modal"[\s\S]*?role="dialog"[\s\S]*?aria-modal="true"[\s\S]*?aria-labelledby="delete-conference-modal-title"/
    );
    expect(html).toContain('id="delete-conference-modal-title"');
    expect(html).toContain('id="delete-conference-name"');
    expect(html).toContain('id="delete-conference-code"');
    expect(html).toContain('id="delete-conference-active-warning"');
    expect(html).toContain('Hội nghị đang mở đăng ký đón đại biểu!');
    expect(html).toContain('id="delete-conference-registered-count"');
    expect(html).toContain('id="delete-conference-documents-count"');
    expect(html).toContain('id="delete-conference-code-guard"');
    expect(html).toContain('id="delete-conference-code-input"');
    expect(html).toContain('id="delete-conference-error"');
    expect(html).toContain('id="cancel-delete-conference-btn"');
    expect(html).toContain('id="confirm-delete-conference-btn"');
    expect(html).toContain('Xóa vĩnh viễn');
  });

  test('removes window.confirm and leftover debug console.log from conference edit/delete handlers', () => {
    const rawTemplate = fs.readFileSync(CONFERENCES_VIEW_PATH, 'utf8');

    expect(rawTemplate).not.toMatch(/\b(?:window\.)?confirm\s*\(/);
    expect(rawTemplate).not.toContain('console.log(');
  });

  test('wires #delete-conference-modal through window.adminModal, reads live dataset status, and handles in-flight/error states', () => {
    const rawTemplate = fs.readFileSync(CONFERENCES_VIEW_PATH, 'utf8');

    expect(rawTemplate).toContain('window.adminModal.open(deleteConferenceModal, button)');
    expect(rawTemplate).toContain('window.adminModal.close(deleteConferenceModal)');
    expect(rawTemplate).toContain("conferenceItem?.dataset?.conferenceStatus === 'active'");
    expect(rawTemplate).toContain('conferenceItem?.dataset?.conferenceRegistered');
    expect(rawTemplate).toContain('conferenceItem?.dataset?.conferenceDocuments');
    expect(rawTemplate).toContain('/admin/conferences/delete/${encodeURIComponent(pendingDeleteConference.id)}');
    expect(rawTemplate).toContain("deleteConferenceModal.dataset.staticBackdrop = 'true'");
    expect(rawTemplate).toContain('Đang xóa...');
    expect(rawTemplate).toContain('setDeleteConferenceError(');
  });

  test('code-typing guardrail requires matching code when active or registeredCount > 0, and skips when closed with 0 registered', () => {
    const { requiresDeleteCodeGuard, doesDeleteCodeMatch } = loadDeleteGuardrailHelpers();

    expect(requiresDeleteCodeGuard({ isActive: true, registeredCount: 0, code: 'YDT1' })).toBe(true);
    expect(requiresDeleteCodeGuard({ isActive: false, registeredCount: 5, code: 'TM02' })).toBe(true);
    expect(requiresDeleteCodeGuard({ isActive: true, registeredCount: 12, code: 'YDT1' })).toBe(true);
    expect(requiresDeleteCodeGuard({ isActive: false, registeredCount: 0, code: 'TM02' })).toBe(false);

    expect(doesDeleteCodeMatch('YDT1', 'YDT1')).toBe(true);
    expect(doesDeleteCodeMatch('  ydt1  ', 'YDT1')).toBe(true);
    expect(doesDeleteCodeMatch('YDT2', 'YDT1')).toBe(false);
    expect(doesDeleteCodeMatch('', 'YDT1')).toBe(false);
  });

  test('hardens .edit-conference-btn with in-flight lock, spinner/loading label, readAdminJsonResponse, and finally restoration', () => {
    const rawTemplate = fs.readFileSync(CONFERENCES_VIEW_PATH, 'utf8');

    expect(rawTemplate).toContain('let isLoadingConferenceForEdit = false;');
    expect(rawTemplate).toContain('if (isLoadingConferenceForEdit) return;');
    expect(rawTemplate).toContain("button.setAttribute('aria-busy', 'true');");
    expect(rawTemplate).toContain('Đang tải...');
    expect(rawTemplate).toContain('/admin/api/conferences/${encodeURIComponent(conferenceId)}');
    expect(rawTemplate).toContain("button.removeAttribute('aria-busy');");
    expect(rawTemplate).toContain('button.innerHTML = originalHtml;');
  });
});
