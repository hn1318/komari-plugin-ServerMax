import { MAX_RETRY_WAIT_MS, SEND_BUDGET_MS } from "./constants";
import {
  ServerChanError,
  describeHttpFailure,
  isRetryableStatus,
  toServerChanError,
} from "./errors";
import { isRecord } from "./text";

/** 请求体。字段可选：空字符串会被省略，避免服务端把空 desp 当成一次空推送。 */
export interface ServerChanPayload {
  title: string;
  desp?: string;
  short?: string;
  tags?: string[];
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface SendOptions {
  endpoint: string;
  sendkey: string;
  /** 单次请求超时（毫秒）。 */
  timeoutMs: number;
  /** 失败重试次数，0 表示不重试。 */
  maxRetries: number;
  /** 重试基础退避（毫秒），实际按 2^n 递增并带抖动。 */
  retryDelayMs: number;
  /** User-Agent，便于服务端定位来源。 */
  userAgent: string;
  /** 整个调用允许消耗的时间预算（毫秒），超出后不再重试。 */
  totalBudgetMs?: number;
  /** 可注入的日志函数（调试/重试信息）。 */
  logger?: (message: string) => void;
  /** 可注入 fetch，便于测试与未来替换。 */
  fetchImpl?: FetchLike;
  /** 可注入 sleep/now，便于测试重试节奏。 */
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

export interface SendResult {
  pushid: string;
  messageId: string;
  /** 实际尝试次数，>1 说明发生过重试。 */
  attempts: number;
  status: number;
}

const defaultSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

function headerValue(response: Response, name: string): string | undefined {
  const raw = response.headers.get(name);
  return raw === null || raw.trim() === "" ? undefined : raw.trim();
}

function safeParseJson(text: string): unknown {
  if (!text) return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

/** 从响应体中取错误码，兼容 `{error:"invalid_key"}` 与 `{code:"invalid_key"}` 两种写法。 */
function extractCode(parsed: unknown): string | undefined {
  if (!isRecord(parsed)) return undefined;
  for (const key of ["error", "code"]) {
    const value = parsed[key];
    if (typeof value === "string" && value.trim() !== "") return value.trim();
  }
  return undefined;
}

function extractId(parsed: unknown, keys: string[]): string {
  if (!isRecord(parsed)) return "";
  for (const key of keys) {
    const value = parsed[key];
    if (typeof value === "string" && value !== "") return value;
    if (typeof value === "number" && Number.isFinite(value)) return String(value);
  }
  return "";
}

/** Retry-After 支持秒数或 HTTP 日期两种写法，统一换算成毫秒。 */
function parseRetryAfter(raw: string | undefined, now: () => number): number | undefined {
  if (!raw) return undefined;

  const seconds = Number.parseFloat(raw);
  if (Number.isFinite(seconds)) return Math.max(0, Math.round(seconds * 1000));

  const date = Date.parse(raw);
  if (Number.isFinite(date)) return Math.max(0, date - now());

  return undefined;
}

function buildRequestBody(payload: ServerChanPayload): Record<string, unknown> {
  const body: Record<string, unknown> = { title: payload.title };
  if (payload.desp) body.desp = payload.desp;
  if (payload.short) body.short = payload.short;
  if (payload.tags && payload.tags.length > 0) body.tags = payload.tags;
  return body;
}

interface AttemptOutcome {
  status: number;
  pushid: string;
  messageId: string;
}

/** 单次请求：成功返回结果，失败抛出带重试标记的 ServerChanError。 */
async function requestOnce(
  fetchImpl: FetchLike,
  payload: ServerChanPayload,
  options: SendOptions,
  now: () => number,
): Promise<AttemptOutcome> {
  const controller = typeof AbortController === "function" ? new AbortController() : undefined;
  let timedOut = false;

  const timer = setTimeout(() => {
    timedOut = true;
    controller?.abort();
  }, options.timeoutMs);

  try {
    const response = await fetchImpl(options.endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        Accept: "application/json",
        Authorization: `Bearer ${options.sendkey}`,
        "User-Agent": options.userAgent,
      },
      body: JSON.stringify(buildRequestBody(payload)),
      signal: controller?.signal,
    });

    const requestId = headerValue(response, "x-request-id");
    const text = await response.text();
    const parsed = safeParseJson(text);

    if (response.status === 200) {
      return {
        status: 200,
        pushid: extractId(parsed, ["pushid", "message_id"]),
        messageId: extractId(parsed, ["message_id", "pushid"]),
      };
    }

    const code = extractCode(parsed);
    throw new ServerChanError(describeHttpFailure(response.status, code, requestId), {
      status: response.status,
      code,
      retryable: isRetryableStatus(response.status),
      retryAfterMs: parseRetryAfter(headerValue(response, "retry-after"), now),
      requestId,
    });
  } catch (error) {
    if (error instanceof ServerChanError) throw error;
    if (timedOut) {
      throw new ServerChanError(`Server酱 MAX 推送超时（${options.timeoutMs}ms 内无响应）`, {
        retryable: true,
        cause: error,
      });
    }
    // 网络层异常（DNS 失败、连接被重置、TLS 握手失败等）通常瞬时，值得重试。
    const detail = error instanceof Error ? error.message : String(error);
    throw new ServerChanError(`Server酱 MAX 推送失败：网络请求异常（${detail}）`, {
      retryable: true,
      cause: error,
    });
  } finally {
    clearTimeout(timer);
  }
}

/** 指数退避 + 抖动，避免多个节点同时离线时请求扎堆。 */
function backoffDelay(base: number, attempt: number): number {
  const exponential = base * 2 ** (attempt - 1);
  const jitter = Math.random() * base * 0.3;
  return Math.round(exponential + jitter);
}

/**
 * 调用 Server酱 MAX 新版推送接口 `POST /v1/send`。
 *
 * 设计要点：
 * - 使用 `Authorization: Bearer <SendKey>`，Key 不出现在 URL，避免被反代日志记录；
 * - 仅对网络错误、超时、408、429、5xx 重试，4xx 业务错误立即上抛（重试无意义且浪费额度）；
 * - 尊重 `Retry-After`，但单次等待超过上限或会突破总预算时直接放弃重试；
 * - 所有失败信息都翻译成可读中文，直接出现在 Komari 审计日志里。
 */
export async function sendServerChan(
  payload: ServerChanPayload,
  options: SendOptions,
): Promise<SendResult> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const sleep = options.sleep ?? defaultSleep;
  const now = options.now ?? Date.now;
  const budget = options.totalBudgetMs ?? SEND_BUDGET_MS;
  const deadline = now() + budget;
  const maxAttempts = Math.min(1 + options.maxRetries, 6);

  let lastError: ServerChanError | undefined;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const outcome = await requestOnce(fetchImpl, payload, options, now);
      return { ...outcome, attempts: attempt };
    } catch (error) {
      const failure = toServerChanError(error);
      lastError = failure;

      if (!failure.retryable) throw failure;
      if (attempt >= maxAttempts) break;

      const waitMs = Math.min(
        failure.retryAfterMs ?? backoffDelay(options.retryDelayMs, attempt),
        MAX_RETRY_WAIT_MS,
      );

      if (now() + waitMs >= deadline) {
        options.logger?.(
          `第 ${attempt} 次推送失败（${failure.message}），剩余时间不足以重试，放弃`,
        );
        break;
      }

      options.logger?.(`第 ${attempt} 次推送失败（${failure.message}），${waitMs}ms 后重试`);
      await sleep(waitMs);
    }
  }

  throw lastError ?? new ServerChanError("Server酱 MAX 推送失败：未知错误");
}
