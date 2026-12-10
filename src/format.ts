import { MAX_DESP_BYTES, MAX_SHORT_LENGTH, MAX_TITLE_LENGTH, TRUNCATED_SUFFIX } from "./constants";
import type { Settings } from "./settings";
import { asString, isRecord, toSingleLine, truncateChars, truncateUtf8 } from "./text";
import type { NotificationEventMessage, NotificationPayload } from "./types";

/** 最终提交给 Server酱 MAX 的内容。 */
export interface RenderedNotification {
  title: string;
  desp: string;
  short: string;
  tags: string[];
}

/** 组装标题：前缀 + 事件名，压成单行并限制长度。 */
export function composeTitle(rawTitle: unknown, prefix: string): string {
  const base = toSingleLine(asString(rawTitle)) || "Komari 通知";
  const title = toSingleLine(`${prefix}${base}`);
  return truncateChars(title, MAX_TITLE_LENGTH);
}

/**
 * 把正文中的软换行转成 Markdown 硬换行（行尾两个空格）。
 *
 * Komari 的通知模板输出的是纯文本多行内容，直接当 Markdown 发送会因
 * CommonMark 的软换行规则被合并成一段，导致排版全乱。这里做最小干预：
 * 已空行（段落边界）、表格行、代码块内部、已有行尾空白的行都不处理。
 */
export function applyHardBreaks(input: string): string {
  const lines = input.split("\n");
  const output: string[] = [];
  let inFence = false;

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? "";

    if (/^\s*(```|~~~)/.test(line)) {
      inFence = !inFence;
      output.push(line);
      continue;
    }

    const next = lines[index + 1];
    const isParagraphEnd = next === undefined || next.trim() === "";
    const shouldSkip =
      inFence ||
      isParagraphEnd ||
      line.trim() === "" ||
      /\s$/.test(line) ||
      line.trimStart().startsWith("|");

    output.push(shouldSkip ? line : `${line}  `);
  }

  return output.join("\n");
}

/** 取正文首行做通知栏摘要，去掉 Markdown 标记并压成单行。 */
export function firstLineSummary(input: string): string {
  const firstLine =
    input
      .split("\n")
      .map((line) => line.trim())
      .find((line) => line.length > 0) ?? "";

  const stripped = firstLine
    .replace(/^[#>\-*+\s]+/, "")
    .replace(/[*_`~]/g, "")
    .trim();

  return truncateChars(toSingleLine(stripped), MAX_SHORT_LENGTH);
}

/** 从 `clients` 中提取可读节点名，兼容字符串数组与对象数组。 */
function extractClientNames(clients: unknown): string[] {
  if (!Array.isArray(clients)) return [];

  const names: string[] = [];
  const seen = new Set<string>();

  for (const client of clients) {
    const name =
      typeof client === "string"
        ? client
        : isRecord(client)
          ? asString(client.name) || asString(client.uuid)
          : "";

    const trimmed = name.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    names.push(trimmed);
    if (names.length >= 10) break;
  }

  return names;
}

/** 生成追加在正文后的事件详情块；无有效字段时返回空串。 */
export function formatEventInfo(event: NotificationEventMessage | undefined): string {
  if (!event) return "";

  const rows: string[] = [];
  const eventName = toSingleLine(asString(event.event));
  const clients = extractClientNames(event.clients);

  if (eventName) rows.push(`- **事件**：${eventName}`);
  if (event.time) rows.push(`- **时间**：${event.time}`);
  if (clients.length > 0) rows.push(`- **节点**：${clients.join("、")}`);

  if (rows.length === 0) return "";
  // 前面必须留空行：紧跟在正文后面的 `---` 会被 Markdown 当成 setext 标题下划线。
  return `\n\n---\n\n${rows.join("\n")}`;
}

/** 通知对象 → Server酱 MAX 请求内容。 */
export function buildPayload(
  notification: NotificationPayload,
  settings: Settings,
): RenderedNotification {
  const rawMessage = asString(notification.message).trim();

  let desp = rawMessage;
  if (desp && settings.hardBreak) desp = applyHardBreaks(desp);
  if (settings.includeEventInfo) desp += formatEventInfo(notification.event);
  desp = desp.trim();
  if (desp) desp = truncateUtf8(desp, MAX_DESP_BYTES, TRUNCATED_SUFFIX);

  return {
    title: composeTitle(notification.title, settings.titlePrefix),
    desp,
    short: settings.shortFirstLine ? firstLineSummary(rawMessage) : "",
    tags: settings.tags,
  };
}
