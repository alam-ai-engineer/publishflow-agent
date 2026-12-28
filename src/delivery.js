'use strict';

/**
 * Delivery adapters.
 *
 * Dry-run is the default: deliveries are recorded, nothing is sent.
 * To send for real, plug in your own provider functions:
 *
 *   const delivery = createDelivery({
 *     dryRun: false,
 *     emailSender: async ({ to, subject, body }) => { ... },
 *     whatsappSender: async ({ to, text }) => { ... },
 *   });
 *
 * Provider credentials belong in environment variables on your server.
 * They never belong in this repository.
 */

function createDelivery(options = {}) {
  const dryRun = options.dryRun !== false;
  const emailSender = options.emailSender || null;
  const whatsappSender = options.whatsappSender || null;
  const log = [];

  async function deliver(approval, recipients = []) {
    if (!approval || approval.status !== 'approved') {
      throw new Error('Delivery blocked: announcement is not approved');
    }

    const results = [];
    for (const recipient of recipients) {
      for (const channel of ['email', 'whatsapp']) {
        const address = channel === 'email' ? recipient.email : recipient.whatsapp;
        if (!address) continue;

        const message =
          channel === 'email'
            ? { to: address, subject: approval.announcement.email.subject, body: approval.announcement.email.body }
            : { to: address, text: approval.announcement.whatsapp.text };

        if (dryRun) {
          results.push({ channel, to: address, status: 'dry-run', message });
          continue;
        }

        const sender = channel === 'email' ? emailSender : whatsappSender;
        if (!sender) {
          results.push({ channel, to: address, status: 'skipped', reason: `No ${channel} sender configured` });
          continue;
        }

        await sender(message);
        results.push({ channel, to: address, status: 'sent' });
      }
    }

    const record = {
      approvalId: approval.id,
      audience: approval.audience,
      dryRun,
      deliveredAt: new Date().toISOString(),
      results,
    };
    log.push(record);
    return record;
  }

  return { deliver, log, dryRun };
}

module.exports = { createDelivery };
