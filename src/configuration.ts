import { CONFIG_KEYS } from "./settings";
import type { ManagedConfiguration } from "./types";

/**
 * 通知渠道的托管配置声明。
 *
 * Komari 会据此在「通知设置」里自动渲染表单、补齐默认值，并把结果作为
 * `handler` 的第二个参数传入。字段顺序即表单展示顺序。
 */
export const channelConfiguration: ManagedConfiguration = {
  type: "managed",
  name: {
    "zh-CN": "Server酱 MAX",
    en: "ServerChan MAX",
  },
  data: [
    {
      type: "title",
      name: { "zh-CN": "连接设置", en: "Connection" },
    },
    {
      key: CONFIG_KEYS.sendkey,
      name: { "zh-CN": "SendKey", en: "SendKey" },
      type: "string",
      required: true,
      default: "",
      help: {
        "zh-CN":
          "在 https://max.ft07.com/keys 创建，形如 scx-<账号ID>-<24位字母数字>，区分大小写。该值会以明文保存在 Komari 配置中，建议单独创建一把只用于监控告警的 Key。",
        en: "Create one at https://max.ft07.com/keys. Format: scx-<uid>-<token>, case sensitive. Stored as plain text in Komari config.",
      },
    },
    {
      key: CONFIG_KEYS.endpoint,
      name: { "zh-CN": "自定义推送地址（可选）", en: "Custom endpoint (optional)" },
      type: "string",
      default: "",
      help: {
        "zh-CN":
          "留空则自动使用 https://<账号ID>.max.ft07.com/v1/send。仅在自建反向代理或接口迁移时填写。",
        en: "Leave empty to use https://<uid>.max.ft07.com/v1/send automatically.",
      },
    },
    {
      type: "title",
      name: { "zh-CN": "消息内容", en: "Message" },
    },
    {
      key: CONFIG_KEYS.titlePrefix,
      name: { "zh-CN": "标题前缀", en: "Title prefix" },
      type: "string",
      default: "",
      help: {
        "zh-CN": "拼在事件名前面的前缀，例如「[生产] 」，便于多实例区分。",
        en: 'Prepended to the event title, e.g. "[prod] ".',
      },
    },
    {
      key: CONFIG_KEYS.tags,
      name: { "zh-CN": "标签", en: "Tags" },
      type: "string",
      default: "Komari",
      help: {
        "zh-CN": "用于在 App 中分类筛选，多个标签用 | 或逗号分隔，最多 10 个。",
        en: "Separate multiple tags with | or comma, up to 10.",
      },
    },
    {
      key: CONFIG_KEYS.shortFirstLine,
      name: { "zh-CN": "用正文首行作为通知栏摘要", en: "Use first line as notification summary" },
      type: "switch",
      default: true,
      help: {
        "zh-CN": "摘要显示在手机通知栏，最多 200 字。关闭后由服务端自动生成。",
        en: "Shown in the notification shade, up to 200 chars.",
      },
    },
    {
      key: CONFIG_KEYS.hardBreak,
      name: { "zh-CN": "保留正文换行", en: "Preserve line breaks" },
      type: "switch",
      default: true,
      help: {
        "zh-CN": "把单个换行转成 Markdown 硬换行，否则多行正文会被合并成一段。",
        en: "Convert single newlines to Markdown hard breaks.",
      },
    },
    {
      key: CONFIG_KEYS.includeEventInfo,
      name: { "zh-CN": "附加事件详情", en: "Append event details" },
      type: "switch",
      default: false,
      help: {
        "zh-CN": "在正文末尾追加事件名、时间与节点列表。通知模板已包含这些信息时无需开启。",
        en: "Append event name, time and node list. Usually unnecessary.",
      },
    },
    {
      type: "title",
      name: { "zh-CN": "可靠性", en: "Reliability" },
    },
    {
      key: CONFIG_KEYS.timeoutMs,
      name: { "zh-CN": "单次请求超时（毫秒）", en: "Request timeout (ms)" },
      type: "number",
      default: 10000,
      help: { "zh-CN": "范围 1000–30000。", en: "Range 1000-30000." },
    },
    {
      key: CONFIG_KEYS.maxRetries,
      name: { "zh-CN": "失败重试次数", en: "Retries" },
      type: "number",
      default: 2,
      help: {
        "zh-CN": "范围 0–5。仅对网络错误、超时、429 与 5xx 重试，鉴权类错误不会重试。",
        en: "Range 0-5. Only network errors, timeouts, 429 and 5xx are retried.",
      },
    },
    {
      key: CONFIG_KEYS.retryDelayMs,
      name: { "zh-CN": "重试退避基数（毫秒）", en: "Retry backoff base (ms)" },
      type: "number",
      default: 800,
      help: {
        "zh-CN": "按 2 的幂次递增并叠加抖动；服务端返回 Retry-After 时以其为准（上限 10 秒）。",
        en: "Exponential backoff with jitter. Retry-After wins when present (capped at 10s).",
      },
    },
    {
      key: CONFIG_KEYS.debug,
      name: { "zh-CN": "调试日志", en: "Debug logs" },
      type: "switch",
      default: false,
      help: {
        "zh-CN": "输出目标地址与脱敏后的 SendKey，便于排查。不会打印 Key 明文。",
        en: "Log endpoint and masked SendKey for troubleshooting.",
      },
    },
  ],
};
