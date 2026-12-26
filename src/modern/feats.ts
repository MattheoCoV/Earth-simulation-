import type { People, Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import type { Chronicle } from '../events/chronicle';
import { honor } from '../society/prestige';
import type { Craft, EdificeId, Stuff, TechId } from './ids';
import { buildingsOf, craftOf, useOf } from './state';

/**
 * Les exploits : ce que l'on fait une seule fois, parce que quelqu'un doit être le premier.
 * Il faut les technologies, parfois un bâtiment qui tourne, de quoi payer, et une personne qui accepte d'essayer.
 */
export interface Feat {
  id: string;
  title: string;
  needs: TechId[];
  has?: EdificeId;
  uses?: Partial<Record<Stuff, number>>;
  by?: Craft[];
  /** Chance par mois quand tout est prêt. */
  odds: number;
  fame: string;
  tale: (w: string, c: string, il: (m: string, f: string) => string) => string;
}
export const FEATS: Feat[] = [
  {
    id: 'ascension', title: 'Monter au ciel', needs: ['montgolfiere'], odds: 0.08, fame: 'est monté au ciel dans un ballon',
    tale: (w, c, il) => `Après le mouton, le canard et le coq, c’est au tour de quelqu’un. ${w} monte dans la nacelle, coupe la corde, et s’élève au-dessus de ${c} en soulevant son chapeau. Vingt-cinq minutes plus tard, ${il('il', 'elle')} se pose dans un champ, et des paysans l’attendent avec des fourches.`,
  },
  {
    id: 'exposition', title: 'L’Exposition universelle', needs: ['charpentes', 'usine', 'photographie'], uses: { fonte: 60 }, odds: 0.05, fame: 'a bâti la grande tour de fer',
    tale: (w, c, il) => `${c} invite le monde entier. Trente-deux pays viennent montrer leurs machines, leurs danses et leurs fromages, et ${w} plante au milieu une tour de fer de trois cents mètres. Trois cents artistes signent une lettre contre ce « lampadaire tragique ». ${il('Il', 'Elle')} promet de la démonter dans vingt ans.`,
  },
  {
    id: 'tourdumonde', title: 'Le tour du monde', needs: ['locomotive', 'bateauvapeur'], odds: 0.05, fame: 'a fait le tour du monde en quatre-vingts jours',
    tale: (w, c, il) => `${w} parie toute sa fortune que l’on peut faire le tour du monde en quatre-vingts jours. ${il('Il', 'Elle')} rentre à ${c} avec cinq minutes de retard, ruiné${il('', 'e')}, et comprend le lendemain qu’en marchant vers le soleil ${il('il', 'elle')} a gagné une journée.`,
  },
  {
    id: 'pole', title: 'Le bout du monde', needs: ['conserves', 'telegraphe'], uses: { conserves: 20 }, odds: 0.04, fame: 'a atteint le pôle',
    tale: (w, c, il) => `Des chiens, des peaux, des boîtes de conserve, et deux ans de silence. Puis une dépêche arrive à ${c} : ${w} a planté un piquet à l’endroit où toutes les directions s’appellent pareil. ${il('Il', 'Elle')} dit qu’il n’y a rien, et que c’est magnifique.`,
  },
  {
    id: 'traversee', title: 'Au-dessus de l’océan', needs: ['avion', 'moteur'], uses: { avions: 1, carburant: 20 }, by: ['aviateur', 'mecanicien'], odds: 0.08, fame: 'a traversé l’océan en avion',
    tale: (w, c, il) => `Trente-trois heures seul${il('', 'e')} au-dessus de l’eau, cinq sandwichs, et l’envie de dormir comme pire ennemie. Quand ${w} se pose, cent mille personnes cassent les barrières. ${il('Il', 'Elle')} demande d’abord si quelqu’un parle la langue de ${c}.`,
  },
  {
    id: 'etincelle', title: 'Les jeux du monde', needs: ['telegraphe', 'ecole', 'locomotive'], odds: 0.03, fame: 'a rendu ses jeux au monde',
    tale: (w, c) => `${w} a une idée que tout le monde trouve charmante et impossible : refaire les grands jeux des anciens, avec tous les peuples, tous les quatre ans. Les premiers se tiennent à ${c}. Un porteur d’eau gagne la course, et l’on pleure dans les gradins.`,
  },
  {
    id: 'orbite', title: 'Le premier dans l’espace', needs: ['satellite'], has: 'basespatiale', uses: { acier: 15, carburant: 20 }, by: ['astronaute'], odds: 0.06, fame: 'est la première personne à avoir quitté la Terre',
    tale: (w, c, il) => `« C’est parti ! » Cent huit minutes, un tour complet, et une voix qui tremble un peu : « Je vois la Terre. Elle est bleue. » ${w} retombe dans un champ, loin de ${c}, devant une fermière et une vache. ${il('Il', 'Elle')} demande où est le téléphone.`,
  },
  {
    id: 'lune', title: 'Un pas sur la Lune', needs: ['satellite', 'puce'], has: 'basespatiale', uses: { acier: 40, carburant: 40, ordinateurs: 5 }, by: ['astronaute', 'ingenieur'], odds: 0.05, fame: 'a marché sur la Lune',
    tale: (w, c, il) => `Toute la planète est debout au milieu de la nuit, devant une image grise. ${w} descend une échelle, hésite, et pose le pied dans la poussière. ${il('Il', 'Elle')} lève la tête : là-haut, dans le noir, il y a tout le monde, ${c}, les guerres, les récoltes, et cela tient derrière un pouce.`,
  },
  {
    id: 'mars', title: 'Un autre monde', needs: ['fusion', 'station', 'ia', 'baselune'], has: 'basespatiale', uses: { acier: 80, carburant: 60, ordinateurs: 20 }, by: ['astronaute'], odds: 0.05, fame: 'vit sur un autre monde',
    tale: (w, c) => `Sept mois de voyage dans une boîte, avec huit personnes que l’on finit par connaître par cœur. ${w} ouvre la porte sur un désert rouge et un petit soleil. Le message met onze minutes pour arriver à ${c} : « On a planté des pommes de terre. »`,
  },
];

/** Une fois par mois : quelqu'un essaie-t-il ? Chaque exploit n'a lieu qu'une fois sur la planète. */
export function dareFeats(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  for (const f of FEATS) {
    if (p.feats.some((x) => x.id === f.id) || f.needs.some((n) => useOf(t, n) < 0.3)) continue;
    if (f.has && !buildingsOf(p, t).some((b) => b.works.id === f.has && b.built >= 1 && b.works.run > 0.3)) continue;
    if (Object.entries(f.uses ?? {}).some(([s, n]) => t.modern.stock[s as Stuff] < n) || !rng.chance(f.odds)) continue;
    let who = -1, top = 0;
    for (const i of p.members[t.id] ?? []) {
      if (!p.alive[i] || p.age[i] < 20 || p.age[i] > 55 || i === t.chief || p.army[i] >= 0) continue;
      const craft = craftOf(p.craft[i]);
      const s = p.curiosity[i] + 1 - p.caution[i] + p.drive[i] + (craft && f.by?.includes(craft) ? 1.5 : 0);
      if (s > top) (top = s), (who = i);
    }
    if (who < 0) continue;
    for (const [s, n] of Object.entries(f.uses ?? {})) t.modern.stock[s as Stuff] -= n;
    const man = p.sex[who] === 1;
    p.feats.push({ id: f.id, who: p.names[who], tribe: t.id, tick });
    honor(p, who, 2, man ? f.fame : f.fame.replace('est monté ', 'est montée '));
    t.grudge *= 0.7;
    t.modern.level += 0.05;
    chronicle.add(tick, f.tale(p.names[who], t.city || t.name, (m, w) => (man ? m : w)), t.id);
    return;
  }
}
export interface FeatDone {
  id: string;
  who: string;
  tribe: number;
  tick: number;
}
