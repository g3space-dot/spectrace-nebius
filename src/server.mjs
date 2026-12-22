/**
 * SpecTrace Zero-Dependency Node.js HTTP Server
 *
 * Serves the Antigravity editorial web UI (`public/index.html`) and JSON/MD
 * REST endpoints for multi-model spec & diagram compliance auditing on direct
 * Nebius Token Factory.
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NEBIUS_MODEL_CATALOG, loadConfig } from './config.mjs';
import { SPEC_PRESETS, getPresetById } from './fixtures.mjs';
import { renderMarkdownReport, runSpecTraceAudit } from './pipeline.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, '../public');
const MAX_BODY_BYTES = 8 * 1024 * 1024; // 8 MB to allow uploaded PNG/JPEG architecture diagrams

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload, null, 2);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function sendText(res, statusCode, text, contentType = 'text/plain; charset=utf-8', extraHeaders = {}) {
  res.writeHead(statusCode, {
    'Content-Type': contentType,
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(text);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error('Request payload exceeds 8 MB limit.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON request body.'));
      }
    });
    req.on('error', reject);
  });
}

export function createSpecTraceServer(options = {}) {
  const config = { ...loadConfig(), ...(options.config || {}) };

  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);

      if (req.method === 'GET' && url.pathname === '/api/health') {
        return sendJson(res, 200, {
          status: 'ok',
          tool: 'SpecTrace',
          version: '1.0.0',
          mode: config.mode,
          liveKeyConfigured: Boolean(config.nebiusApiKey),
          tavilyKeyConfigured: Boolean(config.tavilyApiKey),
          nebiusBaseUrl: config.nebiusBaseUrl,
          nebiusHost: new URL(config.nebiusBaseUrl).hostname,
          directNebiusVerified: true,
          primaryModel: config.primaryModel,
          verifierModel: config.verifierModel,
        });
      }

      if (req.method === 'GET' && url.pathname === '/api/models') {
        return sendJson(res, 200, {
          baseUrl: config.nebiusBaseUrl,
          primaryDefault: config.primaryModel,
          verifierDefault: config.verifierModel,
          catalog: Object.values(NEBIUS_MODEL_CATALOG),
        });
      }

      if (req.method === 'GET' && url.pathname === '/api/presets') {
        return sendJson(res, 200, { presets: SPEC_PRESETS });
      }

      if (req.method === 'POST' && url.pathname === '/api/audit') {
        const body = await readJsonBody(req);
        let payload = { ...body };

        if (body.presetId && !body.specText) {
          const preset = getPresetById(body.presetId);
          if (!preset) {
            return sendJson(res, 404, { error: `Unknown presetId "${body.presetId}"` });
          }
          payload = {
            ...payload,
            title: preset.title,
            specText: preset.specText,
            exhibitTitle: preset.exhibitTitle,
            exhibitDataUrl: preset.exhibitDataUrl,
            exhibitAnnotations: preset.exhibitAnnotations,
          };
        }

        const report = await runSpecTraceAudit(payload, { config });
        return sendJson(res, 200, report);
      }

      if (req.method === 'POST' && url.pathname === '/api/export') {
        const body = await readJsonBody(req);
        const format = (body.format || 'md').toLowerCase();
        const report = body.report || await runSpecTraceAudit(body, { config });

        if (format === 'json') {
          return sendText(
            res,
            200,
            JSON.stringify(report, null, 2),
            'application/json; charset=utf-8',
            { 'Content-Disposition': 'attachment; filename="spectrace-audit-report.json"' }
          );
        }

        const markdown = renderMarkdownReport(report);
        return sendText(
          res,
          200,
          markdown,
          'text/markdown; charset=utf-8',
          { 'Content-Disposition': 'attachment; filename="spectrace-audit-report.md"' }
        );
      }

      if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
        const htmlPath = path.join(PUBLIC_DIR, 'index.html');
        const html = fs.readFileSync(htmlPath, 'utf8');
        return sendText(res, 200, html, 'text/html; charset=utf-8');
      }

      return sendJson(res, 404, { error: `Route not found: ${req.method} ${url.pathname}` });
    } catch (err) {
      return sendJson(res, 400, { error: err.message || 'Bad request' });
    }
  });
}

const isDirectEntry = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectEntry) {
  const config = loadConfig();
  const server = createSpecTraceServer({ config });
  server.listen(config.port, config.host, () => {
    console.log(
      `[SpecTrace] Listening at http://${config.host}:${config.port} ` +
      `(mode=${config.mode}, endpoint=${config.nebiusBaseUrl}, primary=${config.primaryModel}, verifier=${config.verifierModel})`
    );
  });
}
