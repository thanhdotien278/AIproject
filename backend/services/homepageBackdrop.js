const fs = require('fs');
const { resolveStoredBackgroundImagePath } = require('../middleware/conferenceDocumentUpload');

const DEFAULT_HOMEPAGE_BACKDROP_URL = '/images/backdrop.jpg';

function isUsableBackgroundUrl(url) {
  const trimmed = String(url || '').trim();
  if (!trimmed) return false;

  const storedPath = resolveStoredBackgroundImagePath(trimmed);
  if (storedPath) {
    return fs.existsSync(storedPath);
  }

  return trimmed.startsWith('/');
}

async function resolveHomepageConferenceAndBackdrop(ConferenceModel) {
  const activeConference = await ConferenceModel.findOne({ isActive: true })
    .sort({ createdAt: -1 })
    .populate('location');

  const conference = activeConference || await ConferenceModel.findOne()
    .sort({ createdAt: -1 })
    .populate('location');

  if (conference && isUsableBackgroundUrl(conference.backgroundImageUrl)) {
    return {
      conference,
      backdropUrl: conference.backgroundImageUrl.trim()
    };
  }

  const candidates = await ConferenceModel.find({
    backgroundImageUrl: { $exists: true, $nin: ['', null] }
  })
    .sort({ updatedAt: -1, createdAt: -1 })
    .limit(20)
    .select('backgroundImageUrl')
    .lean();

  const matched = Array.isArray(candidates)
    ? candidates.find((item) => isUsableBackgroundUrl(item?.backgroundImageUrl))
    : null;

  return {
    conference,
    backdropUrl: matched ? matched.backgroundImageUrl.trim() : DEFAULT_HOMEPAGE_BACKDROP_URL
  };
}

module.exports = {
  DEFAULT_HOMEPAGE_BACKDROP_URL,
  isUsableBackgroundUrl,
  resolveHomepageConferenceAndBackdrop
};
