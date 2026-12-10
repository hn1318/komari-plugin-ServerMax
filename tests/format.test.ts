import assert from "node:assert/strict";
import test from "node:test";
import { MAX_DESP_BYTES, MAX_TITLE_LENGTH } from "../src/constants";
import {
  applyHardBreaks,
  buildPayload,
  composeTitle,
  firstLineSummary,
  formatEventInfo,
} from "../src/format";
import type { Settings } from "../src/settings";
import { utf8Length } from "../src/text";

function makeSettings(overrides: Partial<Settings> = {}): Settings {
  return {
    sendkey: "scx-1-abcdefghijklmnopqrstuvwx",
    endpoint: "https://1.max.ft07.com/v1/send",
    titlePrefix: "",
    tags: [],
    includeEventInfo: false,
    hardBreak: true,
    shortFirstLine: true,
    timeoutMs: 10_000,
    maxRetries: 2,
    retryDelayMs: 800,
    debug: false,
    ...overrides,
  };
}

test("composeTitle：拼接前缀、压成单行并限制长度", () => {
  assert.equal(composeTitle("节点离线", "[生产] "), "[生产] 节点离线");
  assert.equal(composeTitle("节点\n离线", ""), "节点 离线");
  assert.equal(composeTitle("", ""), "Komari 通知", "空标题有兜底文案");

  const long = composeTitle("标".repeat(200), "");
  assert.equal(Array.from(long).length, MAX_TITLE_LENGTH);
});

test("firstLineSummary：跳过空行、剥离 Markdown 标记、压成单行", () => {
  assert.equal(firstLineSummary("\n\n## 节点离线\n后续行"), "节点离线");
  assert.equal(firstLineSummary("- **CPU** 超过阈值"), "CPU 超过阈值");
  assert.equal(firstLineSummary(""), "");
});

test("applyHardBreaks：单换行补两个空格，空行与表格行不处理", () => {
  assert.equal(applyHardBreaks("第一行\n第二行"), "第一行  \n第二行");
  assert.equal(applyHardBreaks("第一行\n\n第二行"), "第一行\n\n第二行", "段落间空行保持原样");
  assert.equal(applyHardBreaks("| a | b |\n| - | - |"), "| a | b |\n| - | - |", "表格行不追加空格");
});

test("applyHardBreaks：代码块内部不做改动", () => {
  const input = ["```bash", "echo a", "echo b", "```", "结尾"].join("\n");
  const output = applyHardBreaks(input);
  assert.ok(output.includes("echo a\necho b"), "代码块内不追加硬换行");
  assert.ok(output.startsWith("```bash\necho a"), "围栏本身也不改动");
});

test("formatEventInfo：无有效字段时返回空串", () => {
  assert.equal(formatEventInfo(undefined), "");
  assert.equal(formatEventInfo({}), "");
});

test("formatEventInfo：合并事件名、时间与节点名，去重且限量", () => {
  const block = formatEventInfo({
    event: "node_offline",
    time: "2026-12-10 23:00:00",
    clients: [{ name: "HK-1" }, { uuid: "uuid-2" }, "HK-1", "JP-2"],
  });

  assert.ok(block.includes("- **事件**：node_offline"));
  assert.ok(block.includes("- **时间**：2026-12-10 23:00:00"));
  assert.ok(block.includes("- **节点**：HK-1、uuid-2、JP-2"), "同名节点去重");
  assert.ok(block.startsWith("\n\n---\n\n"), "以分隔线与正文分开");
});

test("buildPayload：默认不追加事件详情，摘要取正文首行", () => {
  const payload = buildPayload(
    { title: "节点离线", message: "HK-1 已离线\n请检查网络", event: { event: "node_offline" } },
    makeSettings({ tags: ["Komari"] }),
  );

  assert.equal(payload.title, "节点离线");
  assert.equal(payload.desp, "HK-1 已离线  \n请检查网络");
  assert.equal(payload.short, "HK-1 已离线");
  assert.deepEqual(payload.tags, ["Komari"]);
});

test("buildPayload：开启后追加事件详情，关闭硬换行时保留原始换行", () => {
  const payload = buildPayload(
    {
      title: "节点离线",
      message: "HK-1 已离线",
      event: { event: "node_offline", clients: [{ name: "HK-1" }] },
    },
    makeSettings({ includeEventInfo: true, hardBreak: false }),
  );

  assert.ok(payload.desp.startsWith("HK-1 已离线\n\n---"));
  assert.ok(payload.desp.includes("- **节点**：HK-1"));
});

test("buildPayload：空正文不产生空的 desp 与 short", () => {
  const payload = buildPayload({ title: "", message: "   " }, makeSettings());
  assert.equal(payload.desp, "");
  assert.equal(payload.short, "");
  assert.equal(payload.title, "Komari 通知");
});

test("buildPayload：超长正文按 UTF-8 字节截断并追加提示", () => {
  const payload = buildPayload({ title: "长文本", message: "告警".repeat(20_000) }, makeSettings());

  assert.ok(utf8Length(payload.desp) <= MAX_DESP_BYTES, "截断后不得超过 30 KB");
  assert.ok(payload.desp.endsWith("（内容过长已截断）"));
});
