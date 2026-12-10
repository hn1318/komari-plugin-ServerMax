import { definePlugin, server } from "@komari-monitor/plugin-sdk";
import { CHANNEL_ID, PLUGIN_VERSION } from "./constants";
import { channelConfiguration } from "./configuration";
import { sendNotification } from "./notifier";

const LOG_PREFIX = `[${CHANNEL_ID}]`;

/**
 * 插件入口。
 *
 * 注册发生在 load()：容器在重新加载或停用插件时会自动注销已注册的通知渠道，
 * 因此 unload() 只需留一条日志，不需要手工反注册。
 */
definePlugin({
  load() {
    server.registerNotificationChannel(CHANNEL_ID, channelConfiguration, sendNotification);
    console.info(`${LOG_PREFIX} 通知渠道已注册 v${PLUGIN_VERSION}`);
  },
  unload() {
    console.info(`${LOG_PREFIX} 通知渠道已注销`);
  },
});
