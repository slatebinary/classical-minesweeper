const SEMVER_PATTERN = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

/**
 * Compare two strict numeric semantic versions.
 * Returns -1, 0, or 1; returns null when either value is not a valid version.
 */
export function compareVersions(left, right) {
  if (typeof left !== 'string' || typeof right !== 'string') return null;
  const leftMatch = left.match(SEMVER_PATTERN);
  const rightMatch = right.match(SEMVER_PATTERN);
  if (!leftMatch || !rightMatch) return null;

  for (let index = 1; index <= 3; index += 1) {
    const leftPart = Number(leftMatch[index]);
    const rightPart = Number(rightMatch[index]);
    if (!Number.isSafeInteger(leftPart) || !Number.isSafeInteger(rightPart)) return null;
    if (leftPart > rightPart) return 1;
    if (leftPart < rightPart) return -1;
  }
  return 0;
}

export function isNewerVersion(candidate, current) {
  return compareVersions(candidate, current) === 1;
}

/**
 * Only offer a verified newer release. A dismissed release stays suppressed
 * until a still newer release appears; an explicit manual check may override it.
 */
export function shouldShowUpdate(candidate, current, dismissed = null, force = false) {
  if (!isNewerVersion(candidate, current)) return false;
  if (force || !dismissed || compareVersions(dismissed, current) === null) return true;
  return isNewerVersion(candidate, dismissed);
}
