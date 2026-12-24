# Earth simulation

Simulateur d'une civilisation qui naît et évolue toute seule, sur une planète inspirée de la Terre. Voir [PLAN.md](PLAN.md).

## Lancer en local

```bash
npm install
npm run dev     # ouvre http://localhost:5173
npm test        # tests
npm run build   # version de production dans dist/
```

Raccourcis clavier : `Espace` pause/reprise, `1` à `4` vitesses, `+` et `-` zoom, `Échap` quitter le cinéma ou les pouvoirs.

## Organisation

- `src/core/` : graine aléatoire, calendrier, simulation (sans dépendance au navigateur)
- `src/worker/` : la simulation tourne dans un Web Worker pour garder l'écran fluide
- `src/render/` : dessin
- `src/ui/` : interface

Le rythme du temps se règle dans `src/core/time.ts` (`REAL_SECONDS_PER_LIFE`).
