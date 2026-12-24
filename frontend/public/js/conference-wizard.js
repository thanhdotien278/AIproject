(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.__conferenceWizard = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const STEP_ORDER = ['general', 'registration', 'qr', 'documents', 'speakers'];
  const REQUIRED_LAST_STEP_INDEX = 2;
  const OPTIONAL_STEP_LABELS = {
    documents: 'Tùy chọn • Tài liệu đính kèm',
    speakers: 'Tùy chọn • Diễn giả'
  };

  function getStepIndex(tabName) {
    return STEP_ORDER.indexOf(tabName);
  }

  function createConferenceWizard() {
    let currentIndex = 0;
    let maxReachedIndex = 0;
    let editMode = false;

    function getMaxUnlockedIndex() {
      return editMode || maxReachedIndex >= REQUIRED_LAST_STEP_INDEX
        ? STEP_ORDER.length - 1
        : maxReachedIndex;
    }

    function getState() {
      const maxUnlockedIndex = getMaxUnlockedIndex();
      const hasCompletedRequiredSteps = maxReachedIndex >= REQUIRED_LAST_STEP_INDEX;
      const currentTab = STEP_ORDER[currentIndex];
      const isOptionalStep = currentIndex > REQUIRED_LAST_STEP_INDEX;
      const stepLabel = isOptionalStep
        ? (OPTIONAL_STEP_LABELS[currentTab] || 'Tùy chọn bổ sung')
        : `Bước ${currentIndex + 1} / ${REQUIRED_LAST_STEP_INDEX + 1}`;

      return {
        steps: STEP_ORDER.slice(),
        currentIndex,
        currentTab,
        isOptionalStep,
        maxReachedIndex,
        maxUnlockedIndex,
        isEditMode: editMode,
        canGoPrev: currentIndex > 0,
        canGoNext: editMode
          ? currentIndex < STEP_ORDER.length - 1
          : currentIndex < REQUIRED_LAST_STEP_INDEX,
        canOpenOptionalDocuments: !editMode && currentIndex === REQUIRED_LAST_STEP_INDEX,
        canOpenOptionalSpeakers: !editMode && currentIndex >= REQUIRED_LAST_STEP_INDEX && currentIndex !== getStepIndex('speakers'),
        canSave: editMode ? true : (hasCompletedRequiredSteps && currentIndex >= REQUIRED_LAST_STEP_INDEX),
        hasCompletedRequiredSteps,
        stepLabel
      };
    }

    function reset() {
      currentIndex = 0;
      maxReachedIndex = 0;
      editMode = false;
      return getState();
    }

    function setEditMode(enabled) {
      editMode = Boolean(enabled);
      if (editMode) {
        maxReachedIndex = STEP_ORDER.length - 1;
      }
      return getState();
    }

    function isTabUnlocked(tabName) {
      const idx = getStepIndex(tabName);
      return idx >= 0 && idx <= getMaxUnlockedIndex();
    }

    function goNext(validateCurrentStep) {
      if (currentIndex >= STEP_ORDER.length - 1) {
        return { ok: false, state: getState() };
      }

      if (typeof validateCurrentStep === 'function' && !validateCurrentStep(STEP_ORDER[currentIndex])) {
        return { ok: false, state: getState() };
      }

      currentIndex += 1;
      maxReachedIndex = Math.max(maxReachedIndex, currentIndex);
      return { ok: true, state: getState() };
    }

    function goPrev() {
      if (currentIndex <= 0) {
        return { ok: false, state: getState() };
      }

      currentIndex -= 1;
      return { ok: true, state: getState() };
    }

    function goToTab(tabName, validateStep) {
      const targetIndex = getStepIndex(tabName);
      if (targetIndex < 0 || targetIndex > getMaxUnlockedIndex()) {
        return { ok: false, blocked: true, state: getState() };
      }

      if (!editMode && targetIndex > currentIndex && typeof validateStep === 'function') {
        for (let idx = currentIndex; idx < targetIndex; idx += 1) {
          if (!validateStep(STEP_ORDER[idx])) {
            currentIndex = idx;
            return { ok: false, blocked: false, state: getState() };
          }
        }
      }

      currentIndex = targetIndex;
      maxReachedIndex = Math.max(maxReachedIndex, currentIndex);
      return { ok: true, blocked: false, state: getState() };
    }

    function focusInvalidStep(tabName) {
      const targetIndex = getStepIndex(tabName);
      if (targetIndex >= 0 && targetIndex <= getMaxUnlockedIndex()) {
        currentIndex = targetIndex;
      }
      return getState();
    }

    return {
      getState,
      reset,
      setEditMode,
      isTabUnlocked,
      goNext,
      goPrev,
      goToTab,
      focusInvalidStep
    };
  }

  return {
    STEP_ORDER,
    REQUIRED_LAST_STEP_INDEX,
    getStepIndex,
    createConferenceWizard
  };
});
