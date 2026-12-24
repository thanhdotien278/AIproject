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
const ADMIN_LAYOUT_PATH = path.join(
  __dirname,
  '..',
  'frontend',
  'views',
  'layouts',
  'admin.ejs'
);
const BUILT_CSS_PATH = path.join(
  __dirname,
  '..',
  'frontend',
  'public',
  'css',
  'styles.css'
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

function createClassList(initial = []) {
  const set = new Set(initial);
  return {
    add: (...cls) => cls.forEach((c) => set.add(c)),
    remove: (...cls) => cls.forEach((c) => set.delete(c)),
    contains: (c) => set.has(c),
    toggle: (c, force) => {
      if (force === undefined) {
        if (set.has(c)) {
          set.delete(c);
          return false;
        }
        set.add(c);
        return true;
      }
      if (force) set.add(c);
      else set.delete(c);
      return Boolean(force);
    }
  };
}

function createMockElement({
  id = '',
  classes = [],
  attrs = {},
  dataset = {},
  isDialog = false,
  children = [],
  parent = null,
  focusable = true
} = {}) {
  const el = {
    nodeType: 1,
    id,
    isConnected: true,
    disabled: false,
    dataset: { ...dataset },
    classList: createClassList(classes),
    parentElement: parent,
    children: [],
    _attrs: { ...attrs },
    _focusCalls: 0,
    _clickCalls: 0,
    hasAttribute(name) {
      return Object.prototype.hasOwnProperty.call(this._attrs, name);
    },
    getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(this._attrs, name) ? this._attrs[name] : null;
    },
    setAttribute(name, value) {
      this._attrs[name] = String(value);
    },
    getBoundingClientRect() {
      return this.classList.contains('hidden')
        ? { width: 0, height: 0 }
        : { width: 640, height: 480 };
    },
    matches(selector) {
      if (selector === '[role="dialog"][aria-modal="true"]') return isDialog;
      if (selector === '[data-modal-close]') return this.hasAttribute('data-modal-close');
      if (selector === '[data-initial-focus]') return this.hasAttribute('data-initial-focus');
      return false;
    },
    closest(selector) {
      let curr = this;
      while (curr) {
        if (selector === '[hidden], .hidden') {
          if (curr.hasAttribute('hidden') || curr.classList.contains('hidden')) return curr;
        } else if (curr.matches(selector)) {
          return curr;
        }
        curr = curr.parentElement;
      }
      return null;
    },
    contains(node) {
      let curr = node;
      while (curr) {
        if (curr === this) return true;
        curr = curr.parentElement;
      }
      return false;
    },
    querySelectorAll(selector) {
      const results = [];
      const walk = (node) => {
        for (const child of node.children) {
          if (selector.includes('button') && child._focusable) {
            results.push(child);
          }
          walk(child);
        }
      };
      walk(this);
      return results;
    },
    querySelector(selector) {
      if (selector === '[data-initial-focus]') {
        return this.querySelectorAll('button').find((n) => n.hasAttribute('data-initial-focus')) || null;
      }
      if (selector.includes('[data-modal-close]')) {
        return this.querySelectorAll('button').find((n) => n.hasAttribute('data-modal-close')) || null;
      }
      return null;
    },
    focus() {
      this._focusCalls += 1;
      if (this._doc) this._doc.activeElement = this;
    },
    click() {
      this._clickCalls += 1;
      if (typeof this._onClick === 'function') this._onClick();
    },
    _focusable: focusable
  };

  children.forEach((child) => {
    child.parentElement = el;
    el.children.push(child);
  });

  return el;
}

function loadAdminModalRuntime(dialogs = []) {
  const layoutSrc = fs.readFileSync(ADMIN_LAYOUT_PATH, 'utf8');
  const startMarker = '// Shared Admin Modal behavior';
  const startIdx = layoutSrc.indexOf(startMarker);
  const endIdx = layoutSrc.indexOf('</script>', startIdx);
  if (startIdx < 0 || endIdx < 0) {
    throw new Error('Could not extract adminModal IIFE from layouts/admin.ejs');
  }
  const modalScript = layoutSrc.slice(startIdx, endIdx);

  const listeners = { keydown: [], click: [] };
  const doc = {
    body: { classList: createClassList() },
    activeElement: null,
    getElementById: () => null,
    querySelectorAll: (selector) => {
      if (selector.includes('[role="dialog"]')) {
        return dialogs.filter((d) => !d.classList.contains('hidden'));
      }
      return [];
    },
    addEventListener: (evt, fn) => {
      if (!listeners[evt]) listeners[evt] = [];
      listeners[evt].push(fn);
    }
  };

  const attachDoc = (node) => {
    node._doc = doc;
    node.children.forEach(attachDoc);
  };
  dialogs.forEach(attachDoc);

  const windowObj = {
    getComputedStyle: () => ({ display: 'block', visibility: 'visible', opacity: '1' }),
    addEventListener: () => {}
  };

  class MockMutationObserver {
    observe() {}
  }

  const sandbox = {
    window: windowObj,
    document: doc,
    MutationObserver: MockMutationObserver
  };
  vm.runInNewContext(modalScript, sandbox);

  return {
    adminModal: windowObj.adminModal,
    document: doc,
    dispatchKeydown: (key) => {
      const event = { key, preventDefault: jest.fn() };
      listeners.keydown.forEach((fn) => fn(event));
      return event;
    },
    dispatchClick: (target) => {
      const event = { target, preventDefault: jest.fn() };
      listeners.click.forEach((fn) => fn(event));
      return event;
    }
  };
}

describe('Conferences audit a11y (F8): focus, WAI-ARIA tabs, uploaders, adminModal & WiFi alert', () => {
  const rawConferences = fs.readFileSync(CONFERENCES_VIEW_PATH, 'utf8');
  const rawLayout = fs.readFileSync(ADMIN_LAYOUT_PATH, 'utf8');
  const html = renderConferencesHtml();

  test('marks #conference-name with data-initial-focus and adds autocomplete attributes on admin entry inputs', () => {
    expect(html).toMatch(/<input[^>]*id="conference-name"[^>]*data-initial-focus[^>]*autocomplete="off"/);
    expect(html).toMatch(/<input[^>]*id="conference-code"[^>]*autocomplete="off"/);
    expect(html).toMatch(/<input[^>]*id="quick-location-name"[^>]*autocomplete="off"/);
    expect(html).toMatch(/<input[^>]*id="quick-location-address"[^>]*autocomplete="off"/);
    expect(html).toMatch(/<input[^>]*id="qr-wifi-name"[^>]*autocomplete="off"/);
    expect(html).toMatch(/<input[^>]*id="qr-allowed-ips"[^>]*autocomplete="off"/);
    expect(html).toMatch(/<input[^>]*id="speaker-full-name"[^>]*autocomplete="off"/);
    expect(html).toMatch(/<input[^>]*id="speaker-work-unit"[^>]*autocomplete="off"/);
  });

  test('implements WAI-ARIA Tabs linkage, roving tabindex, and Arrow/Home/End keyboard navigation skipping locked tabs', () => {
    expect(html).toMatch(/id="conference-tablist"[^>]*role="tablist"/);

    const tabs = ['general', 'registration', 'qr', 'documents', 'speakers'];
    tabs.forEach((tab, idx) => {
      const expectedTabIndex = idx === 0 ? '0' : '-1';
      const expectedSelected = idx === 0 ? 'true' : 'false';
      expect(html).toMatch(
        new RegExp(
          `<button[^>]*role="tab"[^>]*id="conf-tab-btn-${tab}"[^>]*data-tab="${tab}"[^>]*aria-selected="${expectedSelected}"[^>]*aria-controls="conf-tab-panel-${tab}"[^>]*tabindex="${expectedTabIndex}"`
        )
      );
      expect(html).toMatch(
        new RegExp(
          `<div[^>]*id="conf-tab-panel-${tab}"[^>]*data-tab-panel="${tab}"[^>]*role="tabpanel"[^>]*aria-labelledby="conf-tab-btn-${tab}"`
        )
      );
    });

    // Dynamic roving tabindex inside renderWizardState
    expect(rawConferences).toContain("btn.setAttribute('tabindex', isActive ? '0' : '-1');");

    // Keyboard navigation on role="tablist" supporting ArrowDown/Right/Up/Left/Home/End and skipping locked tabs
    expect(rawConferences).toContain("const conferenceTablist = document.getElementById('conference-tablist');");
    expect(rawConferences).toContain("key !== 'ArrowDown' && key !== 'ArrowRight' && key !== 'ArrowUp' && key !== 'ArrowLeft' && key !== 'Home' && key !== 'End'");
    expect(rawConferences).toContain("btn.getAttribute('aria-disabled') !== 'true' && conferenceWizard.isTabUnlocked(btn.dataset.tab)");
    expect(rawConferences).toContain('targetBtn.focus();');
  });

  test('wires visible peer-focus-visible ring on all 3 sr-only file uploaders and compiles selectors into styles.css', () => {
    // 1. Background image uploader: sr-only peer input immediately precedes dropzone label
    expect(html).toMatch(
      /<input[\s\S]*?id="conference-background-input"[\s\S]*?class="sr-only peer"[\s\S]*?>\s*<label for="conference-background-input"[\s\S]*?id="conference-background-dropzone"[\s\S]*?peer-focus-visible:ring-2[\s\S]*?peer-focus-visible:ring-offset-2/
    );

    // 2. Documents uploader: sr-only peer input immediately precedes dropzone label
    expect(html).toMatch(
      /<input[\s\S]*?id="conference-documents-input"[\s\S]*?class="sr-only peer"[\s\S]*?>\s*<label for="conference-documents-input"[\s\S]*?id="conference-documents-dropzone"[\s\S]*?peer-focus-visible:ring-2[\s\S]*?peer-focus-visible:ring-offset-2/
    );

    // 3. Speaker avatar uploader: sr-only peer input immediately precedes trigger label
    expect(html).toMatch(
      /<input[^>]*id="speaker-avatar-input"[^>]*class="sr-only peer"[^>]*>\s*<label for="speaker-avatar-input"[^>]*peer-focus-visible:ring-2[^>]*peer-focus-visible:ring-offset-2/
    );

    // Built Tailwind stylesheet includes the matching peer-focus-visible rules
    const builtCss = fs.readFileSync(BUILT_CSS_PATH, 'utf8');
    expect(builtCss).toContain('.peer:focus-visible ~ .peer-focus-visible\\:ring-2');
    expect(builtCss).toContain('.peer:focus-visible ~ .peer-focus-visible\\:ring-offset-2');
  });

  test('consolidates #conference-modal Escape, backdrop & close-button handling via window.adminModal beforeClose with no duplicate listeners', () => {
    // No duplicate Escape or backdrop click listeners in conferences.ejs
    expect(rawConferences).not.toContain("if (e.key === 'Escape' && conferenceModal");
    expect(rawConferences).not.toContain('if (e.target === conferenceModal) requestCloseModal()');

    // Uses window.adminModal.open with trigger, beforeClose, and onClose
    expect(rawConferences).toContain('window.adminModal.open(conferenceModal, {');
    expect(rawConferences).toContain('beforeClose: canCloseConferenceModal');
    expect(rawConferences).toContain('onClose: resetConferenceFormDirty');
    expect(rawConferences).toContain('window.adminModal.close(conferenceModal);');
    expect(html).toMatch(/id="cancel-conference-btn"[^>]*data-modal-close/);

    // admin.ejs supports options object and skips tabindex="-1" elements in focus trap
    expect(rawLayout).toContain("if (el.getAttribute('tabindex') === '-1') return false;");
    expect(rawLayout).toContain('opts.beforeClose(dialog) === false');
  });

  test('window.adminModal honors data-initial-focus, beforeClose abort/allow on Escape/backdrop/close-btn, focus restore & legacy callers', () => {
    const triggerBtn = createMockElement({ id: 'add-conference-btn' });
    const closeBtn = createMockElement({ id: 'close-conference-modal-btn', attrs: { 'data-modal-close': '' } });
    const lockedTab = createMockElement({ id: 'conf-tab-btn-registration', attrs: { tabindex: '-1' } });
    const nameInput = createMockElement({ id: 'conference-name', attrs: { 'data-initial-focus': '' } });
    const confDialog = createMockElement({
      id: 'conference-modal',
      classes: ['fixed', 'inset-0', 'hidden'],
      dataset: { staticBackdrop: 'true' },
      isDialog: true,
      children: [closeBtn, lockedTab, nameInput]
    });

    const legacyTrigger = createMockElement({ id: 'legacy-btn' });
    const legacyCloseBtn = createMockElement({ id: 'legacy-close', attrs: { 'data-modal-close': '' } });
    const legacyDialog = createMockElement({
      id: 'legacy-modal',
      classes: ['fixed', 'inset-0', 'hidden'],
      dataset: { staticBackdrop: 'true' },
      isDialog: true,
      children: [legacyCloseBtn]
    });

    const runtime = loadAdminModalRuntime([confDialog, legacyDialog]);
    triggerBtn._doc = runtime.document;
    legacyTrigger._doc = runtime.document;

    let dirty = true;
    const onClose = jest.fn();
    const beforeClose = jest.fn(() => !dirty);

    runtime.adminModal.open(confDialog, { trigger: triggerBtn, beforeClose, onClose });
    expect(confDialog.classList.contains('hidden')).toBe(false);
    expect(runtime.document.activeElement).toBe(nameInput);
    expect(closeBtn._focusCalls).toBe(0);

    // Dirty state: Escape, backdrop click, and [data-modal-close] click all abort closing
    runtime.dispatchKeydown('Escape');
    expect(confDialog.classList.contains('hidden')).toBe(false);
    runtime.dispatchClick(confDialog);
    expect(confDialog.classList.contains('hidden')).toBe(false);
    runtime.dispatchClick(closeBtn);
    expect(confDialog.classList.contains('hidden')).toBe(false);
    expect(beforeClose).toHaveBeenCalledTimes(3);
    expect(onClose).not.toHaveBeenCalled();

    // Clean state: Escape closes modal, invokes onClose once, and restores focus to trigger
    dirty = false;
    runtime.dispatchKeydown('Escape');
    expect(confDialog.classList.contains('hidden')).toBe(true);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(runtime.document.activeElement).toBe(triggerBtn);

    // Clean state: backdrop click & [data-modal-close] click also close and restore focus
    runtime.adminModal.open(confDialog, { trigger: triggerBtn, beforeClose, onClose });
    runtime.dispatchClick(confDialog);
    expect(confDialog.classList.contains('hidden')).toBe(true);
    expect(runtime.document.activeElement).toBe(triggerBtn);

    runtime.adminModal.open(confDialog, { trigger: triggerBtn, beforeClose, onClose });
    runtime.dispatchClick(closeBtn);
    expect(confDialog.classList.contains('hidden')).toBe(true);
    expect(runtime.document.activeElement).toBe(triggerBtn);

    // Legacy caller with bare trigger element & data-static-backdrop="true" stays blocked on Escape/backdrop
    runtime.adminModal.open(legacyDialog, legacyTrigger);
    runtime.dispatchKeydown('Escape');
    runtime.dispatchClick(legacyDialog);
    expect(legacyDialog.classList.contains('hidden')).toBe(false);
    runtime.adminModal.close(legacyDialog);
    expect(legacyDialog.classList.contains('hidden')).toBe(true);
    expect(runtime.document.activeElement).toBe(legacyTrigger);
  });

  test('renders inline role="alert" #qr-wifi-name-error linked via aria-describedby and aria-invalid on Step 3', () => {
    expect(html).toMatch(
      /<input[^>]*id="qr-wifi-name"[^>]*aria-invalid="false"[^>]*aria-describedby="qr-wifi-name-hint qr-wifi-name-error"/
    );
    expect(html).toMatch(/<p id="qr-wifi-name-error"[^>]*role="alert"/);
    expect(rawConferences).toContain("const qrWifiNameErrorEl = document.getElementById('qr-wifi-name-error');");
    expect(rawConferences).toContain("qrWifiNameInput.setAttribute('aria-invalid', hasError ? 'true' : 'false');");
    expect(rawConferences).toContain("qrWifiNameInput.addEventListener('input', () => setQrWifiNameError(''));");
    expect(rawConferences).toContain('setQrWifiNameError(msg);');
  });
});
