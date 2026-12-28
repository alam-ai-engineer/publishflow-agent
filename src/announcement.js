'use strict';

/**
 * Announcement builder.
 *
 * Turns a published content item into a ready to review announcement:
 * an email subject and body, plus a short WhatsApp message. A human
 * approves the exact text before anything is delivered.
 */

function clean(value, fallback = '') {
  const text = String(value || '').replace(/\s+/g, ' ').trim();
  return text || fallback;
}

function buildAnnouncement(item, context = {}) {
  const title = clean(item && item.title, 'Website update');
  const summary = clean(item && item.summary);
  const url = clean(item && item.url);
  const siteName = clean(context.siteName, 'our website');
  const isNew = context.isNew === true;

  const subject = isNew ? `New on ${siteName}: ${title}` : `Updated on ${siteName}: ${title}`;

  const emailLines = [
    'Hello,',
    '',
    isNew
      ? `We have published something new: ${title}.`
      : `We have updated ${title} on ${siteName}.`,
  ];
  if (summary) emailLines.push('', summary);
  if (url) emailLines.push('', `Read more: ${url}`);
  emailLines.push('', 'Thank you for staying connected with us.');

  const whatsappLines = [
    isNew ? `New update: ${title}` : `Update: ${title}`,
  ];
  if (summary) whatsappLines.push(summary);
  if (url) whatsappLines.push(url);

  return {
    subject,
    email: {
      subject,
      body: emailLines.join('\n'),
    },
    whatsapp: {
      text: whatsappLines.join('\n'),
    },
  };
}

module.exports = { buildAnnouncement };
