import { defineConfig } from 'vite';
import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';

function offlineApp() {
  return {
    name: 'offline-app',
    apply: 'build',
    async writeBundle({ dir }) {
      const files = (await readdir(dir, { recursive: true, withFileTypes: true }))
        .filter(entry => entry.isFile() && entry.name !== 'sw.js')
        .map(entry => relative(dir, join(entry.parentPath, entry.name)).replaceAll('\\', '/'))
        .sort();
      const worker = await readFile(new URL('./pwa/sw.js', import.meta.url), 'utf8');
      const hash = createHash('sha256').update(worker);
      for (const file of files) hash.update(file).update(await readFile(join(dir, file)));
      const version = hash.digest('hex').slice(0, 16);
      await writeFile(join(dir, 'sw.js'),
        `const BUILD_VERSION = ${JSON.stringify(version)};\nconst BUILD_FILES = ${JSON.stringify(files)};\n${worker}`);
    },
  };
}

export default defineConfig({
  optimizeDeps: { exclude: ['three'] },
  plugins: [offlineApp()],
});
