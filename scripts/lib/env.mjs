/**
 * 环境探测与命令执行（纯 Node 标准库，无 npm 依赖）
 *
 * 铁律：**不写死任何盘符、用户名、SDK 路径**。
 * 一切靠环境变量 + 各平台默认位置探测，换一台电脑直接能跑。
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { homedir, platform } from 'node:os';
import { join } from 'node:path';

export const IS_WIN = platform() === 'win32';
export const IS_MAC = platform() === 'darwin';

/**
 * 跑命令并拿字符串输出；失败不抛，返回 { ok, out, err, code }
 *
 * Windows 上的 shell 策略（踩过才写）：
 * - 只有 .cmd / .bat 才需要 shell（npx.cmd、npm.cmd、gradlew.bat）
 * - 用 shell 时必须给含特殊字符（空格、| & ^ < > "）的参数加引号，
 *   否则 `--expect "a|b"` 会被 cmd 当成管道，报 "'2' is not recognized ..."
 */
export function run(cmd, args = [], opts = {}) {
  const useShell = IS_WIN && /\.(cmd|bat)$/i.test(cmd);
  const finalArgs =
    useShell && IS_WIN
      ? args.map(a => (/[\s|&^<>"']/.test(a) ? `"${String(a).replace(/"/g, '""')}"` : a))
      : args;
  const res = spawnSync(cmd, finalArgs, {
    encoding: 'utf8',
    shell: useShell,
    timeout: 120_000,
    maxBuffer: 32 * 1024 * 1024,
    ...opts,
  });
  return {
    ok: res.status === 0,
    code: res.status,
    out: (res.stdout ?? '').toString(),
    err: (res.stderr ?? '').toString(),
  };
}

export function firstLine(text) {
  return (text || '').split('\n').map(s => s.trim()).find(Boolean) ?? '';
}

/* --------------------------------- JDK ----------------------------------- */

export function findJavaHome() {
  const fromEnv = process.env.JAVA_HOME;
  if (fromEnv && existsSync(join(fromEnv, IS_WIN ? 'bin/java.exe' : 'bin/java'))) {
    return { home: fromEnv, source: 'JAVA_HOME' };
  }
  const which = run(IS_WIN ? 'where' : 'which', ['java']);
  if (which.ok && which.out.trim()) {
    const home = join(which.out.split('\n')[0].trim(), '..', '..');
    if (existsSync(home)) return { home, source: 'PATH' };
  }
  const candidates = IS_WIN
    ? ['C:/Program Files/Java', 'C:/Program Files/Eclipse Adoptium', 'C:/Program Files/Microsoft']
    : IS_MAC
      ? ['/Library/Java/JavaVirtualMachines', '/opt/homebrew/opt']
      : ['/usr/lib/jvm'];
  for (const base of candidates) {
    if (!existsSync(base)) continue;
    for (const d of readdirSync(base)) {
      const candidate = join(base, d);
      if (existsSync(join(candidate, IS_WIN ? 'bin/java.exe' : 'bin/java'))) {
        return { home: candidate, source: 'scan' };
      }
      const macHome = join(candidate, 'Contents', 'Home');
      if (existsSync(join(macHome, 'bin/java'))) return { home: macHome, source: 'scan' };
    }
  }
  return { home: null, source: 'none' };
}

export function javaVersion(javaHome) {
  if (!javaHome) return null;
  const exe = join(javaHome, IS_WIN ? 'bin/java.exe' : 'bin/java');
  const r = run(exe, ['-version']);
  const text = `${r.err}${r.out}`;
  const m = text.match(/version "(\d+)(?:\.(\d+))?/);
  if (!m) return null;
  const major = Number(m[1]) === 1 ? Number(m[2] ?? 0) : Number(m[1]);
  return { major, raw: firstLine(text) };
}

export function keytoolPath(javaHome) {
  if (!javaHome) return null;
  const p = join(javaHome, 'bin', IS_WIN ? 'keytool.exe' : 'keytool');
  return existsSync(p) ? p : null;
}

/* ------------------------------- Android SDK ------------------------------ */

export function findAndroidSdk() {
  for (const key of ['ANDROID_HOME', 'ANDROID_SDK_ROOT']) {
    const v = process.env[key];
    if (v && existsSync(v)) return { sdk: v, source: key };
  }
  const candidates = IS_WIN
    ? [
        join(process.env.LOCALAPPDATA ?? '', 'Android', 'Sdk'),
        join(homedir(), 'AppData', 'Local', 'Android', 'Sdk'),
        'C:/Android/Sdk',
      ]
    : IS_MAC
      ? [join(homedir(), 'Library', 'Android', 'sdk')]
      : [join(homedir(), 'Android', 'Sdk'), '/usr/lib/android-sdk'];
  for (const c of candidates) if (c && existsSync(c)) return { sdk: c, source: 'scan' };
  return { sdk: null, source: 'none' };
}

export function subdirs(dir) {
  if (!dir || !existsSync(dir)) return [];
  return readdirSync(dir).filter(d => {
    try {
      return statSync(join(dir, d)).isDirectory();
    } catch {
      return false;
    }
  });
}

export function versionGte(a, b) {
  const pa = String(a).split(/[.\-+]/).map(n => Number.parseInt(n, 10) || 0);
  const pb = String(b).split(/[.\-+]/).map(n => Number.parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
    const x = pa[i] ?? 0;
    const y = pb[i] ?? 0;
    if (x !== y) return x > y;
  }
  return true;
}

export function adbPath(sdk) {
  if (!sdk) return null;
  const p = join(sdk, 'platform-tools', IS_WIN ? 'adb.exe' : 'adb');
  return existsSync(p) ? p : null;
}

export function emulatorPath(sdk) {
  if (!sdk) return null;
  const p = join(sdk, 'emulator', IS_WIN ? 'emulator.exe' : 'emulator');
  return existsSync(p) ? p : null;
}

/* -------------------------------- 网络 -------------------------------- */

export async function reachable(url, timeoutMs = 8000) {
  const started = Date.now();
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const res = await fetch(url, { method: 'GET', signal: controller.signal });
    clearTimeout(timer);
    return { ok: res.ok || res.status === 200, status: res.status, ms: Date.now() - started };
  } catch (e) {
    return { ok: false, status: 0, ms: Date.now() - started, error: String(e.message ?? e) };
  }
}

/* ------------------------------ 结果汇报 ------------------------------- */

export function reporter(title) {
  const rows = [];
  const add = (level, name, detail) => rows.push({ level, name, detail });
  return {
    pass: (name, detail = '') => add('PASS', name, detail),
    warn: (name, detail = '') => add('WARN', name, detail),
    fail: (name, detail = '') => add('FAIL', name, detail),
    rows,
    print({ json = false } = {}) {
      if (json) {
        console.log(JSON.stringify({ title, rows, summary: this.summary() }, null, 2));
        return this.summary();
      }
      const width = Math.max(...rows.map(r => r.name.length), 8);
      console.log(`\n${title}\n`);
      for (const r of rows) {
        const mark = r.level === 'PASS' ? 'OK  ' : r.level === 'WARN' ? 'WARN' : 'FAIL';
        console.log(`  [${mark}] ${r.name.padEnd(width)}  ${r.detail}`);
      }
      const s = this.summary();
      console.log(`\n  合计：PASS=${s.pass} WARN=${s.warn} FAIL=${s.fail}`);
      return s;
    },
    summary() {
      return {
        pass: rows.filter(r => r.level === 'PASS').length,
        warn: rows.filter(r => r.level === 'WARN').length,
        fail: rows.filter(r => r.level === 'FAIL').length,
      };
    },
  };
}
