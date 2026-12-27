import type { Monument } from '../society/monuments';
import type { Craft, EdificeId, Effects, Pull, TechId } from './ids';
import type { Load, Recipe } from './recipes';

/**
 * Les bâtiments d'après la Renaissance.
 *
 * Aucun n'est là pour faire joli. Chacun demande des matières pour être bâti, des gens pour tourner, et rend quelque chose :
 * une marchandise (voir recipes.ts), du courant, ou un effet sur la ville (`gives`), en proportion de ceux qui y travaillent vraiment.
 * Personne à l'intérieur, plus de charbon, plus de courant : il s'arrête, et la ville le sent.
 */
/** Où une ville le met. L'industrie va à l'est, du côté où le vent emporte la fumée ; le centre borde l'ancien rempart. */
export type District = 'centre' | 'industrie' | 'port' | 'mine' | 'campagne' | 'faubourg';
export const DISTRICT_NAMES: Record<District, string> = {
  centre: 'le long des boulevards, là où passait le rempart',
  industrie: 'à l’est, sous le vent',
  port: 'sur les quais',
  mine: 'au-dessus du filon',
  campagne: 'loin des maisons',
  faubourg: 'dans les faubourgs',
};

export interface Edifice {
  /** « la manufacture », « une manufacture », « manufactures ». */
  names: [string, string, string];
  era: number;
  tech: TechId;
  district: District;
  /** Il en faut un pour tant de gens, et une ville plus petite que cela n'en bâtit pas. */
  per: number;
  from: number;
  most?: number;
  cost: Partial<Record<Load, number>>;
  /** Journées de travail pour le bâtir. */
  days: number;
  /** Qui y travaille, quand il tourne à plein. */
  staff: Partial<Record<Craft, number>>;
  /** Courant qu'il lui faut chaque mois (en plus de ce que ses machines demandent), et machines usées par an. */
  power?: number;
  wear?: number;
  coast?: boolean;
  river?: boolean;
  seam?: NonNullable<Recipe['seam']>[];
  /** Ce qui pousse à le bâtir. */
  pull: Partial<Record<Pull, number>>;
  gives?: Effects;
  smoke?: number;
  /** Il n'y en aura qu'un seul au monde (voir wonders.ts). */
  wonder?: true;
  /** Ce qu'il devient quand on sait mieux faire : on rebâtit sur place. */
  next?: EdificeId;
  /** Largeur sur la carte, en cases. */
  wide: number;
  /** La première fois au monde, et ce qu'il fait, pour l'encyclopédie. */
  first: (c: string) => string;
  does: string;
}

/** Ce qu'un bâtiment occupe autour de son centre, pour une largeur de 1 : sa cour, ses voies, ses tas (voir render/modern-shapes.ts). */
export const YARD = 0.88;
/** Jusqu'où va, autour de son centre, un monument ou un bâtiment. */
export const yardOf = (m: Pick<Monument, 'kind' | 'works'>) => (m.works ? EDIFICES[m.works.id].wide * YARD : m.kind === 'lices' ? 0.42 : m.kind === 'chateau' ? 0.32 : 0.2);

export const EDIFICES: Record<EdificeId, Edifice> = {
  // --- XVIIe siècle ---
  manufacture: {
    names: ['la manufacture', 'une manufacture', 'manufactures'], era: 10, tech: 'manufacture', district: 'faubourg', per: 350, from: 90, most: 3, next: 'filature',
    cost: { bois: 30, pierre: 40 }, days: 900, staff: { ouvrier: 8 }, pull: { commerce: 0.9, confort: 0.4 }, gives: { industrie: 0.05, tresor: 0.05 }, wide: 0.23,
    first: (c) => `La manufacture de ${c} ouvre ses portes : deux cents fenêtres, une seule cloche. On y tisse des rois et des chasses sur des murs entiers de laine.`,
    does: 'Des dizaines d’ouvriers sous le même toit, chacun son geste. Change la laine et le coton en drap.',
  },
  academie: {
    names: ['l’académie', 'une académie', 'académies'], era: 10, tech: 'methode', district: 'centre', per: 700, from: 110, most: 1, next: 'recherche',
    cost: { bois: 25, pierre: 60 }, days: 1000, staff: { academicien: 5 }, pull: { curiosite: 1.2, pouvoir: 0.3 }, gives: { savoir: 0.35 }, wide: 0.2,
    first: (c) => `Quarante fauteuils, une balance, une pompe à vide et un squelette : l’académie de ${c} se réunit chaque mercredi. On y a déjà cassé onze choses, pour voir.`,
    does: 'Des savants payés pour chercher, et surtout pour se contredire. Accélère toutes les découvertes.',
  },
  arsenal: {
    names: ['l’arsenal', 'un arsenal', 'arsenaux'], era: 10, tech: 'platine', district: 'industrie', per: 600, from: 100, most: 2,
    cost: { bois: 30, pierre: 60 }, days: 1000, staff: { armurier: 6 }, pull: { guerre: 1.4 }, gives: {}, smoke: 0.3, wide: 0.22,
    first: (c) => `À l’arsenal de ${c}, les fusils sortent tous pareils, et les sentinelles fouillent aussi ceux qui entrent. Il est bâti à l’écart, et ce n’est pas par modestie.`,
    does: 'Fabrique des fusils, des canons, puis des obus. Une armée sans arsenal compte ses cartouches.',
  },
  caserne: {
    names: ['la caserne', 'une caserne', 'casernes'], era: 10, tech: 'regiments', district: 'faubourg', per: 800, from: 110, most: 1,
    cost: { bois: 25, pierre: 50 }, days: 900, staff: { officier: 4 }, pull: { guerre: 1.1, pouvoir: 0.6 }, gives: { armes: 0.15, ordre: 0.1 }, wide: 0.24,
    first: (c) => `La caserne de ${c} : trois étages de lits alignés, une cour, un drapeau. Le tambour réveille aussi tout le quartier, qui n’avait rien demandé.`,
    does: 'Des soldats logés, nourris et exercés toute l’année. L’armée part plus vite et tient mieux.',
  },
  bourse: {
    names: ['la bourse', 'une bourse', 'bourses'], era: 10, tech: 'actions', district: 'centre', per: 1200, from: 160, most: 1,
    cost: { bois: 20, pierre: 80 }, days: 1100, staff: { courtier: 4 }, pull: { commerce: 1.1 }, gives: { tresor: 0.3, transport: 0.05 }, wide: 0.2,
    first: (c) => `Sous les colonnes de la bourse de ${c}, on vend le quart d’un navire qui n’est pas rentré. À midi on est riche, à deux heures on ne sait plus.`,
    does: 'On y met son argent en commun pour bâtir plus grand. Elle peut aussi s’affoler, et ruiner tout le monde en trois jours.',
  },
  cafe: {
    names: ['le café', 'un café', 'cafés'], era: 10, tech: 'gazette', district: 'centre', per: 400, from: 90, most: 3,
    cost: { bois: 12, pierre: 10 }, days: 260, staff: { cafetier: 2 }, pull: { confort: 0.8, curiosite: 0.4 }, gives: { confort: 0.05, savoir: 0.04, nouvelles: 0.05 }, wide: 0.13,
    first: (c) => `Une boisson noire et amère, des journaux sur des baguettes, et des gens qui refont le monde jusqu’à la nuit. Le premier café de ${c} ne désemplit pas.`,
    does: 'On y lit, on y parle, on y prépare parfois autre chose. Les idées vont plus vite.',
  },
  gazette: {
    names: ['le journal', 'un journal', 'journaux'], era: 10, tech: 'gazette', district: 'centre', per: 1200, from: 150, most: 1, next: 'antenne',
    cost: { bois: 20, pierre: 20 }, days: 450, staff: { journaliste: 3 }, pull: { curiosite: 0.6, commerce: 0.5, colere: 0.3 }, gives: { nouvelles: 0.25, ordre: 0.03 }, wide: 0.15,
    first: (c) => `Les presses de la gazette de ${c} tournent toute la nuit, et les crieurs partent avant l’aube. Le premier numéro contient déjà un démenti.`,
    does: 'Les nouvelles des autres villes, les prix, les idées. Les découvertes d’ailleurs arrivent plus tôt.',
  },

  // --- XVIIIe siècle ---
  mine: {
    names: ['la mine', 'une mine', 'mines'], era: 10, tech: 'manufacture', district: 'mine', per: 260, from: 80, most: 4, seam: ['charbon', 'fer', 'uranium'],
    cost: { bois: 40, pierre: 10 }, days: 600, staff: { mineur: 10 }, pull: { mines: 1.2, bois: 0.9 }, gives: {}, smoke: 0.2, wide: 0.2,
    first: (c) => `Un puits, un treuil, un cheval qui tourne en rond : la mine de ${c} descend à trente mètres. En bas, on travaille à genoux, et l’on remonte de la nuit en morceaux.`,
    does: 'Descend chercher le charbon et le minerai. Sans elle, ni fonte, ni vapeur. On y meurt plus qu’ailleurs.',
  },
  hautfourneau: {
    names: ['le haut fourneau', 'un haut fourneau', 'hauts fourneaux'], era: 11, tech: 'coke', district: 'industrie', per: 600, from: 120, most: 2, next: 'acierie',
    cost: { bois: 20, pierre: 90 }, days: 1300, staff: { fondeur: 8 }, pull: { mines: 0.5, bois: 0.7, guerre: 0.5 }, gives: { batir: 0.05 }, smoke: 1, wide: 0.21,
    first: (c) => `Le haut fourneau de ${c} ne s’éteint plus : s’il refroidit, il est perdu. La nuit, le ciel est rouge jusqu’aux villages voisins, qui croient à un incendie la première semaine.`,
    does: 'Change le minerai de fer et le charbon en fonte.',
  },
  filature: {
    names: ['la filature', 'une filature', 'filatures'], era: 11, tech: 'filature', district: 'industrie', per: 350, from: 100, most: 4,
    cost: { bois: 40, pierre: 60 }, days: 1200, staff: { fileur: 10 }, wear: 0.5, pull: { commerce: 1, confort: 0.5 }, gives: { tresor: 0.08 }, smoke: 0.4, wide: 0.24,
    first: (c) => `Cinq étages, quatre cents broches et un bruit d’averse : à la filature de ${c}, on se parle par signes. Les fils cassés, ce sont les petites mains qui les rattrapent.`,
    does: 'Un seul bâtiment file et tisse autant que mille rouets. Le drap devient bon marché.',
  },
  relaisposte: {
    names: ['la poste', 'une poste', 'postes'], era: 11, tech: 'diligences', district: 'centre', per: 1200, from: 110, most: 1, next: 'telegraphe',
    cost: { bois: 20, pierre: 20 }, days: 400, staff: { facteur: 3 }, pull: { distance: 1.2, pouvoir: 0.4 }, gives: { nouvelles: 0.2, transport: 0.1 }, wide: 0.17,
    first: (c) => `Une cour, douze chevaux, une malle jaune : le courrier quitte ${c} le mardi et le vendredi, qu’il pleuve ou non. On écrit enfin à ceux qui sont partis.`,
    does: 'Des chevaux frais tous les vingt kilomètres. Les lettres et les voyageurs partent à jour fixe.',
  },

  // --- XIXe siècle ---
  usine: {
    names: ['l’usine', 'une usine', 'usines'], era: 12, tech: 'usine', district: 'industrie', per: 300, from: 120, most: 4,
    cost: { bois: 30, pierre: 80, fonte: 30 }, days: 1600, staff: { ouvrier: 8, mecanicien: 4 }, wear: 1, pull: { commerce: 0.9, bras: 0.6 }, gives: { industrie: 0.1, tresor: 0.12 }, smoke: 0.9, wide: 0.27,
    first: (c) => `Un toit en dents de scie, une cheminée de quarante mètres, un sifflet. L’usine de ${c} avale trois cents personnes à six heures du matin et les rend à la nuit.`,
    does: 'Fabrique les outils et les machines dont tout le reste a besoin.',
  },
  acierie: {
    names: ['l’aciérie', 'une aciérie', 'aciéries'], era: 12, tech: 'acier', district: 'industrie', per: 600, from: 160, most: 2,
    cost: { pierre: 90, fonte: 60 }, days: 2000, staff: { fondeur: 10, ingenieur: 1 }, wear: 1, pull: { guerre: 0.6, distance: 0.5, place: 0.4 }, gives: { batir: 0.1 }, smoke: 1.4, wide: 0.29,
    first: (c) => `On renverse la cuve, et une rivière blanche coule dans l’aciérie de ${c}. Il en sort des rails, des poutres et des canons, à la tonne, comme on fait du pain.`,
    does: 'Change le minerai et le charbon en acier : rails, immeubles, machines, obus.',
  },
  gare: {
    names: ['la gare', 'une gare', 'gares'], era: 12, tech: 'locomotive', district: 'centre', per: 1500, from: 110, most: 1,
    cost: { bois: 30, pierre: 60, fonte: 40 }, days: 1500, staff: { cheminot: 7 }, pull: { distance: 1.7, commerce: 0.7, mines: 0.3 }, gives: { transport: 0.3, nouvelles: 0.1 }, smoke: 0.4, wide: 0.28,
    first: (c) => `Une nef de fer et de verre, une horloge, et la fumée qui monte sous le toit : la gare de ${c} est la nouvelle porte de la ville. On y pleure et on s’y embrasse plus que partout ailleurs.`,
    does: 'Le point de départ des voies ferrées. Le charbon, le grain et les gens partent vers les villes reliées.',
  },
  gazometre: {
    names: ['l’usine à gaz', 'une usine à gaz', 'usines à gaz'], era: 12, tech: 'gaz', district: 'industrie', per: 1000, from: 140, most: 1, next: 'centrale',
    cost: { pierre: 40, fonte: 30 }, days: 900, staff: { chimiste: 4 }, pull: { lumiere: 1.3, confort: 0.5 }, gives: { confort: 0.04, ordre: 0.05 }, smoke: 0.8, wide: 0.2,
    first: (c) => `Un énorme tambour de fer monte et descend tout seul près de ${c} : c’est le gaz qu’il garde. Ce soir, à l’heure où l’on se couchait, les rues restent claires.`,
    does: 'Tire du charbon le gaz qui éclaire les rues et les ateliers.',
  },
  hopital: {
    names: ['l’hôpital', 'un hôpital', 'hôpitaux'], era: 12, tech: 'anesthesie', district: 'faubourg', per: 700, from: 120, most: 2,
    cost: { bois: 30, pierre: 80 }, days: 1600, staff: { medecin: 4, infirmier: 8 }, power: 20, pull: { maladie: 1.6 }, gives: { sante: 0.25, hygiene: 0.2 }, wide: 0.25,
    first: (c) => `Des pavillons séparés, de grandes fenêtres, une odeur de propre qui fait peur. À l’hôpital de ${c}, pour la première fois, on a plus de chances de sortir debout.`,
    does: 'On y opère, on y accouche, on y isole les fièvres. Il use des remèdes.',
  },
  ecole: {
    names: ['l’école', 'une école', 'écoles'], era: 12, tech: 'ecole', district: 'faubourg', per: 350, from: 80, most: 4,
    cost: { bois: 20, pierre: 30 }, days: 700, staff: { instituteur: 4 }, pull: { curiosite: 1, pouvoir: 0.4, colere: 0.4 }, gives: { savoir: 0.3, naissances: 0.05, ordre: 0.05 }, wide: 0.18,
    first: (c) => `Deux portes, une cour, un marronnier. L’école de ${c} sonne à huit heures, et des enfants qui auraient gardé les oies apprennent que la Terre tourne.`,
    does: 'Tous les enfants y passent. Sans elle, pas d’ingénieurs, pas d’infirmiers : les places restent vides.',
  },
  centrale: {
    names: ['la centrale électrique', 'une centrale électrique', 'centrales électriques'], era: 12, tech: 'dynamo', district: 'industrie', per: 700, from: 150, most: 3,
    cost: { pierre: 50, fonte: 40, machines: 4 }, days: 1700, staff: { electricien: 5 }, wear: 1.5, pull: { lumiere: 1.6, bras: 0.5 }, gives: {}, smoke: 1.2, wide: 0.26,
    first: (c) => `Quatre chaudières, quatre dynamos, et des fils qui partent vers la ville. Quand on baisse la manette de la centrale de ${c}, un « oh » monte de toutes les rues à la fois.`,
    does: 'Brûle du charbon, rend du courant. Les tramways, les ateliers et les lampes en dépendent.',
  },
  chantier: {
    names: ['le chantier naval', 'un chantier naval', 'chantiers navals'], era: 12, tech: 'bateauvapeur', district: 'port', per: 1200, from: 130, most: 1, coast: true, next: 'terminal',
    cost: { bois: 60, fonte: 40 }, days: 1500, staff: { docker: 6, mecanicien: 3 }, pull: { mer: 1.8, commerce: 0.4 }, gives: { mer: 0.4 }, smoke: 0.5, wide: 0.28,
    first: (c) => `Sur la cale de ${c}, une coque de fer grande comme une rue attend la marée. Les vieux charpentiers sont venus voir si le fer flotte. Il flotte.`,
    does: 'Construit et répare des vapeurs. Les marchandises lourdes prennent la mer.',
  },
  conserverie: {
    names: ['la conserverie', 'une conserverie', 'conserveries'], era: 12, tech: 'conserves', district: 'industrie', per: 800, from: 130, most: 2,
    cost: { bois: 25, pierre: 30, fonte: 8 }, days: 800, staff: { conserveur: 6 }, pull: { faim: 1, guerre: 0.4, mer: 0.3 }, gives: { garde: 0.3 }, smoke: 0.3, wide: 0.22,
    first: (c) => `La conserverie de ${c} met l’été en boîte. Il faudra encore trente ans pour que quelqu’un invente l’ouvre-boîte ; en attendant, on prend un marteau.`,
    does: 'Enferme les bonnes récoltes pour les mauvaises années.',
  },
  grandmagasin: {
    names: ['le grand magasin', 'un grand magasin', 'grands magasins'], era: 12, tech: 'charpentes', district: 'centre', per: 1000, from: 200, most: 1, next: 'supermarche',
    cost: { pierre: 70, fonte: 40 }, days: 1500, staff: { commis: 7 }, power: 15, pull: { commerce: 1.2, confort: 0.9 }, gives: { tresor: 0.2, confort: 0.08 }, wide: 0.24,
    first: (c) => `Une verrière, un escalier d’opéra, des prix écrits, et l’on peut entrer sans rien acheter. Personne, à ${c}, ne ressort sans rien.`,
    does: 'Tout ce que font les usines, au même endroit. Les gens vivent mieux, et la ville touche sa part.',
  },
  parlement: {
    names: ['le parlement', 'un parlement', 'parlements'], era: 11, tech: 'droits', district: 'centre', per: 5000, from: 180, most: 1,
    cost: { bois: 20, pierre: 130 }, days: 2200, staff: { depute: 6 }, pull: { colere: 1.6, pouvoir: 0.6 }, gives: { ordre: 0.25 }, wide: 0.27,
    first: (c) => `Des colonnes, un escalier fait pour des photographies qui n’existent pas encore, et un demi-cercle de bancs : c’est le parlement de ${c}. On s’y crie dessus dans les règles, ce qui évite de le faire dans la rue.`,
    does: 'On y vote les lois. La colère y trouve une porte plutôt qu’un pavé.',
  },
  telegraphe: {
    names: ['le central télégraphique', 'un central télégraphique', 'centraux télégraphiques'], era: 12, tech: 'telegraphe', district: 'centre', per: 1500, from: 120, most: 1, next: 'antenne',
    cost: { bois: 25, pierre: 20, fonte: 10 }, days: 600, staff: { facteur: 4 }, pull: { distance: 1.2, pouvoir: 0.7, guerre: 0.4 }, gives: { nouvelles: 0.4, ordre: 0.05 }, wide: 0.17,
    first: (c) => `Des fils arrivent de partout au central de ${c}, et une salle entière tape du bout du doigt. Le premier télégramme payé dit : « Bien arrivé. »`,
    does: 'Reçoit et envoie les dépêches vers toutes les villes reliées par un fil.',
  },
  cimenterie: {
    names: ['la cimenterie', 'une cimenterie', 'cimenteries'], era: 12, tech: 'ciment', district: 'industrie', per: 1200, from: 170, most: 1,
    cost: { bois: 20, pierre: 60, fonte: 15 }, days: 900, staff: { ouvrier: 5 }, pull: { place: 1.1 }, gives: { batir: 0.15 }, smoke: 0.9, wide: 0.24,
    first: (c) => `Tout est gris autour de la cimenterie de ${c}, même les pigeons. Mais les quais, les ponts et les caves de la ville en sortent, en sacs.`,
    does: 'Cuit la pierre en ciment. Il en faut pour presque tout ce qui se bâtit ensuite.',
  },

  // --- Début du XXe siècle ---
  derrick: {
    names: ['les derricks', 'un champ de derricks', 'champs de derricks'], era: 13, tech: 'petrole', district: 'mine', per: 900, from: 120, most: 2, seam: ['petrole'],
    cost: { bois: 50, fonte: 20, machines: 2 }, days: 900, staff: { foreur: 7 }, wear: 1, pull: { commerce: 1.2, lumiere: 0.5 }, gives: { tresor: 0.15 }, smoke: 0.3, wide: 0.24,
    first: (c) => `La terre gronde, puis une colonne noire monte plus haut que la tour. Tout le monde danse dessous, à ${c}, et personne ne récupérera jamais sa chemise.`,
    does: 'Pompe le pétrole. Une ville qui en a n’a plus besoin d’avoir autre chose.',
  },
  raffinerie: {
    names: ['la raffinerie', 'une raffinerie', 'raffineries'], era: 13, tech: 'moteur', district: 'industrie', per: 1100, from: 180, most: 1,
    cost: { acier: 40, ciment: 30, machines: 3 }, days: 1600, staff: { raffineur: 7 }, wear: 1.5, power: 20, pull: { distance: 0.8, commerce: 0.8 }, gives: {}, smoke: 1, wide: 0.27,
    first: (c) => `Des colonnes d’argent, une torche qui ne s’éteint jamais, et une pancarte : « Défense de fumer. » À la raffinerie de ${c}, on la prend au sérieux.`,
    does: 'Change le pétrole en essence.',
  },
  usineauto: {
    names: ['l’usine d’automobiles', 'une usine d’automobiles', 'usines d’automobiles'], era: 13, tech: 'automobile', district: 'industrie', per: 900, from: 220, most: 1, next: 'usineauto2',
    cost: { acier: 50, ciment: 40, machines: 5 }, days: 2400, staff: { monteur: 10, mecanicien: 3, ingenieur: 1 }, power: 40, wear: 2, pull: { distance: 1, commerce: 1, confort: 0.5 }, gives: { tresor: 0.15 }, smoke: 0.7, wide: 0.3,
    first: (c) => `La première voiture sort de l’usine de ${c} à neuf heures. À neuf heures dix, elle a renversé un étal de choux. On peut la choisir de la couleur que l’on veut, pourvu que ce soit noir.`,
    does: 'Des automobiles, des camions, et des avions pour qui sait les faire.',
  },
  aerodrome: {
    names: ['l’aérodrome', 'un aérodrome', 'aérodromes'], era: 13, tech: 'avion', district: 'campagne', per: 2500, from: 170, most: 1, next: 'aeroport',
    cost: { bois: 40, acier: 10 }, days: 800, staff: { aviateur: 3, mecanicien: 2 }, pull: { guerre: 1, distance: 0.7, curiosite: 0.4 }, gives: { transport: 0.05, armes: 0.1, nouvelles: 0.1 }, wide: 0.3,
    first: (c) => `Un pré tondu, une manche à air, trois hangars de toile. Le dimanche, tout ${c} vient voir des fous s’envoler, et reste jusqu’au soir pour les compter au retour.`,
    does: 'Des avions pour le courrier, et pour regarder l’ennemi d’en haut.',
  },
  cinema: {
    names: ['le cinéma', 'un cinéma', 'cinémas'], era: 13, tech: 'cinema', district: 'centre', per: 700, from: 130, most: 3,
    cost: { bois: 15, pierre: 20, ciment: 10 }, days: 700, staff: { projectionniste: 2, commis: 1 }, power: 15, pull: { confort: 1.3 }, gives: { confort: 0.1, ordre: 0.03 }, wide: 0.18,
    first: (c) => `Le noir se fait, un piano commence, et quatre cents personnes de ${c} oublient en même temps de fermer la bouche.`,
    does: 'Deux heures ailleurs pour le prix d’un pain. On supporte mieux la semaine.',
  },
  usinechimique: {
    names: ['l’usine chimique', 'une usine chimique', 'usines chimiques'], era: 12, tech: 'engrais', district: 'industrie', per: 800, from: 170, most: 2,
    cost: { pierre: 50, fonte: 40 }, days: 1500, staff: { chimiste: 8 }, wear: 1, pull: { faim: 1.1, maladie: 0.5, guerre: 0.3 }, gives: {}, smoke: 1.1, wide: 0.27,
    first: (c) => `Des cuves, des tuyaux, une fumée jaune certains jours. L’usine chimique de ${c} sent mauvais, et les champs d’alentour n’ont jamais été aussi verts.`,
    does: 'Fait des engrais, des remèdes, et bientôt du plastique.',
  },
  barrage: {
    names: ['le barrage', 'un barrage', 'barrages'], era: 13, tech: 'beton', district: 'campagne', per: 1200, from: 200, most: 1, river: true,
    cost: { ciment: 120, acier: 30, machines: 4 }, days: 3500, staff: { electricien: 4 }, wear: 0.5, pull: { lumiere: 1.2, air: 0.8 }, gives: { propre: 0.05, champs: 0.05 }, wide: 0.3,
    first: (c) => `Un mur courbe entre deux collines, et derrière, un lac qui n’était pas là. Le barrage de ${c} donne du courant sans rien brûler. Au fond de l’eau, il reste un clocher.`,
    does: 'La rivière fait tourner les turbines. Ni charbon, ni fumée.',
  },
  antenne: {
    names: ['la maison de la radio', 'une maison de la radio', 'maisons de la radio'], era: 13, tech: 'radio', district: 'centre', per: 3000, from: 150, most: 1,
    cost: { pierre: 30, acier: 25 }, days: 900, staff: { speaker: 4, technicien: 1 }, power: 25, pull: { pouvoir: 1, confort: 0.7, curiosite: 0.4 }, gives: { nouvelles: 0.4, confort: 0.05, ordre: 0.08 }, wide: 0.19,
    first: (c) => `« Allô, allô, ici ${c}. » Une grande aiguille d’acier au-dessus des toits, et la même voix dans toutes les cuisines.`,
    does: 'La radio, puis la télévision. Tout le pays entend la même chose au même moment.',
  },
  bureaux: {
    names: ['le gratte-ciel', 'un gratte-ciel', 'gratte-ciel'], era: 13, tech: 'gratteciel', district: 'centre', per: 450, from: 300, most: 6,
    cost: { acier: 50, ciment: 50, machines: 2 }, days: 2600, staff: { commis: 13, ingenieur: 3 }, power: 40, pull: { place: 1.3, commerce: 0.9 }, gives: { tresor: 0.2, logis: 0.12 }, wide: 0.2,
    first: (c) => `Les monteurs déjeunent assis sur une poutre, les pieds dans le vide. Le premier gratte-ciel de ${c} fait trente étages, et l’on voit d’en haut qu’il manque des arbres.`,
    does: 'Des bureaux empilés. Beaucoup de monde et d’argent sur très peu de terrain.',
  },
  electromenager: {
    names: ['l’usine d’appareils', 'une usine d’appareils', 'usines d’appareils'], era: 13, tech: 'menager', district: 'industrie', per: 900, from: 200, most: 2,
    cost: { acier: 30, ciment: 30, machines: 4 }, days: 1700, staff: { monteur: 7, technicien: 2 }, power: 25, wear: 1.5, pull: { confort: 1.4, commerce: 0.7 }, gives: { tresor: 0.12 }, smoke: 0.3, wide: 0.26,
    first: (c) => `Il sort de l’usine de ${c} un cube blanc qui garde le lait au froid, et un tambour qui lave le linge pendant qu’on lit le journal.`,
    does: 'Machines à laver, réfrigérateurs, postes de radio, puis ordinateurs et téléphones.',
  },

  // --- Milieu du XXe siècle ---
  recherche: {
    names: ['le centre de recherche', 'un centre de recherche', 'centres de recherche'], era: 13, tech: 'atome', district: 'faubourg', per: 1500, from: 180, most: 1,
    cost: { pierre: 40, acier: 30, ciment: 30, machines: 3 }, days: 2200, staff: { physicien: 6, ingenieur: 3, agronome: 2 }, power: 40, pull: { curiosite: 1.6, guerre: 0.7, pouvoir: 0.4 }, gives: { savoir: 0.6, champs: 0.06 }, wide: 0.27,
    first: (c) => `Des couloirs, des tableaux noirs, une machine à café qui a vu passer trois prix de science. Au centre de recherche de ${c}, on éteint rarement la lumière.`,
    does: 'Des laboratoires entiers au lieu d’un génie seul dans un grenier, et derrière, des carrés de blé que l’on compare épi par épi.',
  },
  nucleaire: {
    names: ['la centrale nucléaire', 'une centrale nucléaire', 'centrales nucléaires'], era: 14, tech: 'fission', district: 'campagne', per: 2500, from: 300, most: 1,
    cost: { acier: 80, ciment: 150, machines: 8 }, days: 4500, staff: { physicien: 4, electricien: 4 }, wear: 2, pull: { lumiere: 1.3, air: 0.7, pouvoir: 0.4 }, gives: { propre: 0.1 }, wide: 0.32,
    first: (c) => `Deux tours larges comme des places, d’où ne sort que de la vapeur. La centrale de ${c} éclaire tout le pays avec quelques barres de métal. On répète l’alarme le premier mercredi du mois.`,
    does: 'Un peu d’uranium, énormément de courant, pas de fumée. Il faut la surveiller toujours.',
  },
  aeroport: {
    names: ['l’aéroport', 'un aéroport', 'aéroports'], era: 14, tech: 'reaction', district: 'campagne', per: 3000, from: 250, most: 1,
    cost: { acier: 50, ciment: 100, machines: 3 }, days: 2800, staff: { aviateur: 3, technicien: 4, commis: 2 }, power: 40, wear: 1, pull: { distance: 1.4, commerce: 0.7, confort: 0.4 }, gives: { transport: 0.25, nouvelles: 0.1, tresor: 0.1 }, wide: 0.36,
    first: (c) => `Une piste de trois kilomètres, une tour de verre, et des gens en tongs un mardi de janvier. L’aéroport de ${c} met le bout du monde à dix heures.`,
    does: 'Des avions à réaction. On part loin, et les maladies aussi.',
  },
  supermarche: {
    names: ['le supermarché', 'un supermarché', 'supermarchés'], era: 14, tech: 'autoroutes', district: 'faubourg', per: 700, from: 160, most: 3,
    cost: { acier: 25, ciment: 40 }, days: 1000, staff: { commis: 8, chauffeur: 4 }, power: 25, pull: { confort: 1, commerce: 1 }, gives: { confort: 0.08, tresor: 0.12, garde: 0.1 }, wide: 0.27,
    first: (c) => `Un hangar, un parking, un chariot dont une roue tire à gauche. Au supermarché de ${c}, on trouve des fraises en hiver, et l’on oublie ce que l’on était venu chercher.`,
    does: 'Tout, tout le temps, pour tous. Les petites boutiques ferment.',
  },
  terminal: {
    names: ['le port à conteneurs', 'un port à conteneurs', 'ports à conteneurs'], era: 14, tech: 'conteneurs', district: 'port', per: 3000, from: 200, most: 1, coast: true,
    cost: { acier: 70, ciment: 80, machines: 5 }, days: 2400, staff: { docker: 5, technicien: 2 }, power: 30, wear: 1.5, pull: { mer: 1.6, commerce: 1 }, gives: { mer: 0.8, tresor: 0.2 }, wide: 0.32,
    first: (c) => `Des girafes d’acier au bord de l’eau, et des montagnes de boîtes de couleur. Au port de ${c}, un navire vide ses mille conteneurs en un jour, avec dix personnes.`,
    does: 'Les marchandises du monde entier, pour presque rien.',
  },
  silo: {
    names: ['le silo à missiles', 'un silo à missiles', 'silos à missiles'], era: 14, tech: 'bombe', district: 'campagne', per: 6000, from: 300, most: 1,
    cost: { acier: 60, ciment: 80, uranium: 4, machines: 4 }, days: 2600, staff: { officier: 3, technicien: 2 }, power: 15, pull: { guerre: 1.8, pouvoir: 0.8 }, gives: { armes: 0.4 }, wide: 0.2,
    first: (c) => `Un couvercle de béton dans un champ de betteraves, une clôture, un chien. Tout ${c} sait ce qu’il y a dessous, et tout le monde parle des betteraves.`,
    does: 'Une arme que l’on construit en espérant ne jamais s’en servir. Personne n’attaque celui qui l’a.',
  },
  basespatiale: {
    names: ['la base de lancement', 'une base de lancement', 'bases de lancement'], era: 14, tech: 'fusee', district: 'campagne', per: 8000, from: 350, most: 1,
    cost: { acier: 100, ciment: 100, machines: 10 }, days: 4000, staff: { ingenieur: 6, astronaute: 2, technicien: 3 }, power: 60, wear: 2, pull: { curiosite: 1.3, pouvoir: 1 }, gives: { savoir: 0.15 }, wide: 0.32,
    first: (c) => `Une tour rouge, une fosse, un compte à rebours. À la base de ${c}, trois cents personnes retiennent leur souffle en même temps, et l’une d’elles croise les doigts dans sa poche.`,
    does: 'Des fusées pour les satellites, puis pour des gens.',
  },

  // --- Aujourd'hui ---
  fabpuces: {
    names: ['la fabrique de puces', 'une fabrique de puces', 'fabriques de puces'], era: 15, tech: 'puce', district: 'industrie', per: 1500, from: 260, most: 1,
    cost: { acier: 50, ciment: 80, machines: 10 }, days: 3200, staff: { technicien: 7, ingenieur: 2 }, power: 60, wear: 2, pull: { commerce: 1.3, confort: 0.8, curiosite: 0.4 }, gives: { tresor: 0.2 }, wide: 0.28,
    first: (c) => `Dans la salle blanche de ${c}, un grain de poussière est un rocher. On y grave une ville entière sur un ongle, avec de la lumière.`,
    does: 'Des puces pour tout ce qui se branche. Le monde entier en dépend, et il y en a très peu.',
  },
  serveurs: {
    names: ['le centre de données', 'un centre de données', 'centres de données'], era: 15, tech: 'internet', district: 'faubourg', per: 2500, from: 250, most: 1,
    cost: { acier: 40, ciment: 60, ordinateurs: 15 }, days: 1800, staff: { informaticien: 7 }, power: 120, wear: 1, pull: { curiosite: 1.2, commerce: 1 }, gives: { nouvelles: 0.5, savoir: 0.4, tresor: 0.15 }, wide: 0.26,
    first: (c) => `Un bâtiment sans fenêtres qui bourdonne près de ${c}. C’est là qu’habitent les photos de vacances, les messages d’amour et toutes les encyclopédies.`,
    does: 'Garde et sert tout ce que le réseau contient. Dévore du courant.',
  },
  solaire: {
    names: ['le champ solaire', 'un champ solaire', 'champs solaires'], era: 15, tech: 'solaire', district: 'campagne', per: 900, from: 120, most: 3,
    cost: { acier: 25, puces: 10 }, days: 900, staff: { technicien: 2 }, wear: 0.3, pull: { air: 1.6, lumiere: 0.8 }, gives: { propre: 0.15 }, wide: 0.32,
    first: (c) => `Des rangées de miroirs bleus tournés vers le sud, et des moutons dessous, pour l’herbe. Le champ solaire de ${c} travaille en silence, sauf la nuit.`,
    does: 'Du courant sans fumée, tant qu’il fait jour.',
  },
  eoliennes: {
    names: ['les éoliennes', 'un parc d’éoliennes', 'parcs d’éoliennes'], era: 15, tech: 'eolien', district: 'campagne', per: 900, from: 120, most: 3,
    cost: { acier: 45, ciment: 30, machines: 2 }, days: 1000, staff: { technicien: 2 }, wear: 0.5, pull: { air: 1.6, lumiere: 0.7 }, gives: { propre: 0.12 }, wide: 0.32,
    first: (c) => `Trois géantes blanches sur la colline de ${c}. Une pétition pour, une pétition contre, et le vent, que personne n’avait consulté.`,
    does: 'Du courant quand le vent souffle.',
  },
  usineauto2: {
    names: ['l’usine robotisée', 'une usine robotisée', 'usines robotisées'], era: 15, tech: 'robots', district: 'industrie', per: 1500, from: 260, most: 1,
    cost: { acier: 60, ciment: 50, machines: 12 }, days: 2600, staff: { technicien: 5, ingenieur: 3 }, power: 80, wear: 3, pull: { bras: 1.2, commerce: 1 }, gives: { tresor: 0.25, industrie: 0.1 }, smoke: 0.2, wide: 0.3,
    first: (c) => `Cent bras orange dansent dans le noir, et huit personnes les regardent derrière une vitre. L’usine de ${c} n’a plus de vestiaire.`,
    does: 'Les robots montent les voitures. On en fait quatre fois plus, avec trois fois moins de monde.',
  },
  reacteur: {
    names: ['le réacteur à fusion', 'un réacteur à fusion', 'réacteurs à fusion'], era: 16, tech: 'fusion', district: 'campagne', per: 6000, from: 350, most: 1,
    cost: { acier: 150, ciment: 150, machines: 20, puces: 30 }, days: 6000, staff: { physicien: 6, electricien: 3 }, wear: 2, pull: { lumiere: 1.4, air: 1.4 }, gives: { propre: 0.3 }, wide: 0.32,
    first: (c) => `Une étoile dans un anneau, tenue par des aimants. À ${c}, le compteur dit que tout le pays s’éclaire avec un seau d’eau de mer.`,
    does: 'Du courant presque sans fin.',
  },
  aspirateurs: {
    names: ['l’usine à nettoyer le ciel', 'une usine à nettoyer le ciel', 'usines à nettoyer le ciel'], era: 16, tech: 'captage', district: 'campagne', per: 2500, from: 200, most: 1,
    cost: { acier: 70, ciment: 60, machines: 10, puces: 10 }, days: 2600, staff: { technicien: 4, chimiste: 2 }, power: 220, wear: 2, pull: { air: 2 }, gives: { puits: 1 }, wide: 0.32,
    first: (c) => `Des murs de ventilateurs au milieu de rien, et un tuyau qui descend dans la roche. Près de ${c}, on rend à la terre ce que les cheminées des grands-parents lui avaient pris.`,
    does: 'Reprend le carbone dans l’air et l’enferme dans la pierre. La planète se refroidit, un tout petit peu chaque année.',
  },
  serrehaute: {
    names: ['la ferme à étages', 'une ferme à étages', 'fermes à étages'], era: 16, tech: 'etages', district: 'faubourg', per: 800, from: 180, most: 3,
    cost: { acier: 40, ciment: 40, machines: 4, puces: 5 }, days: 1800, staff: { agronome: 4, technicien: 2 }, power: 90, wear: 0.8, pull: { faim: 1.3, place: 1, air: 0.6, confort: 0.3 }, gives: { champs: 0.15, bras: 0.06, confort: 0.05, sante: 0.04 }, wide: 0.2,
    first: (c) => `Une tour verte dans un quartier gris. On y récolte des fraises en février, au neuvième. À ${c}, les enfants croient que les salades naissent dans les ascenseurs.`,
    does: 'Des légumes frais toute l’année, à deux rues de chez soi, et des champs que l’on peut rendre à la forêt.',
  },
  tri: {
    names: ['l’usine de tri', 'une usine de tri', 'usines de tri'], era: 16, tech: 'recyclage', district: 'industrie', per: 1500, from: 180, most: 1,
    cost: { acier: 40, ciment: 40, machines: 8 }, days: 1900, staff: { technicien: 7 }, power: 60, wear: 1.5, pull: { mines: 1.5, air: 0.9 }, gives: { propre: 0.08 }, wide: 0.28,
    first: (c) => `Un tapis roulant, des mains de métal qui ne se trompent presque jamais, et trois tas qui sortent de l’autre côté. À ${c}, on ne dit plus « jeter » : on dit « rendre ».`,
    does: 'Reprend l’acier, le plastique et les puces dans ce que l’on a jeté. Les mines se reposent.',
  },

  // --- Les merveilles : la première ville qui en finit une garde la seule du monde (voir wonders.ts) ---
  palaisverre: {
    names: ['le palais de verre', 'un palais de verre', 'palais de verre'], era: 12, tech: 'machinesoutils', district: 'faubourg', per: 1e5, from: 300, most: 1, wonder: true,
    cost: { fonte: 110, pierre: 90, bois: 40 }, days: 24000, staff: { commis: 6, ingenieur: 2 }, pull: { commerce: 1.1, curiosite: 0.8, pouvoir: 0.5 }, gives: { tresor: 0.25, savoir: 0.15, nouvelles: 0.1 }, wide: 0.46,
    first: (c) => `Une serre longue de six cents pas, et dedans, le monde entier : des machines, des tapis, un éléphant en sucre. Le palais de verre de ${c} ouvre à dix heures. À midi, on a perdu quarante enfants, et retrouvé trente-neuf. Le dernier dort dans une locomotive.`,
    does: 'Une exposition où chaque peuple montre ce qu’il sait faire. On vient de partout, on paie son entrée, et l’on repart avec des idées.',
  },
  tourfer: {
    names: ['la tour de fer', 'une tour de fer', 'tours de fer'], era: 12, tech: 'charpentes', district: 'centre', per: 1e5, from: 320, most: 1, wonder: true,
    cost: { acier: 180, fonte: 60, pierre: 60 }, days: 32000, staff: { commis: 5, cafetier: 3 }, pull: { pouvoir: 1.2, commerce: 0.6, curiosite: 0.5 }, gives: { nouvelles: 0.25, tresor: 0.2, confort: 0.05 }, wide: 0.46,
    first: (c) => `La tour de fer de ${c} est finie. Les artistes de la ville ont signé une lettre pour qu’on la démonte : une honte, un squelette, un lampadaire tragique. Le dimanche, ils font la queue comme tout le monde.`,
    does: 'Elle ne sert à rien, et tout le monde veut la voir. Puis quelqu’un accroche une antenne tout en haut.',
  },
  geante: {
    names: ['la géante du port', 'une géante sur son port', 'géantes'], era: 13, tech: 'beton', district: 'port', per: 1e5, from: 320, most: 1, wonder: true, coast: true,
    cost: { acier: 110, ciment: 90, pierre: 80 }, days: 29000, staff: { commis: 4, docker: 2 }, pull: { mer: 1.2, pouvoir: 0.9, bras: 0.8 }, gives: { logis: 0.1, tresor: 0.12, mer: 0.15 }, wide: 0.4,
    first: (c) => `Elle tient une lampe au bout de son bras, et elle regarde la mer. On voit la géante du port de ${c} une heure avant la côte. Sur les ponts, des gens qui n’ont qu’une valise se taisent d’un seul coup.`,
    does: 'La première chose que voient ceux qui arrivent. Beaucoup de familles choisissent cette ville à cause d’elle.',
  },
  tournuages: {
    names: ['la tour des nuages', 'une tour des nuages', 'tours des nuages'], era: 13, tech: 'gratteciel', district: 'centre', per: 1e5, from: 380, most: 1, wonder: true,
    cost: { acier: 220, ciment: 140, machines: 4 }, days: 35000, staff: { commis: 10, courtier: 2 }, power: 40, wear: 1, pull: { place: 1, commerce: 1, pouvoir: 0.9 }, gives: { tresor: 0.35, logis: 0.12, confort: 0.05 }, wide: 0.4,
    first: (c) => `Cent deux étages. Du haut de la tour des nuages, ${c} ressemble à une maquette que l’on pourrait soulever d’une main. L’ascenseur met une minute, et personne ne parle pendant cette minute-là.`,
    does: 'Des milliers de bureaux empilés sur un terrain de la taille d’un pré. L’argent aime la vue.',
  },
  voiles: {
    names: ['l’opéra aux voiles', 'un opéra aux voiles', 'opéras aux voiles'], era: 14, tech: 'ordinateur', district: 'port', per: 1e5, from: 380, most: 1, wonder: true, coast: true,
    cost: { ciment: 180, acier: 90 }, days: 38000, staff: { projectionniste: 3, commis: 4 }, power: 25, pull: { confort: 1.2, pouvoir: 0.8, mer: 0.4 }, gives: { confort: 0.2, ordre: 0.12, tresor: 0.12 }, wide: 0.46,
    first: (c) => `L’opéra aux voiles de ${c} devait coûter sept millions. Il en a coûté cent. Plus personne n’en parle depuis qu’un soir, de la mer, quelqu’un a vu le soleil se coucher dedans.`,
    does: 'Des concerts tous les soirs, et une ville entière qui s’est mise à regarder son port.',
  },
  oreille: {
    names: ['la grande oreille', 'une grande oreille', 'grandes oreilles'], era: 14, tech: 'radar', district: 'campagne', per: 1e5, from: 380, most: 1, wonder: true,
    cost: { acier: 200, ciment: 80, machines: 6 }, days: 32000, staff: { physicien: 4, technicien: 3 }, power: 40, wear: 1, pull: { curiosite: 1.6, pouvoir: 0.4 }, gives: { savoir: 0.4, nouvelles: 0.1 }, wide: 0.46,
    first: (c) => `Une coupe d’acier large comme trois stades se tourne vers un coin du ciel où il n’y a rien. La grande oreille de ${c} écoute. La onzième nuit, le rien fait « toc », et recommence toutes les deux secondes.`,
    does: 'Elle écoute les étoiles, et entend au passage tout ce que disent les voisins.',
  },
  anneau: {
    names: ['le grand anneau', 'un grand anneau', 'grands anneaux'], era: 15, tech: 'puce', district: 'campagne', per: 1e5, from: 450, most: 1, wonder: true,
    cost: { acier: 220, ciment: 200, puces: 20, machines: 12 }, days: 48000, staff: { physicien: 8, ingenieur: 3 }, power: 180, wear: 2, pull: { curiosite: 1.8, pouvoir: 0.4 }, gives: { savoir: 0.6 }, wide: 0.5,
    first: (c) => `Un anneau sous les champs, si grand que les vaches du milieu ne savent pas qu’elles sont au milieu. Au grand anneau de ${c}, on lance deux grains de rien l’un contre l’autre, et l’on regarde ce qui tombe de leurs poches.`,
    does: 'On y casse la matière pour voir de quoi elle est faite. Tous les savants du monde veulent y passer un été.',
  },
  foretverre: {
    names: ['la forêt sous verre', 'une forêt sous verre', 'forêts sous verre'], era: 15, tech: 'renaturation', district: 'faubourg', per: 1e5, from: 420, most: 1, wonder: true,
    cost: { acier: 130, ciment: 80, puces: 6 }, days: 29000, staff: { agronome: 5, technicien: 2 }, power: 50, pull: { air: 1.6, confort: 0.7, curiosite: 0.4 }, gives: { propre: 0.35, sante: 0.12, confort: 0.1 }, wide: 0.46,
    first: (c) => `Trois bulles de verre, et dedans, une forêt entière avec sa pluie de seize heures. À ${c}, on peut de nouveau toucher des arbres qu’il ne restait plus que dans les livres. Les gens entrent en parlant fort, et ressortent en chuchotant.`,
    does: 'Un morceau de chaque forêt du monde, à l’abri. On y vient respirer, et l’on y garde les graines de tout.',
  },
  echelle: {
    names: ['l’échelle du ciel', 'une échelle du ciel', 'échelles du ciel'], era: 16, tech: 'baselune', district: 'campagne', per: 1e5, from: 500, most: 1, wonder: true,
    cost: { acier: 280, ciment: 200, puces: 40, plastique: 60, machines: 20 }, days: 64000, staff: { ingenieur: 5, astronaute: 3, technicien: 4 }, power: 150, wear: 2, pull: { distance: 1, curiosite: 1.3, pouvoir: 1 }, gives: { transport: 0.3, savoir: 0.25, tresor: 0.4 }, wide: 0.5,
    first: (c) => `Un câble pas plus épais que le pouce part d’une dalle, près de ${c}, et monte. Il monte encore. Il ne s’arrête pas. La première cabine met cinq jours, et ses passagers racontent que le plus étrange, c’est le matin où la nuit reste.`,
    does: 'On ne lance plus rien : on monte. Tout ce qui flotte là-haut passe par cette ville, et paie son billet.',
  },
};

