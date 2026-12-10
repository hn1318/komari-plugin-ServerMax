/**
 * 补齐 SDK 尚未覆盖的宿主能力：`server.registerNotificationChannel`。
 *
 * 该 API 在 Komari 插件文档 5.9 中已稳定提供（默认授权、无需 manifest 声明），
 * 但 @komari-monitor/plugin-sdk 1.6.1 的 `PluginServer` 接口还没有对应声明。
 * 这里用模块增强补上，保证调用点有完整类型提示；SDK 后续补充同名声明时仍兼容。
 */
import type { ManagedConfiguration, NotificationChannelHandler } from "./types";

declare module "@komari-monitor/plugin-sdk" {
  interface PluginServer {
    /**
     * 注册一个由插件实现的通知渠道。
     * @param id 唯一渠道标识，不能与内置或其他插件渠道冲突。
     * @param configuration 托管配置定义。
     * @param handler 发送通知时触发的回调。
     */
    registerNotificationChannel(
      id: string,
      configuration: ManagedConfiguration,
      handler: NotificationChannelHandler,
    ): void;
  }
}
