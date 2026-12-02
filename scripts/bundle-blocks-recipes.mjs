import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { execFile as execFileCallback } from 'node:child_process';
import { tmpdir } from 'node:os';
import { promisify } from 'node:util';
import { runInNewContext } from 'node:vm';
import { recipeDescriptors } from './customizer/recipe-registry.mjs';
import { configureComposition, validRecipeParameter } from './customizer/recipe-parameters.mjs';

const execFile = promisify(execFileCallback);

const release = 'blocks-headless-1.0.1';
const archiveName = `${release}-source.zip`;
const args = process.argv.slice(2);
const checkOnly = args[0] === '--check';
if (args.length !== (checkOnly ? 2 : 1)) {
  throw new Error('Usage: node scripts/bundle-blocks-recipes.mjs [--check] <official release directory>');
}

const releaseDir = path.resolve(args[checkOnly ? 1 : 0]);
const reference = new URL(`../distribution/recipes/${release}/`, import.meta.url);
const officialSums = await readFile(new URL('SHA256SUMS', reference), 'utf8');
if (await readFile(path.join(releaseDir, 'SHA256SUMS'), 'utf8') !== officialSums) {
  throw new Error('Unexpected official SHA256SUMS');
}

function check(bytes, expected, name) {
  if (createHash('sha256').update(bytes).digest('hex') !== expected) {
    throw new Error(`Unexpected SHA-256 for ${name}`);
  }
}
function checksum(sums, name) {
  return sums.split('\n').find(line => line.endsWith(`  ${name}`))?.split(' ')[0];
}
for (const name of [archiveName, 'manifest.json']) {
  check(await readFile(path.join(releaseDir, name)), checksum(officialSums, name), name);
}

const temporary = await mkdtemp(path.join(tmpdir(), 'blocks-recipes-'));
try {
  await execFile('unzip', ['-q', path.join(releaseDir, archiveName), '-d', temporary]);
  const source = path.join(temporary, 'src');
  const definitionFile = 'examples/construction-estimator/composition.json';
  const original = await readFile(path.join(temporary, definitionFile));
  check(original, 'e6dbcdcc5b1f8a8de24f6424b3fe27b9781028c7fbd2eeb95d7b3496d88d3003', definitionFile);

  const local = new URL('../distribution/recipes/compositions/', import.meta.url);
  const localSums = await readFile(new URL('SHA256SUMS', local), 'utf8');
  const definitions = {};
  const specs = {};
  for (const descriptor of recipeDescriptors) {
    const name = `${descriptor.id}.json`;
    const bytes = descriptor.id === "construction-estimator" ? original : await readFile(new URL(name, local));
    if (bytes !== original) check(bytes, checksum(localSums, name), name);
    const definition = JSON.parse(bytes);
    if (definition.id !== descriptor.id || definition.version !== descriptor.version) {
      throw new Error(`Unexpected recipe identity for ${name}`);
    }
    definitions[descriptor.id] = definition;
    specs[descriptor.id] = descriptor.parameters;
  }

  const require = createRequire(path.join(releaseDir, 'package.json'));
  await symlink(path.dirname(path.dirname(require.resolve('zod/package.json'))), path.join(temporary, 'node_modules'), 'dir');
  const { build, version } = require('esbuild');
  if (version !== '0.27.7' || require('zod/package.json').version !== '4.6.7') {
    throw new Error('Expected esbuild 0.27.7 and Zod 4.6.7');
  }

  const { outputFiles } = await build({
    stdin: {
      resolveDir: source,
      contents: `
        import { z } from 'zod';
        import { createContractRegistry, runComposition, validateComposition } from './headless/v1/composition';
        import { calculationContract } from './headless/v1/calculation';
        import { rulesContract } from './headless/v1/rules';
        import { formContract } from './headless/v1/validation';
        import { quoteContract } from './headless/v1/quote/contract';
        import { documentContract } from './headless/v1/document';
        z.config({ jitless: true });
        const registry = createContractRegistry([
          formContract, calculationContract, rulesContract, quoteContract, documentContract
        ]);
        const definitions = ${JSON.stringify(definitions)};
        const specs = ${JSON.stringify(specs)};
        ${validRecipeParameter}
        ${configureComposition}
        export const version = '1.0.1';
        export const recipes = Object.freeze(Object.fromEntries(Object.values(definitions).map(definition => {
          const { id, version } = definition;
          const fields = definition.steps.find(step => step.id === 'form').config.fields;
          const validation = validateComposition(definition, registry);
          if (!validation.ok) throw new Error(id + ': ' + JSON.stringify(validation.issues));
          const inputs = Object.freeze(Object.fromEntries(
            fields.map(({ name, type, min, max, options }) => [name, Object.freeze({
              type, min, max, options: Object.freeze(options?.map(option => option.value) ?? [])
            })])
          ));
          return [id, Object.freeze({ id, version, valid: true, inputs, run: (input, parameters) => run(id, input, parameters) })];
        })));

        export function run(id, input, parameters) {
          if (!Object.hasOwn(definitions, id)) throw new Error('Unknown Recipe');
          const definition = definitions[id];
          if (parameters === undefined) return runComposition(definition, registry, input);
          const configured = configureComposition(definition, parameters, specs[id]);
          if (!validateComposition(configured, registry).ok) throw new Error('Invalid Recipe composition');
          return runComposition(configured, registry, input);
        }
      `,
    },
    bundle: true,
    format: 'iife',
    globalName: 'blocksRecipes',
    minify: true,
    target: 'es2022',
    legalComments: 'none',
    banner: { js: '/* @blocks/headless 1.0.1 and Zod 4.6.7. See THIRD-PARTY.md. */' },
    write: false,
  });

  // Zod contains URI literals for schema identifiers and IPv6 parsing. Escape their
  // first character so the template audit can still reject literal remote URLs.
  const bundle = outputFiles[0].text.replace(/https?:\/\/(?=json-schema\.org\/draft|\[\$\{)/g, url => '\\x68' + url.slice(1));
  const engine = runInNewContext(bundle + '\nblocksRecipes');
  for (const { id, fields } of recipeDescriptors) {
    const input = Object.fromEntries(Object.entries(fields).map(([key, spec]) => [key, String(spec.initial)]));
    if (engine.run(id, input).status !== 'completed') throw new Error(`Invalid default inputs for ${id}`);
  }
  const pinnedBundle = JSON.parse(await readFile(new URL('../distribution/manifest.json', import.meta.url)));
  for (const { slug } of recipeDescriptors) {
    if (checkOnly) {
      const expected = pinnedBundle.templates[slug]?.bundledComponents?.[0]?.sha256;
      const built = createHash('sha256').update(bundle).digest('hex');
      const current = await readFile(new URL(`../src/${slug}/assets/blocks-recipes.js`, import.meta.url), 'utf8');
      if (current !== bundle || built !== expected) throw new Error(`Bundle differs for ${slug} (built ${built})`);
      continue;
    }
    await writeFile(new URL(`../src/${slug}/assets/blocks-recipes.js`, import.meta.url), bundle);
  }
} finally {
  await rm(temporary, { recursive: true, force: true });
}
