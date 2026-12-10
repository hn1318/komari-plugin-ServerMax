/**
 * 把 dist/ 打成可上传安装的 ZIP。
 *
 * Komari 要求 `komari-plugin.json` 位于 ZIP 根目录，因此这里逐文件写入相对路径，
 * 而不是把 dist 目录整体塞进压缩包。
 */
import path from "node:path";
import { readdir, readFile, mkdir, writeFile } from "node:fs/promises";
import JSZip from "jszip";

const root = path.resolve(import.meta.dirname, "..");
const distDir = path.join(root, "dist");
const releaseDir = path.join(root, "release");

async function collectFiles(dir, base = dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const absolute = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectFiles(absolute, base)));
    } else if (entry.isFile()) {
      files.push({ absolute, relative: path.relative(base, absolute).split(path.sep).join("/") });
    }
  }

  return files;
}

async function main() {
  const manifest = JSON.parse(await readFile(path.join(distDir, "komari-plugin.json"), "utf8"));
  if (!manifest.short || !manifest.version) {
    throw new Error("dist/komari-plugin.json 缺少 short 或 version，请先执行 npm run build");
  }

  const zip = new JSZip();
  const files = (await collectFiles(distDir)).sort((a, b) => a.relative.localeCompare(b.relative));

  for (const file of files) {
    zip.file(file.relative, await readFile(file.absolute));
  }

  if (!zip.file("komari-plugin.json")) {
    throw new Error("打包失败：ZIP 根目录缺少 komari-plugin.json");
  }

  const buffer = await zip.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
    compressionOptions: { level: 9 },
  });

  await mkdir(releaseDir, { recursive: true });
  const target = path.join(releaseDir, `${manifest.short}-${manifest.version}.zip`);
  await writeFile(target, buffer);

  const sizeKb = (buffer.length / 1024).toFixed(1);
  console.log(`打包完成：${path.relative(root, target)}（${sizeKb} KB，${files.length} 个文件）`);
  for (const file of files) console.log(`  · ${file.relative}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
