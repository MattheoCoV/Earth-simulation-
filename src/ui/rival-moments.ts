import type { MomentKind } from './moments';

/** Les nouvelles des villes rivales (society/rivals.ts et stunts.ts), chacune par un morceau qui ne change pas. tests/rivals.test.ts les lit toutes. */
export const RIVAL_MOMENTS: [RegExp, MomentKind][] = [
  [/villes sont rivales|Les voilà rivales|entre deux villes rivales|Elles sont rivales\.|l’on devient rivales|Voilà deux rivales/, { icon: 'eye', tone: '', weight: 8 }],
  [/ne sont plus rivales|n’est plus rivales|anciennes rivales/, { icon: 'handshake', tone: 'doux', weight: 9 }],
  [/deux rivales rentrent|Sa rivale prend des notes|Les rivales ont promis/, { icon: 'scale', tone: '', weight: 7 }],
  [/reste que deux rivales|rivales n’ont plus d’excuse/, { icon: 'handshake', tone: 'rude', weight: 7 }],
  [/On parle d’une erreur d’impression|trouve chaque fois un peu plus long|la borne a fait trente pas|en s’appuyant sur la borne|plante des pommiers au bord/, { icon: 'flag', tone: 'rude', weight: 6 }],
  [/petite moustache, dessinée au charbon|charrette aux roues graissées|un fou rire qui dure|d’où l’on entend pourtant rire|on trouve un âne très calme/, { icon: 'moon', tone: '', weight: 7 }],
  [/jure que c’est pour le balcon|évite de passer par la gare|plus fort que d’un mariage|un mot qui ne se répète pas|un four à pain et un chien/, { icon: 'hammer', tone: 'rude', weight: 6 }],
  [/finit la soirée chez le même médecin|attend que cela passe|vendu très peu de fromage|a répondu avec un tabouret|une seule place à l’ombre/, { icon: 'users', tone: 'rude', weight: 6 }],
  [/La liste fait onze pages|Il transportait des tampons|à leur air\.$|penche toujours du même côté|un troisième pour s’en plaindre/, { icon: 'coins', tone: 'rude', weight: 6 }],
  [/et une seule chaussure, cousue|Il faudra acheter du grain cet hiver/, { icon: 'flame', tone: 'rude', weight: 8 }],
  [/a mis de l’eau dans l’huile|un pont démonté, planche par planche|charrettes de fumier barrent/, { icon: 'pickaxe', tone: 'rude', weight: 7 }],
  [/l’on remonte les échafaudages|travaille maintenant la nuit pour finir/, { icon: 'landmark', tone: '', weight: 6 }],
  [/deux tonneaux, et le pays entier autour|on touche la porte, on revient|n’avait jamais perdu à la lutte/, { icon: 'trophy', tone: 'doux', weight: 6 }],
  [/Même le défaut est au même endroit|La deuxième est pleine de plans/, { icon: 'lightbulb', tone: 'rude', weight: 7 }],
  [/l’on repeint une gare pendant la nuit|gagne le derby contre|et le ballon est au fond/, { icon: 'trophy', tone: 'doux', weight: 6 }],
  [/est page quatre-vingt-quatorze|et l’on reçoit des places gratuites/, { icon: 'book-open', tone: 'rude', weight: 6 }],
  [/consistent en deux gardes et une chaise|qu’en marche arrière|avec ses branches déjà coupées|on ne taille plus, voilà tout/, { icon: 'map', tone: 'rude', weight: 6 }],
  [/On ne s’est servi que des tartes|La cinquième fois, on lui ouvre la porte/, { icon: 'heart', tone: 'doux', weight: 8 }],
  [/quelqu’un a remis la borne à sa place|avec des couvertures, du grain, et rien à dire/, { icon: 'handshake', tone: 'doux', weight: 9 }],
];
export const rivalKind = (text: string): MomentKind | null => RIVAL_MOMENTS.find(([re]) => re.test(text))?.[1] ?? null;
