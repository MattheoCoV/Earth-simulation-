import { dist, type Tribe } from '../agents/people';
import type { Simulation } from '../core/simulation';
import { hastenThaw, startIce } from '../climate/iceage';
import { TICKS_PER_DAY } from '../core/time';
import { dreamOf } from '../mind/inventions';
import { witness } from './beliefs';
import { atWar, endWar, remember } from './diplomacy';

/**
 * Agir sur la nature, jamais sur les gens : on fait tomber la pluie ou la foudre, on envoie un rêve,
 * mais personne n'obéit. Ce que les tribus en font dépend d'elles, comme pour tout le reste.
 * Chaque geste coûte du souffle (voir deeds.ts).
 */
export type PowerId = 'pluie' | 'gibier' | 'guerison' | 'reve' | 'paix' | 'foudre' | 'secheresse' | 'froid' | 'glace';
export interface PowerDef {
  id: PowerId;
  name: string;
  about: string;
  icon: string;
  cost: number;
  /** Rayon touché, en cases (0 : la tribu la plus proche). */
  radius: number;
  tone: 'doux' | 'rude';
}

export const POWERS: PowerDef[] = [
  { id: 'pluie', name: 'Pluie douce', about: 'Éteint les feux, fait reverdir, met fin à une sécheresse ou à un grand froid.', icon: 'cloud-rain', cost: 2, radius: 6, tone: 'doux' },
  { id: 'gibier', name: 'Troupeaux', about: 'Le gibier revient en nombre et les plantes portent des fruits.', icon: 'paw-print', cost: 2, radius: 5, tone: 'doux' },
  { id: 'guerison', name: 'Guérison', about: 'La fièvre quitte une tribu, et chacun reprend des forces.', icon: 'heart-pulse', cost: 3, radius: 0, tone: 'doux' },
  { id: 'reve', name: 'Rêve', about: 'Quelqu’un rêve d’une chose que sa tribu était prête à trouver.', icon: 'moon', cost: 4, radius: 0, tone: 'doux' },
  { id: 'paix', name: 'Signe de paix', about: 'Une tribu en guerre baisse les armes, ou pardonne à une voisine.', icon: 'handshake', cost: 3, radius: 0, tone: 'doux' },
  { id: 'foudre', name: 'Foudre', about: 'Met le feu là où c’est sec. Une tribu qui n’a pas le feu peut l’y prendre.', icon: 'zap', cost: 1, radius: 1, tone: 'rude' },
  { id: 'secheresse', name: 'Sécheresse', about: 'Des mois sans pluie sur toute une région.', icon: 'thermometer-sun', cost: 1, radius: 12, tone: 'rude' },
  { id: 'froid', name: 'Grand froid', about: 'Un hiver terrible sur toute une région.', icon: 'thermometer-snowflake', cost: 1, radius: 12, tone: 'rude' },
  { id: 'glace', name: 'Âge de glace', about: 'Quarante ans de froid sur toute la planète. Le refaire pendant qu’il dure amène le dégel.', icon: 'mountain-snow', cost: 8, radius: 60, tone: 'rude' },
];
export const POWER = new Map(POWERS.map((p) => [p.id, p]));

/** Ce qui s'est passé : le geste a-t-il réussi, et ce qu'on en dit à la personne qui joue. */
export interface PowerResult {
  id: PowerId;
  ok: boolean;
  text: string;
  x: number;
  y: number;
}

/** Au-delà, une tribu est trop loin de l'endroit touché. */
const REACH = 8;

function nearest(s: Simulation, x: number, y: number, within: number): Tribe | null {
  let best: Tribe | null = null, bestD = within;
  for (const t of s.people.tribes) {
    if (t.population <= 0) continue;
    const d = dist(t.campX, t.campY, x, y, s.world.width);
    if (d <= bestD) (best = t), (bestD = d);
  }
  return best;
}

function tilesAround(s: Simulation, x: number, y: number, r: number, each: (i: number, near: number) => void): void {
  const { width: W, height: H, elevation } = s.world;
  const cx = Math.floor(x), cy = Math.floor(y);
  for (let dy = -r; dy <= r; dy++) {
    const yy = cy + dy;
    if (yy < 0 || yy >= H) continue;
    for (let dx = -r; dx <= r; dx++) {
      const d = Math.hypot(dx, dy);
      if (d > r) continue;
      const i = yy * W + ((((cx + dx) % W) + W) % W);
      if (elevation[i] >= 0) each(i, 1 - d / (r + 1));
    }
  }
}

/** Fait un geste à cet endroit. Le souffle n'est pris que si quelque chose s'est vraiment passé. */
export function usePower(s: Simulation, id: PowerId, x: number, y: number): PowerResult {
  const r = act(s, id, x, y);
  if (r.ok && s.trial) s.trial.gestures++;
  return r;
}

function act(s: Simulation, id: PowerId, x: number, y: number): PowerResult {
  const def = POWER.get(id)!;
  const no = (text: string): PowerResult => ({ id, ok: false, text, x, y });
  if (s.breath < def.cost) return no('Pas assez de souffle.');
  const { people: p, climate, fire, chronicle, tick } = s;
  const day = tick / TICKS_PER_DAY;
  // Celui-là touche toute la planète, où que l'on pose le doigt.
  if (id === 'glace') {
    const ice = s.ice && !s.ice.over ? s.ice : null;
    if (ice && s.trial?.id === 'hiver' && s.trial.state === 'cours') return no('Dans ce défi, le froid ira jusqu’au bout.');
    if (ice && !hastenThaw(ice, day)) return no('Le dégel a déjà commencé.');
    if (!ice) startIce(s, day);
    s.breath -= def.cost;
    return { id, ok: true, text: ice ? 'Le dégel commence.' : 'Le froid descend des pôles. Il mettra dix ans à s’installer.', x, y };
  }
  const t = nearest(s, x, y, def.radius || REACH);
  if (!def.radius && !t) return no('Aucune tribu près d’ici.');
  let land = 0;
  if (def.radius) tilesAround(s, x, y, def.radius, () => land++);
  if (def.radius && !land) return no('Il n’y a que la mer ici.');
  const done = (text: string): PowerResult => {
    s.breath -= def.cost;
    return { id, ok: true, text, x, y };
  };
  const tell = (text: string) => chronicle.add(tick, text, t ? t.id : -1);

  switch (id) {
    case 'pluie': {
      const ended = s.anomalies.calm(x, y, def.radius, day);
      tilesAround(s, x, y, def.radius, (i, near) => {
        fire.douse(i);
        climate.plants[i] += (1 - climate.plants[i]) * 0.5 * near * (climate.temperature[i] > 3 ? 1 : 0);
      });
      if (t) {
        witness(t, 'nourriture', ended ? 1 : 0.4);
        tell(ended ? `Le ciel change d'un coup au-dessus de la tribu ${t.name} : l'épreuve touche à sa fin, et personne ne sait qui remercier.` : `Une pluie douce, que rien n'annonçait, tombe trois jours sur le pays de la tribu ${t.name}.`);
      }
      return done(ended ? 'La mauvaise saison prend fin.' : 'La pluie tombe, tout reverdit.');
    }
    case 'gibier': {
      tilesAround(s, x, y, def.radius, (i, near) => {
        climate.game[i] = Math.max(climate.game[i], Math.min(1, 0.45 + 0.55 * near) * (s.world.game[i] > 20 ? 1 : 0.4));
        climate.plants[i] = Math.max(climate.plants[i], climate.snow[i] > 0.2 ? 0 : 0.6 * near + 0.3);
      });
      if (t) {
        witness(t, 'nourriture', 0.6);
        tell(`Des bêtes par centaines traversent le pays de la tribu ${t.name}. Les anciens n'en avaient jamais vu autant.`);
      }
      return done('Les troupeaux arrivent.');
    }
    case 'guerison': {
      let sick = 0, weak = 0;
      const members = (p.members[t!.id] ?? []).filter((i) => p.alive[i]);
      for (const i of members) {
        if (p.sick[i] > 0) sick++;
        else if (p.health[i] < 0.6) weak++;
      }
      if (!sick && !weak) return no(`Tout le monde va bien dans la tribu ${t!.name}.`);
      for (const i of members) {
        if (p.sick[i] > 0) p.sick[i] = 0.01;
        p.health[i] = Math.max(p.health[i], 0.85);
      }
      witness(t!, 'ancetres', 0.8);
      tell(sick ? `Au matin, les malades de la tribu ${t!.name} se lèvent et demandent à manger. On cherche encore pourquoi.` : `Un repos profond prend la tribu ${t!.name}, et les plus faibles retrouvent leurs forces.`);
      return done(sick ? `${sick} malade${sick > 1 ? 's' : ''} guéri${sick > 1 ? 's' : ''}.` : 'Les plus faibles reprennent des forces.');
    }
    case 'reve': {
      const what = dreamOf(p, t!, s.world, climate, s.rng, chronicle, tick);
      if (!what) return no(`Personne n’est prêt à comprendre un rêve dans la tribu ${t!.name}. Il lui manque des savoirs plus simples.`);
      witness(t!, 'ancetres', 0.5);
      return done(`La tribu ${t!.name} découvre : ${what}.`);
    }
    case 'paix': {
      const near = p.tribes.filter((o) => o !== t && o.population > 0 && t!.relations[o.id] !== undefined);
      // Le signe vaut pour tous ceux que la tribu combat : des alliés entrent souvent dans la même guerre.
      const foes = near.filter((o) => atWar(t!, o));
      const others = foes.length ? foes : near.sort((a, b) => t!.relations[a.id] - t!.relations[b.id]).slice(0, 1);
      if (!others.length) return no(`La tribu ${t!.name} n’a encore rencontré personne.`);
      const why = 'nous avons vu le même signe dans le ciel';
      for (const o of others) {
        if (foes.length) endWar(t!, o, tick);
        remember(t!, o, 'signe', 0.6, why, tick);
        remember(o, t!, 'signe', 0.6, why, tick);
      }
      const names = [...others.slice(1), t!].map((o) => o.name).join(', ') + ` et ${others[0].name}`;
      tell(foes.length
        ? `Un arc-en-ciel double se pose entre les camps. Les tribus ${names} y voient un signe, et baissent les armes.`
        : `La même étoile tombe devant les tribus ${names}. On se parle, pour une fois, d'autre chose que de ses griefs.`);
      return done(foes.length ? `${names} font la paix.` : `${names} se rapprochent.`);
    }
    case 'foudre': {
      let best = -1, bestDry = 0.02;
      tilesAround(s, x, y, 1, (i) => {
        const v = fire.fuel(i) * (0.2 + fire.dryness[i]);
        if (v > bestDry) (best = i), (bestDry = v);
      });
      if (best < 0) return no('Rien ne peut brûler ici.');
      fire.ignite(best, true);
      if (!fire.flame[best]) return no('Le feu n’a pas pris.');
      const by = nearest(s, x, y, 4);
      if (by) {
        witness(by, 'feu', 1);
        chronicle.add(tick, `La foudre tombe d'un ciel presque clair, tout près du camp de la tribu ${by.name}.`, by.id);
      }
      return done('La foudre tombe.');
    }
    case 'secheresse':
    case 'froid':
      s.anomalies.summon(id, x, y, day);
      return done(id === 'secheresse' ? 'La pluie s’arrête sur toute la région.' : 'Le froid descend sur toute la région.');
  }
}
