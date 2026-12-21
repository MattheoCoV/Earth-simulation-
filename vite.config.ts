import { defineConfig } from 'vite';

// base relative : le site fonctionne aussi bien à la racine qu'à l'adresse
// GitHub Pages du dépôt (https://<compte>.github.io/<dépôt>/).
export default defineConfig({
  base: './',
  worker: { format: 'es' },
  // La vue 3D (Three.js) est un fichier à part, chargé seulement quand on l'ouvre : sa taille est attendue.
  build: { target: 'es2022', chunkSizeWarningLimit: 800 },
});
