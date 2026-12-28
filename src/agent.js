'use strict';

/**
 * PublishFlow Agent core: change detection and major/minor decision.
 *
 * The agent receives a content-published event with the previous and the
 * new version of a content item. It compares both versions, scores how
 * meaningful the change is, and decides whether the update deserves an
 * announcement (major) or should be quietly ignored (minor).
 */

const MAJOR_KEYWORDS = [
  'new', 'launch', 'launched', 'introducing', 'now available', 'price',
  'pricing', 'offer', 'discount', 'deadline', 'opening', 'hiring',
  'event', 'release', 'upgrade', 'important', 'announcement',
];

const DEFAULT_THRESHOLD = 40;

function normalizeText(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenSet(value) {
  const text = normalizeText(value);
  return new Set(text ? text.split(' ') : []);
}

/** Jaccard similarity between two texts, 0 (different) to 1 (identical). */
function textSimilarity(a, b) {
  const setA = tokenSet(a);
  const setB = tokenSet(b);
  if (setA.size === 0 && setB.size === 0) return 1;
  if (setA.size === 0 || setB.size === 0) return 0;
  let shared = 0;
  for (const token of setA) {
    if (setB.has(token)) shared += 1;
  }
  return shared / (setA.size + setB.size - shared);
}

function contentText(item) {
  if (!item) return '';
  return [item.title, item.summary, item.body].filter(Boolean).join(' ');
}

/**
 * Compare the previous and new version of a content item.
 * Returns the list of changed fields and a meaningful-change score.
 */
function detectChange(previous, next) {
  const changedFields = [];
  const reasons = [];
  let score = 0;

  if (!previous) {
    return {
      isNew: true,
      changedFields: ['title', 'summary', 'body'],
      score: 100,
      similarity: 0,
      reasons: ['Brand new content item published'],
    };
  }

  if (normalizeText(previous.title) !== normalizeText(next.title)) {
    changedFields.push('title');
    score += 30;
    reasons.push('Title changed');
  }

  if (normalizeText(previous.category) !== normalizeText(next.category)) {
    changedFields.push('category');
    score += 15;
    reasons.push('Category changed');
  }

  const summarySimilarity = textSimilarity(previous.summary, next.summary);
  if (summarySimilarity < 1) {
    changedFields.push('summary');
    score += Math.round((1 - summarySimilarity) * 30);
    if (summarySimilarity < 0.7) reasons.push('Summary changed significantly');
  }

  const bodySimilarity = textSimilarity(previous.body, next.body);
  if (bodySimilarity < 1) {
    changedFields.push('body');
    score += Math.round((1 - bodySimilarity) * 40);
    if (bodySimilarity < 0.7) reasons.push('Body content changed significantly');
  }

  const nextText = normalizeText(contentText(next));
  const previousText = normalizeText(contentText(previous));
  const newKeywords = MAJOR_KEYWORDS.filter(
    (keyword) => nextText.includes(keyword) && !previousText.includes(keyword)
  );
  if (newKeywords.length > 0) {
    score += Math.min(newKeywords.length * 10, 30);
    reasons.push(`New announcement keywords: ${newKeywords.join(', ')}`);
  }

  if (next.bigUpdate === true) {
    score += 50;
    reasons.push('Marked as a big update by the editor');
  }

  const similarity = textSimilarity(contentText(previous), contentText(next));
  if (changedFields.length > 0 && similarity >= 0.97 && score < DEFAULT_THRESHOLD) {
    reasons.push('Change is very small, likely a typo or formatting fix');
  }

  return {
    isNew: false,
    changedFields,
    score: Math.min(score, 100),
    similarity: Number(similarity.toFixed(3)),
    reasons,
  };
}

/**
 * Decide whether a detected change is major (announce) or minor (ignore).
 */
function decide(change, options = {}) {
  const threshold = options.threshold ?? DEFAULT_THRESHOLD;
  if (change.changedFields.length === 0) {
    return { decision: 'minor', announce: false, reason: 'No content change detected' };
  }
  if (change.isNew) {
    return { decision: 'major', announce: true, reason: 'New content published' };
  }
  if (change.score >= threshold) {
    return {
      decision: 'major',
      announce: true,
      reason: `Meaningful change score ${change.score} reached threshold ${threshold}`,
    };
  }
  return {
    decision: 'minor',
    announce: false,
    reason: `Change score ${change.score} is below threshold ${threshold}`,
  };
}

/** Run detection and decision together for one published event. */
function evaluateUpdate(previous, next, options = {}) {
  const change = detectChange(previous, next);
  const verdict = decide(change, options);
  return { change, ...verdict };
}

module.exports = {
  MAJOR_KEYWORDS,
  DEFAULT_THRESHOLD,
  normalizeText,
  textSimilarity,
  detectChange,
  decide,
  evaluateUpdate,
};
