(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.__rankNormalization = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const LEVEL_BY_NUMBER = {
    1: 'Thiếu',
    2: 'Trung',
    3: 'Thượng',
    4: 'Đại',
  };

  const LEVEL_BY_KEY = {
    thieu: 'Thiếu',
    trung: 'Trung',
    thuong: 'Thượng',
    dai: 'Đại',
  };

  const GROUP_BY_SYMBOL = {
    '/': 'úy',
    '//': 'tá',
    '*': 'tướng',
    '★': 'tướng',
  };

  const GROUP_BY_KEY = {
    uy: 'úy',
    ta: 'tá',
    tuong: 'tướng',
  };

  function toStringOrEmpty(value) {
    if (value === null || value === undefined) return '';
    if (typeof value === 'string') return value;
    return String(value);
  }

  function foldVietnamese(value) {
    return toStringOrEmpty(value)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      // NFD does not decompose Đ/đ, which appears in Đại tá/Đại úy/Đại tướng.
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase();
  }

  function normalizeRank(input) {
    const trimmed = toStringOrEmpty(input).trim().replace(/\s+/g, ' ');
    if (!trimmed) return '';

    const candidate = trimmed.replace(/[.,;:]+$/, '').trim();
    if (!candidate) return trimmed;

    const shorthandMatch = candidate.match(/^([1-4])\s*(\/\/|\/|[*★])$/);
    if (shorthandMatch) {
      return `${LEVEL_BY_NUMBER[shorthandMatch[1]]} ${GROUP_BY_SYMBOL[shorthandMatch[2]]}`;
    }

    if (/^[*★](?:\s*[*★]){0,3}$/.test(candidate)) {
      const starCount = candidate.replace(/\s+/g, '').length;
      if (LEVEL_BY_NUMBER[starCount]) {
        return `${LEVEL_BY_NUMBER[starCount]} tướng`;
      }
    }

    const folded = foldVietnamese(candidate);
    const fullMatch = folded.match(/^(thieu|trung|thuong|dai)\s*(uy|ta|tuong)$/);
    if (fullMatch) {
      return `${LEVEL_BY_KEY[fullMatch[1]]} ${GROUP_BY_KEY[fullMatch[2]]}`;
    }

    return trimmed;
  }

  function formatRankAndAcademic(rank, academic, { formatAcademic, omitOtherAcademic = false } = {}) {
    const normalizedRank = normalizeRank(rank);
    const rawAcademic = toStringOrEmpty(academic).trim();
    let normalizedAcademic = typeof formatAcademic === 'function'
      ? toStringOrEmpty(formatAcademic(rawAcademic)).trim()
      : rawAcademic;

    const foldedAcademic = foldVietnamese(normalizedAcademic);
    if (omitOtherAcademic && (foldedAcademic === 'khac' || foldedAcademic === 'cu nhan')) {
      normalizedAcademic = '';
    }

    if (normalizedRank && normalizedAcademic) {
      return `${normalizedRank}, ${normalizedAcademic}`;
    }
    return normalizedRank || normalizedAcademic || '';
  }

  function formatParticipantDisplayName(participant, { formatAcademic } = {}) {
    const prefix = formatRankAndAcademic(participant?.rank, participant?.academic, {
      formatAcademic,
      omitOtherAcademic: true,
    });
    const name = toStringOrEmpty(participant?.fullName || participant?.name).trim();
    return [prefix, name].filter(Boolean).join(' ') || '—';
  }

  return {
    normalizeRank,
    formatRankAndAcademic,
    formatParticipantDisplayName,
  };
});
