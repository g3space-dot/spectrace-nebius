/**
 * Realistic Specification + Visual Architecture Exhibit Presets
 *
 * Each preset pairs a multi-section technical specification or procurement
 * contract with an attached visual architecture/SLA diagram (SVG data URL)
 * so NVIDIA Nemotron 3.5 Super VL can audit both clause-to-clause conflicts
 * and diagram-to-text compliance drift.
 */

function toSvgDataUrl(svgString) {
  return `data:image/svg+xml;base64,${Buffer.from(svgString.trim(), 'utf8').toString('base64')}`;
}

const HEALTHCARE_DIAGRAM_SVG = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 880 340" width="880" height="340" font-family="Inter, Segoe UI, Arial, sans-serif">
  <rect width="880" height="340" rx="18" fill="#ffffff" stroke="#d8dde8" stroke-width="1.5"/>
  <rect x="0" y="0" width="880" height="44" rx="18" fill="#121317"/>
  <rect x="0" y="24" width="880" height="20" fill="#121317"/>
  <text x="24" y="28" fill="#ffffff" font-size="13" font-weight="600">EXHIBIT B — CLINICAL API DEPLOYMENT TOPOLOGY (REV 2.4)</text>
  <text x="856" y="28" text-anchor="end" fill="#9ca3af" font-size="11">Attached Visual Spec for Nemotron 3.5 Super VL</text>

  <rect x="28" y="88" width="176" height="92" rx="12" fill="#f8f9fc" stroke="#cfd6e4" stroke-width="1.5"/>
  <text x="44" y="114" fill="#121317" font-size="13" font-weight="600">Hospital EHR Ingress</text>
  <text x="44" y="136" fill="#45474d" font-size="11">Region: us-east-1</text>
  <text x="44" y="154" fill="#9e2a2b" font-size="11" font-weight="600">Legacy Webhook: TLS 1.1</text>

  <line x1="204" y1="134" x2="262" y2="134" stroke="#121317" stroke-width="2"/>
  <polygon points="262,128 274,134 262,140" fill="#121317"/>

  <rect x="276" y="76" width="218" height="118" rx="12" fill="#f8f9fc" stroke="#45474d" stroke-width="1.5"/>
  <text x="292" y="102" fill="#121317" font-size="13" font-weight="600">Clinical Gateway Cluster</text>
  <text x="292" y="124" fill="#45474d" font-size="11">Primary: us-east-1 (Active)</text>
  <text x="292" y="142" fill="#9e2a2b" font-size="11" font-weight="600">DR Failover: eu-central-1 (Frankfurt)</text>
  <text x="292" y="160" fill="#45474d" font-size="11">Maint: Sun 00:00-04:00 UTC (4h)</text>
  <text x="292" y="178" fill="#45474d" font-size="11">Auth: OAuth2 + API Key</text>

  <line x1="494" y1="134" x2="554" y2="134" stroke="#121317" stroke-width="2"/>
  <polygon points="554,128 566,134 554,140" fill="#121317"/>

  <rect x="568" y="76" width="284" height="118" rx="12" fill="#fdf6f6" stroke="#b91c1c" stroke-width="1.8" stroke-dasharray="6 4"/>
  <text x="584" y="102" fill="#9e2a2b" font-size="13" font-weight="700">PHI Audit &amp; Document Store</text>
  <text x="584" y="124" fill="#7f1d1d" font-size="11" font-weight="600">Bucket: s3://ehr-audit-raw (SSE-NONE)</text>
  <text x="584" y="142" fill="#7f1d1d" font-size="11" font-weight="600">Lifecycle Policy: Auto-Purge after 30 Days</text>
  <text x="584" y="160" fill="#45474d" font-size="11">Replication: Async Cross-Region (RPO 6h)</text>
  <text x="584" y="178" fill="#45474d" font-size="11">Owner: Platform Ops</text>

  <rect x="28" y="226" width="824" height="86" rx="12" fill="#f8f9fc" stroke="#d8dde8"/>
  <text x="46" y="250" fill="#121317" font-size="12" font-weight="600">DIAGRAM ANNOTATIONS &amp; OBSERVABLE DRIFT MARKERS</text>
  <text x="46" y="272" fill="#45474d" font-size="11">• Exhibit B depicts SSE-NONE object storage &amp; 30-day auto-purge (vs. Section 4.2 AES-256-GCM KMS &amp; 7-year WORM lock).</text>
  <text x="46" y="292" fill="#45474d" font-size="11">• Exhibit B routes disaster failover to eu-central-1 (Frankfurt) with 6h RPO (vs. Section 3.1 US-only residency &amp; 15m RPO).</text>
</svg>
`;

const FINTECH_DIAGRAM_SVG = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 880 340" width="880" height="340" font-family="Inter, Segoe UI, Arial, sans-serif">
  <rect width="880" height="340" rx="18" fill="#ffffff" stroke="#d8dde8" stroke-width="1.5"/>
  <rect x="0" y="0" width="880" height="44" rx="18" fill="#121317"/>
  <rect x="0" y="24" width="880" height="20" fill="#121317"/>
  <text x="24" y="28" fill="#ffffff" font-size="13" font-weight="600">EXHIBIT A — CARD SETTLEMENT &amp; TOKENIZATION FLOW (RFP-2026-FIN)</text>
  <text x="856" y="28" text-anchor="end" fill="#9ca3af" font-size="11">PCI-DSS 4.0 Architecture Exhibit</text>

  <rect x="28" y="84" width="224" height="106" rx="12" fill="#f8f9fc" stroke="#cfd6e4" stroke-width="1.5"/>
  <text x="44" y="110" fill="#121317" font-size="13" font-weight="600">Checkout Edge API</text>
  <text x="44" y="132" fill="#45474d" font-size="11">Burst Cap: 120 req/sec</text>
  <text x="44" y="150" fill="#9e2a2b" font-size="11" font-weight="600">Debug Log: Full PAN + CVV</text>
  <text x="44" y="168" fill="#45474d" font-size="11">Protocol: TLS 1.3</text>

  <line x1="252" y1="137" x2="314" y2="137" stroke="#121317" stroke-width="2"/>
  <polygon points="314,131 326,137 314,143" fill="#121317"/>

  <rect x="328" y="84" width="234" height="106" rx="12" fill="#f8f9fc" stroke="#45474d" stroke-width="1.5"/>
  <text x="344" y="110" fill="#121317" font-size="13" font-weight="600">Clearing &amp; Ledger Engine</text>
  <text x="344" y="132" fill="#45474d" font-size="11">Batch Settlement: T+3 Business Days</text>
  <text x="344" y="150" fill="#45474d" font-size="11">Audit Retention: 90 Days Hot</text>
  <text x="344" y="168" fill="#45474d" font-size="11">Idempotency Window: 24h</text>

  <line x1="562" y1="137" x2="620" y2="137" stroke="#121317" stroke-width="2"/>
  <polygon points="620,131 632,137 620,143" fill="#121317"/>

  <rect x="634" y="84" width="218" height="106" rx="12" fill="#fdf6f6" stroke="#b91c1c" stroke-width="1.8" stroke-dasharray="6 4"/>
  <text x="650" y="110" fill="#9e2a2b" font-size="13" font-weight="700">Acquirer Relay</text>
  <text x="650" y="132" fill="#7f1d1d" font-size="11" font-weight="600">Shared Static API Key</text>
  <text x="650" y="150" fill="#45474d" font-size="11">SLA Target: 99.95%</text>
  <text x="650" y="168" fill="#45474d" font-size="11">Maint: 2h Weekly</text>

  <rect x="28" y="224" width="824" height="86" rx="12" fill="#f8f9fc" stroke="#d8dde8"/>
  <text x="46" y="248" fill="#121317" font-size="12" font-weight="600">VISUAL COMPLIANCE CHECKPOINTS</text>
  <text x="46" y="270" fill="#45474d" font-size="11">• Checkout Edge API logs raw PAN + CVV in debug mode (PCI-DSS v4.0 Req. 3.3 breach; conflicts with Sec. 2.1).</text>
  <text x="46" y="290" fill="#45474d" font-size="11">• Diagram caps throughput at 120 req/sec while Section 5.1 guarantees 2,500 sustained TPS during peak checkout events.</text>
</svg>
`;

const AI_VENDOR_DIAGRAM_SVG = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 880 340" width="880" height="340" font-family="Inter, Segoe UI, Arial, sans-serif">
  <rect width="880" height="340" rx="18" fill="#ffffff" stroke="#d8dde8" stroke-width="1.5"/>
  <rect x="0" y="0" width="880" height="44" rx="18" fill="#121317"/>
  <rect x="0" y="24" width="880" height="20" fill="#121317"/>
  <text x="24" y="28" fill="#ffffff" font-size="13" font-weight="600">EXHIBIT C — ENTERPRISE LLM INFERENCE &amp; TELEMETRY PIPELINE</text>
  <text x="856" y="28" text-anchor="end" fill="#9ca3af" font-size="11">Zero-Data-Retention (ZDR) Verification</text>

  <rect x="28" y="86" width="236" height="104" rx="12" fill="#f8f9fc" stroke="#cfd6e4" stroke-width="1.5"/>
  <text x="44" y="112" fill="#121317" font-size="13" font-weight="600">Enterprise Tenant Proxy</text>
  <text x="44" y="134" fill="#45474d" font-size="11">Contract: EU-Only Inference</text>
  <text x="44" y="152" fill="#45474d" font-size="11">Claimed Policy: Zero Retention</text>
  <text x="44" y="170" fill="#45474d" font-size="11">Auth: mTLS Client Cert</text>

  <line x1="264" y1="138" x2="322" y2="138" stroke="#121317" stroke-width="2"/>
  <polygon points="322,132 334,138 322,144" fill="#121317"/>

  <rect x="336" y="86" width="224" height="104" rx="12" fill="#f8f9fc" stroke="#45474d" stroke-width="1.5"/>
  <text x="352" y="112" fill="#121317" font-size="13" font-weight="600">Inference GPU Cluster</text>
  <text x="352" y="134" fill="#45474d" font-size="11">Primary: Finland (eu-north)</text>
  <text x="352" y="152" fill="#9e2a2b" font-size="11" font-weight="600">Overflow: us-west-2 (Auto)</text>
  <text x="352" y="170" fill="#45474d" font-size="11">Model Weights: Open-Weight</text>

  <line x1="560" y1="138" x2="618" y2="138" stroke="#121317" stroke-width="2"/>
  <polygon points="618,132 630,138 618,144" fill="#121317"/>

  <rect x="632" y="86" width="220" height="104" rx="12" fill="#fdf6f6" stroke="#b91c1c" stroke-width="1.8" stroke-dasharray="6 4"/>
  <text x="648" y="112" fill="#9e2a2b" font-size="13" font-weight="700">Safety &amp; Abuse Lake</text>
  <text x="648" y="134" fill="#7f1d1d" font-size="11" font-weight="600">Stores Full Prompts: 90 Days</text>
  <text x="648" y="152" fill="#7f1d1d" font-size="11" font-weight="600">Used for Classifier Retraining</text>
  <text x="648" y="170" fill="#45474d" font-size="11">Region: us-east-1</text>

  <rect x="28" y="224" width="824" height="86" rx="12" fill="#f8f9fc" stroke="#d8dde8"/>
  <text x="46" y="248" fill="#121317" font-size="12" font-weight="600">EXHIBIT C DRIFT SUMMARY</text>
  <text x="46" y="270" fill="#45474d" font-size="11">• Safety Lake persists raw customer prompts for 90 days &amp; feeds classifier training (contradicts Sec. 1.2 Zero-Data-Retention).</text>
  <text x="46" y="290" fill="#45474d" font-size="11">• Automatic GPU overflow routes EU tenant payloads to us-west-2 without prior notice (contradicts Sec. 3.2 EU-only residency).</text>
</svg>
`;

export const SPEC_PRESETS = [
  {
    id: 'healthcare-baa',
    title: 'Clinical EHR API & HIPAA Business Associate Agreement',
    domain: 'Healthcare / HIPAA / SLA',
    regulatoryTags: ['HIPAA 45 CFR § 164.312', 'NIST SP 800-52 Rev. 2', 'SOC 2 Type II'],
    exhibitTitle: 'Exhibit B — Clinical API Deployment Topology (Rev 2.4)',
    exhibitDataUrl: toSvgDataUrl(HEALTHCARE_DIAGRAM_SVG),
    exhibitAnnotations: [
      'Hospital EHR Ingress uses Legacy Webhook: TLS 1.1',
      'Clinical Gateway Cluster DR Failover: eu-central-1 (Frankfurt)',
      'Maintenance window shown as Sun 00:00-04:00 UTC (4 hours weekly)',
      'PHI Audit & Document Store Bucket: s3://ehr-audit-raw (SSE-NONE / unencrypted)',
      'Lifecycle Policy: Auto-Purge after 30 days',
      'Replication: Async Cross-Region (RPO 6 hours)',
    ],
    specText: `CLINICAL EHR INTEROPERABILITY SPECIFICATION & SLA (DOC-HL7-2026-04)

Section 1.1 — Service Availability Commitment
Provider guarantees 99.99% monthly uptime for all production Clinical Gateway endpoints, equating to no more than 4.32 minutes of total unavailability in any 30-day billing cycle.

Section 1.4 — Scheduled Maintenance Exclusion
Provider reserves a mandatory weekly maintenance window every Sunday from 00:00 UTC to 04:00 UTC (4 hours per week, or 16 hours per month) during which API traffic returns HTTP 503 and is excluded from SLA downtime calculations.

Section 2.2 — Transport Security Standard
All ingress, egress, and asynchronous webhook deliveries transmitting Electronic Protected Health Information (ePHI) MUST enforce TLS 1.3 with mutual certificate authentication (mTLS).

Section 2.5 — Legacy EHR Adapter Compatibility
To support on-premise hospital connectors, Provider maintains an active TLS 1.1 webhook relay endpoint for laboratory discharge feeds without client certificates.

Section 3.1 — Data Residency & Sovereign Boundary
All ePHI, backups, and disaster recovery replicas shall remain strictly within United States territory (us-east-1 and us-west-2). Cross-border transfer outside the United States is prohibited without written HIPAA amendment.

Section 3.3 — Disaster Recovery Objectives
Provider commits to a Recovery Point Objective (RPO) of 15 minutes and Recovery Time Objective (RTO) of 30 minutes across active-active US regions.

Section 4.2 — Encryption at Rest & Audit Retention
Under HIPAA Security Rule 45 CFR 164.312 and 164.530(j), all ePHI payloads and access audit logs MUST be encrypted at rest using customer-managed AES-256-GCM KMS keys and retained in immutable WORM storage for 7 years (2555 days).

Section 6.1 — Automated Storage Hygiene
To control cloud storage fees, raw audit buckets (s3://ehr-audit-raw) execute an automated lifecycle purge deleting all objects older than 30 days.`,
  },
  {
    id: 'fintech-pci-rfp',
    title: 'Global Payment Gateway Procurement RFP (PCI-DSS 4.0)',
    domain: 'Fintech / PCI-DSS 4.0 / Payments',
    regulatoryTags: ['PCI DSS v4.0.1 Req. 3 & 4', 'PCI DSS Req. 10.5.1', 'ISO 27001'],
    exhibitTitle: 'Exhibit A — Card Settlement & Tokenization Flow (RFP-2026-FIN)',
    exhibitDataUrl: toSvgDataUrl(FINTECH_DIAGRAM_SVG),
    exhibitAnnotations: [
      'Checkout Edge API Burst Cap: 120 req/sec',
      'Checkout Edge API Debug Log captures Full PAN + CVV',
      'Clearing Engine Batch Settlement: T+3 Business Days',
      'Audit Retention: 90 Days Hot',
      'Acquirer Relay uses Shared Static API Key',
    ],
    specText: `ENTERPRISE CARD ACQUIRING & GATEWAY RFP (RFP-2026-FIN-09)

Section 2.1 — Cardholder Data Non-Storage (PCI DSS v4.0.1)
Vendor warrants that Primary Account Numbers (PAN) and Card Verification Values (CVV/CVC) are tokenized immediately at edge ingress and NEVER written to application logs, debug traces, or disk storage.

Section 2.4 — Diagnostic Telemetry
During merchant onboarding and incident triage, Checkout Edge nodes enable verbose payload logging capturing full HTTP request bodies, including unmasked card fields, for 14 days to accelerate debugging.

Section 3.2 — Audit Trail Retention
In accordance with PCI DSS Requirement 10.5.1, Vendor shall retain immutable transaction and security audit logs for at least 365 days (12 months) with 90 days immediately searchable.

Section 3.5 — Log Purging Schedule
All gateway transaction logs are purged permanently after 90 days to minimize SIEM indexing overhead.

Section 4.1 — Settlement Speed & Merchant Cashflow
Settled card funds MUST disburse to Merchant accounts on a T+1 business day cycle with zero rolling reserve.

Section 4.4 — Acquirer Clearing Schedule
Standard clearing batches settle on a T+3 business day schedule and hold a 10% rolling reserve for 180 days on new corridors.

Section 5.1 — Peak Throughput & Authentication
The Checkout Edge API shall sustain 2,500 TPS with OAuth 2.0 short-lived rotating tokens (15-minute TTL) for all upstream acquirer calls.

Section 5.3 — Liability Cap
Vendor aggregate liability for data breach or PCI fine indemnification is unlimited for willful misconduct, capped at 3 months of processing fees ($15,000 maximum) in Section 9.2.`,
  },
  {
    id: 'ai-vendor-dpa',
    title: 'Enterprise AI Inference Vendor DPA & EU AI Act Addendum',
    domain: 'AI Infrastructure / GDPR / EU AI Act',
    regulatoryTags: ['GDPR Art. 28 & Art. 44', 'EU AI Act Art. 12', 'SOC 2 Type II'],
    exhibitTitle: 'Exhibit C — Enterprise LLM Inference & Telemetry Pipeline',
    exhibitDataUrl: toSvgDataUrl(AI_VENDOR_DIAGRAM_SVG),
    exhibitAnnotations: [
      'Inference GPU Cluster Primary: Finland (eu-north)',
      'Inference GPU Cluster Overflow: us-west-2 (Automatic)',
      'Safety & Abuse Lake stores Full Prompts for 90 Days in us-east-1',
      'Safety & Abuse Lake feeds Classifier Retraining',
    ],
    specText: `ENTERPRISE AI MODEL INFERENCE DATA PROCESSING ADDENDUM (DPA-AI-2026-11)

Section 1.2 — Zero Data Retention (ZDR) Warranty
Vendor guarantees strict Zero Data Retention: customer prompts, completions, and multimodal attachments are processed strictly in volatile GPU memory, retained for 0 days, and NEVER used to train or fine-tune any model or safety classifier.

Section 1.5 — Trust & Safety Monitoring
To detect policy violations, Vendor copies 100% of API prompts and outputs to a centralized Safety & Abuse Lake for 90 days and uses flagged samples to retrain internal moderation classifiers.

Section 3.2 — EU Data Residency
All inference workloads for European Economic Area (EEA) tenants MUST execute exclusively inside EU member-state GPU data centers (Finland / eu-north) with zero transfer to third countries.

Section 3.4 — Capacity Overflow Routing
When regional GPU utilization exceeds 85%, the load balancer automatically spills inference requests to available North American clusters (us-west-2) without interruption.

Section 4.1 — Sub-Processor Change Notice
Vendor shall notify Customer in writing at least 30 days prior to onboarding or substituting any sub-processor handling Customer data, granting Customer the right to object.

Section 4.3 — Infrastructure Elasticity
Vendor may dynamically swap underlying cloud inference sub-processors at any time with 0 days advance notice to maintain latency SLAs.`,
  },
];

export function getPresetById(id) {
  return SPEC_PRESETS.find((preset) => preset.id === id) || null;
}
