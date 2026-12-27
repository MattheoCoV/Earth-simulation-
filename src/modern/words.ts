import type { TechId } from './ids';

/**
 * Les mêmes gestes, dits comme on les dirait à cette époque.
 * La simulation garde ses règles (on sème, on garde les bêtes, on rentre dormir) ; ici, on dit avec quoi.
 * La première ligne dont la technologie est entrée dans la vie l'emporte ; '' convient toujours.
 */
const SAYS: Record<string, readonly (readonly [TechId | '', string])[]> = {
  // Chez soi
  'la nuit tombe, rentre dormir au camp': [['', 'rentre à la maison, la journée est finie']],
  'la nuit est tombée': [['', 'la nuit est tombée']],
  'dort à la belle étoile, loin du camp': [['automobile', 'dort dans une auberge de bord de route'], ['', 'dort à l’auberge, loin de chez soi']],
  'dort au bord du chemin': [['locomotive', 'dort sur un banc de la gare'], ['', 'dort dans le foin d’un relais']],
  'reste près du camp': [['', 'traîne dans le quartier']],
  'veille sur le feu du camp': [['gaz', 'surveille une casserole'], ['', 'recharge le poêle']],
  'a faim, mange dans les réserves du camp': [['menager', 'ouvre le réfrigérateur et réfléchit devant'], ['', 'a faim, passe à table']],
  'a faim, mange ce que la ferme a gardé': [['', 'a faim, mange à la grande table de la ferme']],
  'a faim, rentre manger les réserves': [['', 'rentre déjeuner']],
  'a faim et porte des provisions': [['conserves', 'ouvre une boîte de conserve'], ['', 'mange un casse-croûte sur un banc']],
  'dépose ce qu’il reste au camp': [['', 'range ses provisions dans le cellier']],
  'rapporte ses provisions au camp': [['', 'rentre du marché, les bras chargés']],
  'a soif': [['egouts', 'boit un verre d’eau du robinet'], ['', 'boit à la fontaine']],
  'a soif, puise au puits du village': [['egouts', 'boit un verre d’eau du robinet'], ['', 'boit à la fontaine de la place']],
  'a soif, boit à la fontaine de l’aqueduc': [['egouts', 'boit un verre d’eau du robinet'], ['', 'boit à la fontaine de la place']],
  'son outil est émoussé, en taille un autre': [['', 'cherche un tournevis au fond d’un tiroir']],
  'son vêtement est usé, en taille un autre dans une peau': [['', 'recoud un bouton']],
  'rentre travailler au village': [['', 'retourne au travail']],
  'sa mère est loin, une voisine le garde': [['television', 'regarde la télévision chez la voisine'], ['', 'joue dans la cour, une voisine le garde']],
  'joue près de sa mère': [['', 'joue près de sa mère']],
  nonchalant: [['television', 'est dans son fauteuil, devant l’écran'], ['radio', 'écoute la radio, les yeux au plafond'], ['', 'regarde par la fenêtre']],
  nonchalante: [['television', 'est dans son fauteuil, devant l’écran'], ['radio', 'écoute la radio, les yeux au plafond'], ['', 'regarde par la fenêtre']],
  // Les chantiers
  'refait en mieux ce qui est vieux': [['beton', 'coule une dalle et crie dans le bruit'], ['', 'travaille sur un chantier, un crayon sur l’oreille']],
  'bâtit une maison pour ceux qui n’ont pas de toit': [['', 'monte les murs d’un immeuble pour ceux qui n’ont pas de toit']],
  'répare une maison': [['', 'répare une toiture']],
  'rapporte de quoi bâtir une maison': [['', 'livre des briques sur un chantier']],
  'bâtit le temple': [['', 'restaure le vieux temple, pierre par pierre']],
  'bâtit la grande maison du chef': [['', 'ravale la façade du palais']],
  'bâtit le grenier du village': [['', 'répare les entrepôts de la ville']],
  'pose les briques des égouts': [['', 'pose des tuyaux au fond d’une tranchée']],
  'creuse et cure les canaux des champs': [['', 'drague le canal']],
  // La campagne
  'désherbe le champ': [['tracteur', 'passe le tracteur entre les rangs'], ['engrais', 'répand de l’engrais'], ['', 'sarcle les betteraves']],
  'chasse les oiseaux du champ': [['azote', 'traite le champ, un foulard sur le nez'], ['', 'répare l’épouvantail, sans trop y croire']],
  'garde les bêtes loin des jeunes pousses': [['', 'répare la clôture du pré']],
  'trait les vaches et mène le lait à la ville': [['grainsnains', 'trait cent vaches à la machine, et charge le camion-citerne'], ['petrole', 'trait les vaches, et dépose les bidons au bord de la route'], ['', 'trait les vaches et mène le lait à la ville']],
  'mène les bêtes à l’herbe': [['grainsnains', 'trait à la machine, avant l’aube'], ['radio', 'garde le troupeau, une radio dans la poche'], ['', 'mène le troupeau au pré']],
  'sème des graines pour la saison prochaine': [['tracteur', 'sème vingt rangs d’un coup, au tracteur'], ['', 'sème en lignes, au semoir']],
  'le grain est mûr, récolte le champ': [['tracteur', 'conduit la moissonneuse-batteuse dans la poussière'], ['moissonneuse', 'moissonne à la machine'], ['', 'le grain est mûr, récolte le champ']],
  'fume de la viande et du poisson pour le village': [['', 'travaille au fumoir d’une petite maison de campagne']],
  'fait bouillir l’eau salée pour en tirer le sel': [['', 'ratisse le sel des salines']],
  'casse la roche au fond de la mine': [['dynamo', 'perce la roche au marteau-piqueur'], ['', 'pousse un wagonnet au fond de la mine']],
  'travailleur, fait des provisions': [['', 'ramasse des champignons']],
  'travailleuse, fait des provisions': [['', 'ramasse des champignons']],
  // Sortir
  's’ennuie, va voir ailleurs': [['automobile', 'part en week-end'], ['', 'prend la diligence, pour voir']],
  "s'ennuie, va voir ailleurs": [['automobile', 'part en week-end'], ['', 'prend la diligence, pour voir']],
  'curieux, explore les environs': [['', 'visite la région, un guide à la main']],
  'curieuse, explore les environs': [['', 'visite la région, un guide à la main']],
  "très curieux, veut voir ce qu'il y a plus loin": [['avion', 'est en voyage, à l’autre bout de la carte'], ['', 'est en voyage']],
  "très curieuse, veut voir ce qu'il y a plus loin": [['avion', 'est en voyage, à l’autre bout de la carte'], ['', 'est en voyage']],
  'téméraire, chasse seul': [['', 'chasse le dimanche, et ne rapporte rien']],
  'téméraire, chasse seule': [['', 'chasse le dimanche, et ne rapporte rien']],
  'boit à la taverne, et parle plus fort que d’habitude': [['', 'refait le monde au comptoir']],
  'danse autour du grand feu': [['', 'danse au bal']],
  'siège à l’assemblée du royaume': [['', 'siège au parlement, et dort un peu']],
  'siège au conseil': [['', 'est en réunion']],
  'vote avec les autres citoyens': [['', 'fait la queue devant l’isoloir']],
  'va au village, pour le marché et pour revoir les siens': [['', 'va en ville faire ses courses']],
  'revient vivre au village': [['', 'revient vivre en ville']],
};
/** Ce que l'on ne peut pas chercher mot pour mot. */
const LIKE: readonly (readonly [RegExp, string])[] = [
  [/^nourrit le feu pour ne pas fâcher (.+)$/, 'allume une bougie pour $1'],
  [/^le feu faiblit, lui donne du bois$/, 'remet une bûche dans le poêle'],
  [/^fatigué(e?), rentre au camp$/, 'fatigué$1, rentre à la maison'],
  [/^rapporte (?:du|de la|de l’|des) (.+?)(?:, il en reste peu)?$/, 'livre un chargement : $1'],
];

/** Actions dont la raison dit tout : on n'y ajoute pas « se promène » ou « travaille ». */
export function modernReason(reason: string, uses: (id: TechId) => number): string {
  const list = SAYS[reason];
  if (list) for (const [id, text] of list) if (!id || uses(id) > 0.35) return text;
  for (const [re, text] of LIKE) if (re.test(reason)) return reason.replace(re, text);
  return reason;
}
export const SAID = SAYS;

/** Ce que l'on sait faire quand plus personne ne taille de pierres : à partir de quel âge, et combien de gens sur cent, une fois la chose entrée dans la vie. */
const KNOWHOW: readonly (readonly [tech: TechId | '', age: number, share: number, text: string])[] = [
  ['', 8, 0.5, 'nager'],
  ['machinesoutils', 7, 0.75, 'faire de la bicyclette'],
  ['automobile', 18, 0.8, 'conduire'],
  ['television', 9, 0.4, 'réparer l’antenne en tapant dessus'],
  ['ordinateur', 14, 0.18, 'écrire un programme'],
  ['internet', 8, 0.85, 'chercher n’importe quoi en ligne'],
  ['mobile', 6, 0.95, 'taper un message sans regarder ses doigts'],
  ['photographie', 16, 0.15, 'développer des photos'],
  ['locomotive', 12, 0.3, 'dire bonjour et merci dans une autre langue'],
  ['', 16, 0.45, 'cuisiner sans recette'],
  ['', 12, 0.5, 'recoudre un bouton'],
  ['', 9, 0.25, 'jouer d’un instrument'],
  ['tracteur', 16, 0.12, 'mener un tracteur'],
  ['avion', 21, 0.03, 'piloter un avion'],
];
/** `draw(k)` : toujours le même nombre (0..1) pour cette personne et cette ligne. */
export function modernSkills(age: number, reads: boolean, grows: boolean, uses: (id: TechId) => number, draw: (k: number) => number): string {
  const can = KNOWHOW.filter(([id, from, share], k) => age >= from && draw(k) < share * (id ? uses(id) : 1)).map((s) => s[3]);
  if (grows && age >= 12) can.push('tenir un potager');
  const all = [...(reads ? ['lire et écrire'] : []), ...can];
  return `${all.length ? `sait ${all.join(', ')}` : ''}${!reads && age >= 10 ? `${all.length ? ' · ' : ''}ne sait pas lire, et le cache` : ''}`;
}

/** Les gestes eux-mêmes, quand il n'y a plus ni camp, ni feu, ni peaux (voir ACTION_LABELS, dans agents/people.ts). */
const MODERN_LABELS: Record<string, string> = {
  'se repose': 'est chez soi',
  'se promène autour du camp': 'se promène en ville',
  "va chercher de l'eau": 'va boire un verre d’eau',
  'part chercher à manger': 'va faire ses courses',
  cueille: 'ramasse des champignons',
  'rentre au camp': 'rentre à la maison',
  "s'abrite du froid": 'se met au chaud',
  'mange ses provisions': 'mange',
  explore: 'voyage',
  "s'approche du feu": 'regarde le feu',
  'se réchauffe près du feu': 'se réchauffe près du poêle',
  'entretient le feu': 'est à la maison',
  'taille une pierre': 'bricole',
  'taille un vêtement dans une peau': 'coud',
  "construit l'abri du camp": 'travaille sur un chantier',
  'met de la nourriture en réserve': 'range des provisions',
  'mange dans les réserves du camp': 'mange',
  'sème des graines près du camp': 'sème',
  'travaille loin du village': 'travaille à la campagne',
  'rapporte des matériaux au camp': 'livre des matériaux',
  'assiège un village': 'encercle une ville',
  'rapporte le feu au camp': 'rapporte des braises pour le poêle',
};
/** Le nom d'un geste, avec les mots de son époque. */
export const said = (label: string, late: boolean): string => (late ? MODERN_LABELS[label] ?? label : label);
