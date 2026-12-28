# PublishFlow Agent

![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933)
![Dependencies](https://img.shields.io/badge/dependencies-none-blue)
![License](https://img.shields.io/badge/license-MIT-green)
![Tests](https://img.shields.io/badge/tests-node%3Atest-brightgreen)

**Publish once. Website updated. Right people informed.**

PublishFlow Agent is an approval-first website update agent that detects meaningful content changes, selects the right audience, prepares announcements, and delivers them by email and WhatsApp after human approval.

Most websites publish content and then rely on someone remembering to tell people. PublishFlow Agent closes that gap. When content is published, the agent compares the old and new versions, decides whether the change actually matters, picks the right audience, drafts the announcement, and waits for a human to approve it. Minor edits, like typo fixes, are ignored automatically, so people only hear about updates that are worth their attention.

![Agent workflow](docs/workflow.png)

## How it works

1. **Content published.** Your content system sends a publish event with the previous and new version of the item.
2. **Change detected.** The agent compares title, summary, body and category, and scores how meaningful the change is.
3. **Major or minor decision.** New content, large rewrites and announcement keywords count as major. Small fixes are ignored.
4. **Right audience selected.** Services and products go to customers, job openings go to staff, community content goes to the community. Audiences are never mixed.
5. **Announcement prepared.** The agent drafts the email subject and body, plus a short WhatsApp message.
6. **Human approval.** Nothing is sent before a person approves the exact announcement.
7. **Delivered.** Approved announcements go out by email and WhatsApp through your own providers.

```mermaid
flowchart TD
    A[Content published] --> B[Change detected<br/>old compared with new]
    B --> C{Major update?}
    C -->|Minor edit| D[Ignored]
    C -->|Yes| E[Right audience selected<br/>customers, staff or community]
    E --> F[Announcement prepared<br/>email and WhatsApp drafts]
    F --> G{Human approval}
    G -->|Rejected| H[Nothing sent]
    G -->|Approved| I[Delivered<br/>email and WhatsApp]
```

## Features

- **Meaningful change detection** with a transparent scoring model and human readable reasons for every decision.
- **Major and minor classification** so typo fixes never trigger announcements.
- **Audience routing rules** that keep customers, staff and community lists separate, with per deployment overrides.
- **Announcement drafting** for both email and WhatsApp from the same published content.
- **Approval gate** with a strict pending, approved, rejected state machine. Delivery before approval is impossible.
- **Dry-run by default.** Deliveries are recorded, nothing is sent, until you plug in real providers and turn dry-run off.
- **Zero dependencies.** Pure Node.js 18 or newer, using only the standard library.
- **Small HTTP API** so any content system can send publish events with a webhook.

## Quick start

```bash
git clone https://github.com/alam-ai-engineer/publishflow-agent.git
cd publishflow-agent
npm test
npm run demo
```

The demo runs the full pipeline with fictional data: a new service announcement, human approval, dry-run delivery, a minor edit being ignored, and a job opening routed to staff instead of customers.

Start the API server:

```bash
npm start
```

The server listens on `http://localhost:4100` unless `PORT` is set.

## API

| Method | Endpoint | Description |
| --- | --- | --- |
| GET | `/health` | Service health check |
| POST | `/events/content-published` | Send a publish event with `previous` and `next` content |
| GET | `/approvals?status=pending` | List announcements waiting for approval |
| POST | `/approvals/:id/approve` | Approve an announcement and deliver it |
| POST | `/approvals/:id/reject` | Reject an announcement, nothing is sent |

Example publish event:

```bash
curl -X POST http://localhost:4100/events/content-published \
  -H "Content-Type: application/json" \
  -d '{
    "previous": null,
    "next": {
      "type": "service",
      "title": "Cloud Migration Service",
      "summary": "Move your servers to the cloud with zero downtime. Now available.",
      "body": "Introducing our new cloud migration service with fixed pricing.",
      "url": "https://example.com/services/cloud-migration"
    }
  }'
```

A major update returns `201` with the pending approval. A minor edit returns `200` with the decision and the reason it was ignored.

## Use it as a library

```js
const { createPublishFlow } = require('./src/index');

const flow = createPublishFlow({
  siteName: 'Acme Services',
  recipientsByAudience: {
    customers: [{ email: 'customer@example.com', whatsapp: '+10000000001' }],
    staff: [{ email: 'team@example.com' }],
    community: [],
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

if (result.announced) {
  // Show result.approval.announcement to a human first.
  await flow.approveAndDeliver(result.approval.id, 'manager');
}
```

## Configuration

Copy `.env.example` to `.env` and fill in your own values.

| Variable | Purpose |
| --- | --- |
| `PORT` | API server port, default `4100` |
| `SITE_NAME` | Name used in announcement subjects |
| `DRY_RUN` | Keep `true` until real providers are connected |
| `EMAIL_PROVIDER_API_KEY` | Your email provider credential |
| `WHATSAPP_PROVIDER_TOKEN` | Your WhatsApp provider credential |
| `WHATSAPP_PHONE_NUMBER_ID` | Your WhatsApp sender number id |

Real delivery works through sender functions you inject, so the agent stays provider neutral:

```js
const { createDelivery } = require('./src/delivery');

const delivery = createDelivery({
  dryRun: false,
  emailSender: async ({ to, subject, body }) => {
    // Call your email provider here.
  },
  whatsappSender: async ({ to, text }) => {
    // Call your WhatsApp provider here.
  },
});
```

Credentials belong in environment variables on your server. They never belong in this repository.

## Safety rules

- **Approval first.** The agent drafts, a human decides, then delivery happens.
- **Dry-run by default.** Nothing leaves the system until you explicitly enable real senders.
- **Minor edits are ignored.** Small corrections do not become announcements.
- **Audiences stay separate.** One announcement goes to exactly one audience.
- **Every decision has a reason.** Scores and explanations are returned with each event, so behaviour is easy to audit.

## Project structure

```text
publishflow-agent/
  src/
    agent.js          Change detection and major/minor decision
    audience.js       Audience selection rules
    announcement.js   Email and WhatsApp announcement builder
    approval.js       Approval queue state machine
    delivery.js       Dry-run and provider delivery adapters
    index.js          Full pipeline, publish to delivery
    server.js         HTTP API with node:http
  examples/
    demo.js           Runnable end to end demo
  test/
    agent.test.js     Test suite using node:test
  docs/
    workflow.png      Workflow diagram
  package.json
  .env.example
  LICENSE
  README.md
```

## Roadmap

- Persistent approval storage with SQLite or PostgreSQL.
- Signed webhook verification for publish events.
- Scheduled digest mode that batches minor updates into one weekly summary.
- Provider adapters for popular email and WhatsApp services.
- Announcement templates per audience and language.

## License

MIT. See [LICENSE](LICENSE).

Built by Alam Sher, AI Engineer building intelligent automation for businesses.
