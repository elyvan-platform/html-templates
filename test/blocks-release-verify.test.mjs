import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { Blocked, verifyReleaseDir } from "../scripts/verify-blocks-release.mjs";

const pinned = "distribution/recipes/blocks-headless-1.0.1";
const script = "scripts/verify-blocks-release.mjs";
const run = args => new Promise(resolve => execFile(process.execPath, [script, ...args],
  (error, stdout, stderr) => resolve({ code: error?.code ?? 0, stdout, stderr })));

async function copy(t) {
  const dir = await mkdtemp(path.join(tmpdir(), "blocks-verify-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await cp(pinned, dir, { recursive: true });
  return dir;
}

test("ficheiros presentes passam, tgz e ZIP ausentes são bloqueio e não sucesso", async t => {
  const dir = await copy(t);
  await assert.rejects(verifyReleaseDir(dir), error => error instanceof Blocked && /BLOQUEADO.*tgz/.test(error.message));
});

test("SHA256SUMS adulterado falha", async t => {
  const dir = await copy(t);
  await writeFile(path.join(dir, "SHA256SUMS"), (await readFile(path.join(dir, "SHA256SUMS"), "utf8")).replace("1f8859", "000000"));
  await assert.rejects(verifyReleaseDir(dir), /SHA256SUMS/);
});

test("manifesto alterado falha", async t => {
  const dir = await copy(t);
  const file = path.join(dir, "manifest.json");
  await writeFile(file, (await readFile(file, "utf8")).replace('"1.0.1"', '"1.0.2"'));
  await assert.rejects(verifyReleaseDir(dir), /manifest\.json/);
});

test("endpoint inacessível (403 em loopback) termina com código 2 e BLOQUEADO", async t => {
  const server = createServer((_, response) => { response.statusCode = 403; response.end(); });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const { code, stderr } = await run(["--fetch", `http://127.0.0.1:${server.address().port}/`]);
  assert.equal(code, 2);
  assert.match(stderr, /BLOQUEADO.*HTTP 403.*Ação/);
});
