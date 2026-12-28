'use strict';

/**
 * Audience selection.
 *
 * Every announcement goes to exactly one audience. Customers, staff and
 * community lists stay separate, so a job opening never lands in a
 * customer inbox and a product launch never spams internal staff.
 */

const DEFAULT_RULES = {
  service: 'customers',
  product: 'customers',
  news: 'customers',
  download: 'customers',
  page: 'customers',
  job: 'staff',
  career: 'staff',
  internal: 'staff',
  community: 'community',
  event: 'community',
};

const AUDIENCES = ['customers', 'staff', 'community'];

/**
 * Pick the audience for a content item.
 * Rules can be overridden per deployment, for example:
 *   selectAudience(item, { rules: { news: 'community' } })
 * An explicit audience on the item always wins, if it is a known audience.
 */
function selectAudience(item, options = {}) {
  const rules = { ...DEFAULT_RULES, ...(options.rules || {}) };

  if (item && AUDIENCES.includes(item.audience)) {
    return { audience: item.audience, reason: 'Audience set explicitly on the content item' };
  }

  const type = String((item && item.type) || '').toLowerCase();
  if (rules[type]) {
    return { audience: rules[type], reason: `Content type "${type}" maps to ${rules[type]}` };
  }

  return {
    audience: options.fallback || 'customers',
    reason: `Unknown content type "${type || 'none'}", using fallback audience`,
  };
}

module.exports = { DEFAULT_RULES, AUDIENCES, selectAudience };
