import type { MonumentKind } from '../society/monuments';
import type { TechId } from './ids';
import type { Load } from './recipes';

/**
 * Ce que deviennent les vieux bâtiments d'une ville quand l'âge change.
 *
 * Une cathédrale reste une cathédrale, et l'on visite les châteaux. Mais une halle, une auberge, des bains servent tous les jours :
 * on les refait avec ce que l'on sait faire. Leur usage ne change pas (voir society/suburb.ts), leur forme si.
 * Une ligne par forme : ce qu'elle remplace, à partir de quel âge, la technologie qui la permet et ce qu'elle coûte.
 * Le chantier est dans renewal.ts, le dessin dans render/later-shapes.ts.
 */
export const LATER_IDS = [
  'hallefer', 'dispensaire', 'bainsdouches', 'piscine', 'lycee', 'campus', 'grandhotel', 'stationservice', 'posteville', 'maisonpeuple', 'rotative', 'mediatheque', 'sanatorium',
  'caisse', 'siegebanque', 'pharmacie', 'bistrot', 'neons', 'criee', 'opera', 'coupole', 'grandeoreille', 'minoterie', 'jardinpublic', 'terrainsport', 'stademoderne', 'pharetour', 'sallelecture',
] as const;
export type LaterForm = (typeof LATER_IDS)[number];

export interface Later {
  /** Le genre de bâtiment dont elle prend la place. */
  of: MonumentKind;
  era: number;
  tech: TechId;
  cost: Partial<Record<Load, number>>;
  name: string;
  /** Ce que l'on en dit une fois fini, et ce qu'en dit la chronique la première fois au monde (`c` : la ville). */
  said: string;
  first: (c: string) => string;
}

export const LATER: Record<LaterForm, Later> = {
  hallefer: {
    of: 'halle', era: 12, tech: 'charpentes', cost: { fonte: 14, pierre: 10 }, name: 'la halle de fer', said: 'Du fer, du verre, et la lumière du matin sur les choux.',
    first: (c) => `À ${c}, la vieille halle tenait par habitude. On la remplace par une charpente de fer, fine comme une ombrelle, avec un toit de verre. Les poissonnières se plaignent : on y voit maintenant très bien le poisson.`,
  },
  dispensaire: {
    of: 'hospice', era: 12, tech: 'microbes', cost: { pierre: 16, bois: 8 }, name: 'le dispensaire', said: 'On s’y lave les mains avant d’entrer, et même les médecins ont fini par accepter.',
    first: (c) => `L’hospice de ${c} accueillait ceux qui allaient mourir. Refait, blanchi, il s’appelle dispensaire, et l’on en ressort. Les plus vieux n’y vont toujours pas : ils se souviennent de l’ancien.`,
  },
  bainsdouches: {
    of: 'bains', era: 12, tech: 'egouts', cost: { pierre: 14, fonte: 4 }, name: 'les bains-douches', said: 'Dix minutes par personne, une serviette comprise, et l’on chante dans toutes les cabines.',
    first: (c) => `Dix minutes d’eau chaude pour une petite pièce : ${c} ouvre ses bains-douches. Le samedi, la file fait le tour du bâtiment, et l’on s’y fiance.`,
  },
  piscine: {
    of: 'bains', era: 14, tech: 'beton', cost: { ciment: 14, acier: 4 }, name: 'la piscine', said: 'Une eau trop bleue, un maître-nageur, et des enfants qui ne savent pas marcher.',
    first: (c) => `Chacun a maintenant sa salle de bains, et les bains de ${c} étaient vides. On y creuse un grand bassin bleu. Interdiction de courir : personne n’a encore obéi.`,
  },
  lycee: {
    of: 'college', era: 12, tech: 'ecole', cost: { pierre: 20, bois: 8 }, name: 'le lycée', said: 'Trois étages de fenêtres, une horloge, et des noms gravés sur les tables.',
    first: (c) => `Le vieux collège de ${c} apprenait à parler comme les morts. Le lycée qui le remplace apprend la chimie, les langues vivantes, et à arriver à l’heure.`,
  },
  campus: {
    of: 'college', era: 14, tech: 'ordinateur', cost: { ciment: 18, acier: 6 }, name: 'le campus', said: 'Du béton, des pelouses, et une cafétéria où l’on refait le monde à midi.',
    first: (c) => `${c} manque de bancs pour ses étudiants. On bâtit un campus : des amphithéâtres, une tour, une bibliothèque ouverte la nuit. La pelouse est interdite. Elle est pleine.`,
  },
  grandhotel: {
    of: 'relais', era: 12, tech: 'locomotive', cost: { pierre: 18, bois: 8 }, name: 'le grand hôtel', said: 'Un portier, un ascenseur, et des draps repassés pour des gens qui repartent demain.',
    first: (c) => `L’auberge de ${c} donnait du foin et de la soupe. Le train amène des voyageurs qui n’ont pas de cheval, et qui veulent un bain : on bâtit à sa place un grand hôtel, avec un portier plus élégant que le maire.`,
  },
  stationservice: {
    of: 'relais', era: 13, tech: 'automobile', cost: { ciment: 8, acier: 4 }, name: 'la station-service', said: 'Le plein, le pare-brise, et la route qui continue.',
    first: (c) => `Au relais de ${c}, on changeait les chevaux. On y remplit maintenant des réservoirs. Le patron essuie le pare-brise, dit qu’il va pleuvoir, et il a souvent raison.`,
  },
  posteville: {
    of: 'colombier', era: 12, tech: 'telegraphe', cost: { pierre: 10, bois: 5 }, name: 'la poste', said: 'Une boîte bleue à la porte, et la moitié de la ville qui attend une réponse.',
    first: (c) => `On ouvre les volets du colombier de ${c}, et les pigeons ne reviennent pas. À sa place, une poste, des guichets, des timbres. Une lettre y met deux jours pour aller là où un pigeon mettait une heure, mais on peut en envoyer mille.`,
  },
  maisonpeuple: {
    of: 'maisonguilde', era: 12, tech: 'syndicats', cost: { pierre: 14, fonte: 5 }, name: 'la maison du peuple', said: 'Une grande salle, une buvette, et des bannières que l’on ne sort qu’au printemps.',
    first: (c) => `Les guildes de ${c} n’avaient plus que leur maison. Les ouvriers la rachètent, brique par brique, et la refont à leur idée : une salle pour deux cents personnes, une bibliothèque, et une caisse pour les jours sans travail.`,
  },
  rotative: {
    of: 'imprimerie', era: 12, tech: 'usine', cost: { pierre: 10, machines: 2 }, name: 'la grande imprimerie', said: 'Le papier y entre en rouleaux et en sort en livres.',
    first: (c) => `L’imprimeur de ${c} tirait cent feuilles dans une journée. Sa rotative en tire dix mille dans une heure, et elle fait trembler les verres chez les voisins.`,
  },
  mediatheque: {
    of: 'imprimerie', era: 15, tech: 'internet', cost: { ciment: 8, acier: 5 }, name: 'la médiathèque', said: 'Des livres, des écrans, des fauteuils mous, et du silence, presque.',
    first: (c) => `Plus personne n’imprime à ${c}, ou si peu. On garde les vieilles presses derrière une vitre, et l’on ouvre autour une médiathèque où l’on peut rester toute la journée sans rien acheter. C’est devenu rare.`,
  },
  sanatorium: {
    of: 'leproserie', era: 12, tech: 'microbes', cost: { pierre: 14, bois: 10 }, name: 'le sanatorium', said: 'De longs balcons au soleil, des couvertures, et le meilleur air du pays.',
    first: (c) => `Il n’y a plus de lépreux à ${c}, mais on tousse. Leur maison devient un sanatorium : des balcons au sud, du lait, du repos. On ne guérit pas toujours, mais on n’a plus de cloche au cou.`,
  },
  caisse: {
    of: 'banque', era: 12, tech: 'actions', cost: { pierre: 18 }, name: 'la caisse d’épargne', said: 'Du marbre, une horloge, et un livret pour chaque enfant.',
    first: (c) => `La banque de ${c} ne parlait qu’aux rois. Elle se refait une façade de marbre et ouvre un guichet pour les petites sommes. Le premier livret est au nom d’une blanchisseuse.`,
  },
  siegebanque: {
    of: 'banque', era: 14, tech: 'gratteciel', cost: { acier: 12, ciment: 10 }, name: 'le siège de la banque', said: 'Trente étages de verre, et personne ne sait ce que l’on y fait.',
    first: (c) => `La banque de ${c} quitte son marbre pour une tour de verre. On y voit tout de dehors, sauf l’argent.`,
  },
  pharmacie: {
    of: 'laboratoire', era: 12, tech: 'chimie', cost: { pierre: 8, bois: 4 }, name: 'la pharmacie', said: 'Des bocaux bleus, une balance, et des conseils gratuits.',
    first: (c) => `Le dernier fourneau d’alchimiste de ${c} est froid depuis longtemps. Une pharmacienne reprend la maison, garde les bocaux, jette le reste. Elle n’a jamais fait d’or, mais ses poudres marchent.`,
  },
  bistrot: {
    of: 'taverne', era: 12, tech: 'gaz', cost: { pierre: 6, bois: 6 }, name: 'le bistrot', said: 'Un comptoir de zinc, un miroir, et toujours le même au bout du comptoir.',
    first: (c) => `La taverne de ${c} se met un comptoir de zinc, des miroirs et des lampes à gaz. On y boit la même chose qu’avant, mais on se voit la boire.`,
  },
  neons: {
    of: 'taverne', era: 14, tech: 'television', cost: { ciment: 5, acier: 2 }, name: 'le bar aux néons', said: 'Une enseigne qui grésille, une boîte à musique, et trois chansons pour une pièce.',
    first: (c) => `Au bar de ${c}, l’enseigne clignote toute la nuit et la musique sort d’une machine. Les voisins ont signé une pétition. La jeunesse aussi : pour que cela ferme plus tard.`,
  },
  criee: {
    of: 'saurisserie', era: 12, tech: 'conserves', cost: { pierre: 10, fonte: 4 }, name: 'la criée', said: 'De la glace, des caisses, et des prix hurlés à cinq heures du matin.',
    first: (c) => `On ne fume plus le poisson à ${c}, on le couche dans la glace. À cinq heures du matin, un homme crie des prix que lui seul comprend, et le train de sept heures emporte tout.`,
  },
  opera: {
    of: 'scene', era: 12, tech: 'gaz', cost: { pierre: 24, fonte: 5 }, name: 'l’opéra', said: 'Du velours rouge, un lustre, et une dame qui meurt en chantant tous les mardis.',
    first: (c) => `Le théâtre de ${c} sentait le bois et la chandelle. On bâtit à sa place un opéra : du velours, des dorures, un lustre de cent becs de gaz. On y vient pour la musique, et surtout pour l’escalier.`,
  },
  coupole: {
    of: 'observatoire', era: 12, tech: 'photographie', cost: { pierre: 12, acier: 3 }, name: 'la grande coupole', said: 'Elle tourne avec le ciel, et une plaque de verre regarde à la place de l’œil.',
    first: (c) => `L’observatoire de ${c} a une nouvelle coupole, qui tourne d’un doigt. L’œil se fatigue, la plaque photographique non : au matin, il y a sur le verre des étoiles que personne n’avait jamais vues.`,
  },
  grandeoreille: {
    of: 'observatoire', era: 14, tech: 'radar', cost: { acier: 12, ciment: 4 }, name: 'la grande oreille', said: 'Une assiette grande comme une place, tournée vers un silence très ancien.',
    first: (c) => `Le ciel ne fait pas que briller : il parle. ${c} dresse une assiette d’acier grande comme une place, et l’on écoute. Pour l’instant, c’est un grésillement. Il a treize milliards d’années.`,
  },
  minoterie: {
    of: 'vent', era: 12, tech: 'usine', cost: { pierre: 12, machines: 2 }, name: 'la minoterie', said: 'Des cylindres d’acier, cinq étages de farine, et plus besoin de regarder le ciel.',
    first: (c) => `Le meunier de ${c} regardait le ciel chaque matin. On lui a pris ses toiles et donné une machine : cinq étages, des cylindres, de la farine blanche toute la nuit. Il regarde encore le ciel, par habitude.`,
  },
  jardinpublic: {
    of: 'lices', era: 11, tech: 'droits', cost: { bois: 4, pierre: 4 }, name: 'le jardin public', said: 'Un bassin, un kiosque, des bancs, et de la musique le dimanche.',
    first: (c) => `Personne ne brise plus de lances à ${c}. On ouvre les barrières du pré clos, on plante des arbres, on pose un kiosque au milieu : le jardin du seigneur est maintenant à tout le monde, le chien compris.`,
  },
  terrainsport: {
    of: 'lices', era: 13, tech: 'syndicats', cost: { bois: 4 }, name: 'le terrain de sport', said: 'Deux buts, une ligne blanche, et un arbitre que personne n’aime.',
    first: (c) => `La journée de travail a maintenant une fin, et ${c} ne sait pas quoi faire du samedi. Quelqu’un plante quatre poteaux dans le jardin public. Onze contre onze, un ballon, et deux heures sans penser à l’usine.`,
  },
  stademoderne: {
    of: 'stade', era: 13, tech: 'beton', cost: { ciment: 20, acier: 6 }, name: 'le stade', said: 'Quarante rangs de béton, quatre grands projecteurs, et une clameur que l’on entend du port.',
    first: (c) => `Le vieux stade de ${c} avait vu courir des gens nus et couverts d’huile. On coule quarante rangs de béton autour de sa piste, et l’on plante quatre projecteurs. Le dimanche, la ville est vide, sauf là.`,
  },
  pharetour: {
    of: 'phare', era: 12, tech: 'dynamo', cost: { pierre: 14, fonte: 3 }, name: 'le grand phare', said: 'Un éclat toutes les cinq secondes, et les marins savent où ils sont.',
    first: (c) => `On ne brûle plus de bois au phare de ${c}. Une lampe électrique, une lentille haute comme un homme, et un éclat toutes les cinq secondes que l’on compte depuis le large. Le gardien dort enfin, un œil ouvert.`,
  },
  sallelecture: {
    of: 'bibliotheque', era: 12, tech: 'charpentes', cost: { pierre: 18, fonte: 6 }, name: 'la grande bibliothèque', said: 'Une coupole de fer et de verre, trois cents lampes vertes, et le bruit d’une page.',
    first: (c) => `Les vieux écrits de ${c} moisissaient. On bâtit pour eux une salle ronde sous une coupole de verre, avec trois cents lampes vertes. N’importe qui peut entrer et demander n’importe quel livre. Beaucoup demandent où est la sortie.`,
  },
};

/** Les formes que peut prendre ce genre de bâtiment, de la plus ancienne à la plus récente. */
export const LATER_OF: Partial<Record<MonumentKind, LaterForm[]>> = {};
for (const f of LATER_IDS) (LATER_OF[LATER[f].of] ??= []).push(f);
export const isLater = (form: string): form is LaterForm => form in LATER;
