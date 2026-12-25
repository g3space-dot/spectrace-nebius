/**
 * SpecTrace 3-Stage Adversarial Verification Pipeline
 *
 * Stage 1: Direct Nebius Token Factory -> NVIDIA Nemotron 3.5 Super VL
 *          Multimodal obligation extraction + clause & diagram contradiction audit
 * Stage 2: Direct Nebius Token Factory -> Secondary Open-Weight Model (e.g. Qwen3-32B)
 *          Text-based cross-verifier of Stage 1 multimodal findings & agreement scoring
 * Stage 3: Direct Tavily Search API -> Authoritative regulatory citation grounding
 * Output : SHA-256 canonical report payload digest (integrity checksum) + JSON & Markdown exports
 */

import crypto from 'node:crypto';
import { loadConfig } from './config.mjs';
import { NebiusTokenFactoryClient } from './nebius_client.mjs';
import { TavilyGroundingClient } from './tavily_client.mjs';
import { parseClauses, runReplayAudit } from './replay_engine.mjs';

const STAGE1_SYSTEM_PROMPT = `You are SpecTrace Stage 1, an adversarial technical specification and compliance auditor powered by NVIDIA Nemotron 3.5 Super VL on Nebius Token Factory.
Analyze the provided specification text AND any attached visual architecture/SLA exhibit image.
Identify atomic compliance obligations and exact contradictions (both clause-to-clause AND diagram-vs-text drift).
Return STRICT JSON matching this schema:
{
  "findings": [
    {
      "id": "ST-001",
      "severity": "CRITICAL" | "HIGH" | "MEDIUM",
      "category": "short label",
      "sourceType": "clause_vs_clause" | "diagram_vs_text",
      "title": "concise factual finding title",
      "clauseA": { "id": "Sec. X.Y", "title": "short title", "excerpt": "exact quote" },
      "clauseB": { "id": "Sec. Z.W or Exhibit B", "title": "short title", "excerpt": "exact quote or diagram detail" },
      "analysis": "concrete engineering & mathematical explanation",
      "remediation": "specific actionable fix",
      "regulatoryQuery": "short search query to ground applicable regulation",
      "nemotronConfidence": 0.95
    }
  ]
}`;

const STAGE2_SYSTEM_PROMPT = `You are SpecTrace Stage 2, a text-based open-weight cross-verifier of Stage 1 multimodal findings running directly on Nebius Token Factory.
Audit each candidate finding produced by Stage 1 against the raw specification text and attached exhibit notes.
Reject hallucinations, verify math/dates/regions, and assign an independent verdict per finding.
Return STRICT JSON matching this schema:
{
  "verifications": [
    {
      "findingId": "ST-001",
      "verdict": "AGREE" | "PARTIAL_REVIEW" | "DISAGREE",
      "verifierNote": "concise text-based cross-verification reasoning"
    }
  ]
}`;

const VALID_VERDICTS = new Set(['AGREE', 'PARTIAL_REVIEW', 'DISAGREE']);

/**
 * Computes a SHA-256 canonical report payload digest (content integrity checksum,
 * not a cryptographic digital signature or external attestation).
 */
export function computeAuditSignature({ specText, exhibitTitle, primaryModel, verifierModel, findings, timestamp }) {
  const canonical = JSON.stringify({
    specSha256: crypto.createHash('sha256').update(String(specText || ''), 'utf8').digest('hex'),
    exhibitTitle: exhibitTitle || '',
    primaryModel,
    verifierModel,
    findingIds: findings.map((f) => ({
      id: f.id,
      severity: f.severity,
      clauseA: f.clauseA?.id,
      clauseB: f.clauseB?.id,
      verdict: f.verifierVerdict,
    })),
    timestamp,
  });

  return {
    algorithm: 'SHA-256',
    digestType: 'canonical_report_payload_sha256',
    attestationNote: 'SHA-256 canonical report payload digest (content integrity checksum, not a cryptographic digital signature or external attestation).',
    specSha256: crypto.createHash('sha256').update(String(specText || ''), 'utf8').digest('hex'),
    reportDigest: crypto.createHash('sha256').update(canonical, 'utf8').digest('hex'),
    signedAt: timestamp,
  };
}

export function computeAgreementSummary(findings) {
  if (!findings.length) {
    return {
      totalFindings: 0,
      verifiedCount: 0,
      unverifiedCount: 0,
      verifiedCoveragePct: null,
      agreedCount: 0,
      partialReviewCount: 0,
      disagreedCount: 0,
      agreementRatePct: null,
      criticalCount: 0,
      highCount: 0,
      mediumCount: 0,
      diagramDriftCount: 0,
      riskScore: 0,
    };
  }

  const agreedCount = findings.filter((f) => f.verifierVerdict === 'AGREE').length;
  const partialReviewCount = findings.filter((f) => f.verifierVerdict === 'PARTIAL_REVIEW').length;
  const disagreedCount = findings.filter((f) => f.verifierVerdict === 'DISAGREE').length;
  const verifiedCount = agreedCount + partialReviewCount + disagreedCount;
  const unverifiedCount = findings.length - verifiedCount;
  const verifiedCoveragePct = Math.round((verifiedCount / findings.length) * 100);
  const agreementRatePct = verifiedCount > 0
    ? Math.round(((agreedCount + partialReviewCount * 0.5) / verifiedCount) * 100)
    : null;

  const criticalCount = findings.filter((f) => f.severity === 'CRITICAL').length;
  const highCount = findings.filter((f) => f.severity === 'HIGH').length;
  const mediumCount = findings.filter((f) => f.severity === 'MEDIUM').length;
  const diagramDriftCount = findings.filter((f) => f.sourceType === 'diagram_vs_text').length;

  const riskScore = Math.min(100, criticalCount * 24 + highCount * 14 + mediumCount * 6);

  return {
    totalFindings: findings.length,
    verifiedCount,
    unverifiedCount,
    verifiedCoveragePct,
    agreedCount,
    partialReviewCount,
    disagreedCount,
    agreementRatePct,
    criticalCount,
    highCount,
    mediumCount,
    diagramDriftCount,
    riskScore,
  };
}

export async function runSpecTraceAudit(input, options = {}) {
  const config = { ...loadConfig(), ...(options.config || {}) };
  const requestedMode = (input.mode || config.mode || 'replay').toLowerCase();
  const effectiveMode = requestedMode === 'live' && config.nebiusApiKey ? 'live' : 'replay';
  const fallbackReason =
    requestedMode === 'live' && !config.nebiusApiKey
      ? 'NEBIUS_API_KEY not configured; executed honest local replay mode.'
      : null;

  const specText = String(input.specText || '').trim();
  if (!specText) {
    throw new Error('specText is required and cannot be empty.');
  }

  const title = String(input.title || 'Custom Technical Specification').trim();
  const exhibitTitle = String(input.exhibitTitle || '').trim();
  const exhibitDataUrl = input.exhibitDataUrl || null;
  const exhibitAnnotations = Array.isArray(input.exhibitAnnotations) ? input.exhibitAnnotations : [];
  const primaryModel = (input.primaryModel || config.primaryModel).trim();
  const verifierModel = (input.verifierModel || config.verifierModel).trim();
  const enableTavily = input.enableTavily !== false;

  const nebiusClient = options.nebiusClient || new NebiusTokenFactoryClient({
    apiKey: config.nebiusApiKey,
    baseUrl: config.nebiusBaseUrl,
  });

  const tavilyClient = options.tavilyClient || new TavilyGroundingClient({
    apiKey: config.tavilyApiKey,
    baseUrl: config.tavilyBaseUrl,
  });

  let clauses = [];
  let findings = [];
  let telemetryCalls = [];

  if (effectiveMode === 'live') {
    clauses = parseClauses(specText);

    // Note: Nebius VL endpoints expect raster image_url (PNG/JPEG/WebP).
    // If an SVG data URL is supplied in live mode, include its structured annotations in text
    // and only pass raster data URLs / HTTPS image URLs into image_url.
    const isRasterImage = Boolean(
      exhibitDataUrl && (/^data:image\/(png|jpeg|jpg|webp);base64,/i.test(exhibitDataUrl) || /^https?:\/\//i.test(exhibitDataUrl))
    );

    const exhibitPromptContext = exhibitAnnotations.length
      ? `\n\nATTACHED VISUAL EXHIBIT NOTES (${exhibitTitle || 'Diagram'}):\n- ${exhibitAnnotations.join('\n- ')}`
      : '';

    const stage1Resp = await nebiusClient.chatCompletion({
      model: primaryModel,
      systemPrompt: STAGE1_SYSTEM_PROMPT,
      userText: `SPECIFICATION TITLE: ${title}\n\nSPECIFICATION TEXT:\n${specText}${exhibitPromptContext}`,
      imageDataUrl: isRasterImage ? exhibitDataUrl : null,
      stage: 'stage1_nemotron_multimodal_audit',
    });

    const stage1Findings = Array.isArray(stage1Resp.parsed?.findings) ? stage1Resp.parsed.findings : [];

    const stage2Resp = await nebiusClient.chatCompletion({
      model: verifierModel,
      systemPrompt: STAGE2_SYSTEM_PROMPT,
      userText:
        `RAW SPECIFICATION:\n${specText}${exhibitPromptContext}\n\n` +
        `CANDIDATE FINDINGS FROM ${primaryModel}:\n${JSON.stringify(stage1Findings, null, 2)}`,
      stage: 'stage2_open_weight_cross_verifier',
    });

    const verMap = new Map(
      (stage2Resp.parsed?.verifications || []).map((v) => [v.findingId, v])
    );

    findings = stage1Findings.map((f, idx) => {
      const id = f.id || `ST-${String(idx + 1).padStart(3, '0')}`;
      const match = verMap.get(id);
      const rawVerdict = String(match?.verdict || '').trim().toUpperCase();
      const hasValidVerdict = VALID_VERDICTS.has(rawVerdict);
      return {
        id,
        severity: f.severity || 'HIGH',
        category: f.category || 'Compliance Contradiction',
        sourceType: f.sourceType || 'clause_vs_clause',
        title: f.title || 'Detected clause conflict',
        clauseA: f.clauseA || { id: 'Clause A', title: '', excerpt: '' },
        clauseB: f.clauseB || { id: 'Clause B', title: '', excerpt: '' },
        analysis: f.analysis || '',
        remediation: f.remediation || '',
        regulatoryQuery: f.regulatoryQuery || `${f.category || 'compliance'} standard`,
        nemotronConfidence: Number(f.nemotronConfidence ?? 0.9),
        verifierVerdict: hasValidVerdict ? rawVerdict : 'UNVERIFIED',
        verifierNote: hasValidVerdict
          ? (String(match?.verifierNote || '').trim() || 'Stage 2 text-based cross-verification completed.')
          : 'No verification verdict returned by Stage 2 cross-verifier.',
      };
    });

    telemetryCalls = [stage1Resp.telemetry, stage2Resp.telemetry];
  } else {
    const replay = runReplayAudit({
      specText,
      exhibitAnnotations,
      exhibitTitle,
      hasVisualExhibit: Boolean(exhibitDataUrl || exhibitAnnotations.length),
      primaryModel,
      verifierModel,
      baseUrl: config.nebiusBaseUrl,
    });
    clauses = replay.clauses;
    findings = replay.findings;
    telemetryCalls = replay.telemetryCalls;
  }

  const regulatoryQueries = findings.map((f) => f.regulatoryQuery).filter(Boolean);
  const grounding = enableTavily
    ? await tavilyClient.groundFindings({ queries: regulatoryQueries, mode: effectiveMode })
    : {
        mode: 'disabled',
        provider: 'Tavily Search API (Disabled by Request)',
        endpoint: `${config.tavilyBaseUrl}/search`,
        queryCount: 0,
        latencyMs: 0,
        estimatedCreditsUsed: 0,
        results: [],
      };

  const timestamp = new Date().toISOString();
  const summary = computeAgreementSummary(findings);
  const signature = computeAuditSignature({
    specText,
    exhibitTitle,
    primaryModel,
    verifierModel,
    findings,
    timestamp,
  });

  const totalLatencyMs = telemetryCalls.reduce((acc, c) => acc + c.latencyMs, 0) + (grounding.latencyMs || 0);
  const totalPromptTokens = telemetryCalls.reduce((acc, c) => acc + c.promptTokens, 0);
  const totalCompletionTokens = telemetryCalls.reduce((acc, c) => acc + c.completionTokens, 0);
  const totalEstimatedCostUsd = Number(
    telemetryCalls.reduce((acc, c) => acc + c.estimatedCostUsd, 0).toFixed(6)
  );

  return {
    meta: {
      tool: 'SpecTrace',
      version: '1.0.0',
      mode: effectiveMode,
      modeBadge: effectiveMode === 'live' ? 'LIVE NEBIUS TOKEN FACTORY' : 'LOCAL REPLAY MODE',
      fallbackReason,
      title,
      exhibitTitle: exhibitTitle || null,
      hasVisualExhibit: Boolean(exhibitDataUrl || exhibitAnnotations.length),
      endpoint: nebiusClient.getEndpointInfo(),
      models: {
        primary: primaryModel,
        verifier: verifierModel,
      },
      generatedAt: timestamp,
    },
    summary,
    clauses,
    findings,
    grounding,
    telemetry: {
      totalLatencyMs,
      totalPromptTokens,
      totalCompletionTokens,
      totalTokens: totalPromptTokens + totalCompletionTokens,
      totalEstimatedCostUsd,
      actualSpendUsd: effectiveMode === 'live' ? totalEstimatedCostUsd : 0,
      calls: telemetryCalls,
    },
    signature,
  };
}

export function renderMarkdownReport(report) {
  const agreementDisplay = report.summary.agreementRatePct === null
    ? 'N/A'
    : `${report.summary.agreementRatePct}%`;
  const coverageDisplay = report.summary.verifiedCoveragePct === null
    ? 'N/A'
    : `${report.summary.verifiedCoveragePct}%`;

  const lines = [];
  lines.push(`# SpecTrace Compliance & Contradiction Audit Report`);
  lines.push('');
  lines.push(`- **Document**: ${report.meta.title}`);
  lines.push(`- **Execution Mode**: \`${report.meta.modeBadge}\` (Direct Host: \`${report.meta.endpoint.host}\`, Third-Party Router: \`false\`)`);
  lines.push(`- **Stage 1 Primary Model**: \`${report.meta.models.primary}\` (Multimodal: ${report.meta.hasVisualExhibit ? 'Yes' : 'Text-Only'})`);
  lines.push(`- **Stage 2 Text-Based Cross-Verifier**: \`${report.meta.models.verifier}\` (verifies Stage 1 multimodal findings against source text/exhibit notes)`);
  lines.push(`- **Stage 3 Grounding**: ${report.grounding.provider} (\`${report.grounding.mode}\`)`);
  lines.push(`- **Risk Score**: **${report.summary.riskScore}/100** | **Findings**: ${report.summary.totalFindings} (${report.summary.criticalCount} Critical, ${report.summary.highCount} High, ${report.summary.mediumCount} Medium)`);
  lines.push(`- **Cross-Model Agreement**: **${agreementDisplay}** (${report.summary.verifiedCount}/${report.summary.totalFindings} verified · ${coverageDisplay} coverage; ${report.summary.agreedCount} Agree / ${report.summary.partialReviewCount} Partial Review / ${report.summary.disagreedCount} Disagree / ${report.summary.unverifiedCount} Unverified)`);
  lines.push(`- **SHA-256 Report Digest** *(canonical report payload digest, not an external digital signature)*: \`${report.signature.reportDigest}\``);
  lines.push('');

  lines.push(`## Telemetry (Direct Nebius Token Factory)`);
  lines.push('');
  lines.push(`| Stage | Model | Latency | Prompt Tok | Output Tok | Est. Cost (USD) |`);
  lines.push(`| --- | --- | ---: | ---: | ---: | ---: |`);
  for (const call of report.telemetry.calls) {
    lines.push(
      `| ${call.stage} | \`${call.model}\` | ${call.latencyMs} ms | ${call.promptTokens} | ${call.completionTokens} | $${call.estimatedCostUsd.toFixed(6)} |`
    );
  }
  lines.push('');

  lines.push(`## Contradictions & Diagram-vs-Text Drift Findings`);
  lines.push('');
  if (!report.findings.length) {
    lines.push(`No contradictions detected across ${report.clauses.length} extracted clauses.`);
  } else {
    for (const f of report.findings) {
      lines.push(`### [${f.severity}] ${f.id} — ${f.title}`);
      lines.push(`- **Category**: ${f.category} (\`${f.sourceType}\`)`);
      lines.push(`- **Cross-Model Status**: \`${f.verifierVerdict}\` (Nemotron confidence: ${Math.round(f.nemotronConfidence * 100)}%)`);
      lines.push(`- **Clause A (${f.clauseA.id})**: "${f.clauseA.excerpt}"`);
      lines.push(`- **Clause B (${f.clauseB.id})**: "${f.clauseB.excerpt}"`);
      lines.push(`- **Analysis**: ${f.analysis}`);
      lines.push(`- **Verifier Check**: ${f.verifierNote}`);
      lines.push(`- **Remediation**: ${f.remediation}`);
      lines.push('');
    }
  }

  if (report.grounding?.results?.length) {
    lines.push(`## Regulatory Grounding Citations (Tavily)`);
    lines.push('');
    for (const g of report.grounding.results) {
      lines.push(`- **Query**: \`${g.query}\` (${g.status})`);
      for (const c of g.citations || []) {
        lines.push(`  - [${c.title}](${c.url}) — ${c.snippet}`);
      }
    }
    lines.push('');
  }

  lines.push(`---`);
  lines.push(`*Canonical payload digest computed at ${report.signature.signedAt} | Spec SHA-256: \`${report.signature.specSha256}\`*`);
  return lines.join('\n');
}
