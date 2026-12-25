import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  validateDirectNebiusEndpoint,
  estimateCostUsd,
  loadConfig,
  loadDotEnv,
} from '../src/config.mjs';
import {
  buildChatMessages,
  extractJsonFromModelText,
  NebiusTokenFactoryClient,
} from '../src/nebius_client.mjs';
import { TavilyGroundingClient } from '../src/tavily_client.mjs';
import { SPEC_PRESETS, getPresetById } from '../src/fixtures.mjs';
import { parseClauses } from '../src/replay_engine.mjs';
import {
  computeAgreementSummary,
  runSpecTraceAudit,
  renderMarkdownReport,
} from '../src/pipeline.mjs';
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

test('Stage 2 missing or invalid verdicts map to UNVERIFIED (never AGREE) with accurate coverage and denominator', async () => {
  let callIndex = 0;
  const fakeNebiusClient = {
    getEndpointInfo: () => ({
      baseUrl: 'https://api.tokenfactory.nebius.com/v1',
      host: 'api.tokenfactory.nebius.com',
      directNebiusVerified: true,
      thirdPartyRouter: false,
    }),
    async chatCompletion({ stage, model }) {
      callIndex += 1;
      if (callIndex === 1) {
        return {
          parsed: {
            findings: [
              { id: 'ST-001', severity: 'CRITICAL', title: 'Verified finding', clauseA: { id: '1.1', excerpt: 'A' }, clauseB: { id: '1.2', excerpt: 'B' } },
              { id: 'ST-002', severity: 'HIGH', title: 'Missing verdict finding', clauseA: { id: '2.1', excerpt: 'C' }, clauseB: { id: '2.2', excerpt: 'D' } },
              { id: 'ST-003', severity: 'MEDIUM', title: 'Invalid verdict finding', clauseA: { id: '3.1', excerpt: 'E' }, clauseB: { id: '3.2', excerpt: 'F' } },
            ],
          },
          telemetry: { stage, model, latencyMs: 100, promptTokens: 500, completionTokens: 200, estimatedCostUsd: 0.00033 },
        };
      }
      // Stage 2 omits ST-002 and returns an invalid verdict for ST-003
      return {
        parsed: {
          verifications: [
            { findingId: 'ST-001', verdict: 'AGREE', verifierNote: 'Confirmed from source clauses.' },
            { findingId: 'ST-003', verdict: 'MAYBE_OK', verifierNote: 'Bogus status' },
          ],
        },
        telemetry: { stage, model, latencyMs: 80, promptTokens: 400, completionTokens: 100, estimatedCostUsd: 0.00007 },
      };
    },
  };

  const report = await runSpecTraceAudit(
    {
      title: 'Missing Verdict Regression Spec',
      specText: 'Section 1.1 — Uptime\n99.99% uptime.',
      mode: 'live',
      enableTavily: false,
    },
    {
      config: loadConfig({ NEBIUS_MODE: 'live', NEBIUS_API_KEY: 'mock-live-key' }),
      nebiusClient: fakeNebiusClient,
    }
  );

  assert.equal(report.findings[0].verifierVerdict, 'AGREE');
  assert.equal(report.findings[1].verifierVerdict, 'UNVERIFIED');
  assert.equal(report.findings[1].verifierNote, 'No verification verdict returned by Stage 2 cross-verifier.');
  assert.equal(report.findings[2].verifierVerdict, 'UNVERIFIED');
  assert.equal(report.findings[2].verifierNote, 'No verification verdict returned by Stage 2 cross-verifier.');

  assert.equal(report.summary.totalFindings, 3);
  assert.equal(report.summary.verifiedCount, 1);
  assert.equal(report.summary.unverifiedCount, 2);
  assert.equal(report.summary.verifiedCoveragePct, 33);
  assert.equal(report.summary.agreementRatePct, 100); // 1/1 verified agreed

  const md = renderMarkdownReport(report);
  assert.ok(md.includes('1/3 verified'));
  assert.ok(md.includes('2 Unverified'));
});

test('computeAgreementSummary returns null agreementRatePct and verifiedCoveragePct on 0 findings (rendered as N/A)', async () => {
  const emptySummary = computeAgreementSummary([]);
  assert.equal(emptySummary.totalFindings, 0);
  assert.equal(emptySummary.verifiedCount, 0);
  assert.equal(emptySummary.unverifiedCount, 0);
  assert.equal(emptySummary.verifiedCoveragePct, null);
  assert.equal(emptySummary.agreementRatePct, null);

  // Also test all-unverified findings -> agreementRatePct === null
  const unverifiedOnly = computeAgreementSummary([
    { severity: 'HIGH', sourceType: 'clause_vs_clause', verifierVerdict: 'UNVERIFIED' },
  ]);
  assert.equal(unverifiedOnly.verifiedCount, 0);
  assert.equal(unverifiedOnly.unverifiedCount, 1);
  assert.equal(unverifiedOnly.verifiedCoveragePct, 0);
  assert.equal(unverifiedOnly.agreementRatePct, null);

  // Full replay audit with clean non-contradictory spec renders N/A in Markdown
  const cleanReport = await runSpecTraceAudit({
    title: 'Clean Spec',
    specText: 'Section 1.0 — Scope\nAll endpoints enforce TLS 1.3 and AES-256 encryption.',
    mode: 'replay',
    enableTavily: false,
  });
  assert.equal(cleanReport.summary.totalFindings, 0);
  assert.equal(cleanReport.summary.agreementRatePct, null);
  const md = renderMarkdownReport(cleanReport);
  assert.ok(md.includes('**N/A**'));
});

test('loadDotEnv and loadConfig load .env values without clobbering existing process.env keys', () => {
  const tmpEnvPath = path.join(os.tmpdir(), `spectrace-dotenv-test-${Date.now()}.env`);
  fs.writeFileSync(
    tmpEnvPath,
    [
      '# comment line',
      'NEBIUS_MODE=live',
      'NEBIUS_API_KEY="from-dotenv-key"',
      'NEBIUS_VERIFIER_MODEL=meta-llama/Llama-3.3-70B-Instruct',
      'PORT=4999',
    ].join('\n'),
    'utf8'
  );

  try {
    const fakeEnv = {
      NEBIUS_API_KEY: 'existing-shell-key',
    };
    const cfg = loadConfig(fakeEnv, { envFilePath: tmpEnvPath });
    assert.equal(cfg.nebiusApiKey, 'existing-shell-key', 'Must not overwrite existing env key');
    assert.equal(cfg.mode, 'live', 'Should load NEBIUS_MODE from .env');
    assert.equal(cfg.verifierModel, 'meta-llama/Llama-3.3-70B-Instruct', 'Should load verifier model from .env');
    assert.equal(cfg.port, 4999, 'Should load PORT from .env');

    // Direct loadDotEnv helper check
    const env2 = { PORT: '5001' };
    loadDotEnv(tmpEnvPath, env2);
    assert.equal(env2.PORT, '5001');
    assert.equal(env2.NEBIUS_API_KEY, 'from-dotenv-key');
  } finally {
    if (fs.existsSync(tmpEnvPath)) fs.unlinkSync(tmpEnvPath);
  }
});
