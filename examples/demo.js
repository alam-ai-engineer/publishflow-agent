'use strict';

/**
 * Runnable demo with fictional data.
 *   npm run demo
 *
 * Shows the full flow for a major update, then a minor edit being ignored.
 * Delivery runs in dry-run mode, so nothing is actually sent.
 */

const { createPublishFlow } = require('../src/index');

async function main() {
  const flow = createPublishFlow({
    siteName: 'Acme Services',
    recipientsByAudience: {
      customers: [
        { email: 'customer-one@example.com', whatsapp: '+10000000001' },
        { email: 'customer-two@example.com', whatsapp: '+10000000002' },
      ],
      staff: [{ email: 'team@example.com' }],
      community: [{ email: 'community@example.com' }],
    },
  });

  console.log('=== 1. Major update: new service published ===');
  const major = flow.handlePublished({
    previous: null,
    next: {
      type: 'service',
      title: 'Cloud Migration Service',
      summary: 'Move your servers to the cloud with zero downtime. Now available for small and mid-size teams.',
      body: 'Our new cloud migration service is now available. Fixed pricing, guided onboarding and a dedicated engineer for every project.',
      url: 'https://example.com/services/cloud-migration',
    },
  });
  console.log(`Decision: ${major.decision} (score ${major.change.score})`);
  console.log(`Audience: ${major.audience}`);
  console.log(`Subject: ${major.approval.announcement.subject}`);
  console.log(`Approval status: ${major.approval.status}`);

  console.log('\n=== 2. Human approves, delivery runs (dry-run) ===');
  const { delivery } = await flow.approveAndDeliver(major.approval.id, 'demo-approver');
  for (const result of delivery.results) {
    console.log(`  ${result.channel} -> ${result.to}: ${result.status}`);
  }

  console.log('\n=== 3. Minor edit: typo fix is ignored ===');
  const minor = flow.handlePublished({
    previous: {
      type: 'page',
      title: 'About Us',
      summary: 'We help teams ship reliable software.',
      body: 'We help teams ship reliable software with careful planning and honest timelines.',
    },
    next: {
      type: 'page',
      title: 'About Us',
      summary: 'We help teams ship reliable software.',
      body: 'We help teams ship reliable software with careful planning and honest, clear timelines.',
    },
  });
  console.log(`Decision: ${minor.decision} (score ${minor.change.score})`);
  console.log(`Reason: ${minor.reason}`);
  console.log('No announcement created.');

  console.log('\n=== 4. Job opening goes to staff, not customers ===');
  const job = flow.handlePublished({
    previous: null,
    next: {
      type: 'job',
      title: 'Frontend Developer',
      summary: 'We are hiring a frontend developer to join our product team.',
      body: 'Apply with your portfolio. Remote friendly, deadline end of this month.',
      url: 'https://example.com/careers/frontend-developer',
    },
  });
  console.log(`Decision: ${job.decision}, audience: ${job.audience}`);
  console.log('Left pending for approval. Nothing sent.');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
