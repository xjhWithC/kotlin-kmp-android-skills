#!/usr/bin/env node
/**
 * 收尾门禁（顺序不能倒：最硬的信号先响）
 *
 *   token 对账 → 共享层单测（JVM，不开模拟器） → 壳层编译 → [可选] 设备自证
 *
 *   node scripts/gates/check_all.mjs --project ../my-app
 *   node scripts/gates/check_all.mjs --project ../my-app --build
 *   node scripts/gates/check_all.mjs --project ../my-app --device --pkg com.x.y.compose --component com.x.y.compose/com.x.y.app.MainActivity
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { IS_WIN, findAndroidSdk, findJavaHome, run } from '../lib/env.mjs';

const SKILL = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const arg = (name, fallback = null) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const flag = name => process.argv.includes(`--${name}`);

const project = resolve(arg('project', '.'));
if (!existsSync(join(project, 'settings.gradle.kts'))) {
  console.error(`[gates] ${project} 不是本技能生成的工程（没有 settings.gradle.kts）`);
  process.exit(2);
}

const gradlew = IS_WIN ? join(project, 'gradlew.bat') : join(project, 'gradlew');
const env = {
  ...process.env,
  JAVA_HOME: findJavaHome().home ?? process.env.JAVA_HOME,
  ANDROID_HOME: findAndroidSdk().sdk ?? process.env.ANDROID_HOME,
  ANDROID_SDK_ROOT: findAndroidSdk().sdk ?? process.env.ANDROID_SDK_ROOT,
};
const gradle = (tasks) => run(gradlew, [...tasks, '--console=plain', '--no-daemon'], { cwd: project, timeout: 1_200_000, env });

const results = [];
function step(name, fn) {
  process.stdout.write(`\n▶ ${name}\n`);
  const started = Date.now();
  let ok = false;
  let detail = '';
  try {
    const out = fn();
    /* 只有 fn() 正常返回才算通过；不再用 `out !== false` ——
       那会让 `return '跳过：…'` 这种字符串被判成通过（真实缺陷）。 */
    ok = true;
    detail = typeof out === 'string' ? out : '';
  } catch (e) {
    detail = `${e.stdout ?? ''}${e.stderr ?? ''}`.trim() || String(e.message ?? e);
  }
  console.log(ok ? `  ✓ 通过（${Date.now() - started}ms）` : `  ✗ 失败（${Date.now() - started}ms）`);
  if (!ok && detail) console.log(detail.split('\n').slice(-25).map(l => `    ${l}`).join('\n'));
  results.push({ name, ok });
}

/* 1. token 对账 ---------------------------------------------------------- */
step('1/4 设计 token 对账（Tokens.kt vs design/tokens.json）', () => {
  /* 缺 tokens.json 是"该跑但条件不具备" ⇒ FAIL，不是"跳过即通过" */
  if (!existsSync(join(project, 'design', 'tokens.json'))) {
    throw new Error(
      '没有 design/tokens.json：token 是单一真源，缺它这条门禁无法判定。'
      + '\n  先补 design/tokens.json 再跑；确实不需要 token 的工程，请删掉这一步并把理由写进 README。',
    );
  }
  const r = run(process.execPath, [join(SKILL, 'scripts', 'tokens.mjs'), '--project', project, '--check'], { timeout: 60_000 });
  if (!r.ok) throw new Error(r.out + r.err);
  return r.out.trim();
});

/* 2. 共享层单测（KMP 的价值就在这：PC 上测 commonMain） ------------------ */
step('2/4 共享层单测（:shared:jvmTest，不需要模拟器）', () => {
  const r = gradle([':shared:jvmTest']);
  if (!r.ok) throw new Error(r.err + r.out);
  const xml = join(project, 'shared', 'build', 'test-results', 'jvmTest');
  let tests = 0;
  if (existsSync(xml)) {
    // 结果目录里还有 binary/ 之类子目录，只读 .xml
    for (const f of readdirSync(xml).filter(name => name.endsWith('.xml'))) {
      const m = readFileSync(join(xml, f), 'utf8').match(/tests="(\d+)"/);
      if (m) tests += Number(m[1]);
    }
  }
  return `通过 ${tests} 个 jvmTest 用例`;
});

/* 3. 壳层编译 ------------------------------------------------------------ */
step('3/4 壳层编译（:composeApp:compileDebugKotlin）', () => {
  const r = gradle([':composeApp:compileDebugKotlin']);
  if (!r.ok) throw new Error(r.err + r.out);
  return 'Compose 壳编译通过';
});

/* 4. 设备自证（可选） ---------------------------------------------------- */
if (flag('device')) {
  step('4/4 设备自证（启动 + 文案 + 截图）', () => {
    const args = [
      join(SKILL, 'scripts', 'gates', 'device.mjs'),
      '--pkg', arg('pkg', ''),
      '--component', arg('component', ''),
    ];
    if (arg('expect')) args.push('--expect', arg('expect'));
    if (arg('shot')) args.push('--shot', arg('shot'));
    const r = run(process.execPath, args, { timeout: 180_000 });
    if (!r.ok) throw new Error(r.out + r.err);
    return r.out.trim();
  });
} else {
  console.log('\n▶ 4/4 设备自证：跳过（加 --device --pkg … --component … 打开）');
}

/* 可选：完整打包 --------------------------------------------------------- */
if (flag('build')) {
  step('+ 打包（:composeApp:assembleDebug）', () => {
    const r = gradle([':composeApp:assembleDebug']);
    if (!r.ok) throw new Error(r.err + r.out);
    return 'APK 已产出';
  });
}

const failed = results.filter(r => !r.ok);
const deviceRan = flag('device');
console.log('\n──────── 门禁汇总 ────────');
for (const r of results) console.log(`  ${r.ok ? 'PASS' : 'FAIL'}  ${r.name}`);
console.log(`  合计：通过 ${results.length - failed.length} / 失败 ${failed.length}（共 ${results.length} 层）`);
if (!deviceRan) {
  console.log('  注意：设备层未启用（未加 --device），本次是 '
    + results.length + ' 层口径，不代表"全部通过"。');
}
if (failed.length) {
  console.error(`\n${failed.length} 项失败：先修最上面那条（顺序即优先级）`);
  process.exit(1);
}
if (!deviceRan) {
  console.log(`\n${results.length}/${results.length} 层通过 ✅（设备层未启用；要覆盖它请加 --device …）`);
  process.exit(0);
}
console.log('\n全部门禁通过 ✅');
