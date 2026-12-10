/**
 * 产物冒烟测试：在模拟的 Komari 宿主里加载 dist/script.js。
 *
 * 验证三件事：
 * 1. IIFE 入口能作为普通脚本执行（不依赖 CommonJS wrapper）；
 * 2. load() 会调用 server.registerNotificationChannel，且配置 schema 结构合法；
 * 3. handler 真正发出一次符合 Server酱 MAX 规范的请求（Bearer 鉴权、字段齐全）。
 */
import path from "node:path";
import vm from "node:vm";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const root = path.resolve(import.meta.dirname, "..");
const code = await readFile(path.join(root, "dist", "script.js"), "utf8");

const registrations = [];
const requests = [];

const fakeServer = {
  registerNotificationChannel(id, configuration, handler) {
    registrations.push({ id, configuration, handler });
  },
};

const fakeFetch = async (input, init = {}) => {
  requests.push({ url: input, init });
  return {
    status: 200,
    headers: { get: (name) => (name.toLowerCase() === "x-request-id" ? "req-smoke-1" : null) },
    text: async () => JSON.stringify({ pushid: "401", message_id: "401" }),
  };
};

const context = vm.createContext({
  console,
  setTimeout,
  clearTimeout,
  AbortController,
  URL,
  fetch: fakeFetch,
  require: (name) => {
    if (name === "server") return fakeServer;
    throw new Error(`产物尝试加载未声明的模块：${name}`);
  },
});
context.globalThis = context;

vm.runInContext(code, context, { filename: "script.js" });

assert.equal(typeof context.load, "function", "入口未注册全局 load()");
assert.equal(typeof context.unload, "function", "入口未注册全局 unload()");

await context.load();

assert.equal(registrations.length, 1, "应注册且只注册一个通知渠道");
const [registration] = registrations;
assert.equal(registration.id, "serverchan-max");
assert.ok(Array.isArray(registration.configuration.data), "托管配置 data 必须是数组");
assert.ok(
  registration.configuration.data.some((item) => item.key === "sendkey" && item.required === true),
  "托管配置必须声明必填的 sendkey",
);

await registration.handler(
  {
    title: "节点离线",
    message: "HongKong-01 已离线\n请及时检查网络",
    event: {
      event: "node_offline",
      time: "2026-12-10 23:00:00",
      clients: [{ name: "HongKong-01" }],
    },
  },
  {
    sendkey: "scx-12-abcdefghijklmnopqrstuvwx",
    include_event_info: true,
    hard_break: true,
    tags: "Komari|离线",
  },
);

assert.equal(requests.length, 1, "应发出且只发出一次请求");
const [request] = requests;

assert.equal(request.url, "https://12.max.ft07.com/v1/send", "推送地址应由 SendKey 的 UID 推导");
assert.equal(request.init.method, "POST");
assert.equal(request.init.headers.Authorization, "Bearer scx-12-abcdefghijklmnopqrstuvwx");

const body = JSON.parse(request.init.body);
assert.equal(body.title, "节点离线");
assert.ok(body.desp.includes("已离线"), "正文应包含通知内容");
assert.ok(body.desp.includes("**节点**：HongKong-01"), "开启附加详情后应包含节点信息");
assert.deepEqual(body.tags, ["Komari", "离线"]);
assert.ok(body.short.length > 0, "应生成通知栏摘要");

await context.unload();

console.log("产物冒烟测试通过：注册、鉴权、地址推导、内容组装均符合预期");
