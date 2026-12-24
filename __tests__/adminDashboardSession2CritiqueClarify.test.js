const fs = require('fs');
const path = require('path');
const ux = require('../frontend/public/js/admin-dashboard-ux');

describe('Admin Dashboard Session 2 Critique Clarify (F4, F10, F12, F20)', () => {
  const dashboardSrc = fs.readFileSync(
    path.join(__dirname, '..', 'frontend', 'views', 'admin', 'dashboard.ejs'),
    'utf8'
  );
  const stylesSrc = fs.readFileSync(
    path.join(__dirname, '..', 'frontend', 'public', 'css', 'styles.css'),
    'utf8'
  );

  describe('F4: un-hide full conference name & widen #conference-select', () => {
    test('displays #conf-name visibly with title tooltip and line-clamp-2 instead of sr-only', () => {
      expect(dashboardSrc).not.toMatch(/id="conf-name"[^>]*class="[^"]*sr-only/);
      expect(dashboardSrc).toMatch(/id="conf-name"[\s\S]*?title="<%=/);
      expect(dashboardSrc).toMatch(/id="conf-name"[\s\S]*?line-clamp-2/);
      expect(dashboardSrc).toContain('confNameEl.textContent = displayName;');
      expect(dashboardSrc).toContain('confNameEl.title = displayName;');
    });

    test('widens #conference-select beyond 240px and includes generated Tailwind width utilities', () => {
      expect(dashboardSrc).toMatch(/id="conference-select"[^>]*sm:w-\[300px\]\s+lg:w-\[320px\]/);
      expect(dashboardSrc).not.toMatch(/id="conference-select"[^>]*sm:w-\[240px\]/);
      expect(stylesSrc).toContain('.sm\\:w-\\[300px\\]');
      expect(stylesSrc).toContain('.lg\\:w-\\[320px\\]');
    });
  });

  describe('F10: fix help modal bulk-email contradiction, add dynamic QR guidance, and make modal scrollable', () => {
    const helpStart = dashboardSrc.indexOf('id="dashboard-help-modal"');
    const helpEnd = dashboardSrc.indexOf("<%- contentFor('script') %>");
    const helpModalBlock = dashboardSrc.slice(helpStart, helpEnd);

    test('replaces inaccurate non-stoppable bulk-email copy with batch 5, Dừng gửi, and Gửi lại nhóm lỗi guidance', () => {
      expect(helpStart).toBeGreaterThan(-1);
      expect(helpModalBlock).not.toContain('Thao tác không thể hoàn tác giữa chừng');
      expect(helpModalBlock).toContain('từng lô 5 người');
      expect(helpModalBlock).toContain('Dừng gửi');
      expect(helpModalBlock).toContain('Gửi lại nhóm lỗi');
    });

    test('adds practical dynamic QR and registration gate guidance', () => {
      expect(helpModalBlock).toContain('Vận hành mã QR động &amp; cổng đăng ký');
      expect(helpModalBlock).toContain('/qrcode');
      expect(helpModalBlock).toContain('30 giây');
      expect(helpModalBlock).toContain('Đang mở');
      expect(helpModalBlock).toContain('Đã đóng');
    });

    test('structures #dashboard-help-modal panel as flex column with max-h-[90vh] and scrollable body', () => {
      expect(helpModalBlock).toContain('max-h-[90vh] flex flex-col overflow-hidden');
      expect(helpModalBlock).toContain('overflow-y-auto flex-1 min-h-0');
    });
  });

  describe('F12: clean up English / ambiguous copy leaks in Vietnamese UI', () => {
    test('replaces mobile Lệnh trigger, ↵ ready badge, and Phím tắt Command Palette heading', () => {
      expect(dashboardSrc).toMatch(/id="dashboard-cmd-trigger"[\s\S]*?<span>Tìm nhanh<\/span>/);
      expect(dashboardSrc).not.toMatch(/id="dashboard-cmd-trigger"[\s\S]*?<span>Lệnh<\/span>/);
      expect(dashboardSrc).not.toContain('↵ ready');
      expect(dashboardSrc).toContain('↵ Chọn');
      expect(dashboardSrc).not.toContain('Phím tắt Command Palette');
      expect(dashboardSrc).toContain('Phím tắt bảng lệnh nhanh');
    });

    test('uses natural Vietnamese subtitles in buildCommandPaletteItems', () => {
      const grouped = ux.buildCommandPaletteItems({
        query: '',
        isAdmin: true,
        conferences: [],
        participants: [],
        theme: 'light',
      });
      const themeMatches = ux.buildCommandPaletteItems({ query: 'giao diện', isAdmin: true, theme: 'light' }).actions;
      const excelMatches = ux.buildCommandPaletteItems({ query: 'excel', isAdmin: true, theme: 'light' }).actions;
      const allCheckedActions = [...grouped.actions, ...themeMatches, ...excelMatches];

      const byId = Object.fromEntries(allCheckedActions.map((item) => [item.id, item]));
      expect(byId['action-copy-link'].subtitle).toBe('Sao chép đường dẫn /register kèm mã hội nghị');
      expect(byId['action-toggle-theme'].subtitle).toBe('Chuyển giao diện Sáng / Tối');
      expect(byId['action-export-excel'].subtitle).toContain('toàn bộ đại biểu');

      allCheckedActions.forEach((item) => {
        expect(item.subtitle).not.toContain('Copy URL');
        expect(item.subtitle).not.toContain('Light / Dark');
      });
    });
  });

  describe('F20: clarify Xuất Excel scope & add download toast feedback', () => {
    test('labels export button as Xuất Excel (toàn bộ) with explicit title and triggers Vietnamese toast on click', () => {
      expect(dashboardSrc).toContain('id="export-excel-btn"');
      expect(dashboardSrc).toContain('Xuất Excel (toàn bộ)');
      expect(dashboardSrc).toContain('toàn bộ đại biểu của hội nghị đang chọn (không áp dụng bộ lọc hiện tại)');
      expect(dashboardSrc).toContain("showAdminAlert('Đang chuẩn bị tệp Excel toàn bộ hội nghị...', 'info', 4000);");

      const toastCalls = dashboardSrc.match(/showAdminAlert\('Đang chuẩn bị tệp Excel toàn bộ hội nghị\.\.\.', 'info', 4000\);/g) || [];
      // Button click handler + Command Palette action-export-excel
      expect(toastCalls.length).toBe(2);
    });
  });
});
