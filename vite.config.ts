import { defineConfig } from 'vite';

// base relative : le site fonctionne aussi bien à la racine qu'à l'adresse
// GitHub Pages du dépôt (https://<compte>.github.io/<dépôt>/).
export default defineConfig({
  base: './',
  worker: { format: 'es' },
  build: { target: 'es2022' },
});
