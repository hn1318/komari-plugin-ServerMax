/**
 * 全局常量。数值均取自 Server酱 MAX 官方文档的边界规则，
 * 客户端提前做一次收敛，避免把注定被服务端拒绝或截断的内容发出去。
 */

/** 通知渠道 ID，注册到 Komari 后管理员在「通知设置」中看到该标识。 */
export const CHANNEL_ID = "serverchan-max";

/** 展示给日志/审计用的渠道名称。 */
export const CHANNEL_NAME = "Server酱 MAX";

/** 插件版本，必须与 package.json / komari-plugin.json 保持一致（构建脚本会校验）。 */
export const PLUGIN_VERSION = "1.0.1";

/** Server酱 MAX 标题上限，超出部分服务端会静默截断。 */
export const MAX_TITLE_LENGTH = 100;

/** Server酱 MAX 通知栏摘要（short）上限。 */
export const MAX_SHORT_LENGTH = 200;

/** 标签数量上限。 */
export const MAX_TAG_COUNT = 10;

/** 单个标签长度上限。 */
export const MAX_TAG_LENGTH = 32;

/** 正文（desp）字节上限 32 KB，这里留出 2 KB 余量给截断提示与元信息。 */
export const MAX_DESP_BYTES = 30 * 1024;

/** 截断正文时追加的提示。 */
export const TRUNCATED_SUFFIX = "\n\n…（内容过长已截断）";

/** 单次插件回调内允许消耗的总推送预算，需小于 manifest 的 permissions.timeout。 */
export const SEND_BUDGET_MS = 45_000;

/** 重试时单次等待的上限，避免 Retry-After 把执行预算吃光。 */
export const MAX_RETRY_WAIT_MS = 10_000;
