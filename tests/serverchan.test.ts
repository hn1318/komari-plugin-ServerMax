import assert from "node:assert/strict";
import test from "node:test";
import { ServerChanError } from "../src/errors";
import { sendServerChan, type FetchLike, type SendOptions } from "../src/serverchan";

interface CapturedRequest {
  url: string;
  init: RequestInit | undefined;
}

function makeResponse(
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
): Response {
  const lookup = new Map(Object.entries(headers).map(([key, value]) => [key.toLowerCase(), value]));
  return {
    status,
    headers: {
      get: (name: string) => lookup.get(name.toLowerCase()) ?? null,
    },
    text: async () => (typeof body === "string" ? body : JSON.stringify(body)),
  } as unknown as Response;
}

/** 按脚本依次返回响应；脚本取空时抛错，用于发现「不该发生的额外请求」。 */
function scriptedFetch(steps: Array<Response | Error>): {
  fetchImpl: FetchLike;
  calls: CapturedRequest[];
} {
  const calls: CapturedRequest[] = [];
  const queue = [...steps];

  const fetchImpl: FetchLike = async (url, init) => {
    calls.push({ url, init });
    const step = queue.shift();
    if (!step) throw new Error("收到脚本之外的额外请求");
    if (step instanceof Error) throw step;
    return step;
  };

  return { fetchImpl, calls };
}

function makeOptions(overrides: Partial<SendOptions> = {}): SendOptions {
  return {
    endpoint: "https://1.max.ft07.com/v1/send",
    sendkey: "scx-1-abcdefghijklmnopqrstuvwx",
    timeoutMs: 1_000,
    maxRetries: 0,
    retryDelayMs: 10,
    userAgent: "Komari-Plugin-serverchan-max/test",
    sleep: async () => {},
    ...overrides,
  };
}

test("成功：200 返回 pushid，使用 Bearer 鉴权且省略空字段", async () => {
  const { fetchImpl, calls } = scriptedFetch([
    makeResponse(200, { pushid: "401", message_id: "401" }),
  ]);

  const result = await sendServerChan(
    { title: "节点离线", desp: "HK-1 已离线", tags: ["Komari"] },
    makeOptions({ fetchImpl }),
  );

  assert.equal(result.pushid, "401");
  assert.equal(result.messageId, "401");
  assert.equal(result.attempts, 1);
  assert.equal(calls.length, 1);

  const [request] = calls;
  assert.ok(request);
  assert.equal(request.url, "https://1.max.ft07.com/v1/send");
  assert.equal(request.init?.method, "POST");
  assert.equal(
    (request.init?.headers as Record<string, string>).Authorization,
    "Bearer scx-1-abcdefghijklmnopqrstuvwx",
  );

  const body = JSON.parse(String(request.init?.body)) as Record<string, unknown>;
  assert.equal(body.title, "节点离线");
  assert.equal(body.desp, "HK-1 已离线");
  assert.deepEqual(body.tags, ["Komari"]);
  assert.equal("short" in body, false, "空摘要不应出现在请求体里");
});

test("401 invalid_key：不重试且错误信息可读", async () => {
  const { fetchImpl, calls } = scriptedFetch([
    makeResponse(401, { error: "invalid_key" }, { "X-Request-ID": "req-401" }),
  ]);

  await assert.rejects(
    sendServerChan({ title: "t" }, makeOptions({ fetchImpl, maxRetries: 3 })),
    (error: unknown) => {
      assert.ok(error instanceof ServerChanError);
      assert.equal(error.status, 401);
      assert.equal(error.code, "invalid_key");
      assert.equal(error.retryable, false);
      assert.equal(error.requestId, "req-401");
      assert.match(error.message, /invalid_key/);
      assert.match(error.message, /SendKey 缺失、格式错误/);
      return true;
    },
  );

  assert.equal(calls.length, 1, "鉴权失败不应重试");
});

test("429 带 Retry-After：按服务端节奏重试并最终成功", async () => {
  const sleeps: number[] = [];
  const { fetchImpl, calls } = scriptedFetch([
    makeResponse(429, { error: "rate_limited" }, { "Retry-After": "0" }),
    makeResponse(200, { pushid: "402" }),
  ]);

  const result = await sendServerChan(
    { title: "t" },
    makeOptions({
      fetchImpl,
      maxRetries: 2,
      sleep: async (ms) => {
        sleeps.push(ms);
      },
    }),
  );

  assert.equal(result.attempts, 2);
  assert.equal(calls.length, 2);
  assert.deepEqual(sleeps, [0], "应尊重 Retry-After: 0");
});

test("5xx：退避重试直到成功", async () => {
  const sleeps: number[] = [];
  const { fetchImpl, calls } = scriptedFetch([
    makeResponse(500, { error: "internal" }),
    makeResponse(503, "gateway"),
    makeResponse(200, { pushid: "403" }),
  ]);

  const result = await sendServerChan(
    { title: "t" },
    makeOptions({
      fetchImpl,
      maxRetries: 2,
      retryDelayMs: 100,
      sleep: async (ms) => {
        sleeps.push(ms);
      },
    }),
  );

  assert.equal(result.attempts, 3);
  assert.equal(calls.length, 3);
  assert.equal(sleeps.length, 2);
  assert.ok((sleeps[0] ?? 0) >= 100, "第一次退避不应小于基数");
  assert.ok((sleeps[1] ?? 0) > (sleeps[0] ?? 0), "退避应递增");
});

test("5xx 且不重试：立即失败并标记可重试", async () => {
  const { fetchImpl, calls } = scriptedFetch([makeResponse(502, "")]);

  await assert.rejects(
    sendServerChan({ title: "t" }, makeOptions({ fetchImpl, maxRetries: 0 })),
    (error: unknown) => {
      assert.ok(error instanceof ServerChanError);
      assert.equal(error.status, 502);
      assert.equal(error.retryable, true);
      return true;
    },
  );

  assert.equal(calls.length, 1);
});

test("网络错误：可重试，重试后抛出最后一次失败", async () => {
  const { fetchImpl, calls } = scriptedFetch([
    new TypeError("fetch failed: ECONNRESET"),
    new TypeError("fetch failed: ETIMEDOUT"),
  ]);

  await assert.rejects(
    sendServerChan({ title: "t" }, makeOptions({ fetchImpl, maxRetries: 1 })),
    (error: unknown) => {
      assert.ok(error instanceof ServerChanError);
      assert.equal(error.retryable, true, "网络异常属于可重试错误");
      assert.match(error.message, /ETIMEDOUT/, "应暴露最后一次网络异常");
      return true;
    },
  );

  assert.equal(calls.length, 2);
});

test("超时：中断请求并给出明确提示", async () => {
  const fetchImpl: FetchLike = (_url, init) =>
    new Promise((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
    });

  await assert.rejects(
    sendServerChan({ title: "t" }, makeOptions({ fetchImpl, timeoutMs: 10, maxRetries: 0 })),
    (error: unknown) => {
      assert.ok(error instanceof ServerChanError);
      assert.match(error.message, /超时/);
      assert.equal(error.retryable, true);
      return true;
    },
  );
});

test("200 但响应体不是 JSON：按成功处理，pushid 留空", async () => {
  const { fetchImpl } = scriptedFetch([makeResponse(200, "<html>proxy</html>")]);

  const result = await sendServerChan({ title: "t" }, makeOptions({ fetchImpl }));
  assert.equal(result.status, 200);
  assert.equal(result.pushid, "");
});

test("时间预算不足：放弃重试并保留原始错误", async () => {
  const { fetchImpl, calls } = scriptedFetch([
    makeResponse(429, { error: "too_many_requests" }, { "Retry-After": "60" }),
  ]);

  await assert.rejects(
    sendServerChan(
      { title: "t" },
      makeOptions({ fetchImpl, maxRetries: 3, totalBudgetMs: 5_000, now: () => 0 }),
    ),
    (error: unknown) => {
      assert.ok(error instanceof ServerChanError);
      assert.equal(error.code, "too_many_requests");
      return true;
    },
  );

  assert.equal(calls.length, 1, "剩余预算不足时不应继续请求");
});
