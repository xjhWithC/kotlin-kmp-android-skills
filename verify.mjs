#!/usr/bin/env node
/**
 * 技能包自检（拿到包先跑这个）
 *
 *   node verify.mjs
 *
 * 检查六件事，任一不通过就打印具体文件与原因：
 *   1. 结构齐全：SKILL.md / references / scripts / templates 关键文件都在且非空
 *   2. frontmatter 合法：name 与目录同名、description 单行且不含「半角冒号+空格」
 *      （这一条不满足会让整份技能**静默消失**，而且不报错）
 *   3. 相对链接不悬空：SKILL.md / references 里指向包内的 md 都能解析到
 *   4. 无本机痕迹：不出现盘符路径（C:\ D:\）、用户名、绝对 home 路径
 *   5. 脚本语法可解析：每个 .mjs 都能被 node --check 过
 *   6. 模板可生成：templates/ 下的关键文件存在
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)));
const problems = [];
const fail = msg => problems.push(msg);

function read(p) {
  return readFileSync(p, 'utf8');
}

/* 1. 结构 ---------------------------------------------------------------- */
const REQUIRED = [
  'SKILL.md',
  'README.md',
  'CHECKLIST.md',
  'CONDENSED.md',
  'PROMPT.md',
  'RUNBOOK.md',
  'CHANGELOG.md',
  'VERSION',
  'LICENSE',
  'verify.mjs',
  'scripts/doctor.mjs',
  'scripts/scaffold.mjs',
  'scripts/tokens.mjs',
  'scripts/gates/check_all.mjs',
  'scripts/gates/device.mjs',
  'scripts/lib/env.mjs',
  'references/workflow.md',
  'references/versions.md',
  'references/kmp-structure.md',
  'references/compose-ui.md',
  'references/android-packaging.md',
  'references/testing-gates.md',
  'references/pitfalls.md',
  'templates/design/tokens.json',
  'templates/settings.gradle.kts',
  'templates/build.gradle.kts',
  'templates/gradle.properties',
  'templates/gradle/wrapper/gradle-wrapper.jar',
  'templates/shared/build.gradle.kts',
  'templates/composeApp/build.gradle.kts',
  'templates/kotlin-tour/build.gradle.kts',
];
for (const rel of REQUIRED) {
  const p = join(ROOT, rel);
  if (!existsSync(p)) fail(`缺文件：${rel}`);
  else if (statSync(p).isFile() && statSync(p).size === 0) fail(`空文件：${rel}`);
}

/* 2. frontmatter --------------------------------------------------------- */
const skillPath = join(ROOT, 'SKILL.md');
if (existsSync(skillPath)) {
  const text = read(skillPath);
  const fm = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!fm) fail('SKILL.md 没有 frontmatter（--- 包裹的 YAML 头）');
  else {
    const body = fm[1];
    const name = body.match(/^name:\s*(.+)$/m)?.[1]?.trim();
    const desc = body.match(/^description:\s*(.+)$/m)?.[1]?.trim();
    const dirName = ROOT.split(/[\\/]/).pop();
    if (!name) fail('frontmatter 缺 name');
    else if (name !== dirName) fail(`frontmatter name="${name}" 与目录名 "${dirName}" 不一致（多数宿主按目录名识别）`);
    if (!desc) fail('frontmatter 缺 description');
    else if (/:\s/.test(desc)) fail('description 里出现「半角冒号+空格」：YAML 会解析失败导致技能静默消失');
    if (!/^whenToUse:/m.test(body)) fail('frontmatter 缺 whenToUse');
    if (!/^version:/m.test(body)) fail('frontmatter 缺 version');
  }
  const lines = text.split('\n').length;
  if (lines > 320) fail(`SKILL.md 有 ${lines} 行，超过 320 行（细节应下沉到 references/）`);
}

/* 3. 相对链接 ------------------------------------------------------------ */
const mdFiles = ['SKILL.md', ...listMd(join(ROOT, 'references'))].filter(p => typeof p === 'string');
function listMd(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter(f => f.endsWith('.md'))
    .map(f => join(dir, f));
}
for (const p of mdFiles) {
  const text = read(p);
  for (const m of text.matchAll(/\[[^\]]*\]\(([^)#\s]+)(?:#[^)]*)?\)/g)) {
    const target = m[1];
    if (/^https?:/.test(target) || target.startsWith('mailto:')) continue;
    const abs = resolve(dirname(p), target);
    if (!existsSync(abs) && !existsSync(abs + '.md')) {
      fail(`${relative(ROOT, p)} 里的链接悬空：${target}`);
    }
  }
}

/* 4. 本机痕迹 ------------------------------------------------------------ */
const TEXT_EXT = /\.(md|mjs|json|js|ts|tsx|kt|kts|gradle|properties|xml|txt|yml|yaml)$/;
function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    if (['node_modules', '.git', 'build', '.gradle'].includes(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else out.push(p);
  }
  return out;
}
for (const p of walk(ROOT)) {
  if (!TEXT_EXT.test(p)) continue;
  if (p.endsWith('verify.mjs')) continue;
  const text = read(p);
  const drive = text.match(/\b[A-Za-z]:\\[^\s"')]+/);
  if (drive) fail(`${relative(ROOT, p)} 出现盘符路径：${drive[0]}`);
  const home = text.match(/\/(Users|home)\/[^\s"')]+/);
  if (home) fail(`${relative(ROOT, p)} 出现绝对 home 路径：${home[0]}`);
}

/* 5. 脚本语法 ------------------------------------------------------------ */
for (const p of walk(join(ROOT, 'scripts'))) {
  if (!p.endsWith('.mjs')) continue;
  try {
    execFileSync(process.execPath, ['--check', p], { stdio: 'pipe' });
  } catch (e) {
    fail(`${relative(ROOT, p)} 语法错误：${String(e.stderr ?? e.message).split('\n')[0]}`);
  }
}

/* 6. 结论 ---------------------------------------------------------------- */
if (problems.length) {
  console.error(`\n${problems.length} 个问题：\n`);
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log(`技能包自检通过 ✅  （${walk(ROOT).filter(p => !p.includes('node_modules')).length} 个文件）`);
