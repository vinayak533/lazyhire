import { withTimeout } from "@/lib/sources/shared";

export class CircuitBreaker {
  failures = 0;
  openUntil = 0;
  private probing = false;
  constructor(private now: () => number = Date.now) {}
  enter(): boolean {
    if (this.openUntil > this.now() || this.probing) return false;
    if (this.failures >= 3) this.probing = true;
    return true;
  }
  success() {
    this.failures = 0;
    this.openUntil = 0;
    this.probing = false;
  }
  failure() {
    this.probing = false;
    this.failures++;
    if (this.failures >= 3) this.openUntil = this.now() + 60_000;
  }
}
const globalAi = globalThis as unknown as { orvioCircuit?: CircuitBreaker };
export const circuit = (globalAi.orvioCircuit ??= new CircuitBreaker());
export class AiUnavailableError extends Error {
  /** How long the provider asked us to wait, when it said so. */
  retryAfterMs?: number;
  /** False when repeating the same request to the same provider cannot help. */
  retryable = true;
}

const RETRY_DELAY_MS = 250;
const MAX_RETRY_DELAY_MS = 12_000;

/**
 * Reads a provider's own back-off request so a retry does not repeat the 429.
 * Groq puts the wait in the error body ("Please try again in 9.855s") rather
 * than a Retry-After header, so both are consulted.
 */
async function retryAfterMs(response: Response) {
  const header = response.headers.get("retry-after");
  let seconds = Number(header);
  if (!header || !Number.isFinite(seconds) || seconds <= 0) {
    seconds = NaN;
    if (response.status === 429) {
      try {
        const match = (await response.text()).match(
          /try again in\s*(?:(\d+)m)?\s*([\d.]+)\s*s/i,
        );
        if (match) seconds = Number(match[1] ?? 0) * 60 + Number(match[2]);
      } catch {
        /* An unreadable body is treated as no hint. */
      }
    }
  }
  if (!Number.isFinite(seconds) || seconds <= 0) return undefined;
  return Math.min(MAX_RETRY_DELAY_MS, Math.ceil(seconds * 1000));
}

export const AI_UNAVAILABLE_MESSAGE =
  "AI suggestions are temporarily unavailable. Your instant score is shown below.";

type ChatBody = Record<string, unknown> & {
  messages?: Array<{ role: string; content: string }>;
  response_format?: {
    type?: string;
    json_schema?: { schema?: unknown };
  };
};

export type AiProviderId = "deepseek" | "groq" | "openrouter";

interface AiProvider {
  id: AiProviderId;
  label: string;
  endpoint: string;
  key: string;
  headers?: Record<string, string>;
  defaults: Record<string, unknown>;
  /** Free shared pools answer slowly; a short route budget would always time out. */
  minTimeoutMs?: number;
  /** Requests per call. OpenRouter falls back across models server-side, so one is enough. */
  attempts?: number;
  /** Provider only honours json_object, so the schema travels in the prompt. */
  schemaInPrompt?: boolean;
}

function configuredKey(names: string[]) {
  for (const name of names) {
    const value = process.env[name]?.trim();
    if (value && !/^(your_|replace_)/i.test(value)) return value;
  }
  return "";
}

function normalizeBaseUrl(value: string) {
  return value.replace(/\/+$/, "");
}

/**
 * Free OpenRouter models that accept JSON-schema output. The first is the
 * primary; the rest are tried by OpenRouter itself when the primary's shared
 * pool is rate limited, so one request covers all three.
 */
export const OPENROUTER_DEFAULT_MODELS = [
  "nvidia/nemotron-3.5-super-vl:free",
  "baidu/ernie-5.5-flash-preview:free",
  "google/gemma-4-31b-it:free",
];

function listFromEnv(name: string) {
  return (process.env[name] ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function configuredProviders(): AiProvider[] {
  const requested = process.env.AI_PROVIDER?.trim().toLowerCase();
  const deepseekKey = configuredKey([
    "DEEPSEEK_API_KEY",
    "DEEPSEEK_V4_FLASH_API_KEY",
    "DEEPSEEK_KEY",
    ...(requested === "deepseek" ? ["AI_API_KEY"] : []),
  ]);
  const groqKey = configuredKey([
    "GROQ_API_KEY",
    ...(requested === "groq" ? ["AI_API_KEY"] : []),
  ]);
  const openrouterKey = configuredKey([
    "OPENROUTER_API_KEY",
    ...(requested === "openrouter" ? ["AI_API_KEY"] : []),
  ]);
  const providers: AiProvider[] = [];
  if (deepseekKey) {
    const baseUrl = normalizeBaseUrl(
      process.env.DEEPSEEK_BASE_URL?.trim() ||
        process.env.DEEPSEEK_API_BASE_URL?.trim() ||
        "https://api.deepseek.com",
    );
    providers.push({
      id: "deepseek",
      label: "DeepSeek V4 Flash",
      endpoint: `${baseUrl}/chat/completions`,
      key: deepseekKey,
      schemaInPrompt: true,
      defaults: {
        model: "deepseek-v4-flash",
        thinking: { type: "disabled" },
        max_tokens: 6000,
        temperature: 0.2,
      },
    });
  }
  if (groqKey) {
    providers.push({
      id: "groq",
      label: "Groq GPT-OSS 120B",
      endpoint: "https://api.groq.com/openai/v1/chat/completions",
      key: groqKey,
      defaults: {
        model: "openai/gpt-oss-120b",
        reasoning_effort: "medium",
        max_completion_tokens: 6000,
      },
    });
  }
  if (openrouterKey) {
    const models = listFromEnv("OPENROUTER_MODELS");
    const chain = models.length ? models : OPENROUTER_DEFAULT_MODELS;
    const appUrl = process.env.APP_BASE_URL?.trim();
    providers.push({
      id: "openrouter",
      label: "OpenRouter",
      endpoint: `${normalizeBaseUrl(process.env.OPENROUTER_BASE_URL?.trim() || "https://openrouter.ai/api/v1")}/chat/completions`,
      key: openrouterKey,
      headers: {
        ...(appUrl && /^https?:\/\//.test(appUrl) ? { "HTTP-Referer": appUrl } : {}),
        "X-Title": "LazyHire",
      },
      minTimeoutMs: 45_000,
      attempts: 1,
      defaults: {
        model: chain[0],
        ...(chain.length > 1 ? { models: chain } : {}),
        max_tokens: 6000,
        temperature: 0.2,
      },
    });
  }
  // Requested provider first; the rest stay as automatic fallbacks so one
  // provider's rate limit never takes AI features down on its own.
  const order: AiProviderId[] =
    requested === "openrouter"
      ? ["openrouter", "groq", "deepseek"]
      : requested === "groq"
        ? ["groq", "openrouter", "deepseek"]
        : ["deepseek", "groq", "openrouter"];
  return order.flatMap((id) => providers.filter((item) => item.id === id));
}

export function hasAiProvider() {
  return configuredProviders().length > 0;
}

export function aiProviderLabel() {
  return configuredProviders()[0]?.label ?? "configured AI provider";
}

/** Every configured provider, in the order requests try them. */
export function aiProviderChain() {
  return configuredProviders().map((provider) => provider.label);
}

function providerBody(body: ChatBody, provider: AiProvider) {
  const merged: ChatBody = { ...provider.defaults, ...body };
  // OpenRouter rejects Groq-only knobs; keep the body portable.
  if (provider.id === "openrouter") {
    delete merged.reasoning_effort;
    delete merged.max_completion_tokens;
  }
  const schema = body.response_format?.json_schema?.schema;
  const wantsSchema = body.response_format?.type === "json_schema";
  if (!wantsSchema || !(provider.schemaInPrompt || provider.id === "openrouter"))
    return merged;
  // The schema is restated in the prompt so a fallback model that only
  // supports json_object still knows the exact shape to return.
  return {
    ...merged,
    ...(provider.schemaInPrompt ? { response_format: { type: "json_object" } } : {}),
    messages: body.messages?.map((message, index) =>
      index === 0 && message.role === "system"
        ? {
            ...message,
            content: `${message.content}\nReturn valid JSON matching this schema: ${JSON.stringify(schema)}`,
          }
        : message,
    ),
  };
}

/**
 * Parses model output as JSON. Some models wrap JSON in a Markdown fence or add
 * a sentence around it; the first balanced object is recovered in that case.
 */
export function parseModelJson(content: string): unknown {
  const trimmed = content.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    /* Fall through to recovery. */
  }
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1];
  if (fenced) {
    try {
      return JSON.parse(fenced.trim());
    } catch {
      /* Fall through. */
    }
  }
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start >= 0 && end > start) {
    try {
      return JSON.parse(trimmed.slice(start, end + 1));
    } catch {
      /* Unrecoverable. */
    }
  }
  throw new AiUnavailableError("Unreadable AI response.");
}

export interface AiJsonResult {
  data: unknown;
  /** The provider that actually produced the answer, for honest labelling. */
  providerLabel: string;
  model?: string;
}

export interface AiJsonOptions {
  timeoutMs?: number;
  attemptsPerProvider?: number;
  signal?: AbortSignal;
  /** Try this provider first for this call only. */
  prefer?: AiProviderId;
}

export async function aiJsonDetailed(
  body: Record<string, unknown>,
  fetcher: typeof fetch = fetch,
  options: AiJsonOptions = {},
): Promise<AiJsonResult> {
  let providers = configuredProviders();
  if (options.prefer)
    providers = [
      ...providers.filter((item) => item.id === options.prefer),
      ...providers.filter((item) => item.id !== options.prefer),
    ];
  if (!providers.length) throw new AiUnavailableError(AI_UNAVAILABLE_MESSAGE);
  let lastError: unknown;
  let firstAttempt = true;
  for (const provider of providers) {
    const attempts = provider.attempts ?? options.attemptsPerProvider ?? 2;
    let delayMs = 0;
    for (let attempt = 0; attempt < attempts; attempt++) {
      options.signal?.throwIfAborted();
      if (!firstAttempt)
        await new Promise((resolve) =>
          setTimeout(resolve, delayMs || RETRY_DELAY_MS),
        );
      firstAttempt = false;
      delayMs = 0;
      try {
        return await withTimeout(async (signal) => {
          const response = await fetcher(provider.endpoint, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${provider.key}`,
              "Content-Type": "application/json",
              ...provider.headers,
            },
            body: JSON.stringify(providerBody(body as ChatBody, provider)),
            signal: options.signal
              ? AbortSignal.any([signal, options.signal])
              : signal,
          });
          if (!response.ok) {
            const wait = await retryAfterMs(response);
            await response.body?.cancel().catch(() => undefined);
            const failure = new AiUnavailableError(
              `AI request failed (HTTP ${response.status}).`,
            );
            failure.retryAfterMs = wait;
            // Bad keys, missing credits and malformed requests will not fix
            // themselves on a retry; move straight to the next provider.
            failure.retryable = ![400, 401, 402, 403, 404].includes(
              response.status,
            );
            throw failure;
          }
          const payload = await response.json();
          const content = payload?.choices?.[0]?.message?.content;
          if (
            typeof content !== "string" ||
            payload?.choices?.[0]?.finish_reason === "length"
          )
            throw new AiUnavailableError("Incomplete AI response.");
          return {
            data: parseModelJson(content),
            providerLabel:
              provider.id === "openrouter" && typeof payload?.model === "string"
                ? `OpenRouter ${String(payload.model).replace(/:free$/, "")}`
                : provider.label,
            model: typeof payload?.model === "string" ? payload.model : undefined,
          };
        }, Math.max(options.timeoutMs ?? 20_000, provider.minTimeoutMs ?? 0));
      } catch (error) {
        lastError = error;
        if (options.signal?.aborted) break;
        if (error instanceof AiUnavailableError) {
          if (error.retryAfterMs) delayMs = error.retryAfterMs;
          if (!error.retryable) break;
        }
      }
    }
  }
  throw new AiUnavailableError(
    lastError instanceof AiUnavailableError
      ? lastError.message
      : AI_UNAVAILABLE_MESSAGE,
  );
}

export async function aiJson(
  body: Record<string, unknown>,
  fetcher: typeof fetch = fetch,
  options: AiJsonOptions = {},
): Promise<unknown> {
  return (await aiJsonDetailed(body, fetcher, options)).data;
}

/** Groq first for this one call. Does not touch process.env, so concurrent requests are safe. */
export async function groqJson(
  body: Record<string, unknown>,
  fetcher: typeof fetch = fetch,
): Promise<unknown> {
  return aiJson(body, fetcher, { prefer: "groq" });
}
