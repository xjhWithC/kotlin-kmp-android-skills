#!/usr/bin/env node
/**
 * 纯 Kotlin / Compose / KMP 安卓环境体检（只读）
 *
 *   node scripts/doctor.mjs [--json] [--strict]
 *
 * 注意：本技能的工程**自带 gradle wrapper**（连 jar 一起带），
 * 所以机器上没装 Gradle 也能构建 —— 这是"换台电脑一键生成"的关键。
 */
import { existsSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  IS_WIN,
  adbPath,
  emulatorPath,
  findAndroidSdk,
  findJavaHome,
  javaVersion,
  keytoolPath,
  reachable,
  reporter,
  run,
  subdirs,
  versionGte,
} from './lib/env.mjs';

const SKILL = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const JSON_OUT = argv.includes('--json');
const STRICT = argv.includes('--strict');

const NEED_PLATFORM = 35;
const R = reporter('Kotlin / Compose / KMP 安卓环境体检');

/* 1. Node（只给脚本用，构建不需要它） ------------------------------------ */
const nodeMajor = Number(process.versions.node.split('.')[0]);
if (nodeMajor >= 18) R.pass('Node.js', `v${process.versions.node}（只用于本技能的脚本）`);
else R.fail('Node.js', `v${process.versions.node} 太旧，脚本要求 >= 18`);

/* 2. JDK ------------------------------------------------------------------ */
const java = findJavaHome();
let javaOk = false;
if (!java.home) {
  R.fail('JDK', '没找到 JDK：设 JAVA_HOME 或装 JDK 17');
} else {
  const v = javaVersion(java.home);
  if (v?.major === 17) {
    javaOk = true;
    R.pass('JDK', `17（${java.home}，来源 ${java.source}）`);
  } else if (v && v.major >= 18 && v.major <= 21) {
    javaOk = true;
    R.warn('JDK', `${v.major}：AGP 8.9 官方基线是 17，能用但建议装 17`);
  } else {
    R.fail('JDK', `${v?.major ?? '?'}：需要 JDK 17（AGP 8.9 + Kotlin 2.1）`);
  }
  const kt = keytoolPath(java.home);
  if (kt) R.pass('keytool', kt);
  else R.warn('keytool', '缺 keytool：scaffold 无法生成 demo 签名（release 包会装不上）');
}

/* 3. Android SDK ---------------------------------------------------------- */
const { sdk, source } = findAndroidSdk();
if (!sdk) {
  R.fail('Android SDK', '没找到：设 ANDROID_HOME，或装 Android Studio / cmdline-tools');
} else {
  R.pass('Android SDK', `${sdk}（来源 ${source}）`);

  const platforms = subdirs(join(sdk, 'platforms')).map(s => s.replace(/^android-/, ''));
  if (platforms.some(p => versionGte(p, NEED_PLATFORM))) {
    R.pass('platforms', `android-${platforms.sort((a, b) => (versionGte(a, b) ? -1 : 1))[0]}（compileSdk 需要 >= ${NEED_PLATFORM}）`);
  } else {
    R.fail('platforms', `只有 [${platforms.join(', ') || '空'}]，需要 android-${NEED_PLATFORM}+`);
  }

  const bt = subdirs(join(sdk, 'build-tools')).sort((a, b) => (versionGte(a, b) ? -1 : 1));
  if (bt.length) R.pass('build-tools', bt[0]);
  else R.fail('build-tools', '一个都没有：sdkmanager "build-tools;35.0.0"');

  const adb = adbPath(sdk);
  if (adb) {
    R.pass('platform-tools', adb);
    const online = run(adb, ['devices'])
      .out.split('\n')
      .slice(1)
      .filter(l => /\bdevice\b/.test(l));
    if (online.length) R.pass('设备/模拟器', online.map(l => l.split(/\s+/)[0]).join(', '));
    else {
      const emu = emulatorPath(sdk);
      const list = emu ? run(emu, ['-list-avds']).out.split('\n').map(s => s.trim()).filter(Boolean) : [];
      if (list.length) R.warn('设备/模拟器', `没有在线设备；有 AVD（${list.join(', ')}）可以启动`);
      else R.warn('设备/模拟器', '既没真机也没 AVD：能出包，但跑不起来');
    }
  } else {
    R.fail('platform-tools', '缺 adb：sdkmanager "platform-tools"');
  }
}

/* 4. wrapper 自包含 ------------------------------------------------------- */
const jar = join(SKILL, 'templates', 'gradle', 'wrapper', 'gradle-wrapper.jar');
const b64 = join(SKILL, 'assets', 'gradle-wrapper.jar.b64');
if (existsSync(jar)) R.pass('gradle wrapper', `模板自带 jar（${Math.round(statSync(jar).size / 1024)}KB），无需预装 Gradle`);
else if (existsSync(b64)) R.warn('gradle wrapper', '模板缺 jar，但有 base64 备份：scaffold 会自动还原');
else R.fail('gradle wrapper', '模板里没有 wrapper jar，也没有 base64 备份：无法离线构建');

/* 5. 网络 ----------------------------------------------------------------- */
for (const [name, url] of [
  ['Google Maven', 'https://dl.google.com/dl/android/maven2/androidx/core/core-ktx/1.13.1/core-ktx-1.13.1.pom'],
  ['Maven Central', 'https://repo1.maven.org/maven2/org/jetbrains/kotlin/kotlin-stdlib/2.0.21/kotlin-stdlib-2.0.21.pom'],
  ['Gradle 发行版', 'https://services.gradle.org/distributions/'],
]) {
  const r = await reachable(url);
  if (r.ok) R.pass(`网络 ${name}`, `${r.ms}ms`);
  else R.fail(`网络 ${name}`, `不可达：配置代理/镜像（${r.error ?? r.status}）`);
}

/* 6. 结论 ----------------------------------------------------------------- */
const s = R.print({ json: JSON_OUT });
if (JSON_OUT) console.error(`\nFAIL=${s.fail} WARN=${s.warn}`);
if (s.fail > 0 || (STRICT && s.warn > 0)) process.exit(1);
