/**
 * Direct Nebius Token Factory API Client (Zero Third-Party Router)
 *
 * Calls `https://api.tokenfactory.nebius.com/v1/chat/completions` directly
 * via native Node.js fetch with full latency, token usage, request-ID, and
 * USD cost telemetry. Supports multimodal image_url blocks for
 * `nvidia/Nemotron-3.5-Super-VL`.
 */

import {
  DEFAULT_NEBIUS_BASE_URL,
  NEBIUS_MODEL_CATALOG,
  estimateCostUsd,
  validateDirectNebiusEndpoint,
} from './config.mjs';

export function buildChatMessages({ systemPrompt, userText, imageDataUrl = null, imageMime = 'image/png' }) {
  const messages = [];
  if (systemPrompt) {
    messages.push({ role: 'system', content: systemPrompt });
  }

  if (imageDataUrl) {
    const normalizedUrl = imageDataUrl.startsWith('data:') || imageDataUrl.startsWith('http')
      ? imageDataUrl
      : `data:${imageMime};base64,${imageDataUrl}`;

    messages.push({
      role: 'user',
      content: [
        { type: 'text', text: userText },
        {
          type: 'image_url',
          image_url: {
            url: normalizedUrl,
            detail: 'high',
          },
        },
      ],
    });
  } else {
    messages.push({ role: 'user', content: userText });
  }

  return messages;
}

export function extractJsonFromModelText(rawText) {
  if (typeof rawText !== 'string') {
    throw new Error('Model response content is not a string.');
  }
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;

  try {
    return JSON.parse(candidate);
  } catch {
    const firstBrace = candidate.indexOf('{');
    const lastBrace = candidate.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
    }
    throw new Error(`Unable to parse JSON from model response: ${candidate.slice(0, 180)}`);
  }
}

export class NebiusTokenFactoryClient {
  constructor({
    apiKey = '',
    baseUrl = DEFAULT_NEBIUS_BASE_URL,
    fetchImpl = globalThis.fetch,
    timeoutMs = 90_000,
  } = {}) {
    this.apiKey = apiKey;
    this.baseUrl = validateDirectNebiusEndpoint(baseUrl);
    this.fetchImpl = fetchImpl;
    this.timeoutMs = timeoutMs;
  }

  getEndpointInfo() {
    const url = new URL(this.baseUrl);
    return {
      baseUrl: this.baseUrl,
      host: url.hostname,
      directNebiusVerified: true,
      thirdPartyRouter: false,
    };
  }

  /**
   * Executes a direct chat completion call against Nebius Token Factory.
   * Never routes through a third-party aggregator or proxy.
   */
  async chatCompletion({
    model,
    systemPrompt,
    userText,
    imageDataUrl = null,
    temperature = 0.1,
    maxTokens = 3200,
    jsonMode = true,
    stage = 'inference',
  }) {
    if (!this.apiKey) {
      throw new Error(
        'NEBIUS_API_KEY is required for live Nebius Token Factory execution. ' +
        'Claim free $25 credits at https://dev.nebius.com/builders or run with NEBIUS_MODE=replay.'
      );
    }

    const endpoint = `${this.baseUrl}/chat/completions`;
    const modelMeta = NEBIUS_MODEL_CATALOG[model] || null;
    const useImage = Boolean(imageDataUrl) && (modelMeta ? modelMeta.multimodal : model.toLowerCase().includes('vl'));

    const payload = {
      model,
      messages: buildChatMessages({
        systemPrompt,
        userText,
        imageDataUrl: useImage ? imageDataUrl : null,
      }),
      temperature,
      max_tokens: maxTokens,
    };

    if (jsonMode) {
      payload.response_format = { type: 'json_object' };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    const startedAt = performance.now();

    let response;
    try {
      response = await this.fetchImpl(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
          'User-Agent': 'SpecTrace/1.0.0 (Direct-Nebius-Token-Factory)',
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }

    const latencyMs = Math.round(performance.now() - startedAt);
    const requestId = response.headers?.get?.('x-request-id') || response.headers?.get?.('request-id') || null;
    const rawBody = await response.text();

    if (!response.ok) {
      throw new Error(
        `Nebius Token Factory HTTP ${response.status} on ${model} (${latencyMs}ms): ${rawBody.slice(0, 320)}`
      );
    }

    const data = JSON.parse(rawBody);
    const content = data?.choices?.[0]?.message?.content ?? '';
    const promptTokens = Number(data?.usage?.prompt_tokens ?? 0);
    const completionTokens = Number(data?.usage?.completion_tokens ?? 0);
    const totalTokens = Number(data?.usage?.total_tokens ?? (promptTokens + completionTokens));
    const estimatedCostUsd = estimateCostUsd(model, promptTokens, completionTokens);

    return {
      content,
      parsed: jsonMode ? extractJsonFromModelText(content) : null,
      telemetry: {
        stage,
        mode: 'live',
        endpoint,
        host: new URL(this.baseUrl).hostname,
        directNebiusVerified: true,
        model,
        modelDisplayName: modelMeta?.displayName || model,
        multimodalInputUsed: useImage,
        requestId: requestId || data?.id || null,
        latencyMs,
        promptTokens,
        completionTokens,
        totalTokens,
        tokensPerSecond: latencyMs > 0 ? Number(((completionTokens / latencyMs) * 1000).toFixed(1)) : 0,
        estimatedCostUsd,
      },
    };
  }
}
