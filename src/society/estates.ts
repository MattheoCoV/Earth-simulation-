import { over } from '../modern/state';
import type { People, Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import { TICKS_PER_DAY } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import { Status, release } from './bondage';
import { isVillage } from './cohesion';
import { title } from './polity';
import { Job, countJob } from './trades';

/**
 * Ceux qui prient, ceux qui se battent, ceux qui travaillent.
 *
 * Lois du monde :
 * - quand les pillards passent et que le roi est loin, un paysan libre donne son champ à celui qui a un château. Il le cultive encore,
 *   mais il ne peut plus le quitter, et ses enfants non plus : c'est un **serf**. Il n'est à personne, sa terre l'est ;
 * - pour un seigneur, mieux vaut un serf dans sa maison, avec une famille et un champ, qu'un captif à garder : les captifs deviennent serfs ;
 * - il doit des journées sur les terres du seigneur, et ne peut ni partir ni changer de métier sans payer ;
 * - une ville à charte ne connaît pas de serfs, et ceux qui y arrivent cessent de l'être (voir charter.ts). Quand les bras manquent,
 *   le seigneur doit céder aussi (voir plague.ts).
 */
const YEAR = 360 * TICKS_PER_DAY;
/** Au plus tant d'adultes attachés à la terre : il reste toujours des paysans libres. */
const MOST = 0.6;

export function freshEstates() {
  return {
    serfs: 0,
    /** 1 : la chronique a dit que des gens s'attachent à la terre ; 2 : qu'ils sont plus nombreux que les autres. */
    serfTold: 0,
  };
}

export const isSerf = (p: People, i: number) => p.serf[i] === 1;
/** Un seigneur peut-il attacher des gens à sa terre ? */
export const manor = (t: Tribe) => !over(t, 'serfs') && t.rule === 'chef' && t.rank !== '' && !t.chartered && isVillage(t);

export function freeSerfs(p: People, t: Tribe): number {
  let n = 0;
  for (const i of p.members[t.id] ?? []) if (p.serf[i]) (p.serf[i] = 0), n++;
  t.serfs = 0;
  return n;
}

/** Deux jours sur six, il travaille pour le seigneur. */
export const boonDay = (p: People, i: number, day: number) => p.serf[i] === 1 && (Math.floor(day) + i) % 6 < 2;

/** Une fois par mois. */
export function dailyEstates(p: People, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  for (const t of p.tribes) {
    if (t.population <= 0 || (day + t.id * 29) % 30) continue;
    if (!manor(t)) {
      if (t.serfs) {
        const n = freeSerfs(p, t);
        t.serfTold = 0;
        if (n >= 5) chronicle.add(tick, `${n} serfs ${t.city ? `de ${t.city}` : `de la tribu ${t.name}`} n’ont plus de seigneur : ils sont libres, et leur champ est à eux.`, t.id);
      }
      continue;
    }
    const folk = (p.members[t.id] ?? []).filter((i) => p.alive[i]);
    const adults = folk.filter((i) => p.age[i] >= 14);
    let n = 0;
    for (const i of folk) if (p.serf[i]) n++;
    // Les captifs de guerre et les serviteurs reçoivent une cabane et un bout de champ, et n'en bougeront plus.
    for (const i of adults) if ((p.status[i] === Status.Captive || p.status[i] === Status.Debtor) && p.army[i] < 0 && rng.chance(0.06)) release(p, i), (p.serf[i] = 1), n++;
    const share = n / Math.max(1, adults.length);
    if (share < MOST && t.keep) {
      // La peur, la faim et l'impôt décident pour eux.
      const danger = t.atWar.length ? 1 : tick - t.attackedAt < 10 * YEAR ? 0.7 : 0.25;
      const poor = adults.filter((i) => !p.serf[i] && !p.job[i] && p.status[i] === Status.Free && i !== t.chief && p.army[i] < 0 && p.prestige[i] < 1);
      let give = 0.02 * poor.length * danger * (1 - share / MOST);
      while (poor.length && give > 0 && rng.chance(Math.min(1, give))) {
        const [i] = poor.splice(rng.int(poor.length), 1);
        p.serf[i] = 1;
        const mate = p.partner[i];
        if (mate >= 0 && p.tribe[mate] === t.id && !p.job[mate] && mate !== t.chief) p.serf[mate] = 1;
        give--;
        n++;
      }
    }
    t.serfs = n;
    if (!n) continue;
    t.grudge = Math.min(1, t.grudge + 0.004 * share);
    if (!t.serfTold && n >= 4) {
      t.serfTold = 1;
      const first = !p.tribes.some((o) => o !== t && o.serfTold);
      const who = folk.find((i) => p.serf[i] && p.age[i] >= 18) ?? folk.find((i) => p.serf[i])!, m = p.sex[who] === 1;
      chronicle.add(tick, first
        ? `${p.names[who]} a trop peur des pillards. ${m ? 'Il' : 'Elle'} pose ses mains entre celles de son seigneur et lui donne son champ : ${m ? 'il' : 'elle'} le cultivera encore, à l’abri du château, mais ${m ? 'il' : 'elle'} ne pourra plus jamais le quitter, et ses enfants non plus. ${m ? 'Le voilà serf' : 'La voilà serve'}.`
        : `Dans la tribu ${t.name}, des paysans donnent leur champ contre la protection du château : les voilà serfs.`, t.id);
    } else if (t.serfTold === 1 && share > 0.45) {
      t.serfTold = 2;
      chronicle.add(tick, `Chez la tribu ${t.name}, près d’un paysan sur deux est maintenant attaché à la terre. Deux jours sur six, ils travaillent celle ${title(p, t).replace(/^Le /, 'du ').replace(/^La /, 'de la ').replace(/^L’/, 'de l’')}.`, t.id);
    }
  }
}

export interface EstatesView {
  serfs: number;
  pray: number;
  fight: number;
  /** Jours de tournoi qui restent, et les gens venus jouter. */
  joust: number;
  jousters: number;
}
export const NO_ESTATES: EstatesView = { serfs: 0, pray: 0, fight: 0, joust: 0, jousters: 0 };
export const estatesView = (p: People, t: Tribe): EstatesView =>
  t.rank === '' && !t.serfs && !t.joust ? NO_ESTATES : { serfs: t.serfs, pray: countJob(p, t, Job.Priest) + countJob(p, t, Job.Monk), fight: countJob(p, t, Job.Knight) + countJob(p, t, Job.Soldier) + countJob(p, t, Job.Guard), joust: t.joust, jousters: t.jousters.length };
