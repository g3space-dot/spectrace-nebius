# SpecTrace

**Multi-Model Adversarial Spec, Diagram & Compliance Auditor built directly on Nebius Token Factory.**

SpecTrace catches silent contradictions buried inside technical specifications, API SLAs, procurement RFPs, and attached architecture diagrams before legal or engineering sign-off. It pairs **NVIDIA Nemotron 3.5 Super VL** (multimodal vision-language + 1M-token context) with a secondary open-weight **text-based cross-verifier of Stage 1 multimodal findings** directly on **Nebius Token Factory** (`https://api.tokenfactory.nebius.com/v1`), grounds findings against live regulatory standards via **Tavily Search API**, and exports a Markdown or JSON audit diff stamped with a **SHA-256 canonical report payload digest** (content integrity checksum, not a cryptographic digital signature or external attestation).

---

## Why SpecTrace Exists

Enterprise API specs and vendor DPAs routinely fail in two ways that single-pass chat prompts miss:

1. **Clause-to-Clause Numeric & Legal Contradictions**: Section 1.1 guarantees `99.99%` monthly uptime (`4.32 min/mo` error budget for a 30-day month: `30 * 24 * 60 * 0.0001 = 4.32`), while Section 1.4 carves out a mandatory `4-hour weekly` maintenance window (`960 min/mo` of HTTP 503s — an effective `97.78%` uptime). Or Section 1.2 promises Zero Data Retention (`0 days`), while Section 1.5 copies raw prompts into a Safety Lake for `90 days`.
2. **Diagram-vs-Text Compliance Drift**: Written text mandates `AES-256-GCM KMS` encryption and `US-only` residency, while Exhibit B (the actual architecture diagram) shows `s3://ehr-audit-raw (SSE-NONE)`, `30-day auto-purge`, and disaster failover to `eu-central-1 (Frankfurt)`.

SpecTrace solves both by combining **NVIDIA Nemotron 3.5 Super VL** vision-language auditing with a secondary text-based cross-verifier on **Nebius Token Factory**.

---

## Architecture (Direct Nebius Token Factory — Zero Third-Party Routers)

```text
[ Spec Text + Architecture Exhibit (PNG/JPG/SVG) ]
                       |
                       v
+-------------------------------------------------------------+
| Stage 1 · Direct Nebius Token Factory                       |
| POST https://api.tokenfactory.nebius.com/v1/chat/completions|
| Model: nvidia/Nemotron-3.5-Super-VL (Multimodal VL + 1M ctx)|
| -> Extracts atomic obligations + text/diagram contradictions|
+-------------------------------------------------------------+
                       |
                       v
+-------------------------------------------------------------+
| Stage 2 · Direct Nebius Token Factory                       |
| POST https://api.tokenfactory.nebius.com/v1/chat/completions|
| Model: Qwen/Qwen3-32B (or Llama-3.3-70B / DeepSeek-R1)      |
| -> Text-based cross-verifier of Stage 1 findings & coverage |
+-------------------------------------------------------------+
                       |
                       v
+-------------------------------------------------------------+
| Stage 3 · Direct Tavily Search API + Payload Integrity Hash |
| POST https://api.tavily.com/search                          |
| -> Live HIPAA / PCI-DSS 4.0 / GDPR / NIST citations         |
| -> SHA-256 Canonical Report Payload Digest + MD/JSON Export |
+-------------------------------------------------------------+
```

### Direct Endpoint Guard (`src/config.mjs`)
`validateDirectNebiusEndpoint()` enforces HTTPS and an explicit allowlist of official Nebius Token Factory hosts (`api.tokenfactory.nebius.com`, `api.studio.nebius.com`, `api.studio.nebius.ai`). Third-party proxy routers (e.g. `openrouter.ai`) are rejected at startup and in automated tests.

---

## Quick Start (Zero Dependencies — Node.js >= 20)

SpecTrace uses pure Node.js ESM with **zero external npm dependencies** (`node:http`, `node:crypto`, `node:test`, native `fetch`), so installation takes less than 1 second.

### 1. Run Immediately in Local Replay Mode ($0 API Cost)

```bash
git clone <your-repo-url>
cd spectrace
node src/server.mjs
```

Open `http://127.0.0.1:4180`.

In **Local Replay Mode** (`NEBIUS_MODE=replay`, clearly badged in the top bar):
- The deterministic local parser (`src/replay_engine.mjs`) extracts clauses and runs quantitative/security/retention/residency/diagram contradiction checks on both the 3 built-in presets (**Healthcare HIPAA BAA**, **Fintech PCI-DSS 4.0 RFP**, **AI Vendor ZDR DPA**) and any custom specification text you paste.
- Cost/latency telemetry reflects published Nebius Token Factory rates (`$0.30/1M` in, `$0.90/1M` out for `nvidia/Nemotron-3.5-Super-VL`) with **$0.00 actual spend**.

### 2. Switch to Live Nebius Token Factory + Tavily (1 Env Var or `.env` File)

Claim your free **$25 Nebius Token Factory + $25 AI Cloud + $25 Tavily** credits via the [Nebius Builder Program](https://dev.nebius.com/builders) (approval takes up to 2 business days), then copy `.env.example` to `.env` (automatically loaded by `src/config.mjs` without overriding existing shell env vars) or export environment variables:

```bash
# PowerShell
$env:NEBIUS_MODE="live"
$env:NEBIUS_API_KEY="your_nebius_token_factory_key"
$env:NEBIUS_BASE_URL="https://api.tokenfactory.nebius.com/v1"
$env:NEBIUS_PRIMARY_MODEL="nvidia/Nemotron-3.5-Super-VL"
$env:NEBIUS_VERIFIER_MODEL="Qwen/Qwen3-32B"
$env:TAVILY_API_KEY="your_tavily_key"   # optional Stage 3 live web grounding
node src/server.mjs
```

```bash
# bash / zsh
NEBIUS_MODE=live \
NEBIUS_API_KEY="your_nebius_token_factory_key" \
TAVILY_API_KEY="your_tavily_key" \
node src/server.mjs
```

The UI badge automatically flips to **`LIVE NEBIUS TOKEN FACTORY`** and displays real Nebius `x-request-id` headers, end-to-end latency, prompt/completion tokens, and USD cost per stage.

### 3. CLI Usage (CI/CD Friendly)

```bash
# Run built-in Healthcare HIPAA preset and print Markdown report
node src/cli.mjs --preset healthcare-baa --format md

# Audit any local specification file as JSON
node src/cli.mjs --file ./my_api_sla.txt --format json

# List available presets
node src/cli.mjs --list-presets
```

### 4. Run Automated Tests

```bash
node --test test/spectrace.test.mjs
```

---

## Project Structure

| File | Purpose |
| --- | --- |
| `src/config.mjs` | Zero-dep `.env` loader, official Nebius Token Factory pricing catalog, direct-endpoint allowlist guard |
| `src/nebius_client.mjs` | Direct Nebius Token Factory HTTP client (`chat/completions`), multimodal `image_url` builder for `nvidia/Nemotron-3.5-Super-VL`, per-call telemetry |
| `src/tavily_client.mjs` | Direct Tavily Search API client (`api.tavily.com/search`) + offline regulatory reference fallback |
| `src/fixtures.mjs` | 3 realistic domain specs paired with visual architecture exhibits (`Exhibit A/B/C`) |
| `src/replay_engine.mjs` | Deterministic clause parser & quantitative/compliance contradiction engine for zero-cost local testing |
| `src/pipeline.mjs` | 3-stage pipeline orchestrator, explicit-denominator cross-model agreement & coverage scorer (`UNVERIFIED` / `N/A` safe), SHA-256 canonical payload digest, Markdown/JSON renderer |
| `src/server.mjs` | Zero-dependency HTTP server (`/api/health`, `/api/models`, `/api/presets`, `/api/audit`, `/api/export`) |
| `src/cli.mjs` | Command-line auditor for CI/CD pipelines and local reviews |
| `public/index.html` | Light-first / Obsidian Dark editorial web UI with side-by-side clause diffs, visual exhibit inspector, telemetry table, and report export |
| `test/spectrace.test.mjs` | Full `node:test` verification suite |

---

## License

Released under the [MIT License](./LICENSE).
