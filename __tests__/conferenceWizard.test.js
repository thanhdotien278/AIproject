const fs = require('fs');
const path = require('path');

const {
  STEP_ORDER,
  REQUIRED_LAST_STEP_INDEX,
  getStepIndex,
  createConferenceWizard
} = require('../frontend/public/js/conference-wizard');

describe('conference wizard state machine', () => {
  test('starts at step 1 (general) with save disabled and later tabs locked', () => {
    const wizard = createConferenceWizard();
    const state = wizard.getState();

    expect(STEP_ORDER).toEqual(['general', 'registration', 'qr', 'documents']);
    expect(REQUIRED_LAST_STEP_INDEX).toBe(2);
    expect(getStepIndex('qr')).toBe(2);

    expect(state.currentTab).toBe('general');
    expect(state.currentIndex).toBe(0);
    expect(state.canGoPrev).toBe(false);
    expect(state.canGoNext).toBe(true);
    expect(state.canOpenOptionalDocuments).toBe(false);
    expect(state.canSave).toBe(false);
    expect(state.stepLabel).toBe('Bước 1 / 3');

    expect(wizard.isTabUnlocked('general')).toBe(true);
    expect(wizard.isTabUnlocked('registration')).toBe(false);
    expect(wizard.isTabUnlocked('qr')).toBe(false);
    expect(wizard.isTabUnlocked('documents')).toBe(false);
  });

  test('blocks skipping ahead via tab click before completing prior steps', () => {
    const wizard = createConferenceWizard();

    expect(wizard.goToTab('registration').blocked).toBe(true);
    expect(wizard.goToTab('qr').blocked).toBe(true);
    expect(wizard.goToTab('documents').blocked).toBe(true);
    expect(wizard.getState().currentTab).toBe('general');
  });

  test('does not advance when current step validation fails', () => {
    const wizard = createConferenceWizard();
    const result = wizard.goNext((step) => step !== 'general');

    expect(result.ok).toBe(false);
    expect(result.state.currentTab).toBe('general');
    expect(wizard.isTabUnlocked('registration')).toBe(false);
  });

  test('requires walking through general -> registration -> qr before save and optional documents unlock', () => {
    const wizard = createConferenceWizard();

    const step2 = wizard.goNext(() => true);
    expect(step2.ok).toBe(true);
    expect(step2.state.currentTab).toBe('registration');
    expect(step2.state.canGoPrev).toBe(true);
    expect(step2.state.canGoNext).toBe(true);
    expect(step2.state.canSave).toBe(false);
    expect(step2.state.stepLabel).toBe('Bước 2 / 3');
    expect(wizard.isTabUnlocked('qr')).toBe(false);
    expect(wizard.isTabUnlocked('documents')).toBe(false);

    const step3 = wizard.goNext(() => true);
    expect(step3.ok).toBe(true);
    expect(step3.state.currentTab).toBe('qr');
    expect(step3.state.canGoPrev).toBe(true);
    expect(step3.state.canGoNext).toBe(false);
    expect(step3.state.canOpenOptionalDocuments).toBe(true);
    expect(step3.state.canSave).toBe(true);
    expect(step3.state.stepLabel).toBe('Bước 3 / 3');
    expect(wizard.isTabUnlocked('documents')).toBe(true);
  });

  test('allows optional step 4 (documents) after step 3 and keeps save enabled', () => {
    const wizard = createConferenceWizard();
    wizard.goNext();
    wizard.goNext();

    const step4 = wizard.goToTab('documents', () => true);
    expect(step4.ok).toBe(true);
    expect(step4.state.currentTab).toBe('documents');
    expect(step4.state.canGoPrev).toBe(true);
    expect(step4.state.canGoNext).toBe(false);
    expect(step4.state.canOpenOptionalDocuments).toBe(false);
    expect(step4.state.canSave).toBe(true);
    expect(step4.state.stepLabel).toBe('Bước 4 (Tùy chọn)');

    const backToQr = wizard.goPrev();
    expect(backToQr.ok).toBe(true);
    expect(backToQr.state.currentTab).toBe('qr');
  });

  test('re-validates intermediate steps when jumping forward after stepping back and resets cleanly', () => {
    const wizard = createConferenceWizard();
    wizard.goNext();
    wizard.goNext();

    wizard.goToTab('general');
    expect(wizard.getState().canSave).toBe(false);

    const jumpResult = wizard.goToTab('qr', (step) => step !== 'registration');
    expect(jumpResult.ok).toBe(false);
    expect(jumpResult.blocked).toBe(false);
    expect(jumpResult.state.currentTab).toBe('registration');

    const resetState = wizard.reset();
    expect(resetState.currentTab).toBe('general');
    expect(resetState.canSave).toBe(false);
    expect(wizard.isTabUnlocked('registration')).toBe(false);
  });

  test('unlocks all 4 tabs and allows saving from step 1 in edit mode', () => {
    const wizard = createConferenceWizard();
    const editState = wizard.setEditMode(true);

    expect(editState.isEditMode).toBe(true);
    expect(editState.canSave).toBe(true);
    expect(editState.stepLabel).toBe('Mục 1 / 4');
    expect(wizard.isTabUnlocked('general')).toBe(true);
    expect(wizard.isTabUnlocked('registration')).toBe(true);
    expect(wizard.isTabUnlocked('qr')).toBe(true);
    expect(wizard.isTabUnlocked('documents')).toBe(true);

    const jumped = wizard.goToTab('documents');
    expect(jumped.ok).toBe(true);
    expect(jumped.state.currentTab).toBe('documents');
    expect(jumped.state.canSave).toBe(true);
    expect(jumped.state.stepLabel).toBe('Mục 4 / 4');

    const resetState = wizard.reset();
    expect(resetState.isEditMode).toBe(false);
    expect(resetState.canSave).toBe(false);
    expect(wizard.isTabUnlocked('documents')).toBe(false);
  });
});

describe('conferences modal wizard wiring', () => {
  const conferencesViewPath = path.join(__dirname, '..', 'frontend', 'views', 'admin', 'conferences.ejs');
  const conferencesViewSrc = fs.readFileSync(conferencesViewPath, 'utf8');

  test('loads conference-wizard.js and wires step controls, reset on add/edit, and early-submit guard', () => {
    expect(conferencesViewSrc).toContain('<script src="/js/conference-wizard.js"></script>');
    expect(conferencesViewSrc).toContain('id="prev-conference-step-btn"');
    expect(conferencesViewSrc).toContain('id="next-conference-step-btn"');
    expect(conferencesViewSrc).toContain('id="optional-documents-step-btn"');
    expect(conferencesViewSrc).toContain('id="save-conference-btn"');
    expect(conferencesViewSrc).toContain('id="conference-step-indicator"');
    expect(conferencesViewSrc).toContain('4. Tài liệu đính kèm (Tùy chọn)');

    const resetCalls = conferencesViewSrc.match(/resetConferenceWizard\(\);/g) || [];
    expect(resetCalls.length).toBeGreaterThanOrEqual(2);

    expect(conferencesViewSrc).toContain('if (!conferenceWizard.getState().canSave)');
    expect(conferencesViewSrc).toContain('handleNextStep();');
  });

  test('wires edit mode unlocking, accessible h2 modal heading, and mode badge', () => {
    expect(conferencesViewSrc).toContain('conferenceWizard.setEditMode(true);');
    expect(conferencesViewSrc).toContain('<h2 id="modal-title"');
    expect(conferencesViewSrc).toContain('id="conference-modal-mode-badge"');
  });
});
