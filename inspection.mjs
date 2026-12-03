const LIKELY_OCCUPIED = 0.2;
const LIKELY_EMPTY = 0.8;

export function hasLayoutEvidence(expected, observed) {
  const half = expected.length / 2;
  const matchesAt = (code, index) => code === observed[index];
  // One matching anchor in each row is required before inferring absence.
  return expected.some((code, index) => index < half && matchesAt(code, index))
    && expected.some((code, index) => index >= half && matchesAt(code, index));
}

export function slotState(expected, observed, emptyScore) {
  if (observed !== null) return observed === expected ? 'match' : 'wrong';
  if (emptyScore >= LIKELY_EMPTY) return 'likelyMissing';
  if (emptyScore <= LIKELY_OCCUPIED) return 'unreadable';
  return 'review';
}
