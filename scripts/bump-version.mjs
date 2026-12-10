/**
 * 版本号统一升级：package.json、komari-plugin.json、src/constants.ts 三处必须同步，
 * 否则 build 会直接失败。用法：
 *   node scripts/bump-version.mjs patch|minor|major
 *   node scripts/bump-version.mjs 1.2.3
 */
import path from "node:path";
import { readFile, writeFile } from "node:fs/promises";

const root = path.resolve(import.meta.dirname, "..");

function bump(current, kind) {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(current);
  if (!match) throw new Error(`当前版本号不是 x.y.z 形式：${current}`);
  const [major, minor, patch] = [Number(match[1]), Number(match[2]), Number(match[3])];

  switch (kind) {
    case "major":
      return `${major + 1}.0.0`;
    case "minor":
      return `${major}.${minor + 1}.0`;
    case "patch":
      return `${major}.${minor}.${patch + 1}`;
    default:
      if (!/^\d+\.\d+\.\d+$/.test(kind)) {
        throw new Error("参数应为 patch | minor | major 或具体的 x.y.z 版本号");
      }
      return kind;
  }
}

const kind = process.argv[2];
if (!kind) throw new Error("缺少参数：patch | minor | major | x.y.z");

const pkgPath = path.join(root, "package.json");
const manifestPath = path.join(root, "komari-plugin.json");
const constantsPath = path.join(root, "src/constants.ts");

const pkg = JSON.parse(await readFile(pkgPath, "utf8"));
const manifest = JSON.parse(await readFile(manifestPath, "utf8"));

const next = bump(pkg.version, kind);
const previous = pkg.version;

pkg.version = next;
manifest.version = next;

await writeFile(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`, "utf8");
await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");

const constants = await readFile(constantsPath, "utf8");
const updated = constants.replace(/(PLUGIN_VERSION\s*=\s*)"[^"]+"/, `$1"${next}"`);
if (updated === constants) throw new Error("src/constants.ts 中找不到 PLUGIN_VERSION");
await writeFile(constantsPath, updated, "utf8");

console.log(`版本号：${previous} → ${next}`);
console.log("");
console.log("下一步：");
console.log(`  1. 更新 CHANGELOG.md 的 ${next} 段落`);
console.log(`  2. git add -A && git commit -m "chore: release v${next}"`);
console.log(`  3. git tag -a v${next} -m "v${next}" && git push origin main --follow-tags`);
console.log("  推送标签后 GitHub Actions 会自动构建并发布 Release。");
