import type { I18nText, JsonValue } from "@komari-monitor/plugin-sdk";

export type { I18nText, JsonValue };

/**
 * 通知事件载荷。Komari 传给渠道 handler 的 `notification.event` 结构，
 * 这里保持宽松类型：字段可能缺失，`clients` 的条目形态由服务端决定。
 */
export interface NotificationEventMessage {
  event?: unknown;
  clients?: unknown;
  time?: string;
  message?: unknown;
  emoji?: unknown;
}

/** 渠道 handler 收到的通知对象。 */
export interface NotificationPayload {
  /** 事件原始信息。 */
  event?: NotificationEventMessage;
  /** 事件名称（已按当前语言本地化）。 */
  title?: string;
  /** 经系统通知模板渲染后的正文文本。 */
  message?: string;
}

/** 渠道 handler 收到的已保存配置（缺失字段由 Komari 按默认值补齐）。 */
export type NotificationConfig = Record<string, unknown>;

/** 发送通知时由 Komari 调用的回调。 */
export type NotificationChannelHandler = (
  notification: NotificationPayload,
  config: NotificationConfig,
) => void | Promise<void>;

/** 托管配置支持的控件类型。 */
export type ManagedConfigItemType =
  | "string"
  | "number"
  | "select"
  | "switch"
  | "title"
  | "textbox"
  | "richtext"
  | "nodes"
  | "pingtasks";

/** 单个托管配置项。 */
export interface ManagedConfigItem {
  /** 唯一配置键；`title`/`textbox` 不需要。 */
  key?: string;
  /** 表单标签，支持多语言对象。 */
  name: I18nText;
  type: ManagedConfigItemType;
  /** `select` 的选项，逗号分隔。 */
  options?: string;
  default?: JsonValue;
  required?: boolean;
  help?: I18nText;
}

/** 托管配置定义，用于 `server.registerNotificationChannel` 的第二个参数。 */
export interface ManagedConfiguration {
  type: "managed";
  name?: I18nText;
  icon?: string;
  data: ManagedConfigItem[];
}
