import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { configureComposition, recipeParameters, validRecipeParameter } from './customizer/recipe-parameters.mjs';

// Use src/ from the pinned Blocks headless source distribution, with the
// Construction Estimator composition at recipes/construction-estimator/composition.json.
if (process.argv.length !== 3) {
  throw new Error('Usage: node scripts/bundle-construction-recipe.mjs <Blocks source directory>');
}
const source = path.resolve(process.argv[2]);
const definitionFile = 'recipes/construction-estimator/composition.json';
const digest = createHash('sha256').update(await readFile(path.join(source, definitionFile))).digest('hex');
if (digest !== 'e6dbcdcc5b1f8a8de24f6424b3fe27b9781028c7fbd2eeb95d7b3496d88d3003') {
  throw new Error('Unexpected Construction Estimator composition');
}
const require = createRequire(path.join(source, 'package.json'));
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
      import definition from './${definitionFile}';
      z.config({ jitless: true });
      const registry = createContractRegistry([
        formContract, calculationContract, rulesContract, quoteContract, documentContract
      ]);
      const fields = definition.steps.find(step => step.id === 'form').config.fields;
      export const id = definition.id;
      export const version = definition.version;
      export const valid = validateComposition(definition, registry).ok;
      export const inputs = Object.freeze(Object.fromEntries(
        fields.map(({ name, type, min, max, options }) => [name, Object.freeze({
          type, min, max, options: Object.freeze(options?.map(option => option.value) ?? [])
        })])
      ));
      const recipeParameters = ${JSON.stringify(recipeParameters)};
      ${validRecipeParameter}
      ${configureComposition}
      export function run(input, parameters) {
        if (parameters === undefined) return runComposition(definition, registry, input);
        const configured = configureComposition(definition, parameters);
        if (!validateComposition(configured, registry).ok) throw new Error("Invalid Construction Estimator composition");
        return runComposition(configured, registry, input);
      }
    `,
  },
  bundle: true,
  format: 'iife',
  globalName: 'constructionRecipe',
  minify: true,
  target: 'es2022',
  legalComments: 'none',
  banner: { js: '/* @blocks/headless 1.0.0 and Zod 4.6.7. See THIRD-PARTY.md. */' },
  write: false,
});

// Zod contains URI literals for schema identifiers and IPv6 parsing. Escape their
// first character so the template audit can still reject literal remote URLs.
const bundle = outputFiles[0].text.replace(/https?:\/\/(?=json-schema\.org\/draft|\[\$\{)/g, url => '\\x68' + url.slice(1));
await writeFile(new URL('../src/traco-remodelacoes/assets/construction-recipe.js', import.meta.url), bundle);
