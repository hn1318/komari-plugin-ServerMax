import { ConfigurationError } from "./errors";

/**
 * Server酱 MAX 的 SendKey 形状：`scx-<uid>-<24位 base62>`。
 *
 * 校验强度刻意与官方 SDK(serverchan-sdk) 对齐：
 * - UID 必须是正整数且无前导 0（服务端会拿它校验 Host）；
 * - Key 主体只校验字符集与长度区间，不写死 24 位，避免官方调整长度后插件失效。
 * - Key 区分大小写，全程不做大小写归一化。
 */
const SEND_KEY_PATTERN = /^scx-([1-9][0-9]{0,19})-([0-9A-Za-z]{16,64})$/;

export interface SendKeyInfo {
  /** Server酱 账号 ID，同时是专属推送域名的子域名。 */
  uid: string;
  /** Key 主体部分。 */
  token: string;
}

/** 解析 SendKey；格式不符返回 null（不抛错，便于调用方决定降级策略）。 */
export function parseSendKey(raw: string): SendKeyInfo | null {
  const match = SEND_KEY_PATTERN.exec(raw.trim());
  if (!match) return null;
  return { uid: match[1] as string, token: match[2] as string };
}

/** 官方新版推送接口地址：`https://<uid>.max.ft07.com/v1/send`。 */
export function buildDefaultEndpoint(uid: string): string {
  return `https://${uid}.max.ft07.com/v1/send`;
}

/** 校验自定义 endpoint，只允许 http(s) 且必须是合法 URL。 */
export function assertHttpUrl(raw: string): string {
  const trimmed = raw.trim();
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    throw new ConfigurationError(`自定义推送地址不是合法 URL：${trimmed}`);
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new ConfigurationError(`自定义推送地址必须使用 http/https 协议：${trimmed}`);
  }
  return url.toString();
}

/**
 * 计算最终请求地址：
 * 1. 管理员填写了 endpoint → 直接使用（兼容自建反代或未来接口变更）；
 * 2. 否则由 SendKey 中的 UID 推导专属域名。
 */
export function resolveEndpoint(sendkey: string, override: string): string {
  const trimmedOverride = override.trim();
  if (trimmedOverride) return assertHttpUrl(trimmedOverride);

  const info = parseSendKey(sendkey);
  if (!info) {
    throw new ConfigurationError(
      "SendKey 格式不正确：Server酱 MAX 的 SendKey 形如 scx-<账号ID>-<24位字母数字>，请确认已完整复制（Key 区分大小写）。",
    );
  }
  return buildDefaultEndpoint(info.uid);
}

/** 日志中脱敏展示 SendKey，保留 UID 与 4 位主体前缀便于核对。 */
export function maskSendKey(sendkey: string): string {
  const key = sendkey.trim();
  const info = parseSendKey(key);
  if (info) return `scx-${info.uid}-${info.token.slice(0, 4)}****`;
  if (key.length <= 4) return "****";
  return `${key.slice(0, 4)}****`;
}
