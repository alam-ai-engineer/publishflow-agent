'use strict';

/**
 * PublishFlow Agent: one pipeline from publish to the right people.
 *
 *   content published
 *     -> change detected (old compared with new)
 *     -> major update? minor edits are ignored
 *     -> right audience selected
 *     -> announcement prepared
 *     -> human approval
 *     -> email and WhatsApp delivery
 */

const { evaluateUpdate } = require('./agent');
const { selectAudience } = require('./audience');
const { buildAnnouncement } = require('./announcement');
const { ApprovalQueue } = require('./approval');
const { createDelivery } = require('./delivery');

function createPublishFlow(options = {}) {
  const approvals = new ApprovalQueue();
  const delivery = createDelivery(options.delivery || {});
  const recipientsByAudience = options.recipientsByAudience || {};

  /**
   * Handle one content-published event.
   * event = { previous: {...} | null, next: {...} }
   * Returns the decision, and for major updates the pending approval.
   */
  function handlePublished(event) {
    if (!event || !event.next) {
      throw new Error('Event must include the published content item as "next"');
    }

    const evaluation = evaluateUpdate(event.previous || null, event.next, options);
    if (!evaluation.announce) {
      return { announced: false, ...evaluation };
    }

    const { audience, reason: audienceReason } = selectAudience(event.next, options);
    const announcement = buildAnnouncement(event.next, {
      isNew: evaluation.change.isNew,
      siteName: options.siteName,
    });

    const approval = approvals.create({
      audience,
      audienceReason,
      contentType: event.next.type || null,
      contentTitle: event.next.title || null,
      change: evaluation.change,
      announcement,
    });

    return { announced: true, ...evaluation, audience, approval };
  }

  /** Approve an announcement and deliver it to its audience. */
  async function approveAndDeliver(id, decidedBy) {
    const approval = approvals.approve(id, decidedBy);
    const recipients = recipientsByAudience[approval.audience] || [];
    const record = await delivery.deliver(approval, recipients);
    return { approval, delivery: record };
  }

  function reject(id, decidedBy) {
    return approvals.reject(id, decidedBy);
  }

  return { handlePublished, approveAndDeliver, reject, approvals, delivery };
}

module.exports = {
  createPublishFlow,
  evaluateUpdate,
  selectAudience,
  buildAnnouncement,
  ApprovalQueue,
  createDelivery,
};
