import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const defaultBase = 'https://blocks.elyvan-platform.workers.dev/downloads/headless/1.0.1/';
const reference = new URL('../distribution/recipes/blocks-headless-1.0.1/', import.meta.url);
const files = ['SHA256SUMS', 'manifest.json', 'blocks-headless-1.0.1.tgz', 'blocks-headless-1.0.1-source.zip'];
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

export class Blocked extends Error {}

/** Verifies release files already present in `dir`. Returns measured hashes; throws on mismatch, Blocked when files are absent. */
export async function verifyReleaseDir(dir) {
  const pinned = await readFile(new URL('SHA256SUMS', reference), 'utf8');
  const sums = new Map(pinned.split('\n').filter(Boolean).map(line => line.split(/\s+/).reverse()));
  const measured = {};
  const missing = [];
  for (const name of files) {
    let bytes;
    try { bytes = await readFile(path.join(dir, name)); } catch { missing.push(name); continue; }
    measured[name] = sha256(bytes);
    if (name === 'SHA256SUMS') {
      if (bytes.toString('utf8') !== pinned) throw new Error('SHA256SUMS differs from the pinned file');
    } else if (measured[name] !== sums.get(name)) {
      throw new Error(`Unexpected SHA-256 for ${name}`);
    }
    if (name === 'manifest.json') {
      const manifest = JSON.parse(bytes);
      if (manifest.name !== '@blocks/headless' || manifest.version !== '1.0.1'
        || manifest.apiGeneration !== 'v1' || manifest.license !== 'MIT') {
        throw new Error('Unexpected manifest identity');
      }
    }
  }
  if (missing.length) {
    throw new Blocked(`BLOQUEADO: ficheiros da release em falta (${missing.join(', ')}). Ação: descarregar os artefactos de ${defaultBase} para o diretório indicado.`);
  }
  return measured;
}

async function fetchRelease(base, dir) {
  const root = base.endsWith('/') ? base : base + '/';
  for (const name of files) {
    let response;
    try { response = await fetch(new URL(name, root), { redirect: 'error', signal: AbortSignal.timeout(30_000) }); }
    catch (error) { throw new Blocked(`BLOQUEADO: endpoint ${root}${name} inacessível (${error.cause?.message ?? error.message}). Ação: liberar o domínio no proxy, executar numa máquina com acesso ou fornecer --dir com os ficheiros obtidos e o comprovativo da origem.`); }
    if (!response.ok) throw new Blocked(`BLOQUEADO: endpoint ${root}${name} inacessível (HTTP ${response.status}). Ação: liberar o domínio no proxy, executar numa máquina com acesso ou fornecer --dir com os ficheiros obtidos e o comprovativo da origem.`);
    await writeFile(path.join(dir, name), Buffer.from(await response.arrayBuffer()));
  }
}

async function main(argv) {
  const option = name => argv.includes(name) ? argv[argv.indexOf(name) + 1] : undefined;
  let dir = option('--dir');
  let temporary;
  try {
    if (!dir) {
      temporary = dir = await mkdtemp(path.join(tmpdir(), 'blocks-release-'));
      await fetchRelease(option('--fetch') ?? defaultBase, dir);
    }
    const result = { checkedAt: new Date().toISOString(), source: option('--dir') ? 'dir' : option('--fetch') ?? defaultBase, sha256: await verifyReleaseDir(dir) };
    const out = option('--out');
    const text = JSON.stringify(result, null, 2) + '\n';
    if (out) await writeFile(out, text); else process.stdout.write(text);
    return 0;
  } catch (error) {
    console.error(error.message);
    return error instanceof Blocked ? 2 : 1;
  } finally {
    if (temporary) await rm(temporary, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await main(process.argv.slice(2));
}
