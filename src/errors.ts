import { CHANNEL_NAME } from "./constants";

/** 配置层面的错误（缺少 Key、Key 格式不对、endpoint 非法）。 */
export class ConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigurationError";
  }
}

export interface ServerChanErrorOptions {
  /** HTTP 状态码；网络层错误时为 undefined。 */
  status?: number;
  /** 服务端返回的错误码，例如 invalid_key、rate_limited。 */
  code?: string;
  /** 是否值得重试。 */
  retryable?: boolean;
  /** 服务端 Retry-After 换算出的等待毫秒数。 */
  retryAfterMs?: number;
  /** 响应头 X-Request-ID，反馈给 Server酱 官方排查时有用。 */
  requestId?: string;
  /** 原始异常。 */
  cause?: unknown;
}

/** 推送失败异常。message 已是可直接展示给管理员的中文描述。 */
export class ServerChanError extends Error {
  readonly status?: number;
  readonly code?: string;
  readonly retryable: boolean;
  readonly retryAfterMs?: number;
  readonly requestId?: string;

  constructor(message: string, options: ServerChanErrorOptions = {}) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.name = "ServerChanError";
    this.status = options.status;
    this.code = options.code;
    this.retryable = options.retryable ?? false;
    this.retryAfterMs = options.retryAfterMs;
    this.requestId = options.requestId;
  }
}

/** 服务端业务错误码 → 中文说明。 */
const CODE_HINTS: Record<string, string> = {
  invalid_title: "标题为空或超出长度要求",
  invalid_body: "正文超过 32 KB 或请求体不是合法 JSON",
  invalid_key: "SendKey 缺失、格式错误、不存在或已被删除",
  host_mismatch: "推送域名与 SendKey 所属 UID 不一致，请检查 endpoint 配置",
  key_disabled: "该 SendKey 已被停用",
  banned: "账号已被封禁",
  forbidden: "请求被拒绝（可能命中 IP 黑名单或权限不足）",
  rate_limited: "触发发送频率限制",
  too_many_requests: "触发发送额度或防火墙 24 小时上限",
};

/** 无业务错误码时按状态码给兜底说明。 */
const STATUS_HINTS: Record<number, string> = {
  400: "请求参数有误",
  401: "鉴权失败",
  403: "请求被拒绝",
  404: "推送地址不存在，请检查 endpoint 配置",
  408: "服务端处理超时",
  429: "触发频率或额度限制",
};

export function isRetryableStatus(status: number): boolean {
  return status === 408 || status === 429 || status >= 500;
}

/** 组装一条可读的失败信息，附带请求 ID 便于向 Server酱 反馈。 */
export function describeHttpFailure(
  status: number,
  code: string | undefined,
  requestId?: string,
): string {
  const hint = code
    ? (CODE_HINTS[code] ?? `未知错误码 ${code}`)
    : (STATUS_HINTS[status] ?? (status >= 500 ? "Server酱 服务端错误" : "请求被拒绝"));

  const head = code
    ? `${CHANNEL_NAME} 推送失败：HTTP ${status} · ${code}`
    : `${CHANNEL_NAME} 推送失败：HTTP ${status}`;

  const tail = requestId ? `（X-Request-ID: ${requestId}）` : "";
  return `${head} —— ${hint}${tail}`;
}

/** 把任意异常收敛成 ServerChanError，保留原始 cause。 */
export function toServerChanError(error: unknown): ServerChanError {
  if (error instanceof ServerChanError) return error;
  const detail = error instanceof Error ? error.message : String(error);
  return new ServerChanError(`${CHANNEL_NAME} 推送失败：${detail}`, {
    retryable: false,
    cause: error,
  });
}
