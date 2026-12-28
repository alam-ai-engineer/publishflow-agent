'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  createPublishFlow,
  evaluateUpdate,
  selectAudience,
  buildAnnouncement,
  ApprovalQueue,
  createDelivery,
} = require('../src/index');

test('new content is a major update', () => {
  const result = evaluateUpdate(null, {
    type: 'service',
    title: 'New Service',
    summary: 'Something new.',
    body: 'Details here.',
  });
  assert.equal(result.decision, 'major');
  assert.equal(result.announce, true);
  assert.equal(result.change.isNew, true);
});

test('typo fix is a minor edit and is ignored', () => {
  const previous = {
    type: 'page',
    title: 'About Us',
    summary: 'We help teams ship reliable software.',
    body: 'We help teams ship reliable software with careful planning.',
  };
  const next = { ...previous, body: 'We help teams ship reliable software, with careful planning.' };
  const result = evaluateUpdate(previous, next);
  assert.equal(result.decision, 'minor');
  assert.equal(result.announce, false);
});

test('large rewrite with announcement keywords is major', () => {
  const previous = {
    type: 'product',
    title: 'Starter Plan',
    summary: 'A simple plan for small teams.',
    body: 'Basic features for getting started.',
  };
  const next = {
    type: 'product',
    title: 'Starter Plan',
    summary: 'Now available with new pricing and a launch offer for every team.',
    body: 'Introducing the upgraded starter plan. New pricing, more seats, priority support and a limited discount for early customers.',
  };
  const result = evaluateUpdate(previous, next);
  assert.equal(result.decision, 'major');
  assert.ok(result.change.score >= 40);
  assert.ok(result.change.reasons.length > 0);
});

test('editor big-update flag forces a major decision', () => {
  const previous = { type: 'news', title: 'Update', summary: 'Short note.', body: 'Short body.' };
  const next = { ...previous, summary: 'Short note, revised.', bigUpdate: true };
  const result = evaluateUpdate(previous, next);
  assert.equal(result.decision, 'major');
});

test('identical content produces no announcement', () => {
  const item = { type: 'page', title: 'Home', summary: 'Welcome.', body: 'Welcome to our site.' };
  const result = evaluateUpdate(item, { ...item });
  assert.equal(result.announce, false);
  assert.equal(result.change.changedFields.length, 0);
});

test('audience rules keep customers, staff and community separate', () => {
  assert.equal(selectAudience({ type: 'service' }).audience, 'customers');
  assert.equal(selectAudience({ type: 'product' }).audience, 'customers');
  assert.equal(selectAudience({ type: 'job' }).audience, 'staff');
  assert.equal(selectAudience({ type: 'community' }).audience, 'community');
  assert.equal(selectAudience({ type: 'news' }, { rules: { news: 'community' } }).audience, 'community');
  assert.equal(selectAudience({ type: 'service', audience: 'staff' }).audience, 'staff');
});

test('announcement contains subject, email body and WhatsApp text', () => {
  const announcement = buildAnnouncement(
    {
      title: 'Cloud Migration Service',
      summary: 'Zero downtime migration.',
      url: 'https://example.com/services/cloud-migration',
    },
    { isNew: true, siteName: 'Acme Services' }
  );
  assert.match(announcement.subject, /Cloud Migration Service/);
  assert.match(announcement.email.body, /Zero downtime migration/);
  assert.match(announcement.email.body, /example\.com/);
  assert.match(announcement.whatsapp.text, /Cloud Migration Service/);
});

test('approval queue enforces one decision only', () => {
  const queue = new ApprovalQueue();
  const approval = queue.create({ audience: 'customers' });
  assert.equal(approval.status, 'pending');
  queue.approve(approval.id, 'manager');
  assert.equal(queue.get(approval.id).status, 'approved');
  assert.throws(() => queue.reject(approval.id), /already approved/);
  assert.throws(() => queue.approve('missing-id'), /not found/);
});

test('delivery is blocked before approval and dry-run by default', async () => {
  const delivery = createDelivery();
  const pending = {
    id: 'a1',
    status: 'pending',
    audience: 'customers',
    announcement: buildAnnouncement({ title: 'Launch' }, {}),
  };
  await assert.rejects(() => delivery.deliver(pending, [{ email: 'a@example.com' }]), /not approved/);

  const approved = { ...pending, status: 'approved' };
  const record = await delivery.deliver(approved, [
    { email: 'a@example.com', whatsapp: '+10000000001' },
  ]);
  assert.equal(record.dryRun, true);
  assert.equal(record.results.length, 2);
  assert.ok(record.results.every((result) => result.status === 'dry-run'));
});

test('full pipeline: major update waits for approval, then delivers', async () => {
  const flow = createPublishFlow({
    siteName: 'Acme Services',
    recipientsByAudience: {
      customers: [{ email: 'customer@example.com', whatsapp: '+10000000001' }],
    },
  });

  const result = flow.handlePublished({
    previous: null,
    next: {
      type: 'service',
      title: 'Cloud Migration Service',
      summary: 'Now available with fixed pricing.',
      body: 'Introducing our new cloud migration service.',
      url: 'https://example.com/services/cloud-migration',
    },
  });

  assert.equal(result.announced, true);
  assert.equal(result.audience, 'customers');
  assert.equal(result.approval.status, 'pending');
  assert.equal(flow.delivery.log.length, 0);

  const { approval, delivery } = await flow.approveAndDeliver(result.approval.id, 'manager');
  assert.equal(approval.status, 'approved');
  assert.equal(delivery.results.length, 2);
});

test('full pipeline: minor edit creates no approval', () => {
  const flow = createPublishFlow();
  const previous = {
    type: 'page',
    title: 'About Us',
    summary: 'We help teams ship reliable software.',
    body: 'We help teams ship reliable software with careful planning.',
  };
  const result = flow.handlePublished({
    previous,
    next: { ...previous, body: 'We help teams ship reliable software, with careful planning.' },
  });
  assert.equal(result.announced, false);
  assert.equal(flow.approvals.list().length, 0);
});
