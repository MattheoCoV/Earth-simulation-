/// <reference types="vitest/config" />
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { type Plugin, defineConfig } from 'vite';

/** Écrit sw.js, qui garde le jeu sur l'appareil : il lui faut la liste des fichiers du site, une fois tous construits. */
function offline(): Plugin {
  let dist = 'dist';
  return {
    name: 'hors-ligne',
    apply: 'build',
    configResolved: (c) => void (dist = c.build.outDir),
    closeBundle() {
      const all = readdirSync(dist, { recursive: true, withFileTypes: true })
        .filter((f) => f.isFile())
        .map((f) => relative(dist, join(f.parentPath, f.name)).split(sep).join('/'))
        .filter((f) => f !== 'sw.js')
        .sort();
      // Les planètes toutes prêtes pèsent plusieurs millions d'octets : elles se gardent quand on les ouvre.
      const files = all.filter((f) => !f.endsWith('.planete')), planets = all.filter((f) => f.endsWith('.planete'));
      const hash = createHash('sha256');
      for (const f of files) hash.update(f).update(readFileSync(join(dist, f)));
      const source = readFileSync('src/sw.js', 'utf8')
        .replace('__VERSION__', hash.digest('hex').slice(0, 12))
        .replace('__FILES__', JSON.stringify(files.map((f) => (f === 'index.html' ? './' : f))))
        .replace('__PLANETS__', JSON.stringify(planets));
      writeFileSync(join(dist, 'sw.js'), source);
    },
  };
}

// base relative : le site fonctionne aussi bien à la racine qu'à l'adresse
// GitHub Pages du dépôt (https://<compte>.github.io/<dépôt>/).
export default defineConfig({
  base: './',
  worker: { format: 'es' },
  plugins: [offline()],
  // La vue 3D (Three.js) est un fichier à part, chargé seulement quand on l'ouvre : sa taille est attendue.
  // Deux pages : la planète, et le mode Conquête.
  build: { target: 'es2022', chunkSizeWarningLimit: 800, rolldownOptions: { input: ['index.html', 'conquete.html'] } },
  // Beaucoup d'essais font vivre une planète entière pendant un an : 3 s ici, plus de 5 s sur la machine de GitHub quand elle est chargée.
  test: { testTimeout: 20_000 },
});
