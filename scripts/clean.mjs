/** 清理构建与测试中间产物。 */
import path from "node:path";
import { rm } from "node:fs/promises";

const root = path.resolve(import.meta.dirname, "..");

await Promise.all(
  ["dist", "release", ".tmp"].map((dir) =>
    rm(path.join(root, dir), { recursive: true, force: true }),
  ),
);

console.log("已清理 dist/、release/、.tmp/");
