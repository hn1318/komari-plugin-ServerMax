# Changelog

本项目的所有重要变更都记录在此，格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循 [SemVer](https://semver.org/lang/zh-CN/)。

## [1.0.1] - 2026-12-11

### 变更

- 发布资产改用与版本号无关的稳定文件名 `serverchan-max.zip`。插件市场的自动更新按「仓库地址 + 最新标签 + 资产名」重新拼下载地址，带版本号的文件名会让它走兜底分支；改成固定名后每次发布都能直接命中。

## [1.0.0] - 2026-12-10

首个版本。

### 新增

- 注册 Komari 通知渠道 `serverchan-max`，管理员可在「通知设置」中直接选择并配置。
- 对接 Server酱 MAX 新版推送接口 `POST https://<uid>.max.ft07.com/v1/send`，使用 `Authorization: Bearer <SendKey>` 鉴权，SendKey 不进入 URL。
- 由 SendKey 自动推导账号专属推送域名，同时支持自定义 `endpoint`（自建反代 / 接口迁移）。
- 托管配置：SendKey、自定义地址、标题前缀、标签、通知栏摘要、硬换行、附加事件详情、超时、重试次数、退避基数、调试日志。
- 消息格式化：标题压行并限制 100 字，正文按 UTF-8 字节截断至 30 KB 以内，单换行转 Markdown 硬换行且跳过代码块与表格行。
- 可靠性：指数退避 + 抖动重试，尊重 `Retry-After`（上限 10 秒），超出 45 秒总预算时主动放弃。
- 错误处理：把 `invalid_key`、`host_mismatch`、`key_disabled`、`banned`、`rate_limited` 等错误码翻译成中文提示，并保留 `X-Request-ID` 便于反馈。
- 日志中 SendKey 全程脱敏（`scx-<uid>-abcd****`）。
- 工程化：TypeScript strict、ESLint + Prettier、30 个单元测试、产物冒烟测试、构建期版本号与清单一致性校验、GitHub Actions CI。
