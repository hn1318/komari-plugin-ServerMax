import { CHANNEL_ID, PLUGIN_VERSION, SEND_BUDGET_MS } from "./constants";
import { maskSendKey } from "./endpoint";
import { buildPayload } from "./format";
import { parseSettings } from "./settings";
import { sendServerChan } from "./serverchan";
import type { NotificationConfig, NotificationPayload } from "./types";

const LOG_PREFIX = `[${CHANNEL_ID}]`;
const USER_AGENT = `Komari-Plugin-${CHANNEL_ID}/${PLUGIN_VERSION}`;

/**
 * 通知渠道的实际发送逻辑，由 Komari 在需要推送时调用。
 *
 * 失败时直接抛错：Komari 会捕获并把 message 记入通知审计日志，
 * 因此这里抛出的文案要面向管理员、可直接阅读。
 */
export async function sendNotification(
  notification: NotificationPayload,
  config: NotificationConfig,
): Promise<void> {
  const settings = parseSettings(config);
  const payload = buildPayload(notification, settings);

  if (settings.debug) {
    console.info(
      `${LOG_PREFIX} 发送「${payload.title}」→ ${settings.endpoint}，key=${maskSendKey(settings.sendkey)}，正文 ${payload.desp.length} 字符`,
    );
  }

  const result = await sendServerChan(payload, {
    endpoint: settings.endpoint,
    sendkey: settings.sendkey,
    timeoutMs: settings.timeoutMs,
    maxRetries: settings.maxRetries,
    retryDelayMs: settings.retryDelayMs,
    userAgent: USER_AGENT,
    totalBudgetMs: SEND_BUDGET_MS,
    logger: (message) => console.warn(`${LOG_PREFIX} ${message}`),
  });

  console.info(
    `${LOG_PREFIX} 推送成功 pushid=${result.pushid || "未知"}（第 ${result.attempts} 次尝试）`,
  );
}
