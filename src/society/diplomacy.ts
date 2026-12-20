import { dist, leaderOf, type People, type Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import type { Chronicle } from '../events/chronicle';

/**
 * Échanges et conflits entre tribus.
 * - Troc : quand deux personnes bien disposées se croisent, celle qui a trop de peaux ou un bon outil
 *   l'échange contre de la nourriture à qui en manque. Chaque échange rapproche les deux tribus.
 * - Alliance : deux tribus très amies qui commercent deviennent alliées ; les ennemis de l'une
 *   deviennent peu à peu ceux de l'autre.
 * - Raid : une tribu qui hait sa voisine, qui a faim et dont le chef est téméraire peut attaquer
 *   son camp pour prendre ses réserves et ses bêtes. Le plus fort l'emporte, il y a des blessés.
 * - Avec le temps, sans nouvelles rencontres, rancunes et amitiés s'estompent : la paix revient.
 */

const RAID_COOLDOWN = 24 * 180;

/** Un troc entre i (tribu A) et j (tribu B), si l'un a ce qui manque à l'autre. Renvoie ce qui a été échangé. */
export function barter(p: People, i: number, j: number): string | null {
  for (const [a, b] of [
    [i, j],
    [j, i],
  ]) {
    // Une peau contre de la viande.
    if (p.hides[a] >= 2 && p.hides[b] < 1 && p.clothes[b] < 0.3 && p.provisions[b] > 0.3) {
      p.hides[a] -= 1;
      p.hides[b] += 1;
      p.provisions[b] -= 0.3;
      p.provisions[a] = Math.min(1, p.provisions[a] + 0.3);
      return 'une peau contre de la viande';
    }
    // Un outil de pierre contre de la nourriture.
    if (p.tool[a] > 0.6 && p.tool[b] < 0.05 && p.provisions[b] > 0.4 && p.kKnap[a] >= 0.3) {
      p.tool[b] = p.tool[a];
      p.tool[a] = 0.2; // on s'en refera un
      p.provisions[b] -= 0.4;
      p.provisions[a] = Math.min(1, p.provisions[a] + 0.4);
      return 'un outil de pierre contre de la nourriture';
    }
  }
  return null;
}

/** Un troc qui vient d'avoir lieu : la relation s'améliore, la chronique raconte le premier. */
export function traded(A: Tribe, B: Tribe, what: string, chronicle: Chronicle, tick: number, names: [string, string]): void {
  A.trades[B.id] = (A.trades[B.id] ?? 0) + 1;
  B.trades[A.id] = (B.trades[A.id] ?? 0) + 1;
  if (A.trades[B.id] === 1) chronicle.add(tick, `Premier troc entre les tribus ${A.name} et ${B.name} : ${names[0]} et ${names[1]} échangent ${what}.`, A.id);
}

function strength(p: People, t: Tribe): number {
  let s = 0;
  for (const i of p.members[t.id] ?? []) {
    if (p.age[i] < 15 || p.age[i] > 50 || p.health[i] < 0.4) continue;
    s += (p.sex[i] ? 1 : 0.6) * (1 + 0.5 * Math.min(1, p.tool[i] * 2)) * (0.6 + 0.6 * (1 - p.caution[i]));
  }
  return s;
}

function setRel(a: Tribe, b: Tribe, v: number) {
  const r = Math.max(-1, Math.min(1, v));
  a.relations[b.id] = r;
  b.relations[a.id] = r;
}

/** Une fois par jour : rancunes qui s'estompent, alliances, raids, paix. */
export function dailyDiplomacy(p: People, rng: Rng, chronicle: Chronicle, tick: number, W: number): void {
  const alive = p.tribes.filter((t) => t.population > 0);
  for (const A of alive) {
    for (const key in A.relations) {
      const id = Number(key);
      const B = p.tribes[id];
      if (!B || id < A.id) continue; // chaque paire une seule fois
      if (B.population <= 0) continue;
      let r = A.relations[id];
      // Sans nouvelles, on oublie peu à peu (ce qui ramène la paix… ou refroidit les amitiés).
      const allied = A.allies.includes(B.id);
      r *= allied ? 0.9995 : 0.997; // une alliance dure plus longtemps qu'une simple amitié
      if (!allied && r > 0.7 && (A.trades[B.id] ?? 0) >= 2) {
        A.allies.push(B.id);
        B.allies.push(A.id);
        chronicle.add(tick, `Les tribus ${A.name} et ${B.name} deviennent alliées.`, A.id);
      } else if (allied && r < 0.2) {
        A.allies = A.allies.filter((x) => x !== B.id);
        B.allies = B.allies.filter((x) => x !== A.id);
        chronicle.add(tick, `L'alliance entre les tribus ${A.name} et ${B.name} n'est plus qu'un souvenir.`, A.id);
      }
      if (A.atWar.includes(B.id) && r > -0.3) {
        A.atWar = A.atWar.filter((x) => x !== B.id);
        B.atWar = B.atWar.filter((x) => x !== A.id);
        chronicle.add(tick, `Les tribus ${A.name} et ${B.name} ne se battent plus : la paix revient.`, A.id);
      }
      setRel(A, B, r);
    }
    // Les ennemis de mes alliés deviennent un peu les miens.
    for (const allyId of A.allies) {
      const ally = p.tribes[allyId];
      for (const key in ally.relations) {
        const id = Number(key);
        if (id === A.id || ally.relations[id] > -0.5) continue;
        const C = p.tribes[id];
        if (C.population > 0 && A.relations[id] !== undefined) setRel(A, C, A.relations[id] - 0.003);
      }
    }
  }
  for (const A of alive) maybeRaid(p, A, alive, rng, chronicle, tick, W);
}

function maybeRaid(p: People, A: Tribe, alive: Tribe[], rng: Rng, chronicle: Chronicle, tick: number, W: number) {
  if (tick - A.lastRaid < RAID_COOLDOWN) return;
  const chief = leaderOf(p, A);
  if (chief < 0) return;
  const members = p.members[A.id] ?? [];
  let hunger = 0;
  for (const i of members) hunger += p.hunger[i];
  hunger /= Math.max(1, members.length);
  const bold = 1 - p.caution[chief];
  for (const B of alive) {
    const r = A.relations[B.id];
    if (B === A || r === undefined || r > -0.6) continue;
    if (dist(A.campX, A.campY, B.campX, B.campY, W) > 6) continue;
    const loot = B.store + B.grain + B.herd;
    const sa = strength(p, A), sb = strength(p, B);
    // On n'attaque que si l'on a faim (ou de quoi envier), que le chef ose, et qu'on ne se sent pas plus faible.
    const want = (hunger + Math.min(1, loot / Math.max(1, B.population))) * bold * Math.min(1.5, sa / Math.max(1, sb));
    if (!rng.chance(0.02 * want)) continue;
    raid(p, A, B, sa, sb, rng, chronicle, tick);
    return;
  }
}

function raid(p: People, A: Tribe, B: Tribe, sa: number, sb: number, rng: Rng, chronicle: Chronicle, tick: number) {
  A.lastRaid = tick;
  if (!A.atWar.includes(B.id)) {
    A.atWar.push(B.id);
    B.atWar.push(A.id);
  }
  setRel(A, B, -1);
  // Les défenseurs se battent chez eux : un léger avantage.
  const win = rng.chance(sa / (sa + sb * 1.2));
  const [winner, loser] = win ? [A, B] : [B, A];
  // Des blessés des deux côtés, plus chez les perdants.
  const wounds = (t: Tribe, n: number) => {
    const fighters = (p.members[t.id] ?? []).filter((i) => p.age[i] >= 15 && p.age[i] <= 50);
    const hurt: string[] = [];
    for (let k = 0; k < n && fighters.length; k++) {
      const i = fighters.splice(rng.int(fighters.length), 1)[0];
      p.health[i] -= 0.3 + rng.next() * 0.6;
      p.woundedAt[i] = tick;
      hurt.push(p.names[i]);
    }
    return hurt;
  };
  wounds(winner, rng.int(2));
  const hurt = wounds(loser, 1 + rng.int(3));
  let spoils = '';
  if (win) {
    const food = (B.store + B.grain) * 0.6;
    const beasts = Math.floor(B.herd * 0.5);
    B.store *= 0.4;
    B.grain *= 0.4;
    B.herd -= beasts;
    A.store += food;
    A.herd += beasts;
    const parts = [food > 0.3 ? 'des réserves' : '', beasts > 0 ? `${beasts} bête${beasts > 1 ? 's' : ''}` : ''].filter(Boolean);
    spoils = parts.length ? ` et emporte ${parts.join(' et ')}` : '';
  }
  chronicle.add(
    tick,
    win
      ? `La tribu ${A.name} attaque le camp de la tribu ${B.name}${spoils}. Blessés : ${hurt.join(', ')}.`
      : `La tribu ${A.name} attaque le camp de la tribu ${B.name}, mais elle est repoussée. Blessés : ${hurt.join(', ')}.`,
    A.id,
  );
}
