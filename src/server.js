'use strict';

/**
 * Small HTTP API for PublishFlow Agent. No external dependencies.
 *
 *   GET  /health
 *   POST /events/content-published     { previous, next }
 *   GET  /approvals?status=pending
 *   POST /approvals/:id/approve        { decidedBy }
 *   POST /approvals/:id/reject         { decidedBy }
 */

const http = require('node:http');
const { createPublishFlow } = require('./index');

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload, null, 2);
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(body);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Request body must be valid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function createServer(options = {}) {
  const flow = createPublishFlow({
    siteName: process.env.SITE_NAME || options.siteName,
    delivery: { dryRun: process.env.DRY_RUN !== 'false' },
    recipientsByAudience: options.recipientsByAudience || {},
  });

  return http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const path = url.pathname;

    try {
      if (req.method === 'GET' && path === '/health') {
        return sendJson(res, 200, { status: 'ok', service: 'publishflow-agent' });
      }

      if (req.method === 'POST' && path === '/events/content-published') {
        const event = await readJson(req);
        const result = flow.handlePublished(event);
        return sendJson(res, result.announced ? 201 : 200, result);
      }

      if (req.method === 'GET' && path === '/approvals') {
        const status = url.searchParams.get('status') || undefined;
        return sendJson(res, 200, { approvals: flow.approvals.list(status) });
      }

      const decisionMatch = path.match(/^\/approvals\/([^/]+)\/(approve|reject)$/);
      if (req.method === 'POST' && decisionMatch) {
        const [, id, action] = decisionMatch;
        const body = await readJson(req);
        if (action === 'approve') {
          const result = await flow.approveAndDeliver(id, body.decidedBy);
          return sendJson(res, 200, result);
        }
        return sendJson(res, 200, { approval: flow.reject(id, body.decidedBy) });
      }

      return sendJson(res, 404, { error: `No route for ${req.method} ${path}` });
    } catch (error) {
      return sendJson(res, 400, { error: error.message });
    }
  });
}

if (require.main === module) {
  const port = Number(process.env.PORT || 4100);
  createServer().listen(port, () => {
    console.log(`PublishFlow Agent listening on http://localhost:${port}`);
    console.log('Dry-run delivery is ON unless DRY_RUN=false is set.');
  });
}

module.exports = { createServer };
