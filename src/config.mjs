/**
 * SpecTrace configuration, official Nebius Token Factory model catalog,
 * zero-dependency `.env` loader, and strict direct-endpoint enforcement (blocks third-party routers).
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_ENV_PATH = path.resolve(__dirname, '../.env');

export function loadDotEnv(envPath = DEFAULT_ENV_PATH, targetEnv = process.env) {
  if (!envPath || !fs.existsSync(envPath)) return targetEnv;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^(['"])(.*)\1$/, '$2');
    if (key && !(key in targetEnv)) {
      targetEnv[key] = val;
    }
  }
  return targetEnv;
}

export const OFFICIAL_NEBIUS_HOSTS = new Set([
  'api.tokenfactory.nebius.com',
  'api.studio.nebius.com',
  'api.studio.nebius.ai',
]);

export const DEFAULT_NEBIUS_BASE_URL = 'https://api.tokenfactory.nebius.com/v1';
export const DEFAULT_TAVILY_BASE_URL = 'https://api.tavily.com';

/**
 * Pricing in USD per 1,000,000 tokens (published Nebius Token Factory rates
 * used for live and replay cost telemetry).
 */
export const NEBIUS_MODEL_CATALOG = {
  'nvidia/Nemotron-3.5-Super-VL': {
    id: 'nvidia/Nemotron-3.5-Super-VL',
    displayName: 'NVIDIA Nemotron 3.5 Super VL',
    provider: 'NVIDIA',
    role: 'primary_multimodal_reasoner',
    multimodal: true,
    architecture: 'MoE 120B total / 12B active',
    contextWindow: 1048576,
    inputUsdPer1M: 0.30,
    outputUsdPer1M: 0.90,
    cacheReadUsdPer1M: 0.06,
    notes: 'Multimodal vision-language + long-context reasoning for clause extraction and diagram-vs-text drift detection.',
  },
  'nvidia/Llama-3_1-Nemotron-Ultra-253B-v1': {
    id: 'nvidia/Llama-3_1-Nemotron-Ultra-253B-v1',
    displayName: 'NVIDIA Llama 3.1 Nemotron Ultra 253B',
    provider: 'NVIDIA',
    role: 'primary_text_reasoner',
    multimodal: false,
    architecture: 'Dense 253B reasoning',
    contextWindow: 131072,
    inputUsdPer1M: 0.60,
    outputUsdPer1M: 1.80,
    cacheReadUsdPer1M: 0.12,
    notes: 'High-depth NVIDIA text reasoner alternative for text-only specifications.',
  },
  'Qwen/Qwen3-32B': {
    id: 'Qwen/Qwen3-32B',
    displayName: 'Qwen3 32B',
    provider: 'Alibaba / Qwen',
    role: 'cross_verifier',
    multimodal: false,
    architecture: 'Dense 32B',
    contextWindow: 131072,
    inputUsdPer1M: 0.10,
    outputUsdPer1M: 0.30,
    cacheReadUsdPer1M: 0.02,
    notes: 'Fast text-based open-weight cross-verifier of Stage 1 multimodal findings to score agreement and catch single-model hallucinations.',
  },
  'meta-llama/Llama-3.3-70B-Instruct': {
    id: 'meta-llama/Llama-3.3-70B-Instruct',
    displayName: 'Llama 3.3 70B Instruct',
    provider: 'Meta',
    role: 'cross_verifier',
    multimodal: false,
    architecture: 'Dense 70B',
    contextWindow: 131072,
    inputUsdPer1M: 0.13,
    outputUsdPer1M: 0.40,
    cacheReadUsdPer1M: 0.03,
    notes: 'Alternative open-weight cross-verifier on Nebius Token Factory.',
  },
  'deepseek-ai/DeepSeek-R1': {
    id: 'deepseek-ai/DeepSeek-R1',
    displayName: 'DeepSeek R1',
    provider: 'DeepSeek',
    role: 'cross_verifier',
    multimodal: false,
    architecture: 'MoE 671B / 37B active',
    contextWindow: 131072,
    inputUsdPer1M: 0.80,
    outputUsdPer1M: 2.40,
    cacheReadUsdPer1M: 0.16,
    notes: 'Heavyweight adversarial cross-verifier for high-stakes regulatory filings.',
  },
};

export function validateDirectNebiusEndpoint(baseUrl) {
  let parsed;
  try {
    parsed = new URL(baseUrl);
  } catch {
    throw new Error(`Invalid NEBIUS_BASE_URL: "${baseUrl}" is not a valid URL.`);
  }
  if (parsed.protocol !== 'https:') {
    throw new Error(`NEBIUS_BASE_URL must use HTTPS (received "${parsed.protocol}").`);
  }
  if (!OFFICIAL_NEBIUS_HOSTS.has(parsed.hostname)) {
    throw new Error(
      `Third-party router blocked: "${parsed.hostname}" is not an official direct Nebius Token Factory host. ` +
      `Allowed hosts: ${Array.from(OFFICIAL_NEBIUS_HOSTS).join(', ')}.`
    );
  }
  return parsed.toString().replace(/\/+$/, '');
}

export function estimateCostUsd(modelId, promptTokens = 0, completionTokens = 0) {
  const meta = NEBIUS_MODEL_CATALOG[modelId] || {
    inputUsdPer1M: 0.30,
    outputUsdPer1M: 0.90,
  };
  const inputCost = (promptTokens / 1_000_000) * meta.inputUsdPer1M;
  const outputCost = (completionTokens / 1_000_000) * meta.outputUsdPer1M;
  return Number((inputCost + outputCost).toFixed(6));
}

export function loadConfig(env = process.env, options = {}) {
  if (options.envFilePath) {
    loadDotEnv(options.envFilePath, env);
  } else if (env === process.env) {
    loadDotEnv(DEFAULT_ENV_PATH, process.env);
  }
  const rawMode = (env.NEBIUS_MODE || '').trim().toLowerCase();
  const hasApiKey = Boolean((env.NEBIUS_API_KEY || '').trim());
  const mode = rawMode === 'live' ? 'live' : rawMode === 'replay' ? 'replay' : (hasApiKey ? 'live' : 'replay');
  const baseUrl = validateDirectNebiusEndpoint(env.NEBIUS_BASE_URL || DEFAULT_NEBIUS_BASE_URL);

  return {
    mode,
    nebiusApiKey: (env.NEBIUS_API_KEY || '').trim(),
    nebiusBaseUrl: baseUrl,
    primaryModel: (env.NEBIUS_PRIMARY_MODEL || 'nvidia/Nemotron-3.5-Super-VL').trim(),
    verifierModel: (env.NEBIUS_VERIFIER_MODEL || 'Qwen/Qwen3-32B').trim(),
    tavilyApiKey: (env.TAVILY_API_KEY || '').trim(),
    tavilyBaseUrl: (env.TAVILY_BASE_URL || DEFAULT_TAVILY_BASE_URL).trim().replace(/\/+$/, ''),
    host: (env.HOST || '127.0.0.1').trim(),
    port: Number(env.PORT || 4180),
  };
}
