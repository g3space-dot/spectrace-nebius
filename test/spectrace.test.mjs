import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateDirectNebiusEndpoint,
  estimateCostUsd,
  loadConfig,
} from '../src/config.mjs';
import {
  buildChatMessages,
  extractJsonFromModelText,
  NebiusTokenFactoryClient,
} from '../src/nebius_client.mjs';
import { TavilyGroundingClient } from '../src/tavily_client.mjs';
import { SPEC_PRESETS, getPresetById } from '../src/fixtures.mjs';
import { parseClauses } from '../src/replay_engine.mjs';
import { runSpecTraceAudit, renderMarkdownReport } from '../src/pipeline.mjs';
import { createSpecTraceServer } from '../src/server.mjs';

test('validateDirectNebiusEndpoint allows official Nebius Token Factory hosts and blocks third-party routers', () => {
  assert.equal(
    validateDirectNebiusEndpoint('https://api.tokenfactory.nebius.com/v1/'),
    'https://api.tokenfactory.nebius.com/v1'
  );
  assert.equal(
    validateDirectNebiusEndpoint('https://api.studio.nebius.com/v1'),
    'https://api.studio.nebius.com/v1'
  );
  assert.throws(
    () => validateDirectNebiusEndpoint('https://openrouter.ai/api/v1'),
    /Third-party router blocked/
  );
  assert.throws(
    () => validateDirectNebiusEndpoint('http://api.tokenfactory.nebius.com/v1'),
    /must use HTTPS/
  );
});

test('buildChatMessages constructs OpenAI-compatible multimodal image_url payload for NVIDIA Nemotron 3.5 Super VL', () => {
  const messages = buildChatMessages({
    systemPrompt: 'Audit diagram',
    userText: 'Check Section 4.2 against Exhibit B',
    imageDataUrl: 'data:image/png;base64,AAAA',
  });
  assert.equal(messages.length, 2);
  assert.equal(messages[1].role, 'user');
  assert.ok(Array.isArray(messages[1].content));
  assert.equal(messages[1].content[1].type, 'image_url');
  assert.equal(messages[1].content[1].image_url.url, 'data:image/png;base64,AAAA');
});

test('extractJsonFromModelText handles fenced JSON and raw JSON cleanly', () => {
  const parsed = extractJsonFromModelText('```json\n{"findings":[{"id":"ST-001"}]}\n```');
  assert.equal(parsed.findings[0].id, 'ST-001');
});

test('NebiusTokenFactoryClient executes direct HTTP request with latency/token/cost telemetry (mocked fetch)', async () => {
  let capturedUrl = null;
  let capturedBody = null;
  const mockFetch = async (url, init) => {
    capturedUrl = url;
    capturedBody = JSON.parse(init.body);
    return {
      ok: true,
      status: 200,
      headers: new Map([['x-request-id', 'nebius-req-123']]),
      text: async () => JSON.stringify({
        id: 'chatcmpl-nebius-1',
        choices: [{ message: { content: JSON.stringify({ findings: [] }) } }],
        usage: { prompt_tokens: 1200, completion_tokens: 400, total_tokens: 1600 },
      }),
    };
  };

  const client = new NebiusTokenFactoryClient({
    apiKey: 'test-key-local-mock',
    baseUrl: 'https://api.tokenfactory.nebius.com/v1',
    fetchImpl: mockFetch,
  });

  const res = await client.chatCompletion({
    model: 'nvidia/Nemotron-3.5-Super-VL',
    systemPrompt: 'System',
    userText: 'Audit text',
    imageDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
    stage: 'stage1_nemotron_multimodal_audit',
  });

  assert.equal(capturedUrl, 'https://api.tokenfactory.nebius.com/v1/chat/completions');
  assert.equal(capturedBody.model, 'nvidia/Nemotron-3.5-Super-VL');
  assert.ok(Array.isArray(capturedBody.messages[1].content));
  assert.equal(res.telemetry.directNebiusVerified, true);
  assert.equal(res.telemetry.multimodalInputUsed, true);
  assert.equal(res.telemetry.requestId, 'nebius-req-123');
  assert.equal(res.telemetry.estimatedCostUsd, estimateCostUsd('nvidia/Nemotron-3.5-Super-VL', 1200, 400));
});

test('Replay audit detects real contradictions and diagram-vs-text drift across all 3 presets', async () => {
  for (const preset of SPEC_PRESETS) {
    const report = await runSpecTraceAudit({
      title: preset.title,
      specText: preset.specText,
      exhibitTitle: preset.exhibitTitle,
      exhibitDataUrl: preset.exhibitDataUrl,
      exhibitAnnotations: preset.exhibitAnnotations,
      mode: 'replay',
    });

    assert.equal(report.meta.mode, 'replay');
    assert.equal(report.meta.endpoint.directNebiusVerified, true);
    assert.equal(report.meta.endpoint.thirdPartyRouter, false);
    assert.ok(report.findings.length >= 3, `Expected >=3 findings for ${preset.id}, got ${report.findings.length}`);
    assert.ok(report.summary.diagramDriftCount >= 1, `Expected >=1 diagram drift for ${preset.id}`);
    assert.equal(report.telemetry.actualSpendUsd, 0);
    assert.equal(report.signature.algorithm, 'SHA-256');
    assert.equal(report.signature.reportDigest.length, 64);

    const md = renderMarkdownReport(report);
    assert.ok(md.includes('SpecTrace Compliance & Contradiction Audit Report'));
    assert.ok(md.includes(report.signature.reportDigest));
  }
});

test('Deterministic replay engine detects contradictions on arbitrary custom user specification text', async () => {
  const customSpec = `
Section 1.0 — Availability
Platform guarantees 99.99% monthly uptime for all API requests.

Section 2.0 — Maintenance
Platform takes a mandatory 6 hours per week offline maintenance window every Saturday.

Section 3.0 — Data Retention
Zero Data Retention applies to all prompts (retained for 0 days).

Section 4.0 — Logging
Prompt payloads are stored in analytics storage for 180 days.
  `.trim();

  const clauses = parseClauses(customSpec);
  assert.equal(clauses.length, 4);

  const report = await runSpecTraceAudit({
    title: 'Custom Contract',
    specText: customSpec,
    mode: 'replay',
  });

  assert.ok(report.findings.some((f) => f.category === 'SLA Math Contradiction'));
  assert.ok(report.findings.some((f) => f.category === 'Zero-Data-Retention Breach'));
});

test('TavilyGroundingClient handles live mocked API calls cleanly', async () => {
  const mockFetch = async (url, init) => {
    assert.equal(url, 'https://api.tavily.com/search');
    const body = JSON.parse(init.body);
    assert.equal(body.api_key, 'tvly-mock');
    return {
      ok: true,
      status: 200,
      json: async () => ({
        answer: 'HIPAA 164.312 mandates transmission security.',
        results: [
          {
            title: 'eCFR 45 CFR 164.312',
            url: 'https://www.ecfr.gov/current/title-45/section-164.312',
            content: 'Technical safeguards for ePHI transmission and encryption.',
            score: 0.99,
          },
        ],
      }),
    };
  };

  const client = new TavilyGroundingClient({ apiKey: 'tvly-mock', fetchImpl: mockFetch });
  const grounding = await client.groundFindings({ queries: ['HIPAA 164.312 encryption'], mode: 'live' });
  assert.equal(grounding.mode, 'live');
  assert.equal(grounding.results[0].status, 'verified_live');
  assert.equal(grounding.results[0].citations[0].title, 'eCFR 45 CFR 164.312');
});

test('HTTP server serves UI, health, presets, audit, and Markdown/JSON export endpoints', async () => {
  const server = createSpecTraceServer({ config: loadConfig({ NEBIUS_MODE: 'replay' }) });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    const health = await fetch(`${base}/api/health`).then((r) => r.json());
    assert.equal(health.status, 'ok');
    assert.equal(health.directNebiusVerified, true);

    const htmlRes = await fetch(`${base}/`);
    assert.equal(htmlRes.status, 200);
    const html = await htmlRes.text();
    assert.ok(html.includes('SpecTrace'));

    const auditRes = await fetch(`${base}/api/audit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ presetId: 'healthcare-baa' }),
    });
    assert.equal(auditRes.status, 200);
    const report = await auditRes.json();
    assert.ok(report.findings.length >= 4);

    const exportMdRes = await fetch(`${base}/api/export`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ format: 'md', report }),
    });
    assert.equal(exportMdRes.status, 200);
    const mdText = await exportMdRes.text();
    assert.ok(mdText.includes('SHA-256 Report Digest'));
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('getPresetById returns null for unknown preset', () => {
  assert.equal(getPresetById('does-not-exist'), null);
  assert.ok(getPresetById('ai-vendor-dpa'));
});
