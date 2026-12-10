import { resolveEndpoint } from "./endpoint";
import { ConfigurationError } from "./errors";
import { asBoolean, asInteger, asString, isRecord } from "./text";
import { MAX_TAG_COUNT, MAX_TAG_LENGTH } from "./constants";
import type { NotificationConfig } from "./types";

/**
 * 配置键名集中定义，托管配置 schema 与解析逻辑共用同一份常量，
 * 避免「表单写了一套键、代码读另一套键」这类低级错位。
 */
export const CONFIG_KEYS = {
  sendkey: "sendkey",
  endpoint: "endpoint",
  titlePrefix: "title_prefix",
  tags: "tags",
  includeEventInfo: "include_event_info",
  hardBreak: "hard_break",
  shortFirstLine: "short_first_line",
  timeoutMs: "timeout_ms",
  maxRetries: "max_retries",
  retryDelayMs: "retry_delay_ms",
  debug: "debug",
} as const;

/** 解析后的运行时配置（类型安全版本，可直接使用）。 */
export interface Settings {
  /** Server酱 MAX 的 SendKey。 */
  sendkey: string;
  /** 最终请求地址。 */
  endpoint: string;
  /** 标题前缀，例如 "[生产] "。 */
  titlePrefix: string;
  /** 标签列表（已去重、截断）。 */
  tags: string[];
  /** 是否在正文追加事件详情（事件名/时间/节点）。 */
  includeEventInfo: boolean;
  /** 是否把单个换行转成 Markdown 硬换行，保留正文分段。 */
  hardBreak: boolean;
  /** 是否用正文首行生成通知栏摘要。 */
  shortFirstLine: boolean;
  /** 单次请求超时（毫秒）。 */
  timeoutMs: number;
  /** 失败后的重试次数。 */
  maxRetries: number;
  /** 重试基础退避（毫秒）。 */
  retryDelayMs: number;
  /** 是否输出调试日志（不含 SendKey 明文）。 */
  debug: boolean;
}

/** 标签字符串 → 数组：支持 `|` 与逗号分隔，去空、去重、限长限量。 */
export function parseTags(raw: string): string[] {
  const result: string[] = [];
  const seen = new Set<string>();

  for (const piece of raw.split(/[|,]/)) {
    const tag = piece.trim();
    if (!tag) continue;
    const clipped = Array.from(tag).slice(0, MAX_TAG_LENGTH).join("");
    if (seen.has(clipped)) continue;
    seen.add(clipped);
    result.push(clipped);
    if (result.length >= MAX_TAG_COUNT) break;
  }

  return result;
}

/**
 * 把 Komari 传来的配置对象解析成强类型 Settings。
 *
 * 这里做的是「防御式解析」而不是信任表单：配置可能来自手写 JSON、旧版本残留，
 * number 可能变成字符串，switch 可能变成 "true"。缺关键字段时抛 ConfigurationError，
 * 由 Komari 记录为通知发送失败审计日志。
 */
export function parseSettings(config: NotificationConfig | undefined): Settings {
  const source = isRecord(config) ? config : {};

  const sendkey = asString(source[CONFIG_KEYS.sendkey]).trim();
  if (!sendkey) {
    throw new ConfigurationError(
      "未配置 SendKey：请在 Komari 后台「通知设置」中选择 Server酱 MAX 渠道并填写以 scx- 开头的 SendKey。",
    );
  }

  return {
    sendkey,
    endpoint: resolveEndpoint(sendkey, asString(source[CONFIG_KEYS.endpoint])),
    titlePrefix: asString(source[CONFIG_KEYS.titlePrefix]),
    tags: parseTags(asString(source[CONFIG_KEYS.tags])),
    includeEventInfo: asBoolean(source[CONFIG_KEYS.includeEventInfo], false),
    hardBreak: asBoolean(source[CONFIG_KEYS.hardBreak], true),
    shortFirstLine: asBoolean(source[CONFIG_KEYS.shortFirstLine], true),
    timeoutMs: asInteger(source[CONFIG_KEYS.timeoutMs], 10_000, 1_000, 30_000),
    maxRetries: asInteger(source[CONFIG_KEYS.maxRetries], 2, 0, 5),
    retryDelayMs: asInteger(source[CONFIG_KEYS.retryDelayMs], 800, 0, 10_000),
    debug: asBoolean(source[CONFIG_KEYS.debug], false),
  };
}
