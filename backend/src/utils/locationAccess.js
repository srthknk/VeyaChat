export const LOCATION_MAX_AGE_MS = 2 * 60 * 60 * 1000;

export const hasRecentLocation = (location, now = Date.now()) => {
  if (!location || !Number.isFinite(location.latitude) || !Number.isFinite(location.longitude)) {
    return false;
  }

  const updatedAt = new Date(location.updatedAt).getTime();
  const age = now - updatedAt;
  return Number.isFinite(updatedAt) && age >= 0 && age <= LOCATION_MAX_AGE_MS;
};
