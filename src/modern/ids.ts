/**
 * Les noms de tout ce qui vient après la Renaissance : technologies, matières, métiers, bâtiments et effets.
 * Liste à part, sans dépendances, pour que les tableaux puissent parler les uns des autres.
 */
export const TECH_IDS = [
  // XVIIe siècle
  'methode', 'gravitation', 'microscope', 'vide', 'pendule', 'calcul', 'gazette', 'actions', 'manufacture', 'platine', 'baionnette', 'regiments', 'prairies', 'ecluses',
  // XVIIIe siècle
  'pompe', 'coke', 'vapeur', 'filature', 'encyclopedie', 'chimie', 'vaccin', 'selection', 'artillerie', 'chronometre', 'diligences', 'montgolfiere', 'droits', 'paratonnerre', 'marche',
  // XIXe siècle
  'usine', 'machinesoutils', 'acier', 'locomotive', 'bateauvapeur', 'cuirasse', 'pile', 'telegraphe', 'gaz', 'moissonneuse', 'engrais', 'conserves', 'photographie', 'anesthesie', 'microbes', 'egouts', 'ciment', 'charpentes', 'fusilraye', 'ecole', 'syndicats', 'dynamo', 'telephone', 'evolution',
  // Début du XXe siècle
  'petrole', 'moteur', 'automobile', 'chaine', 'avion', 'radio', 'tracteur', 'azote', 'mitrailleuse', 'char', 'sousmarin', 'beton', 'gratteciel', 'cinema', 'plastique', 'menager', 'rayonsx', 'atome', 'protection',
  // Milieu du XXe siècle
  'antibiotiques', 'radar', 'porteavions', 'reaction', 'ordinateur', 'fission', 'bombe', 'transistor', 'television', 'grainsnains', 'pilule', 'conteneurs', 'fusee', 'autoroutes', 'satellite', 'ecologie',
  // Aujourd'hui
  'puce', 'internet', 'robots', 'solaire', 'eolien', 'genome', 'mobile', 'ia', 'batteries', 'tgv', 'drones', 'station', 'renaturation',
  // Demain
  'fusion', 'captage', 'etages', 'cuve', 'therapie', 'quantique', 'recyclage', 'quatrejours', 'baselune',
] as const;
export type TechId = (typeof TECH_IDS)[number];

/** Ce qui se produit, se garde, se vend ou se brûle. Les quatre premiers existaient avant : le bois, la pierre, le fer des mines, le grain. */
export const STUFF_IDS = ['charbon', 'fibres', 'drap', 'fonte', 'acier', 'machines', 'gaz', 'ciment', 'conserves', 'engrais', 'remedes', 'armes', 'petrole', 'carburant', 'plastique', 'automobiles', 'appareils', 'avions', 'uranium', 'puces', 'ordinateurs'] as const;
export type Stuff = (typeof STUFF_IDS)[number];

export const CRAFT_IDS = [
  'batisseur', 'ouvrier', 'mineur', 'fondeur', 'fileur', 'mecanicien', 'instituteur', 'academicien', 'ingenieur', 'medecin', 'infirmier', 'journaliste', 'courtier', 'commis', 'facteur', 'cheminot', 'docker', 'armurier', 'officier', 'depute', 'cafetier', 'conserveur', 'chimiste', 'electricien', 'foreur', 'raffineur', 'monteur', 'aviateur', 'speaker', 'projectionniste', 'chauffeur', 'agronome', 'physicien', 'informaticien', 'technicien', 'astronaute',
] as const;
export type Craft = (typeof CRAFT_IDS)[number];

export const EDIFICE_IDS = [
  'manufacture', 'academie', 'arsenal', 'caserne', 'bourse', 'cafe', 'gazette',
  'mine', 'hautfourneau', 'filature', 'relaisposte',
  'usine', 'acierie', 'gare', 'gazometre', 'hopital', 'ecole', 'centrale', 'chantier', 'conserverie', 'grandmagasin', 'parlement', 'telegraphe', 'cimenterie',
  'derrick', 'raffinerie', 'usineauto', 'aerodrome', 'cinema', 'usinechimique', 'barrage', 'antenne', 'bureaux', 'electromenager',
  'recherche', 'nucleaire', 'aeroport', 'supermarche', 'terminal', 'silo', 'basespatiale',
  'fabpuces', 'serveurs', 'solaire', 'eoliennes', 'usineauto2', 'reacteur', 'aspirateurs', 'serrehaute', 'tri',
  // Les merveilles : une seule de chaque au monde (voir wonders.ts)
  'palaisverre', 'tourfer', 'geante', 'tournuages', 'voiles', 'oreille', 'anneau', 'foretverre', 'echelle',
] as const;
export type EdificeId = (typeof EDIFICE_IDS)[number];

/** Ce que les technologies et les bâtiments changent, additionné pour chaque tribu. */
export const FX_IDS = ['champs', 'bras', 'garde', 'savoir', 'industrie', 'mines', 'transport', 'mer', 'nouvelles', 'armes', 'sante', 'hygiene', 'naissances', 'batir', 'tresor', 'ordre', 'confort', 'propre', 'logis', 'puits'] as const;
export type Fx = (typeof FX_IDS)[number];
export type Effects = Partial<Record<Fx, number>>;

/** Ce qui presse une ville, et lui fait chercher ou bâtir ceci plutôt que cela. */
export const PULLS = ['faim', 'place', 'bois', 'mines', 'guerre', 'mer', 'commerce', 'maladie', 'bras', 'curiosite', 'distance', 'confort', 'pouvoir', 'colere', 'air', 'lumiere'] as const;
export type Pull = (typeof PULLS)[number];
