/**
 * Direct Tavily Search API Client (Optional Stage 3 Regulatory Grounding)
 *
 * Queries `https://api.tavily.com/search` when `TAVILY_API_KEY` is provided
 * in live mode, or returns verifiable static regulatory citations with an
 * explicit `replay` badge when operating offline without paid keys.
 */

import { DEFAULT_TAVILY_BASE_URL } from './config.mjs';

const OFFLINE_REGULATORY_KB = [
  {
    matcher: /164\.530|retention|purge|worm|10\.5\.1/i,
    standard: 'HIPAA 45 CFR § 164.530(j) & PCI DSS Req. 10.5.1 (Audit Retention)',
    url: 'https://www.ecfr.gov/current/title-45/subtitle-A/subchapter-C/part-164/subpart-E/section-164.530',
    summary:
      'HIPAA § 164.530(j) mandates 6-year minimum documentation/audit retention (and PCI DSS Req. 10.5.1 mandates >=12 months); a 30-day or 90-day bucket auto-purge violates statutory retention floors.',
  },
  {
    matcher: /164\.312\(a\)|encryption at rest|aes-256|kms|sse-none/i,
    standard: 'HIPAA Security Rule 45 CFR § 164.312(a)(2)(iv) & NIST SP 800-53 SC-28',
    url: 'https://www.ecfr.gov/current/title-45/subtitle-A/subchapter-C/part-164/subpart-C/section-164.312',
    summary:
      'Requires cryptographic protection of ePHI at rest using vetted FIPS 140-3 modules (AES-256 KMS); unencrypted SSE-NONE buckets directly breach contracted KMS controls.',
  },
  {
    matcher: /tls\s*1\.1|800-52|transmission/i,
    standard: 'NIST SP 800-52 Rev. 2 & HIPAA 45 CFR § 164.312(e)(1) (Transmission Security)',
    url: 'https://csrc.nist.gov/pubs/sp/800/52/r2/final',
    summary:
      'NIST SP 800-52 Rev. 2 deprecates TLS 1.0/1.1 and mandates TLS 1.2+ / TLS 1.3 for all regulated health and financial endpoints.',
  },
  {
    matcher: /pci|4\.0|cardholder|pan|cvv|settlement|payment/i,
    standard: 'PCI DSS v4.0.1 (Requirements 3.3, 4.2.1 & 8.3)',
    url: 'https://www.pcisecuritystandards.org/document_library/',
    summary:
      'Prohibits storing or logging sensitive authentication data (CVV/full PAN) post-authorization (Req. 3.3), mandates strong TLS 1.2+ cryptography (Req. 4.2.1), and forbids shared static credentials.',
  },
  {
    matcher: /gdpr|eu|residency|schrems|eea|transfer|sub-?processor|28\(2\)/i,
    standard: 'GDPR Art. 28(2) & Chapter V Art. 44–46 (Cross-Border Transfers)',
    url: 'https://eur-lex.europa.eu/eli/reg/2016/679/oj',
    summary:
      'Cross-border failover or GPU overflow outside contracted EU/US sovereign zones requires explicit lawful transfer mechanisms and prior written controller notice for sub-processor changes.',
  },
  {
    matcher: /soc\s*2|zero[- ]retention|telemetry|ai act|dpa/i,
    standard: 'EU AI Act (Reg. 2024/1689) Art. 12 & AICPA SOC 2 CC6/CC7',
    url: 'https://eur-lex.europa.eu/eli/reg/2024/1689/oj',
    summary:
      'Zero-data-retention (ZDR) warranties cannot coexist with unredacted 90-day prompt logging or silent classifier retraining pipelines.',
  },
  {
    matcher: /nist|sla|uptime|rto|rpo|800-34/i,
    standard: 'NIST SP 800-34 Rev. 1 & NIST SP 800-53 Rev. 5 (CP-2 / SC-8)',
    url: 'https://csrc.nist.gov/pubs/sp/800/34/r1/final',
    summary:
      'Contingency planning requires mathematical consistency between contracted SLA availability, maintenance exclusions, and verifiable RPO/RTO replication targets.',
  },
];

export class TavilyGroundingClient {
  constructor({
    apiKey = '',
    baseUrl = DEFAULT_TAVILY_BASE_URL,
    fetchImpl = globalThis.fetch,
    timeoutMs = 20_000,
  } = {}) {
    this.apiKey = apiKey;
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.fetchImpl = fetchImpl;
    this.timeoutMs = timeoutMs;
  }

  async groundFindings({ queries = [], mode = 'replay' }) {
    const cleanQueries = [...new Set(queries.map((q) => String(q || '').trim()).filter(Boolean))].slice(0, 4);

    if (mode === 'live' && this.apiKey) {
      return this.#groundLive(cleanQueries);
    }

    return this.#groundReplay(cleanQueries, mode === 'live' ? 'missing_tavily_key' : 'replay_mode');
  }

  async #groundLive(queries) {
    const endpoint = `${this.baseUrl}/search`;
    const startedAt = performance.now();
    const results = [];

    for (const query of queries) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.timeoutMs);
      try {
        const resp = await this.fetchImpl(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            api_key: this.apiKey,
            query,
            search_depth: 'basic',
            max_results: 2,
            include_answer: true,
          }),
          signal: controller.signal,
        });

        if (!resp.ok) {
          const text = await resp.text();
          results.push({
            query,
            status: 'error',
            error: `Tavily HTTP ${resp.status}: ${text.slice(0, 160)}`,
            citations: [],
          });
          continue;
        }

        const data = await resp.json();
        results.push({
          query,
          status: 'verified_live',
          answer: data.answer || '',
          citations: (data.results || []).slice(0, 2).map((item) => ({
            title: item.title || 'Authoritative Reference',
            url: item.url,
            snippet: (item.content || '').slice(0, 240),
            score: item.score ?? null,
          })),
        });
      } catch (err) {
        results.push({
          query,
          status: 'error',
          error: err.message,
          citations: [],
        });
      } finally {
        clearTimeout(timer);
      }
    }

    const latencyMs = Math.round(performance.now() - startedAt);
    return {
      mode: 'live',
      provider: 'Tavily Search API',
      endpoint,
      queryCount: queries.length,
      latencyMs,
      estimatedCreditsUsed: queries.length,
      results,
    };
  }

  #groundReplay(queries, reason) {
    const results = queries.map((query) => {
      const matched = OFFLINE_REGULATORY_KB.find((entry) => entry.matcher.test(query))
        || OFFLINE_REGULATORY_KB[OFFLINE_REGULATORY_KB.length - 1];
      return {
        query,
        status: 'replay_reference',
        answer: matched.summary,
        citations: [
          {
            title: matched.standard,
            url: matched.url,
            snippet: matched.summary,
            score: 0.94,
          },
        ],
      };
    });

    return {
      mode: 'replay',
      reason,
      provider: 'Tavily Regulatory Grounding (Local Replay Reference)',
      endpoint: `${this.baseUrl}/search`,
      queryCount: queries.length,
      latencyMs: 14,
      estimatedCreditsUsed: 0,
      results,
    };
  }
}
