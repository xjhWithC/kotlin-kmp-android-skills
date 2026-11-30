#!/usr/bin/env node
/**
 * 真机/模拟器验收（通用版，不绑定具体业务文案）
 *
 *   node scripts/gates/device.mjs --pkg com.example.app --component com.example.app/.MainActivity
 *   node scripts/gates/device.mjs --pkg com.example.app --component ... --expect "今日完成|最佳连续" --shot ./shots/a.png
 *
 * 判据：
 *   1) 窗口焦点在该包上（没崩、没被别的应用盖住）
 *   2) 无障碍树里能读到所有 --expect 的文案（text 与 content-desc 都算）
 *   3) 截图成功落盘（人眼复核用，但不算判据）
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { adbPath, findAndroidSdk, run } from '../lib/env.mjs';

const arg = (name, fallback = null) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const flag = name => process.argv.includes(`--${name}`);

const pkg = arg('pkg');
const component = arg('component');
const expect = (arg('expect') ?? '').split('|').map(s => s.trim()).filter(Boolean);
const shot = arg('shot');
const waitMs = Number(arg('wait', '6000'));

if (!pkg || !component) {
  console.error('用法: node scripts/gates/device.mjs --pkg <包名> --component <包名/Activity全名> [--expect "A|B"] [--shot out.png]');
  process.exit(2);
}

const { sdk } = findAndroidSdk();
const adb = adbPath(sdk);
if (!adb) {
  console.error('找不到 adb：设 ANDROID_HOME');
  process.exit(1);
}

/* 真机与模拟器都要能用：不能用 `adb -e`（只认唯一的模拟器）。
   规则：优先 ANDROID_SERIAL；否则要求恰好一台在线设备；多台就报错列出候选，不猜。 */
const listSerials = () => {
  const out = run(adb, ['devices']).out ?? '';
  return out
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(line => line && !line.startsWith('List of devices'))
    .map(line => line.split(/\s+/))
    .filter(parts => parts[1] === 'device')
    .map(parts => parts[0]);
};

const serials = listSerials();
const serial = process.env.ANDROID_SERIAL ?? (serials.length === 1 ? serials[0] : undefined);
if (!serial) {
  console.error(serials.length === 0
    ? '没有在线设备/模拟器：先启动模拟器或插真机'
    : `在线设备不止一台，请用 ANDROID_SERIAL 指定其一：\n  ${serials.join('\n  ')}`);
  process.exit(1);
}

const adbRun = (args, opts = {}) => execFileSync(adb, ['-s', serial, ...args], { encoding: 'utf8', ...opts });
const sleep = ms => new Promise(r => setTimeout(r, ms));

const failures = [];

adbRun(['shell', 'am', 'force-stop', pkg]);
adbRun(['shell', 'am', 'start', '-n', component]);
await sleep(waitMs);

const focus = adbRun(['shell', 'dumpsys', 'window'])
  .split('\n')
  .find(l => l.includes('mCurrentFocus')) ?? '';
if (!focus.includes(pkg)) {
  failures.push(`窗口焦点不在 ${pkg} 上：${focus.trim() || '(空)'}`);
}

adbRun(['shell', 'uiautomator', 'dump', '/sdcard/gate-ui.xml']);
const xml = adbRun(['shell', 'cat', '/sdcard/gate-ui.xml']);
const texts = [...xml.matchAll(/(?:text|content-desc)="([^"]*)"/g)].map(m => m[1]).filter(Boolean);

const missing = expect.filter(e => !texts.includes(e));
if (missing.length) failures.push(`无障碍树缺文案：${missing.join(' | ')}`);

if (shot) {
  const out = resolve(shot);
  mkdirSync(dirname(out), { recursive: true });
  const png = execFileSync(adb, ['-e', 'exec-out', 'screencap', '-p'], { encoding: 'buffer' });
  writeFileSync(out, png);
}

console.log(`[device] ${pkg}`);
console.log(`  focus : ${focus.trim()}`);
console.log(`  文本节点：${texts.length}`);
if (expect.length) console.log(`  断言文案：${expect.length} 条，缺 ${missing.length} 条`);
if (shot) console.log(`  截图：${resolve(shot)}`);

if (failures.length) {
  console.error('\n[device] 失败：');
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log('\n[device] 通过 ✅');
if (flag('verbose')) console.log(texts.join('\n'));
