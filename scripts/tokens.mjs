#!/usr/bin/env node
/**
 * 设计 token 生成器：design/tokens.json（单一真源）→ composeApp/.../tokens/Tokens.kt
 *
 *   node scripts/tokens.mjs --project ../my-app --pkg com.example.app
 *   node scripts/tokens.mjs --project ../my-app --pkg com.example.app --check
 *
 * 让"颜色可以随手写"变成"写了会被覆盖"。Kotlin 侧产物是 Compose 的 Color/Dp/Sp。
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SKILL = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, fallback = null) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const project = resolve(arg('project', '.'));
const CHECK = process.argv.includes('--check');

const TOKENS = join(project, 'design', 'tokens.json');
if (!existsSync(TOKENS)) {
  console.error(`[tokens] 找不到 ${TOKENS}（从 ${join(SKILL, 'templates', 'design', 'tokens.json')} 复制一份）`);
  process.exit(2);
}

// 包名：显式参数 > 从任意已有 .kt 推断 > 默认
let pkg = arg('pkg');
if (!pkg) {
  const guess = inferPackage(join(project, 'composeApp', 'src', 'main', 'kotlin'));
  // 推断到的是 "com.x.y.app" 这类叶子包，退一层得到基包
  pkg = guess ? guess.split('.').slice(0, -1).join('.') || guess : 'com.example.kmpapp';
}
function inferPackage(dir) {
  if (!existsSync(dir)) return null;
  const stack = [dir];
  while (stack.length) {
    const cur = stack.pop();
    for (const e of readdirSync(cur)) {
      const p = join(cur, e);
      if (statSync(p).isDirectory()) stack.push(p);
      else if (e.endsWith('.kt')) {
        const m = readFileSync(p, 'utf8').match(/^package\s+([\w.]+)/m);
        if (m) return m[1];
      }
    }
  }
  return null;
}

const raw = JSON.parse(readFileSync(TOKENS, 'utf8'));
const L1 = raw.L1 ?? {};
const L2 = raw.L2 ?? {};
const L3 = raw.L3 ?? {};
const entries = obj => Object.entries(obj).filter(([k]) => !k.startsWith('$'));
const resolveColor = (v, where) => {
  if (typeof v !== 'string') throw new Error(`${where}: 期望字符串`);
  if (v.startsWith('#')) return v.toUpperCase();
  if (!(v in L1) || v.startsWith('$')) throw new Error(`${where}: 未知色板别名 "${v}"`);
  return String(L1[v]).toUpperCase();
};
const ktColor = hex => `Color(0xFF${hex.replace('#', '')})`;

const palette = entries(L1).map(([k, v]) => [k, resolveColor(v, `L1.${k}`)]);
const colors = entries(L2).map(([k, v]) => [k, resolveColor(v, `L2.${k}`)]);
const habitColors = entries(raw.habitColors ?? {}).map(([k, v]) => [k, resolveColor(v, `habitColors.${k}`)]);
const spacing = entries(L3.spacing ?? {}).map(([k, v]) => [k, Number(v)]);
const radius = entries(L3.radius ?? {}).map(([k, v]) => [k, Number(v)]);
const type = L3.type ?? {};
const card = L3.card ?? {};
const dot = L3.dot ?? { size: 10 };
const dayCell = L3.dayCell ?? { size: 18, gap: 4, radius: 5 };

const HEADER = 'AUTO-GENERATED FILE - DO NOT EDIT.';
const kt = `// ${HEADER}
// Source: design/tokens.json (v${raw.version})
// Regenerate: node scripts/tokens.mjs
package ${pkg}.tokens

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

object Tokens {

    object Palette {
${palette.map(([k, v]) => `        val ${k} = ${ktColor(v)}`).join('\n')}
    }

    object Colors {
${colors.map(([k, v]) => `        val ${k} = ${ktColor(v)}`).join('\n')}
    }

    object Habit {
${habitColors.map(([k, v]) => `        val ${k} = ${ktColor(v)}`).join('\n')}
    }

    object Spacing {
${spacing.map(([k, v]) => `        val ${k} = ${v}.dp`).join('\n')}
    }

    object Radius {
${radius.map(([k, v]) => `        val ${k} = ${v}.dp`).join('\n')}
    }

    object Type {
${entries(type)
  .map(
    ([k, v]) =>
      `        val ${k}Size = ${v.size}.sp\n        val ${k}LineHeight = ${v.lineHeight}.sp\n        const val ${k}Weight = "${v.weight}"`,
  )
  .join('\n')}
    }

    object Card {
        val padding = ${card.padding ?? 16}.dp
        val shadowOffsetY = ${card.shadowOffsetY ?? 2}.dp
        val shadowBlur = ${card.shadowBlur ?? 10}.dp
        const val shadowOpacity = ${card.shadowOpacity ?? 0.06}f
    }

    object Components {
        val dotSize = ${dot.size}.dp
        val dayCellSize = ${dayCell.size}.dp
        val dayCellGap = ${dayCell.gap}.dp
        val dayCellRadius = ${dayCell.radius}.dp
    }
}
`;

const OUT = join(project, 'composeApp', 'src', 'main', 'kotlin', ...pkg.split('.'), 'tokens', 'Tokens.kt');

if (CHECK) {
  if (!existsSync(OUT)) {
    console.error(`[tokens] 缺少产物 ${OUT}`);
    process.exit(1);
  }
  if (readFileSync(OUT, 'utf8') !== kt) {
    console.error(`[tokens] 漂移：${OUT} 与 design/tokens.json 不一致，重跑 node scripts/tokens.mjs`);
    process.exit(1);
  }
  console.log(`[tokens] ok：${OUT}`);
} else {
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, kt, 'utf8');
  console.log(`[tokens] wrote ${OUT}（package ${pkg}.tokens）`);
}
