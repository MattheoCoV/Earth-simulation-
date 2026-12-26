import { SHOPS } from './workshops';
import { addHomes, farmHomes } from './homes';
import type { People } from '../agents/people';
import type { Anomalies } from '../climate/anomaly';
import type { Fire } from '../climate/fire';
import { TICKS_PER_DAY } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import { witness } from './beliefs';
import { isVillage } from './cohesion';
import { tillage } from '../mind/farm';

/**
 * Ce que les catastrophes font aux tribus, et ce qu'en dit la chronique :
 * - une grande sécheresse ou un hiver terrible sur la région du camp (début, fin, ce que ça a coûté) ;
 * - un incendie qui atteint le camp : abris, réserves, champ et bêtes y passent.
 */

/** Une fois par semaine (après le climat) : début et fin des mauvaises années pour chaque tribu. */
export function tellAnomalies(p: People, anomalies: Anomalies, chronicle: Chronicle, tick: number, day: number): void {
  for (const t of p.tribes) {
    if (t.population <= 0) continue;
    const now = anomalies.at(t.campX, t.campY, day);
    // Celles qui sont finies (ou loin du camp, si la tribu est partie).
    t.hardship = t.hardship.filter((h) => {
      // Tant qu'une anomalie du même genre touche encore le camp, c'est la même épreuve.
      if (anomalies.list.some((a) => a.kind === h.kind && anomalies.strengthAt(a, t.campX, t.campY, day) > 0.08)) return true;
      const lost = t.deaths - h.deaths;
      const toll = lost > 0 ? ` Elle a coûté la vie à ${lost} ${lost > 1 ? 'personnes' : 'personne'}.` : ' Tout le monde a tenu bon.';
      chronicle.add(tick, h.kind === 'pluie' ? `Le soleil revient chez la tribu ${t.name}. On avait fini par oublier la couleur du ciel.${toll.replace('Elle a', 'Cette pluie a')}` : h.kind === 'secheresse' ? `La pluie revient enfin chez la tribu ${t.name} : la sécheresse est finie.${toll}` : `Le grand froid lâche enfin la tribu ${t.name}.${toll.replace('Elle a', 'Il a')}`, t.id);
      return false;
    });
    if (!now || t.hardship.some((h) => h.kind === now.a.kind)) continue;
    t.hardship.push({ id: now.a.id, kind: now.a.kind, deaths: t.deaths });
    if (now.a.kind === 'secheresse') {
      witness(t, 'nourriture', 0.8);
      chronicle.add(tick, `Une grande sécheresse frappe la région de la tribu ${t.name} : la pluie ne vient plus, l'herbe jaunit et le gibier s'en va.`, t.id);
    } else if (now.a.kind === 'pluie') {
      witness(t, 'nourriture', 0.6);
      // Chez qui ne sème pas, l'herbe est belle : on ne le raconte qu'une fois.
      const id = now.a.id, fields = t.field > 0 || t.tilled > 0;
      if (!fields && p.tribes.some((o) => o !== t && o.population > 0 && o.hardship.some((h) => h.id === id))) continue;
      chronicle.add(tick, `Il pleut chez la tribu ${t.name}, et cela ne s’arrête plus. ${fields ? 'Les blés se couchent dans la boue, le sel ne sèche pas, et le foin moisit.' : 'Le bois ne prend plus, et rien ne sèche.'}`, t.id);
    } else {
      witness(t, 'feu', 0.5);
      chronicle.add(tick, `Un hiver terrible s'abat sur la tribu ${t.name} : un froid comme personne n'en a connu.`, t.id);
    }
  }
}

/** Après chaque pas du feu : un incendie qui atteint un camp y détruit tout ce qui brûle. */
export function burnCamps(p: People, fire: Fire, chronicle: Chronicle, tick: number, W: number, H: number): void {
  if (!fire.active.length) return;
  for (const t of p.tribes) {
    if (t.population <= 0 || tick - t.lastBurn < 360 * TICKS_PER_DAY) continue;
    const cx = Math.floor(t.campX), cy = Math.floor(t.campY);
    let flame = 0;
    for (let dy = -1; dy <= 1; dy++) {
      const y = cy + dy;
      if (y < 0 || y >= H) continue;
      for (let dx = -1; dx <= 1; dx++) {
        const x = (((cx + dx) % W) + W) % W;
        const f = fire.flame[y * W + x] * (dx === 0 && dy === 0 ? 1 : 0.6);
        if (f > flame) flame = f;
      }
    }
    // Autour d'un village, la terre défrichée et piétinée arrête une partie des flammes, et tout le monde vient les éteindre.
    const village = isVillage(t);
    if (village) flame *= 0.85 - 0.3 * tillage(t) - Math.min(0.2, t.population / 500);
    if (flame < 0.4) continue;
    t.lastBurn = tick;
    if (village) t.lastBlaze = tick;
    const lost: string[] = [];
    if (t.shelter > 0.1) lost.push('les abris');
    if (t.granary > 0.5) lost.push('le grenier');
    if (t.hall > 0.5) lost.push(t.hallKind === 'temple' ? 'le temple' : 'la maison du chef');
    if (t.store + t.grain > 0.3) lost.push('les réserves');
    if (t.field > 0) lost.push('le champ');
    const beasts = Math.ceil(t.herd * 0.4);
    if (beasts > 0) lost.push(`${beasts} bête${beasts > 1 ? 's' : ''}`);
    addHomes(t, farmHomes(t) - t.homes); // les fermes, au loin, sont épargnées
    t.store *= 0.3;
    t.grain *= 0.3;
    t.reserved *= 0.3;
    t.granary *= 0.2;
    for (const s of SHOPS) if (t.shops[s] >= 1) t.shops[s] = 0.35;
    t.hall *= 0.2;
    t.wall *= 0.7;
    t.wood *= 0.1;
    t.field = 0;
    t.crop = 0;
    t.herd -= beasts;
    witness(t, 'feu', 1.5);
    const plural = lost.length > 1 || /^les |bêtes/.test(lost[0] ?? '');
    const what = lost.length ? ` : ${lost.length > 1 ? `${lost.slice(0, -1).join(', ')} et ${lost[lost.length - 1]}` : lost[0]} ${plural ? 'partent' : 'part'} en fumée` : '';
    chronicle.add(tick, lost.length ? `L'incendie atteint le camp de la tribu ${t.name}${what}.` : `L'incendie atteint le camp de la tribu ${t.name}, qui fuit devant les flammes.`, t.id);
  }
}
