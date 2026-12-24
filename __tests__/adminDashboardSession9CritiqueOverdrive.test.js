const fs = require('fs');
const path = require('path');
const ux = require('../frontend/public/js/admin-dashboard-ux');

describe('Admin Dashboard Session 9 Critique Overdrive (F11, F22)', () => {
  const dashboardSrc = fs.readFileSync(
    path.join(__dirname, '..', 'frontend', 'views', 'admin', 'dashboard.ejs'),
    'utf8'
  );
  const cssSrc = fs.readFileSync(
    path.join(__dirname, '..', 'frontend', 'public', 'css', 'admin-premium.css'),
    'utf8'
  );
  const stylesSrc = fs.readFileSync(
    path.join(__dirname, '..', 'frontend', 'public', 'css', 'styles.css'),
    'utf8'
  );

  describe('F22: Sortable Đại biểu (name) & Đơn vị / Đối tượng (workunit) columns', () => {
    test('compareParticipants sorts Vietnamese names accurately ascending and descending', () => {
      const sample = [
        { name: 'Nguyễn Văn Hùng' },
        { name: 'Đặng Minh Quân' },
        { name: 'Dương Thị Lan' },
        { name: 'Ánh Tuyết' },
        { name: 'An Bình' },
        { name: 'Ân Khoa' },
      ];

      const asc = [...sample].sort((a, b) => ux.compareParticipants(a, b, 'name', 'asc')).map((p) => p.name);
      const desc = [...sample].sort((a, b) => ux.compareParticipants(a, b, 'name', 'desc')).map((p) => p.name);

      const expectedAsc = [...sample]
        .map((p) => p.name)
        .sort((a, b) => a.localeCompare(b, 'vi', { sensitivity: 'base' }));

      expect(asc).toEqual(expectedAsc);
      expect(desc).toEqual([...expectedAsc].reverse());
      // Vietnamese locale places D before Đ
      expect(asc.indexOf('Dương Thị Lan')).toBeLessThan(asc.indexOf('Đặng Minh Quân'));
    });

    test('compareParticipants sorts workunit in Vietnamese locale (asc & desc) and supports code/date', () => {
      const sample = [
        { displayId: '0010', workunit: 'Khoa Ngoại', registrationTime: '2026-05-02T08:00:00Z' },
        { displayId: '0002', workunit: 'Bệnh viện 103', registrationTime: '2026-05-01T08:00:00Z' },
        { displayId: '0005', workunit: 'Đơn vị Quân y', registrationTime: '2026-05-03T08:00:00Z' },
        { displayId: '0001', workunit: 'Dược liệu', registrationTime: '2026-05-04T08:00:00Z' },
      ];

      const unitAsc = [...sample].sort((a, b) => ux.compareParticipants(a, b, 'workunit', 'asc')).map((p) => p.workunit);
      const unitDesc = [...sample].sort((a, b) => ux.compareParticipants(a, b, 'workunit', 'desc')).map((p) => p.workunit);
      const expectedUnitAsc = sample
        .map((p) => p.workunit)
        .sort((a, b) => a.localeCompare(b, 'vi', { sensitivity: 'base' }));

      expect(unitAsc).toEqual(expectedUnitAsc);
      expect(unitDesc).toEqual([...expectedUnitAsc].reverse());
      expect(unitAsc.indexOf('Dược liệu')).toBeLessThan(unitAsc.indexOf('Đơn vị Quân y'));

      const codeAsc = [...sample].sort((a, b) => ux.compareParticipants(a, b, 'code', 'asc')).map((p) => p.displayId);
      expect(codeAsc).toEqual(['0001', '0002', '0005', '0010']);

      const dateDesc = [...sample].sort((a, b) => ux.compareParticipants(a, b, 'date', 'desc')).map((p) => p.displayId);
      expect(dateDesc).toEqual(['0001', '0005', '0010', '0002']);

      expect(ux.compareParticipants(sample[0], sample[1], null, 'asc')).toBe(0);
      expect(ux.compareParticipants(sample[0], sample[1], 'name', null)).toBe(0);
      expect(ux.compareParticipants(sample[0], sample[1], 'unknown', 'asc')).toBe(0);
    });

    test('dashboard.ejs renders sortable header buttons for name and workunit with aria-sort and UX.compareParticipants', () => {
      expect(dashboardSrc).toContain('data-sort-by="name"');
      expect(dashboardSrc).toContain('data-sort-by="workunit"');
      expect(dashboardSrc).toMatch(/aria-sort="none"[\s\S]{0,180}data-sort-by="name"[\s\S]{0,320}<span>Đại biểu<\/span>/);
      expect(dashboardSrc).toMatch(/aria-sort="none"[\s\S]{0,180}data-sort-by="workunit"[\s\S]{0,320}<span>Đơn vị \/ Đối tượng<\/span>/);
      expect(dashboardSrc).toContain('UX.compareParticipants(a, b, sortBy, sortDir)');
    });
  });

  describe('F11: Multi-row bulk selection & contextual action bar', () => {
    test('pruneSelectedIds immutably removes deleted/missing IDs', () => {
      const original = new Set(['id1', 'id2', 'id3']);
      const participants = [{ _id: 'id1' }, { _id: 'id3' }, { _id: 'id4' }];
      const pruned = ux.pruneSelectedIds(original, participants);

      expect(Array.from(pruned)).toEqual(['id1', 'id3']);
      expect(Array.from(original)).toEqual(['id1', 'id2', 'id3']);
    });

    test('computePageSelectionState accurately computes empty, partial (indeterminate), and full page selection', () => {
      const page = [{ _id: 'a' }, { _id: 'b' }, { _id: 'c' }];

      expect(ux.computePageSelectionState(new Set(), page)).toEqual({
        totalOnPage: 3,
        selectedOnPage: 0,
        allSelected: false,
        someSelected: false,
        isIndeterminate: false,
      });

      expect(ux.computePageSelectionState(new Set(['a', 'c']), page)).toEqual({
        totalOnPage: 3,
        selectedOnPage: 2,
        allSelected: false,
        someSelected: true,
        isIndeterminate: true,
      });

      expect(ux.computePageSelectionState(new Set(['a', 'b', 'c', 'other']), page)).toEqual({
        totalOnPage: 3,
        selectedOnPage: 3,
        allSelected: true,
        someSelected: true,
        isIndeterminate: false,
      });

      expect(ux.computePageSelectionState(new Set(['a']), [])).toEqual({
        totalOnPage: 0,
        selectedOnPage: 0,
        allSelected: false,
        someSelected: false,
        isIndeterminate: false,
      });
    });

    test('buildSelectedExportUrl validates ObjectIds, deduplicates, scopes conferenceCode, and caps maxIds', () => {
      const id1 = '507f1f77bcf86cd799439011';
      const id2 = '507f1f77bcf86cd799439012';
      const id3 = '507f1f77bcf86cd799439013';

      const result = ux.buildSelectedExportUrl('CONF2026', [id1, 'bad-id', id2, id1, id3], 2);
      expect(result.validIds).toEqual([id1, id2]);
      expect(result.totalValidCount).toBe(3);
      expect(result.truncated).toBe(true);
      expect(result.url).toBe(
        `/admin/export?conferenceCode=CONF2026&ids=${encodeURIComponent(`${id1},${id2}`)}`
      );
    });

    test('dashboard.ejs renders bulk selection bar, checkboxes, bulk delete modal, and layout guards', () => {
      expect(dashboardSrc).toContain('id="bulk-selection-bar"');
      expect(dashboardSrc).toContain('id="bulk-selected-count"');
      expect(dashboardSrc).toContain('id="bulk-clear-selection-btn"');
      expect(dashboardSrc).toContain('id="bulk-selected-email-btn"');
      expect(dashboardSrc).toContain('id="bulk-selected-export-btn"');
      expect(dashboardSrc).toContain('id="bulk-selected-delete-btn"');
      expect(dashboardSrc).toContain('id="select-all-participants-checkbox"');
      expect(dashboardSrc).toContain('class="participant-select-checkbox');
      expect(dashboardSrc).toContain('id="bulk-delete-modal"');
      expect(dashboardSrc).toContain('id="cancel-bulk-delete-btn" data-initial-focus');
      expect(dashboardSrc).toContain('id="confirm-bulk-delete-btn"');
      expect(dashboardSrc).toContain('clearParticipantSelection();');
      expect(dashboardSrc).toContain('pruneSelectionAgainstParticipants(currentParticipants);');
      expect(dashboardSrc).toContain('selectAllParticipantsCheckbox.indeterminate = state.isIndeterminate;');
      expect(dashboardSrc).not.toContain('colspan="7"');
      expect(dashboardSrc).toContain('colspan="8"');

      expect(cssSrc).toContain('.ux-bulk-bar');
      expect(cssSrc).toContain('.ux-row-selected');
      expect(cssSrc).toContain('[data-theme="dark"] .ux-bulk-bar');
      expect(stylesSrc).toContain('.w-9');
      expect(stylesSrc).toContain('.accent-teal-600');
    });
  });

  describe('F11 backend: adminController.exportToExcel optional req.query.ids support', () => {
    beforeEach(() => {
      jest.resetModules();
    });

    function loadExportController({ participants = [], conference = { code: 'CONF1', name: 'Hội nghị 1' } } = {}) {
      const sortMock = jest.fn().mockResolvedValue(participants);
      const findMock = jest.fn().mockReturnValue({ sort: sortMock });
      const findOneConferenceMock = jest.fn().mockResolvedValue(conference);

      jest.doMock('../backend/models/Participant', () => ({ find: findMock }));
      jest.doMock('../backend/models/User', () => ({}));
      jest.doMock('../backend/models/Conference', () => ({ findOne: findOneConferenceMock }));
      jest.doMock('../backend/models/Location', () => ({}));

      const adminController = require('../backend/controllers/adminController');
      return { adminController, findMock, findOneConferenceMock };
    }

    test('filters Participant.find by validated deduplicated ObjectIds scoped to conferenceCode', async () => {
      const id1 = '507f1f77bcf86cd799439011';
      const id2 = '507f1f77bcf86cd799439012';
      const { adminController, findMock } = loadExportController({
        participants: [
          {
            _id: id1,
            participantId: '0001',
            name: 'Đại biểu A',
            phone: '0000000001',
            email: 'a@example.com',
            workunit: 'Đơn vị A',
            registrationDate: new Date('2026-12-30T10:00:00.000Z'),
            conferenceCode: 'CONF1',
          },
        ],
      });

      let downloadedPath = null;
      let downloadCb = null;
      const res = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn().mockReturnThis(),
        download: jest.fn((filePath, cb) => {
          downloadedPath = filePath;
          downloadCb = cb;
        }),
      };

      await adminController.exportToExcel(
        { query: { conferenceCode: 'CONF1', ids: `${id1},invalid-id,${id2},${id1}` } },
        res
      );

      expect(findMock).toHaveBeenCalledWith({
        conferenceCode: 'CONF1',
        _id: { $in: [id1, id2] },
      });
      expect(res.download).toHaveBeenCalledTimes(1);
      expect(fs.existsSync(downloadedPath)).toBe(true);

      downloadCb(null);
      await new Promise((resolve) => setTimeout(resolve, 40));
      expect(fs.existsSync(downloadedPath)).toBe(false);
    });

    test('returns 400 when req.query.ids contains no valid ObjectIds', async () => {
      const { adminController, findMock } = loadExportController();
      const res = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn().mockReturnThis(),
        download: jest.fn(),
      };

      await adminController.exportToExcel(
        { query: { conferenceCode: 'CONF1', ids: 'not-an-objectid,12345' } },
        res
      );

      expect(findMock).not.toHaveBeenCalled();
      expect(res.download).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({
        success: false,
        message: 'Danh sách đại biểu cần xuất Excel không hợp lệ.',
      });
    });
  });
});
