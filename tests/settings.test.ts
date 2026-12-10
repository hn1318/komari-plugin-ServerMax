import assert from "node:assert/strict";
import test from "node:test";
import { maskSendKey, parseSendKey, resolveEndpoint } from "../src/endpoint";
import { ConfigurationError } from "../src/errors";
import { parseSettings, parseTags } from "../src/settings";

const VALID_KEY = "scx-12345-abcdefghijklmnopqrstuvwx";

test("parseTags：支持 | 与逗号分隔，去空去重并保留顺序", () => {
  assert.deepEqual(parseTags("Komari| 离线 ,,备份|离线"), ["Komari", "离线", "备份"]);
  assert.deepEqual(parseTags(""), []);
  assert.deepEqual(parseTags("   "), []);
});

test("parseTags：最多 10 个，单个标签截断到 32 字", () => {
  const many = Array.from({ length: 15 }, (_, index) => `tag${index}`).join("|");
  assert.equal(parseTags(many).length, 10);

  const long = parseTags("超".repeat(50));
  assert.equal(Array.from(long[0] ?? "").length, 32);
});

test("parseSendKey：只接受 scx-<正整数 uid>-<base62>，且区分大小写", () => {
  assert.deepEqual(parseSendKey(VALID_KEY), {
    uid: "12345",
    token: "abcdefghijklmnopqrstuvwx",
  });
  assert.equal(parseSendKey("SCX-12345-abcdefghijklmnopqrstuvwx"), null, "大写前缀不合法");
  assert.equal(parseSendKey("sctp12345tabc"), null, "SC3 的 Key 不属于本插件范围");
  assert.equal(parseSendKey("scx-012345-abcdefghijklmnopqrstuvwx"), null, "uid 不能有前导 0");
  assert.equal(parseSendKey("scx-12345-short"), null, "Key 主体过短");
  assert.equal(parseSendKey(`  ${VALID_KEY}  `)?.uid, "12345", "应容忍首尾空白");
});

test("resolveEndpoint：由 UID 推导专属域名", () => {
  assert.equal(resolveEndpoint(VALID_KEY, ""), "https://12345.max.ft07.com/v1/send");
});

test("resolveEndpoint：自定义地址优先生效，非法地址报错", () => {
  assert.equal(
    resolveEndpoint(VALID_KEY, "https://proxy.example.com/v1/send"),
    "https://proxy.example.com/v1/send",
  );
  assert.throws(() => resolveEndpoint(VALID_KEY, "ftp://proxy.example.com"), ConfigurationError);
  assert.throws(() => resolveEndpoint(VALID_KEY, "not-a-url"), ConfigurationError);
});

test("resolveEndpoint：Key 非法且无自定义地址时给出可读错误", () => {
  assert.throws(
    () => resolveEndpoint("sctp123tbad", ""),
    (error: unknown) =>
      error instanceof ConfigurationError && /SendKey 格式不正确/.test(error.message),
  );
});

test("maskSendKey：保留 UID 与 4 位前缀，其余打码", () => {
  assert.equal(maskSendKey(VALID_KEY), "scx-12345-abcd****");
  assert.equal(maskSendKey("unknown-key-value"), "unkn****");
  assert.equal(maskSendKey(""), "****");
});

test("parseSettings：缺失 SendKey 时抛出面向管理员的错误", () => {
  assert.throws(() => parseSettings({}), ConfigurationError);
  assert.throws(() => parseSettings({ sendkey: "   " }), ConfigurationError);
  assert.throws(() => parseSettings(undefined), ConfigurationError);
});

test("parseSettings：补齐默认值", () => {
  const settings = parseSettings({ sendkey: VALID_KEY });

  assert.equal(settings.endpoint, "https://12345.max.ft07.com/v1/send");
  assert.equal(settings.titlePrefix, "");
  assert.deepEqual(settings.tags, []);
  assert.equal(settings.includeEventInfo, false);
  assert.equal(settings.hardBreak, true);
  assert.equal(settings.shortFirstLine, true);
  assert.equal(settings.timeoutMs, 10_000);
  assert.equal(settings.maxRetries, 2);
  assert.equal(settings.retryDelayMs, 800);
  assert.equal(settings.debug, false);
});

test("parseSettings：防御性解析字符串形式的开关与数字", () => {
  const settings = parseSettings({
    sendkey: VALID_KEY,
    hard_break: "false",
    short_first_line: "0",
    include_event_info: "true",
    debug: "on",
    timeout_ms: "5000",
    max_retries: "1",
    retry_delay_ms: "1200",
    tags: "Komari|离线",
  });

  assert.equal(settings.hardBreak, false);
  assert.equal(settings.shortFirstLine, false);
  assert.equal(settings.includeEventInfo, true);
  assert.equal(settings.debug, true);
  assert.equal(settings.timeoutMs, 5000);
  assert.equal(settings.maxRetries, 1);
  assert.equal(settings.retryDelayMs, 1200);
  assert.deepEqual(settings.tags, ["Komari", "离线"]);
});

test("parseSettings：数值越界与非法值被夹取到安全区间", () => {
  const tooLarge = parseSettings({ sendkey: VALID_KEY, timeout_ms: 999_999, max_retries: 99 });
  assert.equal(tooLarge.timeoutMs, 30_000);
  assert.equal(tooLarge.maxRetries, 5);

  const tooSmall = parseSettings({ sendkey: VALID_KEY, timeout_ms: 1, max_retries: -3 });
  assert.equal(tooSmall.timeoutMs, 1_000);
  assert.equal(tooSmall.maxRetries, 0);

  const garbage = parseSettings({ sendkey: VALID_KEY, timeout_ms: "abc" });
  assert.equal(garbage.timeoutMs, 10_000, "非法数字回落到默认值");
});
