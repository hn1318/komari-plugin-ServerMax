/** 用 esbuild 把 TS 测试编译到 .tmp/，再交给 node:test 执行。 */
import path from "node:path";
import { readdir, rm } from "node:fs/promises";
import { spawn } from "node:child_process";
import { build } from "esbuild";

const root = path.resolve(import.meta.dirname, "..");
const testsDir = path.join(root, "tests");
const outDir = path.join(root, ".tmp", "tests");

async function main() {
  await rm(outDir, { recursive: true, force: true });

  const entries = (await readdir(testsDir))
    .filter((name) => name.endsWith(".test.ts"))
    .map((name) => path.join(testsDir, name));

  if (entries.length === 0) throw new Error("tests/ 下没有找到 *.test.ts");

  await build({
    entryPoints: entries,
    outdir: outDir,
    bundle: true,
    format: "esm",
    platform: "node",
    target: "node20",
    sourcemap: "inline",
    outExtension: { ".js": ".mjs" },
    logLevel: "warning",
  });

  const compiled = (await readdir(outDir))
    .filter((name) => name.endsWith(".test.mjs"))
    .sort()
    .map((name) => path.join(outDir, name));

  if (compiled.length === 0) throw new Error("编译后没有生成测试文件");

  const child = spawn(process.execPath, ["--test", ...compiled], { stdio: "inherit" });
  await new Promise((resolve, reject) => {
    child.on("error", reject);
    child.on("exit", (code) =>
      code === 0 ? resolve() : reject(new Error(`测试失败，退出码 ${code}`)),
    );
  });
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
