import type { Craft } from './ids';

/**
 * Les métiers des temps modernes. On ne naît plus potier : on se présente à la porte d'un bâtiment, et l'on y est pris ou non.
 * Chacun a sa place quelque part (voir staff dans edifices.ts), et disparaît avec les machines qui l'ont fait naître.
 */
export interface CraftFacts {
  /** Au masculin, au féminin, au pluriel. */
  names: [string, string, string];
  /** Ce que fait celui qui y passe sa journée. */
  does: string;
  /** Ce qu'il faut avoir appris à l'école, 0..1 : sans écoles, les places restent vides. */
  school: number;
  /** Ce qu'il gagne, pour un ouvrier à 1. */
  pay: number;
  /** Chance de mourir au travail dans l'année. */
  risk?: number;
  /** Ce dont il se sert. */
  tools: string;
}

export const CRAFTS: Record<Craft, CraftFacts> = {
  batisseur: { names: ['bâtisseur', 'bâtisseuse', 'bâtisseurs'], does: 'monte des murs, du matin au sifflet du soir', school: 0, pay: 0.9, risk: 0.004, tools: 'la truelle, l’échafaudage, puis la grue' },
  ouvrier: { names: ['ouvrier', 'ouvrière', 'ouvriers'], does: 'fait le même geste devant sa machine', school: 0, pay: 1, risk: 0.002, tools: 'la machine d’à côté, qui ne s’arrête pas' },
  mineur: { names: ['mineur', 'mineuse', 'mineurs'], does: 'pousse des wagonnets sous la terre, une lampe au front', school: 0, pay: 1.2, risk: 0.012, tools: 'le pic, la lampe, et un canari' },
  fondeur: { names: ['fondeur', 'fondeuse', 'fondeurs'], does: 'surveille la coulée, le visage cuit', school: 0, pay: 1.2, risk: 0.006, tools: 'le ringard et les gants de cuir' },
  fileur: { names: ['fileur', 'fileuse', 'fileurs'], does: 'rattrape les fils cassés sous les métiers', school: 0, pay: 0.7, risk: 0.002, tools: 'le métier mécanique' },
  mecanicien: { names: ['mécanicien', 'mécanicienne', 'mécaniciens'], does: 'règle les machines à l’oreille', school: 0.2, pay: 1.5, tools: 'la clé et la burette d’huile' },
  instituteur: { names: ['instituteur', 'institutrice', 'instituteurs'], does: 'fait l’école, craie en main', school: 0.5, pay: 1.2, tools: 'la craie, la carte et une patience infinie' },
  academicien: { names: ['académicien', 'académicienne', 'académiciens'], does: 'refait l’expérience d’un autre, pour voir', school: 0.6, pay: 1.6, tools: 'la balance, le tube et le doute' },
  ingenieur: { names: ['ingénieur', 'ingénieure', 'ingénieurs'], does: 'dessine ce qui n’existe pas encore', school: 0.6, pay: 2.2, tools: 'la règle à calcul, puis l’écran' },
  medecin: { names: ['médecin', 'médecin', 'médecins'], does: 'passe de lit en lit', school: 0.6, pay: 2.2, tools: 'le stéthoscope' },
  infirmier: { names: ['infirmier', 'infirmière', 'infirmiers'], does: 'veille les malades, la nuit surtout', school: 0.3, pay: 1.1, risk: 0.002, tools: 'l’eau bouillie et les draps propres' },
  journaliste: { names: ['journaliste', 'journaliste', 'journalistes'], does: 'court après une nouvelle', school: 0.5, pay: 1.3, tools: 'le carnet et le culot' },
  courtier: { names: ['courtier', 'courtière', 'courtiers'], does: 'crie des chiffres sous une colonnade', school: 0.4, pay: 2.5, tools: 'la voix' },
  commis: { names: ['commis', 'commise', 'commis'], does: 'mesure, emballe et rend la monnaie', school: 0.2, pay: 0.9, tools: 'le mètre et le sourire' },
  facteur: { names: ['facteur', 'factrice', 'facteurs'], does: 'porte le courrier et les dépêches', school: 0.3, pay: 1, tools: 'la sacoche et de bonnes chaussures' },
  cheminot: { names: ['cheminot', 'cheminote', 'cheminots'], does: 'fait partir le train à l’heure', school: 0.1, pay: 1.3, risk: 0.004, tools: 'la pelle, le sifflet et la montre' },
  docker: { names: ['docker', 'dockeuse', 'dockers'], does: 'décharge les navires', school: 0, pay: 1, risk: 0.003, tools: 'le crochet, puis la grue' },
  armurier: { names: ['armurier', 'armurière', 'armuriers'], does: 'tourne des canons et remplit des obus', school: 0.1, pay: 1.3, risk: 0.005, tools: 'le tour et beaucoup de prudence' },
  officier: { names: ['officier', 'officière', 'officiers'], does: 'apprend la manœuvre aux recrues', school: 0.4, pay: 1.6, tools: 'la carte et le règlement' },
  depute: { names: ['député', 'députée', 'députés'], does: 'interrompt l’orateur', school: 0.5, pay: 2, tools: 'la tribune' },
  cafetier: { names: ['cafetier', 'cafetière', 'cafetiers'], does: 'sert le café, et entend tout', school: 0, pay: 1, tools: 'le moulin et l’oreille' },
  conserveur: { names: ['conserveur', 'conserveuse', 'conserveurs'], does: 'soude des boîtes', school: 0, pay: 0.8, tools: 'le fer à souder et la marmite' },
  chimiste: { names: ['chimiste', 'chimiste', 'chimistes'], does: 'mélange, chauffe, note, recule', school: 0.5, pay: 1.8, risk: 0.003, tools: 'l’éprouvette et les lunettes' },
  electricien: { names: ['électricien', 'électricienne', 'électriciens'], does: 'fait tourner les turbines', school: 0.3, pay: 1.5, risk: 0.003, tools: 'le tournevis isolé' },
  foreur: { names: ['foreur', 'foreuse', 'foreurs'], does: 'fait descendre le trépan', school: 0.1, pay: 1.6, risk: 0.006, tools: 'le trépan et la boue' },
  raffineur: { names: ['raffineur', 'raffineuse', 'raffineurs'], does: 'surveille les colonnes, sans jamais fumer', school: 0.3, pay: 1.6, risk: 0.003, tools: 'les vannes et les cadrans' },
  monteur: { names: ['monteur', 'monteuse', 'monteurs'], does: 'visse la même vis, toutes les trois minutes', school: 0, pay: 1.5, tools: 'la visseuse' },
  aviateur: { names: ['aviateur', 'aviatrice', 'aviateurs'], does: 'vérifie son moteur deux fois', school: 0.4, pay: 2.2, risk: 0.008, tools: 'le manche et les lunettes' },
  speaker: { names: ['homme de radio', 'femme de radio', 'gens de radio'], does: 'parle à des gens qu’on ne voit pas', school: 0.4, pay: 1.6, tools: 'le micro' },
  projectionniste: { names: ['projectionniste', 'projectionniste', 'projectionnistes'], does: 'change la bobine dans le noir', school: 0.1, pay: 1, tools: 'la lampe et la colle' },
  chauffeur: { names: ['chauffeur', 'chauffeuse', 'chauffeurs'], does: 'livre avant midi', school: 0, pay: 1.2, risk: 0.003, tools: 'le camion et le klaxon' },
  agronome: { names: ['agronome', 'agronome', 'agronomes'], does: 'goûte la terre et compte les épis', school: 0.5, pay: 1.6, tools: 'la pipette et les bottes' },
  physicien: { names: ['physicien', 'physicienne', 'physiciens'], does: 'attend qu’une aiguille bouge', school: 0.7, pay: 2.2, risk: 0.002, tools: 'le tableau noir' },
  informaticien: { names: ['informaticien', 'informaticienne', 'informaticiens'], does: 'cherche la virgule qui manque', school: 0.6, pay: 2.4, tools: 'le clavier et le café' },
  technicien: { names: ['technicien', 'technicienne', 'techniciens'], does: 'travaille en combinaison blanche, sans éternuer', school: 0.4, pay: 1.7, tools: 'la pince et le microscope' },
  astronaute: { names: ['astronaute', 'astronaute', 'astronautes'], does: 'répète la panne qui n’arrivera pas', school: 0.7, pay: 3, risk: 0.02, tools: 'la liste de vérification' },
};
