#!/usr/bin/env node
/**
 * Static UI gates for the media-studio redesign components.
 *
 * Usage:
 *   bun run check:ui-gates            scan the default redesign paths
 *   bun run check:ui-gates <paths>    scan the given files or directories instead
 *
 * Prints every offender as `file:line  rule  excerpt` and exits 1 when any is found.
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const WEB_SRC = join(ROOT, 'apps/web/src');

const DEFAULT_TARGETS = [
  ...['Studio', 'Library', 'Audio', 'Music', 'Song', 'Speech', 'Video', 'Tools'].map((dir) =>
    join(WEB_SRC, 'components', dir),
  ),
  join(WEB_SRC, 'pages'),
];
/** The pages directory holds unrelated pages; only the Library page files are in scope there. */
const PAGES_FILE_PATTERN = /[\\/]pages[\\/]Library[^\\/]*$/;

/**
 * Pre-redesign files that still break a gate. Each entry is removed when the redesign task that
 * rewrites the file lands; the allowlist only applies to the default scan, never to explicit paths.
 */
const LEGACY_ALLOWLIST = new Set([
  'apps/web/src/components/Studio/StudioEmptyState.vue',
  'apps/web/src/components/Audio/ExportDialog.vue',
]);

const SCANNED_EXTENSIONS = new Set(['.vue', '.ts', '.scss', '.css']);
const LAYOUT_PROPS = '(?:width|height|top|left|margin(?:-[a-z]+)?|inset(?:-[a-z]+)?)';
const MIN_EMOJI_CODE_POINT = 0x2190; // skips (c), (r), tm and other plain symbols

const RULES = [
  { name: 'transition-all', pattern: /transition-all|transition:\s*all\b/ },
  {
    name: 'layout-property-motion',
    pattern: new RegExp(
      `transition-\\[[^\\]]*\\b${LAYOUT_PROPS}\\b|(?:transition(?:-property)?|animation(?:-name)?)\\s*:[^;]*\\b${LAYOUT_PROPS}\\b|animate-\\[[^\\]]*\\b${LAYOUT_PROPS}\\b`,
    ),
  },
  { name: 'arbitrary-hex', pattern: /-\[[^\]]*#[0-9a-fA-F]{3,8}\b[^\]]*\]/ },
  // A literal 0px (e.g. an env() fallback) is not a magic size, so it passes.
  { name: 'arbitrary-px', pattern: /-\[[^\]]*(?<![\d.])(?!0+(?:\.0+)?px)\d+(?:\.\d+)?px[^\]]*\]/ },
  { name: 'dashed-border', pattern: /border-dashed/ },
  { name: 'banned-copy', pattern: /No credits were charged\./ },
];
const EMOJI_PATTERN = /\p{Extended_Pictographic}/gu;

function extensionOf(file) {
  const dot = file.lastIndexOf('.');
  return dot === -1 ? '' : file.slice(dot);
}

function isScannable(file) {
  if (!SCANNED_EXTENSIONS.has(extensionOf(file))) return false;
  return !/\.(test|spec)\.ts$/.test(file);
}

/** `isRoot` marks a path the caller named: it is scanned whatever its extension, nested files are not. */
function collectFiles(target, { explicit, isRoot = true }) {
  if (!existsSync(target)) return [];
  if (statSync(target).isFile()) return isScannable(target) || (explicit && isRoot) ? [target] : [];
  return readdirSync(target)
    .flatMap((entry) => collectFiles(join(target, entry), { explicit, isRoot: false }))
    .filter((file) => explicit || !target.endsWith('pages') || PAGES_FILE_PATTERN.test(file));
}

/** Fail fast on a mistyped path: a gate that scans nothing must not report success. */
function assertTargetsExist(targets) {
  const missing = targets.filter((target) => !existsSync(target));
  if (missing.length === 0) return;
  for (const target of missing) console.error(`check:ui-gates: path not found: ${target}`);
  process.exit(1);
}

function hasEmoji(line) {
  return [...line.matchAll(EMOJI_PATTERN)].some((m) => m[0].codePointAt(0) >= MIN_EMOJI_CODE_POINT);
}

function scanFile(file) {
  const offenders = [];
  readFileSync(file, 'utf8')
    .split('\n')
    .forEach((line, index) => {
      const hits = RULES.filter((rule) => rule.pattern.test(line)).map((rule) => rule.name);
      if (hasEmoji(line)) hits.push('emoji-icon');
      for (const rule of hits) {
        offenders.push({ file, line: index + 1, rule, excerpt: line.trim().slice(0, 100) });
      }
    });
  return offenders;
}

/** An allowlisted file with no offenders left must be dropped, or it hides regressions forever. */
function assertAllowlistIsCurrent(scanned) {
  const stale = scanned.filter(
    (file) => LEGACY_ALLOWLIST.has(relative(ROOT, file)) && scanFile(file).length === 0,
  );
  if (stale.length === 0) return;
  for (const file of stale) {
    console.error(
      `check:ui-gates: remove clean file from LEGACY_ALLOWLIST: ${relative(ROOT, file)}`,
    );
  }
  process.exit(1);
}

function main() {
  const args = process.argv.slice(2);
  const explicit = args.length > 0;
  const targets = explicit ? args.map((arg) => resolve(arg)) : DEFAULT_TARGETS;
  // Default targets include directories later redesign tasks create, so only named paths must exist.
  if (explicit) assertTargetsExist(targets);
  const scanned = targets.flatMap((target) => collectFiles(target, { explicit }));
  if (scanned.length === 0) {
    console.error('check:ui-gates: no scannable files found');
    process.exit(1);
  }
  const files = scanned.filter((file) => explicit || !LEGACY_ALLOWLIST.has(relative(ROOT, file)));
  if (!explicit) assertAllowlistIsCurrent(scanned);
  const offenders = files.flatMap(scanFile);

  for (const o of offenders) {
    console.error(`${relative(ROOT, o.file)}:${o.line}  ${o.rule}  ${o.excerpt}`);
  }
  if (offenders.length > 0) {
    console.error(
      `check:ui-gates failed: ${offenders.length} offender(s) in ${files.length} file(s)`,
    );
    process.exit(1);
  }
  console.log(`check:ui-gates passed: ${files.length} file(s) scanned`);
}

main();
