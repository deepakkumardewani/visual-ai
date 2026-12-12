#!/usr/bin/env node
/**
 * Syncs packages/shared/src/models/models.schema.json from each model's public Replicate
 * schema page. Reads public HTML only: no token, no predictions, no paid calls.
 *
 * Usage:
 *   node scripts/sync-model-schemas.mjs                 sync every MODEL_REGISTRY key
 *   node scripts/sync-model-schemas.mjs --model <KEY>   sync one model (use after onboarding it)
 *   node scripts/sync-model-schemas.mjs --check         diff without writing; exit 1 on drift
 *
 * Hand-set `ourParam` mappings (our field name -> Replicate input) are preserved on re-sync.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REGISTRY_PATH = resolve(ROOT, 'packages/shared/src/models/registry.ts');
const SCHEMA_PATH = resolve(ROOT, 'packages/shared/src/models/models.schema.json');

const REPLICATE_ORIGIN = 'https://replicate.com';
const PROPS_SCRIPT_RE =
  /<script id="react-component-props-[^"]*" type="application\/json">([\s\S]*?)<\/script>/g;
/** Pause between page reads so a full sync stays polite to the public site. */
const REQUEST_GAP_MS = 400;
const EXIT_DRIFT = 1;
const EXIT_ERROR = 2;

/** Registry keys with their replicate ids, read from source so no TS runtime is needed. */
function readRegistryModels() {
  const registrySource = readFileSync(REGISTRY_PATH, 'utf8');
  // Skip helper tables (FIXED_INPUTS) that share the key names but carry no replicateId.
  const source = registrySource.slice(registrySource.indexOf('export const MODEL_REGISTRY'));
  const entryRe = /^ {2}([A-Z][A-Z0-9_]+): (?:\{|mediaModel\()[\s\S]*?replicateId:\s*'([^']+)'/gm;
  return [...source.matchAll(entryRe)].map(([, key, replicateId]) => ({ key, replicateId }));
}

/** Public schema page for a model; a pinned version hash uses that version's own page. */
function schemaSourceUrl(replicateId) {
  const [slug, version] = replicateId.split(':');
  return version
    ? `${REPLICATE_ORIGIN}/${slug}/versions/${version}/api`
    : `${REPLICATE_ORIGIN}/${slug}/api/schema`;
}

function findInputSchema(node) {
  if (!node || typeof node !== 'object') return undefined;
  const input = node.components?.schemas?.Input;
  if (input?.properties) return input;
  for (const child of Object.values(node)) {
    const found = findInputSchema(child);
    if (found) return found;
  }
  return undefined;
}

/** The model has no public schema page (removed or renamed on Replicate). */
class SchemaPageMissingError extends Error {
  constructor(url) {
    super(`${url} answered 404`);
  }
}

async function fetchInputSchema(url) {
  const response = await fetch(url);
  if (response.status === 404) throw new SchemaPageMissingError(url);
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  const html = await response.text();
  for (const [, json] of html.matchAll(PROPS_SCRIPT_RE)) {
    const input = findInputSchema(JSON.parse(json));
    if (input) return input;
  }
  throw new Error(`${url} has no components.schemas.Input`);
}

const orNull = (value) => (value === undefined ? null : value);

function describeInput(name, prop, requiredNames) {
  // Dereferenced schemas wrap shared enums in `allOf`.
  const resolved = { ...(prop.allOf?.[0] ?? {}), ...prop };
  const type =
    resolved.type === 'array' && resolved.items?.type
      ? `array<${resolved.items.type}>`
      : (resolved.type ?? null);
  return {
    name,
    type,
    required: requiredNames.has(name),
    default: orNull(resolved.default),
    enum: orNull(resolved.enum),
    min: orNull(resolved.minimum),
    max: orNull(resolved.maximum),
    description: orNull(resolved.description),
    ourParam: null,
  };
}

const orderOf = (prop) => prop['x-order'] ?? Number.MAX_SAFE_INTEGER;

function describeInputs(inputSchema) {
  const requiredNames = new Set(inputSchema.required ?? []);
  return Object.entries(inputSchema.properties)
    .sort(([, a], [, b]) => orderOf(a) - orderOf(b))
    .map(([name, prop]) => describeInput(name, prop, requiredNames));
}

/** Carries hand-set `ourParam` mappings from the committed entry onto fresh inputs. */
function mergeOurParams(freshInputs, previousInputs = []) {
  const mapped = new Map(previousInputs.map((input) => [input.name, input.ourParam]));
  return freshInputs.map((input) => ({ ...input, ourParam: mapped.get(input.name) ?? null }));
}

/** Entry for a model whose schema page is gone: kept so every registry key has a row. */
function unavailableEntry({ replicateId }, previous, today) {
  return {
    replicateId,
    schemaSource: schemaSourceUrl(replicateId),
    fetchedOn: previous?.schemaUnavailable ? previous.fetchedOn : today,
    schemaUnavailable: true,
    inputs: [],
  };
}

async function buildEntry(model, previous, today) {
  const { replicateId } = model;
  const schemaSource = schemaSourceUrl(replicateId);
  let inputSchema;
  try {
    inputSchema = await fetchInputSchema(schemaSource);
  } catch (error) {
    if (error instanceof SchemaPageMissingError) return unavailableEntry(model, previous, today);
    throw error;
  }
  const inputs = mergeOurParams(describeInputs(inputSchema), previous?.inputs);
  const unchanged =
    previous &&
    previous.replicateId === replicateId &&
    previous.schemaSource === schemaSource &&
    JSON.stringify(previous.inputs) === JSON.stringify(inputs);
  return { replicateId, schemaSource, fetchedOn: unchanged ? previous.fetchedOn : today, inputs };
}

function readCommitted() {
  try {
    return JSON.parse(readFileSync(SCHEMA_PATH, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return {};
    throw error;
  }
}

function parseArgs(argv) {
  const modelIndex = argv.indexOf('--model');
  return {
    check: argv.includes('--check'),
    modelKey: modelIndex === -1 ? null : argv[modelIndex + 1],
  };
}

function selectModels(registryModels, modelKey) {
  if (!modelKey) return registryModels;
  const model = registryModels.find((entry) => entry.key === modelKey);
  if (!model) throw new Error(`"${modelKey}" is not a MODEL_REGISTRY key`);
  return [model];
}

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

async function main() {
  const { check, modelKey } = parseArgs(process.argv.slice(2));
  const registryModels = readRegistryModels();
  const committed = readCommitted();
  const today = new Date().toISOString().slice(0, 10);
  const next = { ...committed };
  const drift = [];

  const failures = [];
  for (const model of selectModels(registryModels, modelKey)) {
    try {
      const entry = await buildEntry(model, committed[model.key], today);
      if (JSON.stringify(entry) !== JSON.stringify(committed[model.key])) drift.push(model.key);
      next[model.key] = entry;
    } catch (error) {
      failures.push(`${model.key}: ${error.message}`);
    }
    await sleep(REQUEST_GAP_MS);
  }
  if (failures.length > 0) {
    console.error(
      `Could not read ${failures.length} schema page(s):\n${failures.map((f) => `  - ${f}`).join('\n')}`,
    );
  }

  const registryKeys = new Set(registryModels.map((model) => model.key));
  const orphaned = Object.keys(committed).filter((key) => !registryKeys.has(key));
  const ordered = Object.fromEntries(
    registryModels.filter((model) => next[model.key]).map((model) => [model.key, next[model.key]]),
  );

  if (check) {
    const problems = [
      ...drift.map((key) => `${key}: differs from Replicate`),
      ...orphaned.map((key) => `${key}: not in MODEL_REGISTRY`),
    ];
    if (problems.length > 0) {
      console.error(`models.schema.json drift:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
    }
    // Unreadable pages mean the check is inconclusive, so never report success.
    if (failures.length > 0) process.exit(EXIT_ERROR);
    if (problems.length > 0) process.exit(EXIT_DRIFT);
    return console.log('models.schema.json is up to date.');
  }

  writeFileSync(SCHEMA_PATH, `${JSON.stringify(ordered, null, 2)}\n`);
  console.log(
    `Wrote ${Object.keys(ordered).length} models (${drift.length} changed): ${SCHEMA_PATH}`,
  );
  // Successes are written above; a failed model keeps its stale entry, so signal it.
  if (failures.length > 0) process.exit(EXIT_ERROR);
}

main().catch((error) => {
  console.error(error);
  process.exit(EXIT_ERROR);
});
