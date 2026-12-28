'use strict';

/**
 * Approval queue.
 *
 * The agent prepares announcements, a human decides. Every announcement
 * starts as "pending" and can move to "approved" or "rejected" exactly
 * once. Delivery is impossible from any state except "approved".
 */

const { randomUUID } = require('node:crypto');

class ApprovalQueue {
  constructor() {
    this.items = new Map();
  }

  create(draft) {
    const approval = {
      id: randomUUID(),
      status: 'pending',
      createdAt: new Date().toISOString(),
      decidedAt: null,
      decidedBy: null,
      ...draft,
    };
    this.items.set(approval.id, approval);
    return approval;
  }

  get(id) {
    return this.items.get(id) || null;
  }

  list(status) {
    const all = [...this.items.values()];
    return status ? all.filter((item) => item.status === status) : all;
  }

  approve(id, decidedBy = 'approver') {
    return this.decide(id, 'approved', decidedBy);
  }

  reject(id, decidedBy = 'approver') {
    return this.decide(id, 'rejected', decidedBy);
  }

  decide(id, status, decidedBy) {
    const approval = this.items.get(id);
    if (!approval) {
      throw new Error(`Approval not found: ${id}`);
    }
    if (approval.status !== 'pending') {
      throw new Error(`Approval ${id} is already ${approval.status} and cannot change`);
    }
    approval.status = status;
    approval.decidedAt = new Date().toISOString();
    approval.decidedBy = decidedBy;
    return approval;
  }
}

module.exports = { ApprovalQueue };
