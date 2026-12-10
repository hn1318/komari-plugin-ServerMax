/** 与具体业务无关的通用取值/文本工具。全部为纯函数，便于单测。 */

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** 把任意值安全转成字符串；对象/数组等返回 fallback，避免出现 "[object Object]"。 */
export function asString(value: unknown, fallback = ""): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value === "boolean") return String(value);
  return fallback;
}

/**
 * 宽松布尔解析：后台表单理论上会回传 boolean，但配置可能来自手写 JSON 或旧版本，
 * 因此同时接受 "true"/"1"/"on" 等常见写法。
 */
export function asBoolean(value: unknown, fallback: boolean): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (["true", "1", "yes", "on", "y"].includes(normalized)) return true;
    if (["false", "0", "no", "off", "n", ""].includes(normalized)) return false;
  }
  return fallback;
}

/** 宽松整数解析并夹取到 [min, max]。 */
export function asInteger(value: unknown, fallback: number, min: number, max: number): number {
  const parsed = typeof value === "number" ? value : Number.parseFloat(asString(value));
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, Math.round(parsed)));
}

/** 合并所有空白为单个空格，用于标题这类不允许换行的字段。 */
export function toSingleLine(input: string): string {
  return input.replace(/\s+/g, " ").trim();
}

/** 按「字符」而不是 UTF-16 码元截断，避免切碎 emoji / 生僻字。 */
export function truncateChars(input: string, max: number): string {
  if (max <= 0) return "";
  const chars = Array.from(input);
  if (chars.length <= max) return input;
  return chars.slice(0, max).join("");
}

/** 计算 UTF-8 字节长度（不依赖 TextEncoder，运行时兼容性更稳）。 */
export function utf8Length(input: string): number {
  let bytes = 0;
  for (const char of input) {
    const code = char.codePointAt(0) ?? 0;
    if (code <= 0x7f) bytes += 1;
    else if (code <= 0x7ff) bytes += 2;
    else if (code <= 0xffff) bytes += 3;
    else bytes += 4;
  }
  return bytes;
}

/** 按 UTF-8 字节数截断，并在末尾追加提示（提示本身也计入预算）。 */
export function truncateUtf8(input: string, maxBytes: number, suffix = "…"): string {
  if (maxBytes <= 0) return "";
  if (utf8Length(input) <= maxBytes) return input;

  const suffixBytes = utf8Length(suffix);
  const budget = Math.max(0, maxBytes - suffixBytes);
  let used = 0;
  const kept: string[] = [];

  for (const char of input) {
    const size = utf8Length(char);
    if (used + size > budget) break;
    kept.push(char);
    used += size;
  }

  return kept.join("") + suffix;
}
