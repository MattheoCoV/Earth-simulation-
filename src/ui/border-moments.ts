import type { MomentKind } from './moments';

/** Les nouvelles des frontières gardées (borders/daily.ts, road.ts et scenes.ts), chacune par un morceau qui ne change pas. tests/borders.test.ts les lit toutes. */
export const BORDER_MOMENTS: [RegExp, MomentKind][] = [
  // Une armée arrive.
  [/ce ne sont pas des canards|avant que le café refroidisse|n’avait jamais servi qu’à demander l’heure|le premier chiffre ne lui plaisait pas|a compté les feux deux fois|puis voit briller les lances|ce n’est pas pour la soupe/, { icon: 'flame', tone: 'rude', weight: 9 }],
  [/l’ont priée d’attendre|quelqu’un avait posé son verre dessus|on a remonté l’échelle|d’yeux sur chaque chariot de pain|un seau d’eau tombe sur le messager/, { icon: 'castle', tone: 'rude', weight: 8 }],
  [/la salue du chapeau, et compte ce qu’il reste de pain|chante faux, là-haut/, { icon: 'castle', tone: 'doux', weight: 9 }],
  [/Un drap blanc au bout d’un fusil|une horloge qui marche, et une lettre|Le feu gagne l’escalier|l’on se lève à (?:leur|son) passage|on lit leurs noms à voix haute|avait promis trois jours/, { icon: 'castle', tone: 'rude', weight: 9 }],
  // On bâtit, on refait, on oublie.
  [/ne dort plus depuis trois nuits/, { icon: 'castle', tone: '', weight: 9 }],
  [/crier deux mots différents|une vue que personne ne leur envie en février|beaucoup trop d’étoiles|trouvé cela très contrariant|sifflent de nouveau en passant/, { icon: 'eye', tone: '', weight: 6 }],
  [/La chouette a déménagé d’un étage|des bâtons gravés que quelqu’un comptait encore/, { icon: 'castle', tone: '', weight: 7 }],
  [/l’on n’a pas le droit de brûler pour se chauffer|trois mères disent du mal du pot|et la réponse est un feu/, { icon: 'eye', tone: '', weight: 7 }],
  [/La porte est au premier étage : quand|que l’on a un peu aidés à l’être|saluent de la main ceux d’en face/, { icon: 'castle', tone: '', weight: 7 }],
  [/De loin, on dirait une taupinière|On prévient les vaches|Trois étages, tous vers le bas|Il a des créneaux|reconnaître les canards|et boivent trop de café/, { icon: 'shield', tone: '', weight: 7 }],
  [/les gardes se font des lits|ceux qui s’y sont ennuyés|voir le jour à travers|vu le jour à travers|Les hirondelles sont très contrariées|on y a mis l’électricité avant l’école|un ascenseur à obus et un chat|les canons servent de portemanteaux|remplace les canons par une assiette/, { icon: 'hammer', tone: '', weight: 6 }],
  [/d’y faire pousser des champignons|On visitera le dimanche, avec un gilet|les chèvres ont trouvé l’escalier|pourquoi l’on envoyait du pain|l’échelle ne servait plus qu’à cela/, { icon: 'castle', tone: 'doux', weight: 7 }],
  // Ce qui s'y passe quand il ne se passe rien.
  [/C’était un troupeau de moutons|on ne prononce plus le mot « lune »/, { icon: 'moon', tone: '', weight: 7 }],
  [/pose un fromage sur une pierre|joue de la flûte .+ répond de l’autre côté du ravin|jouent aux dames par-dessus la frontière|un boulet a servi de boule|un seul coup par appel|« cavalier, f6 »/, { icon: 'handshake', tone: 'doux', weight: 7 }],
  [/On y mange mieux|un petit saut au-dessus du ruisseau/, { icon: 'footprints', tone: 'rude', weight: 7 }],
  [/Une charrette de foin qui tinte|un tonneau qui sent l’eau-de-vie/, { icon: 'coins', tone: '', weight: 6 }],
  [/il n’y a pas une seule fleur|ce n’était pas un touriste|et rend la botte|trouve le plan au fond du sac/, { icon: 'eye', tone: 'rude', weight: 8 }],
  [/une seule échelle pour cent invités|et l’on relève la garde/, { icon: 'heart', tone: 'doux', weight: 8 }],
  [/en sort les cheveux droits|flambe mieux que pour l’alarme/, { icon: 'cloud-lightning', tone: 'rude', weight: 7 }],
  [/qui cherchait sa chèvre|a dû dîner dans sept maisons/, { icon: 'heart', tone: 'doux', weight: 8 }],
  [/a sculpté toutes les poutres|a peint un paysage à l’intérieur/, { icon: 'palette', tone: 'doux', weight: 6 }],
  [/personnes très maigres, qui jouent aux osselets|on lui demande d’attendre un peu/, { icon: 'mountain-snow', tone: '', weight: 7 }],
  [/C’étaient des oies\. Le lendemain|et aura froid dans le dos/, { icon: 'feather', tone: 'doux', weight: 11 }],
  [/Ils trouvent des oies, très surprises|un en pyjama à pois/, { icon: 'feather', tone: 'rude', weight: 9 }],
  [/ce sont des sardines|les chats de toute la côte ont déménagé/, { icon: 'fish', tone: 'doux', weight: 6 }],
  [/Une lanterne qui danse où|qui ne parle qu’en jurons étrangers/, { icon: 'sailboat', tone: 'doux', weight: 8 }],
  [/une dame à queue de poisson|c’est le vent dans une bouteille/, { icon: 'fish', tone: '', weight: 6 }],
  [/Un moine très barbu|on en rit encore, sauf les gardes/, { icon: 'eye', tone: 'doux', weight: 7 }],
  [/est aussi une auberge|un petit quelque chose .+« pour la soupe »/, { icon: 'coins', tone: 'doux', weight: 6 }],
];
export const borderKind = (text: string): MomentKind | null => BORDER_MOMENTS.find(([re]) => re.test(text))?.[1] ?? null;
