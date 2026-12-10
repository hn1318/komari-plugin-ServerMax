/**
 * 构建产物：dist/script.js + dist/komari-plugin.json + 静态资源。
 *
 * 打包策略依据 Komari 插件文档「模块加载与打包」一节：
 * - 入口脚本以普通脚本（非 CommonJS wrapper）执行，因此输出 IIFE，生命周期函数挂到 globalThis；
 * - 通过 `conditions: ["komari", "module"]` 命中 SDK 的 native 入口，避免把 SDK 的
 *   CommonJS 兼容层塞进产物；
 * - 运行时不提供 ESM 加载器，所有依赖必须打包进单文件。
 */
import path from "node:path";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { build } from "esbuild";
import sdk from "@komari-monitor/plugin-sdk";

const root = path.resolve(import.meta.dirname, "..");
const distDir = path.join(root, "dist");

const readJson = async (file) => JSON.parse(await readFile(path.join(root, file), "utf8"));

/** 收集 src/version.ts 中的插件版本，确保三处版本号不会漂移。 */
async function readSourceVersion() {
  const source = await readFile(path.join(root, "src/constants.ts"), "utf8");
  const match = source.match(/PLUGIN_VERSION\s*=\s*"([^"]+)"/);
  if (!match) throw new Error("src/constants.ts 中找不到 PLUGIN_VERSION");
  return match[1];
}

async function main() {
  const pkg = await readJson("package.json");
  const manifest = await readJson("komari-plugin.json");

  const problems = sdk.validateManifest(manifest);
  if (problems.length > 0) {
    throw new Error(`komari-plugin.json 校验失败：\n- ${problems.join("\n- ")}`);
  }

  const sourceVersion = await readSourceVersion();
  const versions = new Set([pkg.version, manifest.version, sourceVersion]);
  if (versions.size !== 1) {
    throw new Error(
      `版本号不一致：package.json=${pkg.version} manifest=${manifest.version} constants=${sourceVersion}`,
    );
  }

  await rm(distDir, { recursive: true, force: true });
  await mkdir(distDir, { recursive: true });

  const bannerParts = [
    `${manifest.name["zh-CN"]} v${manifest.version}`,
    manifest.url,
    "MIT License",
  ].filter(Boolean);
  const banner = `/* ${bannerParts.join(" | ")} */`;

  await build({
    entryPoints: [path.join(root, "src/plugin.ts")],
    outfile: path.join(distDir, "script.js"),
    bundle: true,
    format: "iife",
    platform: "neutral",
    target: "es2022",
    conditions: ["komari", "module"],
    mainFields: ["module", "main"],
    // 宿主注入的 `server` 模块不能被打包，运行时由 Komari 提供。
    external: ["server"],
    charset: "utf8",
    legalComments: "none",
    sourcemap: false,
    minify: false,
    banner: { js: banner },
    logLevel: "warning",
  });

  // `$schema` 指向 node_modules，仅对仓库内编辑有用，发布包里去掉。
  const shippedManifest = { ...manifest };
  delete shippedManifest.$schema;
  await writeFile(
    path.join(distDir, "komari-plugin.json"),
    `${JSON.stringify(shippedManifest, null, 2)}\n`,
    "utf8",
  );

  await cp(path.join(root, "assets"), path.join(distDir, "assets"), { recursive: true });
  await cp(path.join(root, "README.md"), path.join(distDir, "README.md"));
  await cp(path.join(root, "LICENSE"), path.join(distDir, "LICENSE"));

  console.log(`构建完成：dist/（${manifest.name["zh-CN"]} v${manifest.version}）`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
