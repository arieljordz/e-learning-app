import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const WORKER = 'sw.js';

/** Tell the service worker in `dir` which files the build has, and its version. */
export function addBuildToServiceWorker(dir) {
  const names = readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(dir, path.join(entry.parentPath, entry.name)))
    .map((name) => name.split(path.sep).join('/'))
    .sort();

  const hash = createHash('sha256');
  for (const name of names) hash.update(name).update(readFileSync(path.join(dir, name)));

  const build = {
    version: hash.digest('hex').slice(0, 16),
    files: names.filter((name) => name !== WORKER).map((name) => `/${name}`),
  };
  const worker = path.join(dir, WORKER);
  writeFileSync(worker, `self.BUILD = ${JSON.stringify(build)};\n${readFileSync(worker, 'utf8')}`);
}

/** Vite plugin: runs once the build, including the files from public/, is written. */
export function serviceWorkerBuild() {
  let outDir;
  return {
    name: 'service-worker-build',
    apply: 'build',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    writeBundle() {
      addBuildToServiceWorker(outDir);
    },
  };
}
