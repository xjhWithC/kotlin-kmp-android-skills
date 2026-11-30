#!/usr/bin/env node
/**
 * 一键生成一个**能编译、能跑单测、能装**的纯 Kotlin / Compose / KMP 安卓工程。
 *
 *   node scripts/scaffold.mjs --dir ../my-app --name HabitLabK --pkg com.example.habitlab
 *   node scripts/scaffold.mjs --dir ../my-app --name HabitLabK --pkg com.example.habitlab --build
 *
 * 关键点（决定"换台电脑能不能一键生成"）：
 *   · 工程自带 gradle wrapper（含 jar，缺了就用 assets 里的 base64 还原）—— **不需要预装 Gradle**
 *   · 包名是参数，写入时连同目录一起改（不是生成完再让你手工重构）
 *   · demo 签名用 keytool 现场生成；没有 keytool 就明确降级并告诉你后果
 */
import { chmodSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { IS_WIN, findAndroidSdk, findJavaHome, keytoolPath, run } from './lib/env.mjs';

const SKILL = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TEMPLATES = join(SKILL, 'templates');
const ASSETS = join(SKILL, 'assets');

function arg(name, fallback = null) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}
const flag = name => process.argv.includes(`--${name}`);

const target = resolve(arg('dir', './kmp-app'));
const name = arg('name', basename(target));
const pkg = arg('pkg', 'com.example.kmpapp');
const doBuild = flag('build');
const force = flag('force');
const wantKeystore = !flag('no-keystore');

if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(name)) {
  console.error(`--name 只允许字母开头的字母/数字/下划线：收到 "${name}"`);
  process.exit(2);
}
if (!/^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$/.test(pkg)) {
  console.error(`--pkg 必须是合法反向域名：收到 "${pkg}"`);
  process.exit(2);
}
if (!pkg.startsWith('com.habitlab') && pkg.length > 60) {
  console.warn('[scaffold] 包名偏长，Android 对包名长度没有硬限制，但公司规范一般限 30 字符内');
}

console.log(`\n[scaffold] 目标：${target}\n[scaffold] 应用名：${name}   包名：${pkg}\n`);

/* ------------------------------ 0. 预检 --------------------------------- */
if (existsSync(target) && readdirSync(target).length > 0) {
  if (!force) {
    console.error(`目标目录已存在且非空：${target}\n  用 --force 覆盖，或换 --dir`);
    process.exit(2);
  }
  cpSync(target, join(dirname(target), `.${basename(target)}.bak`), { recursive: true });
  for (const f of readdirSync(target)) {
    rmSync(join(target, f), { recursive: true, force: true });
  }
  console.log('[scaffold] --force：旧目录已备份为 .<name>.bak');
}
mkdirSync(target, { recursive: true });

/* --------------------------- 1. wrapper 兜底 ---------------------------- */
const jarPath = join(TEMPLATES, 'gradle', 'wrapper', 'gradle-wrapper.jar');
if (!existsSync(jarPath)) {
  const b64Path = join(ASSETS, 'gradle-wrapper.jar.b64');
  if (!existsSync(b64Path)) {
    console.error('[scaffold] 模板缺 gradle-wrapper.jar 且没有 base64 备份');
    process.exit(1);
  }
  mkdirSync(dirname(jarPath), { recursive: true });
  writeFileSync(jarPath, Buffer.from(readFileSync(b64Path, 'utf8').trim(), 'base64'));
  console.log('[scaffold] 已从 base64 还原 gradle-wrapper.jar');
}

/* --------------------------- 2. 复制 + 改包名 --------------------------- */
const TEXT_EXT = /\.(kt|kts|gradle|properties|xml|json|md|txt|pro|gitignore)$/;
const pkgPath = pkg.split('.').join('/');

let written = 0;
function writeOut(relPath, content) {
  const dest = join(target, relPath);
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, content);
  written += 1;
}

function mapPath(rel) {
  // kotlin/com/habitlab/... -> kotlin/<pkg path>/...
  const marker = ['kotlin', 'com', 'habitlab'];
  const parts = rel.split(/[\\/]/);
  const idx = parts.findIndex((p, i) => p === 'com' && parts[i + 1] === 'habitlab');
  if (idx > 0) {
    return [...parts.slice(0, idx), ...pkg.split('.'), ...parts.slice(idx + 2)].join('/');
  }
  return rel;
}

function sub(content) {
  return content
    .replaceAll('com.habitlab', pkg)
    .replaceAll('HabitLabKMP', name)
    .replaceAll('<string name="app_name">HabitLab K</string>', `<string name="app_name">${name}</string>`)
    .replaceAll('HabitLab Demo', `${name} Demo`);
}

function copyTree(dir) {
  for (const entry of readdirSync(dir)) {
    const src = join(dir, entry);
    const rel = relative(TEMPLATES, src).split(/[\\/]/).join('/');
    if (statSync(src).isDirectory()) {
      copyTree(src);
      continue;
    }
    const destRel = mapPath(rel);
    if (TEXT_EXT.test(entry)) {
      writeOut(destRel, sub(readFileSync(src, 'utf8')));
    } else {
      const dest = join(target, destRel);
      mkdirSync(dirname(dest), { recursive: true });
      writeFileSync(dest, readFileSync(src));
      written += 1;
    }
  }
}

console.log('[scaffold] 1/4 复制工程模板（settings / build / shared / composeApp / kotlin-tour）…');
copyTree(TEMPLATES);

// 可执行位（macOS/Linux 上丢了就 gradlew: Permission denied）
if (!IS_WIN) {
  for (const f of ['gradlew']) {
    const p = join(target, f);
    if (existsSync(p)) chmodSync(p, 0o755);
  }
}
// 模板里的 design/tokens.json 落在 target/design 下，包名无关，直接保留

/* --------------------------- 3. demo 签名 ------------------------------- */
const ksDir = join(target, 'keystore');
const ksFile = join(ksDir, 'habitlab-demo.jks');
const appGradle = join(target, 'composeApp', 'build.gradle.kts');
if (wantKeystore) {
  const javaHome = findJavaHome().home;
  const keytool = keytoolPath(javaHome);
  if (!keytool) {
    console.warn('[scaffold] 没有 keytool：跳过签名（release 包会装不上，debug 不受影响）');
    stripSigning(appGradle);
  } else {
    mkdirSync(ksDir, { recursive: true });
    // dname 里不要放空格：Windows 上经 shell 传参会被拆开，keytool 会直接打印用法并失败
    const dname = `CN=${name.replace(/[^A-Za-z0-9]/g, '')},OU=Demo,O=Demo,L=City,S=Province,C=CN`;
    const r = run(keytool, [
      '-genkeypair', '-v', '-keystore', ksFile, '-alias', 'habitlab',
      '-keyalg', 'RSA', '-keysize', '2048', '-validity', '10000',
      '-storepass', 'habitlab', '-keypass', 'habitlab',
      '-dname', dname,
    ], { timeout: 60_000, shell: false });
    if (!r.ok && !r.err.includes('already exists')) {
      console.warn(`[scaffold] keytool 失败，降级为无签名：${r.err.slice(-300)}`);
      stripSigning(appGradle);
    } else {
      console.log(`[scaffold] 2/4 demo 签名就绪：keystore/habitlab-demo.jks（口令 habitlab，仅供本地安装）`);
    }
  }
} else {
  console.log('[scaffold] 2/4 跳过签名（--no-keystore）');
  stripSigning(appGradle);
}

function stripSigning(gradlePath) {
  if (!existsSync(gradlePath)) return;
  let text = readFileSync(gradlePath, 'utf8');
  text = text.replace(/\n    \/\/ demo 签名[\s\S]*?\n    buildTypes \{[\s\S]*?\n    \}\n/, '\n');
  writeFileSync(gradlePath, text, 'utf8');
}

/* --------------------------- 4. token 产物 ------------------------------ */
console.log('[scaffold] 3/4 生成 Kotlin token 产物…');
const tokens = run(process.execPath, [join(SKILL, 'scripts', 'tokens.mjs'), '--project', target, '--pkg', pkg]);
if (!tokens.ok) {
  console.error('[scaffold] token 生成失败：\n' + (tokens.err || tokens.out).slice(-1500));
  process.exit(1);
}
console.log('[scaffold]   ok：composeApp/.../tokens/Tokens.kt');

/* --------------------------- 5. 可选构建 -------------------------------- */
let apk = null;
if (doBuild) {
  console.log('[scaffold] 4/4 编 debug APK（会下载 Gradle 与依赖，第一次 3-8 分钟）…');
  const gradlew = IS_WIN ? 'gradlew.bat' : './gradlew';
  const env = {
    ...process.env,
    JAVA_HOME: findJavaHome().home ?? process.env.JAVA_HOME,
    ANDROID_HOME: findAndroidSdk().sdk ?? process.env.ANDROID_HOME,
    ANDROID_SDK_ROOT: findAndroidSdk().sdk ?? process.env.ANDROID_SDK_ROOT,
  };
  const b = run(gradlew, [':composeApp:assembleDebug', '--console=plain', '--no-daemon'], {
    cwd: target,
    timeout: 1_800_000,
    env,
  });
  if (!b.ok) {
    console.error('[scaffold] 构建失败，末尾日志：\n' + (b.err || b.out).slice(-3000));
    process.exit(1);
  }
  apk = join(target, 'composeApp', 'build', 'outputs', 'apk', 'debug', 'composeApp-debug.apk');
  if (!existsSync(apk)) {
    console.error('[scaffold] 构建成功但找不到 APK');
    process.exit(1);
  }
} else {
  console.log('[scaffold] 4/4 跳过构建（加 --build 可直接出包）');
}

console.log(`\n[scaffold] 完成，共写 ${written} 个文件。`);
console.log(`
下一步：
  cd "${target}"
  ${IS_WIN ? '.\\gradlew.bat' : './gradlew'} :shared:jvmTest            # 不开模拟器就能验证共享层
  ${IS_WIN ? '.\\gradlew.bat' : './gradlew'} :composeApp:assembleDebug   # 出 debug 包
  ${IS_WIN ? '.\\gradlew.bat' : './gradlew'} :kotlin-tour:run            # 纯 Kotlin 语法巡礼（14 节）

  adb install -r composeApp/build/outputs/apk/debug/composeApp-debug.apk
  adb shell am start -n ${pkg}.compose/${pkg}.app.MainActivity

门禁：
  node "${join(SKILL, 'scripts', 'gates', 'check_all.mjs')}" --project "${target}"
${apk ? `\nAPK：${apk}` : ''}`);
