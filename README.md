# Komari 插件：Server酱 MAX 通知

[![CI](https://github.com/hn1318/komari-plugin-ServerMax/actions/workflows/ci.yml/badge.svg)](https://github.com/hn1318/komari-plugin-ServerMax/actions/workflows/ci.yml)
[![Release](https://github.com/hn1318/komari-plugin-ServerMax/actions/workflows/release.yml/badge.svg)](https://github.com/hn1318/komari-plugin-ServerMax/actions/workflows/release.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)

把 [Server酱 MAX](https://doc.max.ft07.com/) 接入 [Komari](https://komari-document.pages.dev/) 作为通知渠道，走官方**新版推送接口** `POST /v1/send`。节点离线、负载超限、流量报告等告警会直接推送到手机。

## 特性

- **只用官方新接口**：`POST https://<uid>.max.ft07.com/v1/send`，`Authorization: Bearer <SendKey>`，SendKey 不出现在 URL / 查询串里，不会被反代访问日志记录。
- **零额外权限**：只调用宿主提供的 `server.registerNotificationChannel`，不申请文件系统、子进程、HTTP 路由等任何审批型权限。
- **失败可诊断**：把 `invalid_key`、`host_mismatch`、`rate_limited` 等错误码翻译成中文，连同 `X-Request-ID` 一起写入 Komari 通知审计日志。
- **克制的重试**：仅对网络错误 / 超时 / 408 / 429 / 5xx 做指数退避重试，尊重 `Retry-After`，鉴权类 4xx 立即失败，不浪费发送额度。
- **Markdown 排版**：多行正文自动转 Markdown 硬换行，避免被 CommonMark 合并成一段；超 32 KB 自动截断并提示。
- **可测试**：核心逻辑（解析、格式化、HTTP 交互）全部是纯函数或可注入依赖，单元测试不碰真实网络。

## 安装

1. 到 [Releases](https://github.com/hn1318/komari-plugin-ServerMax/releases) 下载最新的 `serverchan-max-<version>.zip`。
2. Komari 后台 →「插件」→ 上传该 ZIP 并启用。清单仅声明 `permissions.timeout = 60`，该字段不需要审批，不会弹权限确认。
3. 打开「通知设置」，新增渠道并选择 **Server酱 MAX**，填入 SendKey 保存。
4. 用页面上的测试推送验证一次。

SendKey 在 [max.ft07.com/keys](https://max.ft07.com/keys) 创建，形如 `scx-<账号ID>-<24位字母数字>`，**区分大小写**。建议单独创建一把只用于监控告警的 Key，便于随时吊销。

## 配置项

| 键                   | 类型         | 默认值   | 说明                                                    |
| -------------------- | ------------ | -------- | ------------------------------------------------------- |
| `sendkey`            | 文本（必填） | —        | Server酱 MAX 的 SendKey                                 |
| `endpoint`           | 文本         | 空       | 自定义推送地址；留空时按 SendKey 的账号 ID 推导专属域名 |
| `title_prefix`       | 文本         | 空       | 拼在事件名前的标题前缀，如 `[生产] `                    |
| `tags`               | 文本         | `Komari` | 标签，用竖线或逗号分隔，最多 10 个，单个 ≤ 32 字        |
| `short_first_line`   | 开关         | 开       | 用正文首行生成通知栏摘要（≤ 200 字）                    |
| `hard_break`         | 开关         | 开       | 单换行 → Markdown 硬换行，保留正文分段                  |
| `include_event_info` | 开关         | 关       | 在正文末尾追加事件名 / 时间 / 节点列表                  |
| `timeout_ms`         | 数字         | 10000    | 单次请求超时，1000–30000                                |
| `max_retries`        | 数字         | 2        | 失败重试次数，0–5                                       |
| `retry_delay_ms`     | 数字         | 800      | 退避基数，按 2 的幂递增并叠加抖动                       |
| `debug`              | 开关         | 关       | 输出目标地址与**脱敏后**的 SendKey                      |

## 行为细节

**消息映射**：`title` ← 事件名（加前缀、压成单行、≤ 100 字）；`desp` ← 通知模板渲染后的正文（Markdown）；`short` ← 正文首行；`tags` ← 标签数组。

**重试策略**：最多 `1 + max_retries` 次尝试，单次等待不超过 10 秒；若下一次重试会突破 45 秒总预算（小于插件 60 秒执行上限）则直接放弃并记录原因。

**并发**：handler 无共享状态，多个节点同时告警互不影响。

## 排障

| 现象                                 | 原因与处理                                                                                             |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| `HTTP 401 · invalid_key`             | SendKey 错误、被删除或大小写被改动                                                                     |
| `HTTP 403 · host_mismatch`           | `endpoint` 与 Key 的账号 ID 不匹配；清空 `endpoint` 让其自动推导                                       |
| `HTTP 403 · key_disabled` / `banned` | Key 已停用 / 账号被封禁，去控制台处理                                                                  |
| `HTTP 429 · rate_limited`            | 触发分钟额度或防火墙 24 小时上限，按 `Retry-After` 等待                                                |
| `HTTP 404`                           | `endpoint` 写错，或反向代理没有转发 `/v1/send`                                                         |
| `Server酱 MAX 推送超时`              | 网络不通或被墙；检查 Komari 宿主机的出网能力                                                           |
| 收不到推送但日志显示成功             | 手机端 App 未登录 / 被系统省电策略拦截，按 [官方排障](https://doc.max.ft07.com/faq/delivery/) 逐项检查 |

## 开发

需要 Node.js ≥ 20。

```bash
npm install
npm run check   # typecheck + lint + format:check + 单元测试 + 构建 + 产物冒烟测试
npm run verify  # 单独重跑 dist/script.js 的宿主模拟冒烟测试
npm run pack    # 生成 release/serverchan-max-<version>.zip
```

目录结构：

```
src/
├── plugin.ts          # 入口：注册通知渠道（definePlugin）
├── notifier.ts        # handler：配置解析 → 内容组装 → 发送
├── configuration.ts   # 托管配置声明（后台表单）
├── settings.ts        # 防御式配置解析 + 键名常量
├── format.ts          # 通知内容 → Server酱 payload
├── serverchan.ts      # /v1/send 客户端：超时、重试、错误映射
├── endpoint.ts        # SendKey 解析、推送地址推导、日志脱敏
├── errors.ts          # 错误类型与中文提示
├── text.ts            # 通用工具（UTF-8 截断等）
├── constants.ts       # 边界常量与版本号
└── komari-plugin-sdk.d.ts  # 补 SDK 缺失的 registerNotificationChannel 声明
```

构建用 esbuild 输出单文件 IIFE（`dist/script.js`），`server` 模块保持 external 由宿主注入；版本号在 `package.json`、`komari-plugin.json`、`src/constants.ts` 三处必须一致，构建脚本会校验。

## 发布

版本发布全自动，推标签即发布：

```bash
npm run bump patch          # 同步三处版本号（也可 minor / major / 1.2.3）
# 手动更新 CHANGELOG.md 的对应段落
git commit -am "chore: release v1.0.1"
git tag -a v1.0.1 -m "v1.0.1"
git push origin main --follow-tags
```

`.github/workflows/release.yml` 会依次执行 `npm ci` → `npm run check`（类型检查、ESLint、Prettier、单元测试、构建、产物冒烟测试）→ 校验「标签与插件版本一致」→ `npm run pack` → 创建 GitHub Release 并附上 ZIP。标签与版本号不一致时流水线直接失败，避免发出版本号错乱的包。

`ci.yml` 在 PR 与 main 分支上以 Node 20 / 22 双版本跑同样的门禁，并保留 ZIP 作为 artifact。

## 安全说明

- Komari 的托管配置没有 secret 类型，SendKey 以明文保存在配置中并回显在表单里。请确保面板仅管理员可访问，并使用可随时吊销的独立 Key。
- 插件日志只输出脱敏后的 Key（`scx-<uid>-abcd****`），不打印明文、不打印请求头。
- 插件不申请任何审批型权限，也不读写插件目录以外的文件。

## 许可

MIT
