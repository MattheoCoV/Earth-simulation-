import { NO_BLOCKS, type Block } from '../modern/blocks';
import type { FeatDone } from '../modern/feats';
import type { First } from '../events/ledger';
import { dailyWarfare, type Blast, type Raid } from '../modern/warfare';
import { dailyNavy, navyView } from '../modern/navy';
import { type Marvel, type MarvelView, marvelViews } from '../modern/wonders';
import { type Concert, type ConcertView, concertView, dailyConcert, freshConcert } from '../modern/concert';
import { MILLS, SCHOOL_AGE, millFor, benchOf, craftWords, schoolFor, shiftWords, workShift } from '../modern/industry';
import { dailyModern, warmth } from '../modern/life';
import type { Wildfire } from '../society/disasters';
import { type Chosen, freshChosen } from '../society/wishes';
import { type Annals, dailyAnnals, freshAnnals, type War } from '../society/annals';
import { dailyLaurels, freshLaurels, laurelsOf, laurelsView, type LaurelId, type Laurels, type LaurelsView } from '../society/laurels';
import { dailyGenius, freshGenius, geniusView, NO_GENIUS, type GeniusState, type GeniusView } from '../society/genius';
import { dailyStature, freshStature, statureOf, type StatureState } from '../society/stature';
import type { Virus } from '../modern/today';
import type { Line } from '../modern/lines';
import { jobNames } from '../modern/oldjobs';
import { bygone, eraSeen, freshModern, useOf, type ModernState } from '../modern/state';
import { modernReason, modernSkills } from '../modern/words';
import { NO_MODERN, modernView, type ModernView } from '../modern/view';
import { TRIBE_COLORS } from '../society/colors';
import { cohesion, isVillage } from '../society/cohesion';
import { TOLD_GRANARY, TOLD_HALL, Job, JOB_NAMES, abandonTrades, dailyTrades, digWell, freshTrades, grainFor, jobsLine, performRaise, performWork, type Site } from '../society/trades';
import { seasonalAmplitude, type Climate } from '../climate/climate';
import { Sun, localHour } from '../climate/sun';
import { waterways } from '../world/waterways';
import type { Fire } from '../climate/fire';
import type { Rng } from '../core/rng';
import { roomy } from '../core/roomy';
import { TICKS_PER_DAY, TICKS_PER_YEAR } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import { type Choice, type DecideContext, decide } from '../mind/decide';
import { describeTraits, rollTrait } from '../mind/personality';
import { KNOWS, QUARTERS, campHeat, dailyFire, knowledgeLine, learn, performFireAction, storyteller, updateCampFire } from '../mind/learning';
import { updateFamilies } from '../society/family';
import { type Culture, dailyCulture, firstCulture } from '../society/culture';
import { dailyDisease, feverRisk } from '../society/disease';
import { chewHerbs, dailyMedicine } from '../mind/medicine';
import { INVENTION_IDS, type Invention } from '../mind/invention-ids';
import { AGES, dailyInventions, foundLine, inventHour, inventionVerbs, mourn, nextAge, tribeHas, tribeSkills } from '../mind/inventions';
import { dailyPrestige, honor, mostRespected } from '../society/prestige';
import { dailyFigures, type Figures, figuresView, type FigureView, freshFigures, gift } from '../society/figures';
import { dailyNicknames } from '../society/nicknames';
import { hash } from '../core/hash';
import { encounters, hostileNear } from '../society/contact';
import { dailyTools, performKnap, toolBonus, wearTool } from '../mind/tools';
import { type Awe, type Belief, believes, dailyBeliefs, noAwe, witness } from '../society/beliefs';
import { type Bond, dailyRealm, freshRealm, realmView, type RealmView } from '../society/realm';
import { MONK_LOOK, PENITENT_LOOK, dailyBondage, statusLine } from '../society/bondage';
import { type Faith, type FaithView, dailyFaith, faithView, freshFaith } from '../society/faith';
import { dailyVeins } from '../veins/monthly';
import { NO_VEINS, lodeViews, veinsView, type TrekView, type VeinView, type VeinsView } from '../veins/view';
import { freshLodes, freshVeins, type Lodes, type VeinLife } from '../veins/state';
import { type Monument, dailyMonuments, freshMonuments } from '../society/monuments';
import { type GoodsState, type GoodsView, NO_GOODS, dailyGoods, freshGoods, goodsView } from '../society/goods';
import { type MovingState, type MovingView, NO_MOVING, dailyMoving, freshMoving, movingView } from '../society/moving';
import { type ScholarState, type ScholarView, NO_SCHOLARS, cure, dailyScholars, engineering, freshScholars, scholarView } from '../society/scholars';
import { dailySky } from '../society/eclipse';
import { type CompanionState, type PetsView, NO_PETS, buryWithDog, dailyCompanions, freshCompanions, pack, petsView } from '../society/companions';
import { type Bridge, type BridgeState, type BridgeView, bridgeViews, dailyBridges, freshBridges } from '../society/bridges';
import { type Exile, type FactionState, type FactionView, NO_FACTION, dailyFactions, factionView, freshFactions } from '../society/factions';
import { type PiracyState, type PiracyView, type Ransom, type SeaFight, type SeaFightView, NO_PIRACY, dailyPiracy, freshPiracy, piracyView, seaFightViews } from '../society/piracy';
import { type CityFireState, dailyCityFire, freshCityFire, tiled } from '../society/cityfire';
import { type Epic, type EpicState, type SongView, dailyEpics, freshEpics, mournHero, songsView } from '../society/epics';
import { type PlantingState, freshPlanting, groveView } from '../society/planting';
import { type ForestState, dailyForest, freshForest } from '../society/forest';
import { type FestivalState, type FestivalView, type Games, NO_FESTIVAL, dailyFestival, festivalView, freshFestival } from '../society/festival';
import { ELDER, grandmother, yearlyRisk } from '../society/lifespan';
import { type WaterState, type WaterView, NO_WATER, dailyWater, freshWater, pipedWater, waterView } from '../society/water';
import { type MillPlace, type MillView, NO_MILL, dailyMills, freshMills, haul, millView } from '../society/mills';
import { type Union, dailyLords, freshLords } from '../society/lords';
import { dailyPlough, freshPlough } from '../society/plough';
import { type TownView, NO_TOWN, apprenticeWords, dailyCharter, freshCharter, townView } from '../society/charter';
import { dailyChivalry, freshChivalry, joustHour } from '../society/chivalry';
import { type FarLand, type VoyageState, type VoyageView, type VoyagesView, NO_VOYAGES, dailyVoyages, freshVoyages, isAboard, voyageViews, voyagesView } from '../society/voyages';
import { type ExchangeState, type ExchangeView, NO_EXCHANGE, dailyExchange, exchangeView, freshExchange } from '../society/exchange';
import { type PatronState, type PatronView, NO_PATRONS, dailyPatrons, freshPatrons, patronView } from '../society/patrons';
import { type ReformState, type ReformView, NO_REFORM, dailyReform, freshReform, reformView } from '../society/reform';
import { type FirearmState, dailyFirearms, freshFirearms } from '../society/firearms';
import { type RoamView, type Roamer, NO_ROAM, apartHour, dailyRoamers, freshRoamers, isApart, isLeper, roamView } from '../society/roamers';
import { type Convoy, type ConvoyView, convoyViews, dailyDaughters, freshDaughters, inConvoy } from '../society/daughters';
import { type Design, type DesignView, dailyDesigns, designView, freshDesigns } from '../society/designs';
import { dailyBorders, postHour } from '../borders/daily';
import { freshBorders, freshPosted, type Borders } from '../borders/state';
import { bordersView, type PostView } from '../borders/view';
import { moonJob } from '../moon/life';
import { freshMoon, isAloft, type Moon } from '../moon/state';
import { moonView, type MoonView } from '../moon/view';
import { dailyRivals, freshRivals, type Rivals, rivalsView, type RivalsView } from '../society/rivals';
import { type IntrigueView, NO_INTRIGUE, type Plot, dailyIntrigue, freshIntrigue, intrigueView } from '../society/intrigue';
import { NO_TABLE, type Survey, type TableView, dailyTable, freshTable, tableView } from '../society/table';
import { NO_THRONE, type ThroneView, dailyThrone, freshThrone, throneView } from '../society/throne';
import { dailyFriars, freshFriars } from '../society/friars';
import { type HansaView, NO_HANSA, dailyHansa, freshHansa, hansaView } from '../society/hansa';
import { NO_OUTLAWS, type OutlawView, dailyOutlaws, freshOutlaws, isOutlaw, outlawHour, outlawView } from '../society/outlaws';
import { type CourtView, type Crest, NO_COURT, courtView, dailyCourt, freshCourt, huntHour, inHunt, WATCHING } from '../society/court';
import { type EstatesView, NO_ESTATES, dailyEstates, estatesView, freshEstates } from '../society/estates';
import { type PlagueView, NO_PLAGUE, dailyPlague, freshPlague, isPenitent, plagueView } from '../society/plague';
import { type DietView, NO_DIET, dailyDiet, dietView, freshDiet } from '../society/diet';
import { type CloisterView, NO_CLOISTER, cloisterView, dailyCloister, freshCloister } from '../society/cloister';
import { dailyWorks, freshWorks } from '../society/works';
import { dailySuburb, freshSuburb } from '../society/suburb';
import { shopStates } from '../society/shopstate';
import { type Shop, type ShopView, NO_SHOPS, dailyWorkshops, freshWorkshops, shopView } from '../society/workshops';
import { type Better, type BetterView, NO_BETTER, betterView, dailyUpgrades, freshUpgrades } from '../society/upgrades';
import { type HeldKnight, dailyCastles, freshCastles, heldForRansom, squireOf } from '../society/castles';
import { type Custom, type Rank, dailyCrown, freshCrown, monthlyCustom } from '../society/crown';
import { type MoneyView, NO_MONEY, dailyMoney, moneyView } from '../society/money';
import { type Kit, dailyArms, freshArms } from '../society/arms';
import { type Feud, freshFeuds } from '../society/feuds';
import { type Aim, type Hostage, NO_PACT, type PactView, freshPacts, hostageLine, pactView } from '../society/pacts';
import { type Ore, freshOres } from '../society/ores';
import { freshMaterials, performHaul } from '../society/materials';
import { NO_STOCK, stockView, type StockView } from '../society/stock';
import { type PolityView, type Rule, type Temper, NO_POLITY, dailyPolity, freshPolity, polityView } from '../society/polity';
import type { Law, LawKind } from '../society/laws';
import { type SeaView, dailySea, freshSeafaring, seaView } from '../society/seafaring';
import { type Army, type ArmyView, type Battle, type BattleView, armyViews, battleViews, dailyWar, freshWar, gearOf, underAttack, metalOf, soldierHour, soldierReason, updateArmies } from '../society/war';
import { type Sea, seaOf } from '../world/sea';
import { type Memory, type TieView, dailyDiplomacy, foughtDeath, ties } from '../society/diplomacy';
import { type Farm, dailyFarms } from '../society/farms';
import { type Answer, type Hamlet, type Need, type NeedView, ROAM, ROAM_REST, ROAM_TOIL, type Way, dailyNeeds, freshNeeds, leaveHamlets, needsView, pull, roams } from '../society/needs';
import { AT_VILLAGE, atHome, countryHome, freshCountry } from '../society/country';
import { addHomes } from '../society/homes';
import { Territory, dailyLand, foreignLand, growLand, passBy } from '../society/territory';
import { dailySpeech, eloquence, initialWords } from '../society/speech';
import { catchYoung, dailyHerd, performTend } from '../mind/herd';
import { attachment, dailyFarm, dropSeeds, performHarvest, performSow } from '../mind/farm';
import { dailyStore, performStore, performTakeStore } from '../mind/store';
import { clothedShare, clothesWarmth, dailyCraft, gainHide, hourlyClothes, performBuild, performMakeClothes, shelterWarmth } from '../mind/craft';
import { Biome } from '../world/biomes';
import { latitude, type World } from '../world/world';
import { Language } from './names';

/** Ce qu'un habitant est en train de faire. */
export enum Action {
  Idle,
  Wander,
  GoDrink,
  Drink,
  GoEat,
  Gather,
  Hunt,
  GoCamp,
  Sleep,
  Shelter,
  EatProvisions,
  Socialize,
  Explore,
  Share,
  Flee,
  WatchFire,
  WarmByFire,
  Scavenge,
  TakeFire,
  CarryFire,
  FeedFire,
  MakeFire,
  Knap,
  MakeClothes,
  Build,
  Store,
  TakeStore,
  Sow,
  Harvest,
  Tend,
  Work,
  March,
  Besiege,
  Fight,
  Defend,
  Assemble,
  Fallen,
  Haul,
  /** Le travail d'une ferme ou d'un hameau : désherber, creuser la mine, abattre des arbres… */
  Toil,
  /** Replanter des arbres (voir society/planting.ts). */
  Plant,
}

export const ACTION_LABELS: Record<Action, string> = {
  [Action.Idle]: 'se repose',
  [Action.Wander]: 'se promène autour du camp',
  [Action.GoDrink]: "va chercher de l'eau",
  [Action.Drink]: 'boit',
  [Action.GoEat]: 'part chercher à manger',
  [Action.Gather]: 'cueille',
  [Action.Hunt]: 'chasse',
  [Action.GoCamp]: 'rentre au camp',
  [Action.Sleep]: 'dort',
  [Action.Shelter]: "s'abrite du froid",
  [Action.EatProvisions]: 'mange ses provisions',
  [Action.Socialize]: 'rejoint les autres',
  [Action.Explore]: 'explore',
  [Action.Share]: 'partage sa nourriture',
  [Action.Flee]: 'prend la fuite',
  [Action.WatchFire]: "s'approche du feu",
  [Action.WarmByFire]: 'se réchauffe près du feu',
  [Action.Scavenge]: 'ramasse des bêtes tuées par le feu',
  [Action.TakeFire]: 'prend une branche enflammée',
  [Action.CarryFire]: 'rapporte le feu au camp',
  [Action.FeedFire]: 'entretient le feu',
  [Action.MakeFire]: 'frotte des bois pour faire du feu',
  [Action.Knap]: 'taille une pierre',
  [Action.MakeClothes]: 'taille un vêtement dans une peau',
  [Action.Build]: "construit l'abri du camp",
  [Action.Store]: 'met de la nourriture en réserve',
  [Action.TakeStore]: 'mange dans les réserves du camp',
  [Action.Sow]: 'sème des graines près du camp',
  [Action.Harvest]: 'récolte le champ',
  [Action.Tend]: 'garde les bêtes',
  [Action.Work]: 'travaille à son métier',
  [Action.March]: 'marche avec une armée',
  [Action.Besiege]: 'assiège un village',
  [Action.Fight]: 'se bat',
  [Action.Defend]: 'se tient prêt, en armes',
  [Action.Assemble]: 'prend part aux décisions',
  [Action.Fallen]: 'est à terre, blessé au combat',
  [Action.Haul]: 'rapporte des matériaux au camp',
  [Action.Toil]: 'travaille loin du village',
  [Action.Plant]: 'plante des arbres',
};

export enum Cause {
  Hunger,
  Thirst,
  Cold,
  Age,
  Illness,
  Fire,
  Fight,
  Fever,
  Sea,
  Birth,
  Pest,
  Far,
  Work,
  Smoke,
  Virus,
  Heat,
  Road,
  /** Une mort que la chronique vient déjà de raconter. */
  Told,
}

const CAUSE_TEXT: Record<Cause, string> = {
  [Cause.Hunger]: 'de faim',
  [Cause.Thirst]: 'de soif',
  [Cause.Cold]: 'de froid',
  [Cause.Age]: 'de vieillesse',
  [Cause.Illness]: 'de maladie',
  [Cause.Birth]: 'en donnant la vie',
  [Cause.Fire]: 'dans un incendie',
  [Cause.Fight]: 'de ses blessures après un affrontement',
  [Cause.Fever]: 'de la fièvre',
  [Cause.Sea]: 'en mer',
  [Cause.Pest]: 'de la peste',
  [Cause.Far]: 'd’un mal venu de loin',
  [Cause.Work]: 'au travail',
  [Cause.Smoke]: 'd’avoir trop respiré la fumée',
  [Cause.Virus]: 'du virus',
  [Cause.Heat]: 'de chaleur',
  [Cause.Road]: 'sur la route',
  [Cause.Told]: 'brutalement',
};

export interface Tribe extends ModernState, StatureState, GeniusState, VoyageState, ExchangeState, FirearmState, PatronState, ReformState, WaterState, GoodsState, MovingState, ScholarState, FestivalState, ForestState, CityFireState, EpicState, CompanionState, PiracyState, BridgeState, FactionState, PlantingState {
  id: number;
  name: string;
  color: [number, number, number];
  language: Language;
  /** Sa façon de bâtir et son décor (voir society/culture.ts). */
  culture: Culture;
  campX: number;
  campY: number;
  population: number;
  /** Jour du dernier déplacement du camp. */
  lastMoveDay: number;
  /** Premières fois vécues avec le feu (bits FireFirst), pour la chronique. */
  fireFirsts: number;
  /** Feu du camp (0 = éteint, 1 = bien nourri) et nombre de jours qu'il brûle sans interruption. */
  campFire: number;
  fireDays: number;
  /** Abri du camp (0 = rien, 1 = solide). Il ne suit pas la tribu quand elle déménage. */
  shelter: number;
  /** Maisons debout, et charges de bois, d'argile ou de peaux prêtes pour bâtir (voir society/homes.ts). */
  homes: number;
  /** Relation envers les autres tribus rencontrées (-1 hostile .. 1 amicale). */
  relations: Record<number, number>;
  /** Dernier affrontement raconté, par tribu adverse (pour ne pas répéter la chronique). */
  fightTold: Record<number, number>;
  /** Réserves de nourriture au camp (en unités de faim) et ce qu'on y a mangé cette saison. */
  store: number;
  storeEaten: number;
  /** Plantes spontanées autour du camp (graines jetées), champ semé (en nourriture semée), maturité 0..1,
   *  grain en réserve, total récolté, et meilleur savoir de semeur de la tribu. */
  volunteer: number;
  field: number;
  crop: number;
  /** Terres défrichées (même unité que le champ) : elles s'étendent quand on sème plus, retournent en friche quand on sème moins. */
  tilled: number;
  /** Rayon du village, en cases : il grandit avec le nombre de maisons. */
  reach: number;
  grain: number;
  harvested: number;
  fieldSkill: number;
  /** Les mots de la tribu (chose → mot). */
  words: Record<string, string>;
  /** Nombre de cases que la tribu tient comme son territoire. */
  land: number;
  /** Trocs faits avec chaque tribu, alliées, tribus en guerre, dernier raid lancé. */
  trades: Record<number, number>;
  allies: number[];
  atWar: number[];
  lastRaid: number;
  /** Croyances de la tribu, souvenirs marquants pas encore devenus croyances, premier rite raconté. */
  beliefs: Belief[];
  awe: Awe;
  riteTold: boolean;
  /** Bêtes gardées au camp, et heures passées à les garder aujourd'hui. */
  herd: number;
  tended: number;
  /** Ce que la tribu retient des autres (offenses, aide, trocs…), par tribu : la base des décisions du chef. */
  memory: Record<number, Memory[]>;
  /** Tick où chaque guerre a commencé, fin des trêves, dernière offre de paix faite. */
  warSince: Record<number, number>;
  truce: Record<number, number>;
  offered: Record<number, number>;
  /** Morts de faim, soif, froid, fièvre ou feu depuis la naissance de la tribu (ce que coûtent les catastrophes). */
  deaths: number;
  /** Épidémie : jours restants (0 = aucune), morts qu'elle a faits, protégée jusqu'à ce tick. */
  plague: number;
  plagueDeaths: number;
  immuneUntil: number;
  /** Catastrophes naturelles en cours sur le camp (anomalie, nature, morts au début). */
  hardship: { id: number; kind: string; deaths: number }[];
  /** Dernier incendie du camp. */
  lastBurn: number;
  /** Guérisseurs en ce moment ; chef (la personne la plus respectée, -1 = pas encore choisi). */
  healers: number;
  chief: number;
  /** Les petites découvertes que la tribu porte encore ; son âge (0 Paléolithique, 1 Mésolithique, 2 Néolithique). */
  found: Invention[];
  age: number;
  /** Combien de monde la terre autour du camp peut nourrir (voir society/family.ts). */
  capacity: number;
  /** Dernière fois que le chef a vraiment réfléchi (IA locale, voir society/council-ai.ts). */
  askedAt: number;
  /** Ce que l'IA locale a refusé, par tribu voisine et par sujet : jusqu'à quel tick le chef s'y tient. */
  heldBack: Record<number, Partial<Record<'guerre' | 'paix' | 'alliance', number>>>;
  /** Greniers et métiers (voir society/trades.ts, qui explique chaque valeur). */
  granary: number;
  hall: number;
  hallKind: '' | 'temple' | 'palais';
  site: Site;
  well: boolean;
  wall: number;
  city: string;
  attackedAt: number;
  jars: number;
  tools: number;
  levy: number;
  reserved: number;
  grudge: number;
  levyBan: number;
  told: number;
  /** Liens de pouvoir (voir society/realm.ts, qui explique chaque valeur) ; dernier chef annoncé, héritiers de suite. */
  overlord: number;
  bond: Bond;
  tribute: number;
  swornTo: number;
  bondSince: number;
  strain: number;
  paid: boolean;
  flow: number;
  demanded: Record<number, number>;
  league: string;
  roads: Record<number, number>;
  kingdom: boolean;
  governor: number;
  relays: boolean;
  relaysLost: number;
  empire: string;
  peak: number;
  /** Ports et navires (voir society/seafaring.ts, qui explique chaque valeur). */
  port: number;
  ships: number;
  harbour: number;
  seaRoutes: Record<number, number>;
  metropolis: number;
  seaPower: boolean;
  seaTold: number;
  /** Armes, chevaux et sièges (voir society/war.ts, qui explique chaque valeur). */
  arms: number;
  horses: number;
  besieged: number;
  warTold: number;
  /** Qui gouverne et selon quelles lois (voir society/polity.ts, laws.ts et bondage.ts, qui expliquent chaque valeur). */
  rule: Rule;
  council: number[];
  voice: number;
  temper: Temper | null;
  ruleSince: number;
  electedAt: number;
  crisis: number;
  laws: Law[];
  wrongs: Partial<Record<LawKind, number>>;
  captives: number;
  debtors: number;
  bondTold: number;
  debtTold: number;
  /** Argent, marché, monnaie et soldats payés (voir society/money.ts, qui explique chaque valeur). */
  silver: number;
  market: number;
  coin: number;
  mark: string;
  purity: number;
  trust: number;
  mintedAt: number;
  hired: number;
  unpaid: number;
  idle: number;
  boughtAt: number;
  moneyTold: number;
  /** Seigneurs, alliés soldats et mariages (voir society/lords.ts, qui explique chaque valeur). */
  stem: number;
  lord: number;
  lineage: number;
  kin: number;
  lords: boolean;
  hollow: boolean;
  served: number;
  franchise: boolean;
  asked: number;
  /** Religions et chantier en cours (voir society/faith.ts et monuments.ts, qui expliquent chaque valeur). */
  flock: Record<number, number>;
  creed: number;
  judged: Record<number, number>;
  work: number;
  workAt: number;
  /** Charrettes et moulin à eau (voir society/mills.ts, qui explique chaque valeur). */
  rolling: number;
  millAt: MillPlace | null;
  mill: number;
  milling: boolean;
  millTold: boolean;
  millDry: number;
  unions: Union[];
  /** Rang, héritage de la couronne, trahisons (voir society/crown.ts). */
  rank: Rank;
  rankTold: string;
  crowned: number;
  custom: Custom;
  splits: number;
  lapsed: boolean;
  felon: number;
  felonAt: number;
  /** La terre d'ici, vue par un laboureur (voir society/plough.ts) : lourde, et arrosée l'été (0..1). */
  heavy: number;
  summer: number;
  /** Son château et ses chevaliers (voir society/castles.ts, qui explique chaque valeur). */
  castle: number;
  keep: 0 | 1 | 2;
  bastions: boolean;
  castleAt: number;
  knightTold: number;
  /** Ouvrage en chantier et moulins à vent (works.ts, mills.ts) ; charte, guildes, foires et lettres (charter.ts). */
  opus: number;
  /** Le chantier du faubourg (suburb.ts) ; ce que l'on a refait en mieux (voir society/upgrades.ts, qui explique chaque valeur). */
  yard: number;
  solid: number;
  storeys: number;
  mansions: number;
  rooms: number;
  masonry: number;
  paved: number;
  barn: number;
  manor: number;
  hammers: number;
  better: Better;
  betterTold: number;
  /** Les ateliers sans lesquels on ne produit plus, à partir d'une certaine époque (workshops.ts). */
  shops: Record<Shop, number>;
  shop: Shop | '';
  shopTold: number;
  windmills: number;
  chartered: boolean;
  charterAt: number;
  guilds: number[];
  fair: number;
  fairs: number;
  credit: boolean;
  freed: number;
  /** Monastère, reliques, exclusion, université (voir society/cloister.ts, qui explique chaque valeur). */
  alms: number;
  almsAt: number;
  relic: string;
  serfs: number;
  serfTold: number;
  pest: number;
  pestFolk: number;
  pestDead: number;
  pestSafe: number;
  pests: number;
  shut: number;
  gated: boolean;
  penance: number;
  scarce: number;
  statute: boolean;
  famine: number;
  famineDead: number;
  revoltAt: number;
  diet: number;
  dietAt: number;
  diets: number;
  pledged: boolean;
  standing: boolean;
  arrears: number;
  joust: number;
  jousters: number[];
  joustAt: number;
  // Hors-la-loi (voir society/outlaws.ts), seigneurs brigands et ligues de villes (hansa.ts), frères mendiants (friars.ts).
  outlaws: number[];
  outlawAt: number;
  den: number;
  denWork: number;
  kindly: boolean;
  robbed: number;
  robber: boolean;
  robberAt: number;
  tolls: number;
  hansa: number;
  hansaAt: number;
  friars: boolean;
  // Voyageurs, troubadours, mystères, alchimiste et lépreux (voir society/roamers.ts, qui explique chaque valeur).
  roamers: Roamer[];
  /** Ceux de ses gens qui gardent ses frontières en ce moment (voir borders/). */
  posted: number[];
  travels: number;
  traveller: string;
  play: number;
  playAt: number;
  alchemist: number;
  alchemyAt: number;
  spirits: boolean;
  lepers: number[];
  leperTold: boolean;
  // Régence, dettes de la couronne, justice, bouffon et relique volée (voir society/throne.ts).
  minor: number;
  regent: number;
  owed: number;
  lender: number;
  owedAt: number;
  bank: boolean;
  ruinedAt: number;
  justice: '' | 'ordalie' | 'jury';
  trials: number;
  jester: number;
  jesterAt: number;
  stolen: string;
  thief: number;
  calledAt: number;
  // Complots, goûteur, ambassades et secrets (voir society/intrigue.ts).
  plot: Plot | null;
  /** Ce que veut celui qui commande, et depuis quand il n'y pense plus (voir society/designs.ts). */
  design: Design | null;
  designedAt: number;
  /** Ceux qui partent fonder une ville, et sa jeunesse à elle (voir society/daughters.ts). */
  convoys: Convoy[];
  daughterAt: number;
  cradle: number;
  plots: number;
  plottedAt: number;
  taster: number;
  embassies: number;
  envoyAt: number;
  secrets: number;
  // Vignes, poisson salé, taverne et grand compte (voir society/table.ts).
  vines: number;
  vinesTold: boolean;
  fishStock: number;
  fishTold: boolean;
  survey: Survey | null;
  picking: boolean;
  brawls: number;
  preachedAt: number;
  // Blason, chasse, guet et carnaval (voir society/court.ts).
  crest: Crest | null;
  hunting: number;
  hunters: number[];
  huntAt: number;
  chase: number;
  watch: boolean;
  carnivalAt: number;
  fool: number;
  carnivals: number;
  outcast: number;
  outcastBy: number;
  university: boolean;
  wedAt: Record<number, number>;
  ruler: number;
  dynasty: number;
  /** Ce qui manque et ce qu'on y fait (voir society/needs.ts, qui explique chaque valeur). */
  wants: Record<Need, number>;
  answers: Partial<Record<Need, Answer>>;
  lessons: Record<Way, number>;
  hamlets: Hamlet[];
  /** L'ennemi approche : personne ne reste dans les fermes (voir society/country.ts). */
  refuge: boolean;
  farms: Farm[];
  farmTold: boolean;
  villageTold: boolean;
  waterUntil: number;
  carried: boolean;
  wonOver: number;
  needTold: Record<string, number>;
  /** Buts de guerre, otages, paroles trahies, peuples qui se mêlent (voir society/pacts.ts). */
  aims: Record<number, Aim>;
  tally: Record<number, number>;
  hostages: Hostage[];
  broken: number;
  blend: number;
  sentAt: number;
  helpedAt: number;
  /** Bêtes volées et sang versé, pas encore réglés (voir society/feuds.ts). */
  feuds: Record<number, Feud>;
  prowled: number;
  /** Métal et sel gardés, gisements à portée (voir society/ores.ts) ; lances, arcs, boucliers (voir society/arms.ts). */
  ores: Record<Ore, number>;
  lodes: Ore[];
  /** Ce qu'elle a, ce qu'elle cherche et ce qu'elle doit des grands gisements (voir veins/state.ts). */
  veins: VeinLife;
  kit: Kit;
  speared: number;
  bowed: number;
  kitTold: number;
  /** Bois, pierre et argile gardés au camp, en charges (voir society/materials.ts). */
  wood: number;
  stone: number;
  clay: number;
}

/** Premières rencontres d'une tribu avec le feu. */
export enum FireFirst {
  Seen = 1,
  Approached = 2,
  Warmed = 4,
  AteCooked = 8,
  Carried = 16,
  Fed = 32,
  Kept = 64,
  Made = 128,
  Tool = 256,
  Clothes = 512,
  Shelter = 1024,
  Dried = 2048,
  Stores = 4096,
  Sown = 8192,
  Harvest = 16384,
  Village = 32768,
  Tamed = 65536,
  Herd = 131072,
  Land = 262144,
  Heal = 524288,
  Healed = 1048576,
  BigVillage = 2097152,
  HadVillage = 4194304,
}

// Rythme des besoins, par heure de jeu.
const HUNGER_PER_HOUR = 1 / 100; // ~4 jours sans manger avant d'être affamé
const THIRST_PER_HOUR = 1 / 48; // ~2 jours sans boire
const FATIGUE_PER_HOUR = 1 / 17;
const REST_PER_HOUR = 1 / 7;
/** Vitesse de marche, en cases par heure (une case fait plusieurs dizaines de km). */
const WALK_SPEED = 0.02;
/** Combien de fois plus vite on traverse son propre village. */
const ACROSS = 20;
/** Ce que mange en une heure un petit que l'on garde pendant que sa mère est loin. */
const MEAL = 0.006;
/** Entre la ferme et le village, on part avec une outre pleine : on a soif deux fois moins vite. */
const WATERSKIN = 0.5;
export const CAMP_RADIUS = 0.35;
/** Eau douce minimale (0..255) pour pouvoir boire sur une case (sources, ruisseaux). */
export const WATER_MIN = 45;
/** Distance (en cases) à laquelle on voit et on entend les autres. */
export const NEAR = 0.3;
/** Au-delà, on est compté parmi ceux qui commencent à avoir faim (sous le seuil où l'on partage avec eux). */
const HUNGRY = 0.45;

/**
 * Tous les habitants, stockés « à plat » (une colonne par propriété).
 * Un habitant = un indice. Les morts restent dans les tableaux (alive = 0).
 */
export class People {
  readonly capacity: number;
  /** Territoires des tribus (créés au premier pas de la simulation). */
  land: Territory | null = null;
  /** La mer vue par les marins (idem), et ceux que leur navire n'a pas ramenés aujourd'hui. */
  sea: Sea | null = null;
  readonly lostAtSea = new Set<number>();
  /** Ceux qu'une expédition n'a pas ramenés, ou qu'un mal inconnu emporte par dizaines : on les compte ensemble (voir voyages.ts et exchange.ts). */
  readonly lostFar = new Set<number>();
  /** Les terres que quelqu'un a découvertes par la mer, et le nom qu'il leur a donné. */
  lands: FarLand[] = [];
  /** Ceux qu'un feu de ville vient de prendre (voir society/cityfire.ts). */
  readonly lostInFire = new Set<number>();
  /** Les mères qu'un accouchement vient de prendre (voir society/lifespan.ts). */
  readonly lostInBirth = new Set<number>();
  /** Armées en campagne, batailles en cours ou récentes (voir society/war.ts), et le numéro de la prochaine. */
  armies: Army[] = [];
  battles: Battle[] = [];
  /** Combats en mer, et prisonniers à rendre contre rançon (voir society/piracy.ts). */
  seaFights: SeaFight[] = [];
  ransoms: Ransom[] = [];
  /** Les ponts, sur les routes entre villages (voir society/bridges.ts). */
  bridges: Bridge[] = [];
  /** Ceux que leur cité a chassés, et où ils vivent (voir society/factions.ts). */
  exiles: Exile[] = [];
  /** Ceux qui rentrent en courant d'une bataille (voir society/war.ts). */
  readonly homeward = new Set<number>();
  nextArmy = 1;
  /** Les religions nées sur cette planète, et tout ce qu'on y a bâti de grand (les ruines aussi). */
  faiths: Faith[] = [];
  /** Les grands jeux (voir society/festival.ts). */
  games: Games[] = [];
  /** Les chants que l'on se passe de peuple en peuple (voir society/epics.ts). */
  epics: Epic[] = [];
  monuments: Monument[] = [];
  /** Les grands gisements de la planète, ceux qui marchent vers eux, et qui domine chaque marché (voir veins/). */
  lodes: Lodes = freshLodes();
  /** Voies ferrées, fils et autoroutes (voir modern/lines.ts), les exploits déjà faits, et la fumée que le ciel a gardée. */
  lines: Line[] = [];
  feats: FeatDone[] = [];
  /** Qui a trouvé quoi le premier (voir events/ledger.ts). */
  ledger: First[] = [];
  /** La guerre par le ciel, là où la bombe est tombée, les morts récents des guerres modernes, et depuis quand siège le Conseil des nations (voir modern/warfare.ts). */
  raids: Raid[] = [];
  blasts: Blast[] = [];
  toll = 0;
  nations = -1;
  /** Les feux de forêt en cours et les camps qu'ils ont brûlés (voir society/disasters.ts). */
  wildfires: Wildfire[] = [];
  /** Ce que les grandes puissances ont les unes contre les autres (voir modern/concert.ts). */
  concert: Concert = freshConcert();
  /** Les merveilles des temps modernes, finies ou en chantier (voir modern/wonders.ts). */
  marvels: Marvel[] = [];
  /** La ville la plus riche, la plus forte et la plus savante du monde (voir society/laurels.ts). */
  laurels: Laurels = freshLaurels();
  /** Le livre des guerres (voir society/annals.ts). */
  annals: Annals = freshAnnals();
  /** Les grandes figures, celles que l'on pleure et celles qui commencent (voir society/figures.ts). */
  figures: Figures = freshFigures();
  /** Les villes qui se comparent (voir society/rivals.ts). */
  rivals: Rivals = freshRivals();
  /** Les tours au bout des terres, et ceux qui y vivent (voir borders/). */
  borders: Borders = freshBorders();
  /** Les maisons bâties sur la Lune, et les fusées en route (voir moon/). */
  moon: Moon = freshMoon();
  /** Le peuple que l'on a choisi, ses ambitions, et l'idée soufflée à celui qui le mène (voir society/chosen.ts). */
  chosen: Chosen = freshChosen();
  carbon = 0;
  /** Le virus qui fait le tour du monde, depuis quand il n'y en a plus, et depuis quand on a promis de moins salir le ciel (voir modern/today.ts). */
  virus: Virus | null = null;
  virusAt = -1e6;
  accord = -1;
  /** Depuis quand on compare les peuples (voir society/genius.ts). */
  geniusSince = -1;
  heatTold = 0;
  /** Ceux qu'un accident du travail, ou le brouillard des usines, vient de prendre (voir modern/life.ts). */
  readonly lostAtWork = new Set<number>();
  readonly lostToSmoke = new Set<number>();
  readonly lostToVirus = new Set<number>();
  readonly lostToHeat = new Set<number>();
  readonly lostOnRoad = new Set<number>();
  /** Les chevaliers que l'on garde contre rançon (voir society/castles.ts). */
  heldKnights: HeldKnight[] = [];
  count = 0;
  /** L'affichage regarde de près, au ralenti : chacun est suivi heure par heure (voir strideFor). */
  closeUp = false;
  readonly alive: Uint8Array;
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly targetX: Float32Array;
  readonly targetY: Float32Array;
  readonly tribe: Uint16Array;
  /** 0 = femme, 1 = homme. */
  readonly sex: Uint8Array;
  /** Âge en années. */
  readonly age: Float32Array;
  // Besoins, 0 (satisfait) .. 1 (critique).
  readonly hunger: Float32Array;
  readonly thirst: Float32Array;
  readonly fatigue: Float32Array;
  readonly cold: Float32Array;
  /** Envie d'être avec les autres. */
  readonly loneliness: Float32Array;
  /** Envie de nouveauté (monte plus vite chez les curieux). */
  readonly boredom: Float32Array;
  /** Santé 0 (mort) .. 1. */
  readonly health: Float32Array;
  /** Provisions portées (nourriture en réserve), 0..1. */
  readonly provisions: Float32Array;
  // Personnalité, 0..1.
  readonly curiosity: Float32Array;
  readonly caution: Float32Array;
  readonly sociability: Float32Array;
  readonly generosity: Float32Array;
  readonly drive: Float32Array;
  // Mémoire des lieux : une eau et la meilleure nourriture connues.
  readonly waterX: Float32Array;
  readonly waterY: Float32Array;
  readonly knowsWater: Uint8Array;
  readonly foodX: Float32Array;
  readonly foodY: Float32Array;
  /** Richesse de la nourriture mémorisée (0..2), et jour où on l'a vue. */
  readonly foodValue: Float32Array;
  readonly foodDay: Float32Array;
  // Famille : indices des parents et du partenaire (-1 si aucun).
  readonly mother: Int32Array;
  readonly father: Int32Array;
  readonly partner: Int32Array;
  /** Jour du début de la grossesse (-1 si pas enceinte), jour de la dernière naissance. */
  readonly pregnantSince: Float32Array;
  /** Père de l'enfant attendu. */
  readonly babyFather: Int32Array;
  readonly lastBirth: Float32Array;
  /** Génération : 0 pour les fondateurs, puis +1 à chaque naissance. */
  readonly generation: Uint16Array;
  // Savoirs sur le feu (voir mind/learning.ts), 0..1.
  readonly kWarm: Float32Array;
  readonly kFood: Float32Array;
  readonly kBurn: Float32Array;
  readonly kCarry: Float32Array;
  readonly kFeed: Float32Array;
  readonly kMake: Float32Array;
  readonly kKnap: Float32Array;
  /** Outil de pierre porté (0 = aucun, 1 = neuf et tranchant). */
  readonly tool: Float32Array;
  readonly kWear: Float32Array;
  readonly kBuild: Float32Array;
  readonly kDry: Float32Array;
  readonly kSow: Float32Array;
  readonly kHerd: Float32Array;
  /** Savoir reconnaître les plantes qui soignent. */
  readonly kHeal: Float32Array;
  /** Prestige (ce qui fait qu'on écoute quelqu'un), ce pour quoi on le connaît, bêtes tuées. */
  readonly prestige: Float32Array;
  /** Métier (voir society/trades.ts), 0 = aucun : vit de la chasse, de la cueillette et des champs. */
  readonly job: Uint8Array;
  /** Pour qui travaille dans un bâtiment des temps modernes : son métier (rang dans CRAFT_IDS, plus un) et lequel (rang dans monuments, -1 : aucun). */
  readonly craft: Uint8Array;
  readonly bench: Int32Array;
  /** Où il vit : la case de sa ferme ou de son hameau, ou -1 au village (voir society/country.ts). */
  readonly post: Int32Array;
  /** L'armée dont on fait partie (-1 : aucune). */
  readonly army: Int32Array;
  /** Libre, captif ou serviteur pour dette (voir society/bondage.ts), depuis quand ; la tribu à laquelle on l'a pris (-1 : il est d'ici) ; grain dû au chef. */
  readonly status: Uint8Array;
  readonly boundAt: Int32Array;
  /** Attaché à la terre d'un seigneur (voir society/estates.ts) ; parti jouter (voir society/chivalry.ts). */
  readonly serf: Uint8Array;
  readonly joust: Uint8Array;
  readonly origin: Int16Array;
  /** Venu·e vivre ici de son plein gré à ce tick (-1 : né·e ici, ou amené·e de force ; voir society/moving.ts). */
  readonly movedAt: Int32Array;
  readonly debt: Float32Array;
  readonly fame: string[] = [];
  /** Pourquoi on lui a donné un surnom ; le surnom lui-même suit son nom (voir society/nicknames.ts). */
  readonly byname: string[] = [];
  readonly kills: Uint16Array;
  /** Les petites découvertes de la préhistoire (voir mind/inventions.ts), une conviction 0..1 chacune. */
  readonly know: Record<Invention, Float32Array>;
  /** Peaux portées (0..3) et vêtement (0 = rien, 1 = neuf). */
  readonly hides: Float32Array;
  readonly clothes: Float32Array;
  /** Dernière personne d'une autre tribu croisée, et quand ; dernière blessure. */
  readonly lastForeign: Int32Array;
  readonly lastForeignTick: Float32Array;
  readonly woundedAt: Float32Array;
  /** Malade de l'épidémie (0 = non, 1 = au plus fort). */
  readonly sick: Float32Array;
  /** La peste : 0 jamais eue, jours depuis qu'elle est là, -1 guéri pour toujours (voir society/plague.ts). */
  readonly pest: Int16Array;
  /** Tribu de celui qui a blessé (−1 = personne). */
  readonly woundedBy: Int16Array;
  /** Branche enflammée portée à la main (0 = rien, 1 = flamme vive). */
  readonly torch: Float32Array;
  /** Dernière heure vécue (voir strideFor). */
  readonly livedAt: Int32Array;
  readonly action: Uint8Array;
  /** Pourquoi l'habitant fait ce qu'il fait (affiché dans l'inspecteur). */
  readonly reason: string[] = [];
  readonly names: string[] = [];
  readonly tribes: Tribe[] = [];
  /** Membres vivants de chaque tribu, recalculé à chaque heure (évite de parcourir tout le monde). */
  members: number[][] = [];

  /** Ceux qui commencent à avoir faim, par tribu (pour trouver vite à qui donner). */
  hungry: number[][] = [];

  refreshMembers(): void {
    this.members = this.tribes.map(() => []);
    this.hungry = this.tribes.map(() => []);
    // On ne relit que ceux qui vivaient à l'heure d'avant, et ceux qui sont nés depuis : les morts d'hier ne coûtent plus rien.
    const l = livingOf(this), { ids } = l;
    let n = 0;
    for (let k = 0; k < l.n; k++) if (this.alive[ids[k]]) ids[n++] = ids[k];
    for (let i = l.next; i < this.count; i++) if (this.alive[i]) ids[n++] = i;
    l.n = n;
    l.next = this.count;
    if (n) this.firstAlive = ids[0];
    for (let k = 0; k < n; k++) {
      const i = ids[k], t = this.tribe[i];
      this.members[t].push(i);
      if (this.hunger[i] > HUNGRY) this.hungry[t].push(i);
    }
  }

  /** Avant cet indice, tout le monde est mort. */
  firstAlive = 0;

  constructor(capacity = 4096) {
    this.capacity = capacity;
    const f = () => new Float32Array(capacity);
    this.alive = new Uint8Array(capacity);
    this.x = f();
    this.y = f();
    this.targetX = f();
    this.targetY = f();
    this.tribe = new Uint16Array(capacity);
    this.sex = new Uint8Array(capacity);
    this.age = f();
    this.hunger = f();
    this.thirst = f();
    this.fatigue = f();
    this.cold = f();
    this.loneliness = f();
    this.boredom = f();
    this.health = f();
    this.provisions = f();
    this.curiosity = f();
    this.caution = f();
    this.sociability = f();
    this.generosity = f();
    this.drive = f();
    this.waterX = f();
    this.waterY = f();
    this.knowsWater = new Uint8Array(capacity);
    this.foodX = f();
    this.foodY = f();
    this.foodValue = f();
    this.foodDay = f();
    this.mother = new Int32Array(capacity).fill(-1);
    this.father = new Int32Array(capacity).fill(-1);
    this.partner = new Int32Array(capacity).fill(-1);
    this.pregnantSince = new Float32Array(capacity).fill(-1);
    this.babyFather = new Int32Array(capacity).fill(-1);
    this.lastBirth = new Float32Array(capacity).fill(-1e9);
    this.generation = new Uint16Array(capacity);
    this.kWarm = f();
    this.job = new Uint8Array(capacity);
    this.craft = new Uint8Array(capacity);
    this.bench = new Int32Array(capacity).fill(-1);
    this.post = new Int32Array(capacity).fill(-1);
    this.army = new Int32Array(capacity).fill(-1);
    this.status = new Uint8Array(capacity);
    this.boundAt = new Int32Array(capacity);
    this.serf = new Uint8Array(capacity);
    this.joust = new Uint8Array(capacity);
    this.origin = new Int16Array(capacity).fill(-1);
    this.movedAt = new Int32Array(capacity).fill(-1);
    this.debt = f();
    this.kFood = f();
    this.kBurn = f();
    this.kCarry = f();
    this.kFeed = f();
    this.kMake = f();
    this.kKnap = f();
    this.tool = f();
    this.kWear = f();
    this.kBuild = f();
    this.kDry = f();
    this.kSow = f();
    this.kHerd = f();
    this.kHeal = f();
    this.prestige = f();
    this.kills = new Uint16Array(capacity);
    this.know = Object.fromEntries(INVENTION_IDS.map((id) => [id, f()])) as Record<Invention, Float32Array>;
    this.hides = f();
    this.clothes = f();
    this.lastForeign = new Int32Array(capacity).fill(-1);
    this.lastForeignTick = new Float32Array(capacity).fill(-1e9);
    this.woundedAt = new Float32Array(capacity).fill(-1e9);
    this.woundedBy = new Int16Array(capacity).fill(-1);
    this.sick = new Float32Array(capacity);
    this.pest = new Int16Array(capacity);
    this.torch = f();
    this.action = new Uint8Array(capacity);
    this.livedAt = new Int32Array(capacity);
    // La valeur de départ de chaque tableau (pour en ajouter plus tard).
    for (const [key, arr] of Object.entries(this)) if (ArrayBuffer.isView(arr)) this.blank.set(key, (arr as Float32Array)[capacity - 1]);
  }

  private readonly blank = new Map<string, number>();

  /**
   * Plus de place : une longue préhistoire voit naître bien plus de monde que 4096 personnes.
   * Les morts gardent leur place (on garde le lien vers les parents), on agrandit donc tous les tableaux.
   */
  private grow(): void {
    const size = this.capacity * 2;
    const bigger = <T extends Float32Array | Int32Array | Uint8Array | Uint16Array | Int16Array>(arr: T, blank: number): T => {
      const next = new (arr.constructor as new (n: number) => T)(size);
      next.set(arr);
      if (blank) next.fill(blank, arr.length);
      return next;
    };
    const self = this as unknown as Record<string, Float32Array>;
    for (const [key, blank] of this.blank) self[key] = bigger(self[key], blank);
    for (const id of INVENTION_IDS) (this.know as Record<string, Float32Array>)[id] = bigger(this.know[id], 0);
    (this as { capacity: number }).capacity = size;
  }

  get population(): number {
    let n = 0;
    for (let i = 0; i < this.count; i++) n += this.alive[i];
    return n;
  }

  add(tribe: Tribe, x: number, y: number, age: number, sex: number, name: string, rng: Rng): number {
    if (this.count >= this.capacity) this.grow();
    const i = this.count++;
    this.alive[i] = 1;
    this.x[i] = this.targetX[i] = x;
    this.y[i] = this.targetY[i] = y;
    this.tribe[i] = tribe.id;
    this.sex[i] = sex;
    this.age[i] = age;
    this.hunger[i] = 0.2;
    this.thirst[i] = 0.2;
    this.fatigue[i] = 0.2;
    this.health[i] = 1;
    this.curiosity[i] = rollTrait(rng);
    this.caution[i] = rollTrait(rng);
    this.sociability[i] = rollTrait(rng);
    this.generosity[i] = rollTrait(rng);
    this.drive[i] = rollTrait(rng);
    this.action[i] = Action.Idle;
    this.reason[i] = '';
    this.names[i] = name;
    tribe.population++;
    return i;
  }

  traitsOf(i: number) {
    return {
      curiosity: this.curiosity[i],
      caution: this.caution[i],
      sociability: this.sociability[i],
      generosity: this.generosity[i],
      drive: this.drive[i],
    };
  }
}

/**
 * Place plusieurs tribus loin les unes des autres, dans des régions où l'on peut survivre
 * (eau douce, nourriture, climat doux), en cherchant des biomes différents.
 */
export function spawnTribes(people: People, world: World, rng: Rng, chronicle: Chronicle, count = 4): void {
  const W = world.width;
  const water = waterways(world);
  const candidates: number[] = [];
  for (let i = 0; i < world.elevation.length; i++) {
    const t = world.temperature[i];
    const b = world.biome[i] as Biome;
    if (world.elevation[i] < 0 || world.elevation[i] > 1500) continue;
    if (t < 8 || t > 27) continue;
    // Pas de vrai hiver au départ : sans feu ni vêtements, on n'y survit pas.
    const lat = Math.abs(latitude(Math.floor(i / W), world.height)) / 90;
    if (t - seasonalAmplitude(world, i, lat) < 6) continue;
    if (world.freshwater[i] < 100 || world.plants[i] < 90) continue;
    if (b === Biome.Beach || b === Biome.Mountain) continue;
    if (!water.campSpot(i)) continue;
    candidates.push(i);
  }
  if (!candidates.length) return;

  const chosen: number[] = [candidates[rng.int(candidates.length)]];
  while (chosen.length < count) {
    // On garde, parmi un échantillon, la case la plus éloignée des tribus déjà placées,
    // avec un bonus si son biome n'est pas encore représenté.
    let best = -1, bestScore = -1;
    for (let k = 0; k < 400; k++) {
      const c = candidates[rng.int(candidates.length)];
      let d = Infinity;
      for (const o of chosen) d = Math.min(d, tileDistance(c, o, W));
      const newBiome = chosen.every((o) => world.biome[o] !== world.biome[c]);
      const score = d * (newBiome ? 1.5 : 1);
      if (score > bestScore) (bestScore = score), (best = c);
    }
    chosen.push(best);
  }

  for (const tile of chosen) {
    const id = people.tribes.length;
    const [campX, campY] = water.campSpot(tile)!;
    const language = new Language(rng);
    const tribe: Tribe = roomy({
      id,
      name: language.word(rng, 2, 2),
      color: TRIBE_COLORS[id % TRIBE_COLORS.length],
      language,
      culture: firstCulture(id, world.biome[tile] as Biome, people.tribes.map((t) => t.culture)),
      campX,
      campY,
      population: 0,
      lastMoveDay: 0,
      fireFirsts: 0,
      campFire: 0,
      fireDays: 0,
      shelter: 0,
      homes: 0,
      relations: {},
      fightTold: {},
      store: 0,
      storeEaten: 0,
      volunteer: 0,
      field: 0,
      crop: 0,
      tilled: 0,
      reach: 0.4,
      grain: 0,
      harvested: 0,
      fieldSkill: 0,
      herd: 0,
      tended: 0,
      words: {},
      land: 0,
      trades: {},
      allies: [],
      atWar: [],
      lastRaid: -1e9,
      beliefs: [],
      awe: noAwe(),
      riteTold: false,
      ...freshTribeState(),
    });
    tribe.words = initialWords(tribe, rng);
    people.tribes.push(tribe);
    const size = 15 + rng.int(8);
    for (let k = 0; k < size; k++) {
      const age = k < 4 ? 2 + rng.next() * 10 : k === 4 ? 50 + rng.next() * 14 : 14 + rng.next() * 28;
      const i = people.add(
        tribe,
        tribe.campX + rng.range(-0.25, 0.25),
        tribe.campY + rng.range(-0.25, 0.25),
        age,
        rng.int(2),
        language.word(rng),
        rng,
      );
      // Tout le monde connaît l'eau du camp.
      people.knowsWater[i] = 1;
      people.waterX[i] = tribe.campX;
      people.waterY[i] = tribe.campY;
    }
    const biomeName = biomeLabel(world.biome[tile] as Biome);
    chronicle.add(0, `La tribu ${tribe.name} (${size} personnes) vit dans ${biomeName}.`, id);
  }
}

/** Gestes d'une heure au plus : une fois faits, on pense à autre chose. */
const BRIEF: ReadonlySet<number> = new Set([Action.Drink, Action.EatProvisions, Action.TakeStore, Action.Store, Action.Share, Action.MakeClothes]);
const WALKING: ReadonlySet<number> = new Set([Action.GoDrink, Action.GoEat, Action.GoCamp, Action.Wander, Action.Socialize, Action.Explore]);
const arrivedAt = (p: People, i: number) => Math.abs(p.targetX[i] - p.x[i]) + Math.abs(p.targetY[i] - p.y[i]) < 0.05;

/** Ce que l'on peut encore faire quand l'ennemi campe devant les portes. */
const INDOORS: ReadonlySet<number> = new Set([
  Action.Idle, Action.Wander, Action.Drink, Action.EatProvisions, Action.TakeStore, Action.Store, Action.Share, Action.Socialize, Action.Sleep, Action.Shelter, Action.GoCamp,
  Action.Flee, Action.WarmByFire, Action.FeedFire, Action.MakeFire, Action.MakeClothes, Action.Knap, Action.Build, Action.Work, Action.Tend, Action.Assemble,
]);

/** Les portes sont fermées : ni cueillette, ni chasse, ni champs. On boit l'eau des jarres et l'on attend. */
function shutIn(people: People, i: number, choice: Choice): void {
  const thirsty = people.thirst[i] > 0.5;
  choice.action = thirsty ? Action.Drink : Action.Idle;
  choice.reason = thirsty ? 'boit l’eau gardée dans les jarres, les portes sont fermées' : 'attend derrière le rempart, l’ennemi est dehors';
  choice.target = [people.x[i], people.y[i]];
}

/** On se bat devant le village : ceux qui ne se battent pas restent entre les maisons, loin des lances. */
function takeCover(people: People, i: number, tribe: Tribe, choice: Choice, W: number): void {
  const far = dist(people.x[i], people.y[i], tribe.campX, tribe.campY, W);
  if (far > 1.5) return;
  if (far > 0.25) {
    choice.action = Action.GoCamp;
    choice.reason = 'court se mettre à l’abri, on se bat devant le village';
    choice.target = [tribe.campX, tribe.campY];
  } else if (!INDOORS.has(choice.action)) {
    choice.action = Action.Idle;
    choice.reason = 'se cache entre les maisons, on se bat devant le village';
    choice.target = [people.x[i], people.y[i]];
  }
}

/**
 * Combien d'heures chacun vit d'un coup. Une petite population est suivie heure par heure ;
 * une grande, par tranches de deux, quatre, puis six heures (mêmes besoins, mêmes gestes, moins d'hésitations).
 * Quand on regarde de près, au ralenti, tout le monde repasse à l'heure par heure.
 */
const BUSY = 1000;
const strideFor = (p: People, n: number) => (p.closeUp ? 1 : n < 300 ? 1 : n < CROWD ? 2 : n < BUSY ? 4 : 6);

/**
 * À partir de ce nombre d'habitants sur la planète, un village tranquille vit par journées entières.
 * Dormir, boire à son puits et manger à sa faim ne demandent alors aucune réflexion : on les règle d'un coup,
 * et chacun ne décide plus qu'une fois par jour, de ce qu'il fera de sa journée. Les voyageurs, les armées,
 * les villages assiégés et ceux qui voient le feu vivent toujours heure par heure.
 */
const CROWD = 600;
/** Ce qu'il reste d'une journée pour travailler, une fois dormi, mangé et bu. */
const DAY_OF_WORK = 11;
/** Chacun se lève à son heure : la moitié du village n'attend pas l'autre (et le calcul se répartit). */
const FIRST_UP = 7, LAST_UP = 17;
const HOURLY = -2, NOT_YET = -1;

/** Pour chaque tribu : qui commence sa journée à cette heure-ci (0 à 9), personne, ou « ici on vit heure par heure ». */
function morningCalls(p: People, world: World, climate: Climate, tick: number, W: number, attacked: Set<number>): number[] {
  return p.tribes.map((t) => {
    if (t.population < 8 || t.besieged >= 0 || t.refuge || t.riot || attacked.has(t.id)) return HOURLY;
    // Le grenier est vide : chacun cherche de quoi manger, et une journée ne se ressemble plus.
    if (t.store + t.grain - t.reserved < t.population * 0.5) return HOURLY;
    // Sans eau sous la main, il faut y aller : personne ne règle sa soif d'un coup.
    if (!isVillage(t) && !t.carried && climate.water[tileAt(world, t.campX, t.campY)] < WATER_MIN) return HOURLY;
    const hour = Math.floor(localHour(tick, t.campX, W));
    return hour >= FIRST_UP && hour < LAST_UP ? hour - FIRST_UP : NOT_YET;
  });
}

/** D'âge à passer ses journées en classe ou à l'atelier, dans une ville qui en a (voir toSchool). */
const isPupil = (p: People, i: number, t: Tribe) => (t.modern.desks > 0 || t.modern.minors > 0) && p.age[i] >= SCHOOL_AGE[0] && p.age[i] < SCHOOL_AGE[1];

/** Rien ne le presse, et il est chez lui : sa journée peut se vivre d'un coup. */
function quietAtHome(p: People, i: number, t: Tribe, W: number): boolean {
  if (p.army[i] >= 0 || p.joust[i] || p.health[i] <= 0 || p.action[i] === Action.Explore) return false;
  // (Son travail est peut-être de l'autre côté de la ville, ou à la mine, et son école au bout du faubourg : c'est encore chez lui.)
  if (!atHome(p, i, t, W, Math.max(CAMP_RADIUS, t.reach)) && p.job[i] !== Job.Worker && !isPupil(p, i, t)) return false;
  return !isApart(t, i) && !(t.outlaws.length && isOutlaw(t, i)) && !(t.hunting && inHunt(t, i)) && !p.homeward.has(i);
}

/** Les vivants, dans l'ordre de leur naissance, au début de l'heure ; `next` : le premier né depuis. Ne se garde pas avec la planète. */
interface Living {
  ids: Int32Array;
  n: number;
  next: number;
}
const livings = new WeakMap<People, Living>();
function livingOf(p: People): Living {
  let l = livings.get(p);
  if (!l) livings.set(p, (l = { ids: new Int32Array(p.capacity), n: 0, next: 0 }));
  if (l.ids.length < p.capacity) {
    const more = new Int32Array(p.capacity);
    more.set(l.ids);
    l.ids = more;
  }
  return l;
}

/** Une heure de vie pour tous les habitants. */
export function updatePeople(
  people: People,
  world: World,
  climate: Climate,
  fire: Fire,
  rng: Rng,
  chronicle: Chronicle,
  tick: number,
  hour: number,
): void {
  const W = world.width, H = world.height;
  const day = tick / 24;
  people.land ??= new Territory(W * H);
  const land = people.land;
  people.sea ??= seaOf(world);
  // Le jour et la nuit dépendent de l'endroit : heure solaire locale (longitude), durée du jour (latitude, saison).
  const sun = sunFor(W, H).at(tick);
  people.refreshMembers();
  // Un foyer dans chaque maison, une cheminée au-dessus, et bientôt des allumettes, jusque dans les villages : le feu commun n'a plus besoin de gardien.
  for (const t of people.tribes) if (eraSeen(t)) t.campFire = 1;
  else if (t.campFire > 0) updateCampFire(t, climate, tileAt(world, t.campX, t.campY));

  updateArmies(people, world, climate, rng, chronicle, tick);

  const attacked = underAttack(people, tick);
  let folk = 0;
  for (const m of people.members) folk += m.length;
  const stride = strideFor(people, folk);
  const calls = !people.closeUp && folk >= CROWD ? morningCalls(people, world, climate, tick, W, attacked) : null;
  const alight = fire.active.length > 0, living = livingOf(people), town = people.tribes.map((t) => t.city !== '' || bygone(t));
  // Ceux qui vivaient en début d'heure, puis ceux qui naissent pendant qu'on fait le tour.
  for (let at = 0; ; at++) {
    const i = at < living.n ? living.ids[at] : living.next + at - living.n;
    if (i >= people.count) break;
    if (!people.alive[i]) continue;
    // Quand le monde est très peuplé, chacun vit plusieurs heures d'un coup, chacun son tour (sauf près d'un incendie).
    let wholeDay = false;
    const of = people.tribe[i], call = calls ? calls[of] : HOURLY;
    const turn = (i + tick) % stride === 0, wakes = i % (LAST_UP - FIRST_UP) === call;
    const safe = stride > 1 && !(alight && fire.inSight(people.x[i], people.y[i], true));
    if (safe && !turn && !wakes) continue;
    const tribe = people.tribes[of];
    if (stride > 1) {
      if (safe) {
        // Des braises à côté, la journée n'est plus tout à fait comme les autres : on ira voir. (Une ville, elle, sait vivre à côté.)
        wholeDay = call !== HOURLY && !(alight && !town[of] && fire.inSight(people.x[i], people.y[i])) && quietAtHome(people, i, tribe, W);
        if (wholeDay ? !wakes : !turn) continue;
      }
    }
    const hours = Math.max(1, Math.min(wholeDay ? TICKS_PER_DAY : stride, tick - people.livedAt[i]));
    people.livedAt[i] = tick;
    /** Les heures passées debout, dehors ou à l'ouvrage. */
    const worked = wholeDay ? DAY_OF_WORK : hours;
    const tile = tileAt(world, people.x[i], people.y[i]);
    const act = people.action[i] as Action;
    const cosHour = sun.cosHour(tile % W);
    const night = !wholeDay && sun.nightAt((tile / W) | 0, cosHour);
    // Écart de température entre le jour et la nuit (le plus froid vers 3 h du matin, heure locale).
    const daily = sun.dailyChill(tile % W);

    // --- Corps ---
    people.age[i] += hours / TICKS_PER_YEAR;
    // (Ce que coûte une fièvre se compte avant : sinon toute une journée de faim pèserait d'un coup sur les tout-petits.)
    const fever = people.sick[i] > 0 ? feverRisk(people, i) : 0;
    people.hunger[i] = Math.min(1, people.hunger[i] + HUNGER_PER_HOUR * hours);
    const dry = people.thirst[i];
    // Des pots pleins d'eau au camp : on a moins vite soif.
    people.thirst[i] = Math.min(1, people.thirst[i] + THIRST_PER_HOUR * hours * (tribeHas(tribe, 'pottery') ? 0.8 : 1) * (act === Action.GoCamp && people.post[i] !== AT_VILLAGE ? WATERSKIN : 1));
    if (wholeDay) people.fatigue[i] = 0.25;
    else if (act === Action.Sleep) people.fatigue[i] = Math.max(0, people.fatigue[i] - REST_PER_HOUR * hours);
    else people.fatigue[i] = Math.min(1, people.fatigue[i] + FATIGUE_PER_HOUR * hours * (act === Action.Idle ? 0.4 : 1));

    // Envie de compagnie : monte quand on est seul, d'autant plus qu'on est sociable.
    const aloft = isAloft(tribe, i);
    const company = wholeDay ? 4 : countNear(people, i, NEAR, 4);
    if (company === 0) people.loneliness[i] = Math.min(1, people.loneliness[i] + (0.01 + 0.04 * people.sociability[i]) * hours);
    else people.loneliness[i] = Math.max(0, people.loneliness[i] - 0.08 * hours * company * (tribeHas(tribe, 'music') ? 1.5 : 1)); // les chants rapprochent
    // Envie de nouveauté : monte avec la curiosité, retombe en explorant.
    if (act === Action.Explore || (act === Action.Wander && bygone(tribe))) people.boredom[i] = Math.max(0, people.boredom[i] - 0.05 * hours);
    else if (!night) people.boredom[i] = Math.min(1, people.boredom[i] + (0.004 + 0.02 * people.curiosity[i]) * worked);

    // Température ressentie : la forêt protège du vent, dormir serrés au camp réchauffe.
    let felt = climate.temperature[tile] + daily;
    if (world.wood[tile] > 150) felt += 3;
    if (!wholeDay && (act === Action.Sleep || act === Action.Shelter)) felt += (company >= 2 ? 6 : 2) + shelterWarmth(people, i, tribe, W);
    felt += clothesWarmth(people, i);
    if (climate.snow[tile] > 0.3) felt -= 3;
    // Près des flammes ou des braises, il fait chaud.
    const wildHeat = fire.active.length && fire.maybeNear(people.x[i], people.y[i]) ? fire.heatAt(tile) : 0;
    const heat = Math.max(wildHeat, campHeat(people, i, tribe, W));
    felt += heat * 18;
    // En route pour longtemps, on emporte de quoi ne pas geler : un poêle dans l'entrepont, des couvertures et un feu au milieu des charrettes.
    if ((tribe.expeditions.length && isAboard(tribe, i)) || (tribe.convoys.length && inConvoy(tribe, i))) felt = Math.max(felt, bygone(tribe) ? 5 : 1);
    if (aloft) felt = 19;
    // Avoir chaud près du feu, c'est une expérience qu'on retient.
    if (heat > 0.2 && (night || people.cold[i] > 0.05)) learn(people, i, 'warm', 0.02 * hours);
    // Une grosse branche enflammée se consume en un jour et demi, la pluie l'éteint ; on peut la raviver avec du bois.
    if (people.torch[i] > 0) {
      people.torch[i] -= hours / 36;
      if (people.kFeed[i] >= KNOWS && world.wood[tile] > 60) people.torch[i] = Math.min(1, people.torch[i] + 0.12 * hours);
      if (rng.chance(climate.rain[tile] * 0.15 * hours)) people.torch[i] = 0;
      if (people.torch[i] < 0) people.torch[i] = 0;
    }
    // La nuit, serrés sous un toit : c'est là qu'un mauvais hiver tue.
    const bed = wholeDay ? felt - 2 * daily + 6 + shelterWarmth(people, i, tribe, W) : felt;
    people.cold[i] = clamp01((12 - (felt + bed) / 2) / 30);
    // Là où l'on chasse et cueille, on se sent chez soi.
    if (people.age[i] >= 12 && !night && people.army[i] < 0 && !aloft) passBy(people, land, tribe, tile, worked);
    hourlyClothes(people, i, tribe, rng, chronicle, tick, hours);

    let h = people.health[i];
    if (people.hunger[i] >= 1) h -= 0.003 * hours; // ~2 semaines sans manger
    if (people.thirst[i] >= 1) h -= 0.02 * (wholeDay ? Math.max(1, hours - (1 - dry) / THIRST_PER_HOUR) : hours); // seulement depuis que la gorge est sèche
    if (felt < 0) h -= -felt * 0.0012 * worked;
    if (wholeDay && bed < 0) h += bed * 0.0012 * (TICKS_PER_DAY - DAY_OF_WORK);
    if (people.hunger[i] < 0.7 && people.thirst[i] < 0.7 && felt > 4 && people.sick[i] <= 0) h += 0.004 * hours;
    // La fièvre affaiblit, surtout les tout-petits, les vieux et ceux qui ont faim ou froid.
    if (people.sick[i] > 0) h -= 0.0025 * hours * fever * cure(tribe);
    // Pris dans les flammes : on se brûle (on survit si on en sort vite).
    const burning = wildHeat > 0 ? fire.flame[tile] : 0;
    if (burning > 0.15) {
      h -= burning * 0.015 * hours;
      learn(people, i, 'burn', 0.05);
    }
    // Qui vient d'être frappé à mort ne se remet pas en dînant.
    people.health[i] = people.health[i] <= 0 ? 0 : Math.min(1, h);

    // --- Mort ---
    // Le risque de mourir de vieillesse ou de maladie suit l'âge, et qui veille sur les petits (voir society/lifespan.ts).
    let cause: Cause | -1 = -1;
    if (people.lostAtSea.size && people.lostAtSea.delete(i)) cause = Cause.Sea;
    else if (people.lostFar.size && people.lostFar.delete(i)) cause = Cause.Far;
    else if (people.lostAtWork.size && people.lostAtWork.delete(i)) cause = Cause.Work;
    else if (people.lostToSmoke.size && people.lostToSmoke.delete(i)) cause = Cause.Smoke;
    else if (people.lostToVirus.size && people.lostToVirus.delete(i)) cause = Cause.Virus;
    else if (people.lostToHeat.size && people.lostToHeat.delete(i)) cause = Cause.Heat;
    else if (people.lostOnRoad.size && people.lostOnRoad.delete(i)) cause = Cause.Road;
    else if (people.lostInFire.size && people.lostInFire.delete(i)) cause = Cause.Fire;
    else if (people.lostInBirth.size && people.lostInBirth.delete(i)) cause = Cause.Birth;
    else if (people.health[i] <= 0) {
      cause = people.woundedAt[i] > tick ? Cause.Told : people.pest[i] > 0 ? Cause.Pest : tick - people.woundedAt[i] < 72 ? Cause.Fight : people.sick[i] > 0 ? Cause.Fever : burning > 0.15 ? Cause.Fire : people.thirst[i] >= 1 ? Cause.Thirst : people.hunger[i] >= 1 ? Cause.Hunger : Cause.Cold;
    } else {
      // Avant 100 ans le risque ne dépasse jamais 4 par an : le plus souvent, inutile de le calculer.
      const luck = (rng.next() * TICKS_PER_YEAR) / hours;
      if ((luck < 4 || people.age[i] >= 100) && luck < yearlyRisk(people, i, tribe)) cause = people.age[i] < ELDER ? Cause.Illness : Cause.Age;
    }
    if (cause !== -1) {
      // Ce qui marque la tribu : la faim, le feu, la mort des anciens.
      if (cause === Cause.Hunger) witness(tribe, 'nourriture', 0.7);
      else if (cause === Cause.Fire) witness(tribe, 'feu', 1);
      if (people.age[i] > 50) witness(tribe, 'ancetres', leaderOf(people, tribe) === i ? 1.5 : 0.5);
      if (cause === Cause.Fight) foughtDeath(people, i, tribe, tick);
      // Ce qu'une catastrophe coûte : les morts de faim, de soif, de froid, de fièvre ou dans les flammes.
      if (cause !== Cause.Age && cause !== Cause.Illness && cause !== Cause.Fight && cause !== Cause.Sea && cause !== Cause.Birth && cause !== Cause.Far && cause !== Cause.Work && cause !== Cause.Smoke && cause !== Cause.Virus && cause !== Cause.Heat && cause !== Cause.Road && cause !== Cause.Told) tribe.deaths++;
      if (tribe.plague > 0) tribe.plagueDeaths++;
      people.alive[i] = 0;
      // Ceux que la mer garde n'ont pas de tombe.
      if (cause !== Cause.Sea) mourn(people, i, tribe, rng, chronicle, tick, W);
      mournHero(people, i, tribe, tick);
      if (cause !== Cause.Sea) buryWithDog(people, i, tribe, chronicle, tick);
      const partner = people.partner[i];
      if (partner >= 0) people.partner[partner] = -1;
      tribe.population--;
      // Les morts d'une bataille sont comptés avec elle (voir society/war.ts) ; un chef a droit à sa ligne.
      // Ceux de la peste aussi : il y en a trop (voir society/plague.ts). Ni celles que l'on vient de raconter autrement (voir events/telling.ts).
      if ((cause !== Cause.Fight && cause !== Cause.Told && cause !== Cause.Pest && cause !== Cause.Far && cause !== Cause.Smoke && cause !== Cause.Virus && cause !== Cause.Heat && ((cause !== Cause.Work && cause !== Cause.Road) || people.prestige[i] > 1)) || (cause === Cause.Fight && people.army[i] < 0) || tribe.ruler === i) chronicle.add(
        tick,
        `${people.names[i]} (${tribe.name}) est ${people.sex[i] ? 'mort' : 'morte'} ${CAUSE_TEXT[cause]} ${people.age[i] < 1 ? 'avant d’avoir un an' : people.age[i] < 2 ? 'à 1 an' : `à ${Math.floor(people.age[i])} ans`}.`,
        tribe.id,
      );
      if (tribe.population === 0) chronicle.add(tick, `La tribu ${tribe.name} a disparu.`, tribe.id);
      continue;
    }

    // --- Petits enfants : leur mère les nourrit et les fait boire ---
    const mother = people.mother[i];
    if (people.age[i] < 6 && mother >= 0 && people.alive[mother]) {
      if (Math.abs(people.x[mother] - people.x[i]) < NEAR && Math.abs(people.y[mother] - people.y[i]) < NEAR) {
        people.hunger[i] = Math.max(0, people.hunger[i] - 0.03 * hours);
        people.thirst[i] = Math.max(0, people.thirst[i] - 0.05 * hours);
        people.hunger[mother] = Math.min(1, people.hunger[mother] + 0.006 * hours);
      } else if (atHome(people, i, tribe, W, Math.max(CAMP_RADIUS, tribe.reach))) {
        // Sa mère n'est pas à côté, à l'autre bout de la ville ou partie au loin : une voisine le garde, et il mange ce qu'il y a au village.
        const meal = MEAL * hours, meat = tribe.store >= meal;
        if (meat || tribe.grain - tribe.reserved >= meal) {
          tribe[meat ? 'store' : 'grain'] -= meal;
          people.hunger[i] = Math.max(0, people.hunger[i] - 0.03 * hours);
        }
        people.thirst[i] = Math.max(0, people.thirst[i] - 0.05 * hours);
      }
      if (wholeDay) {
        // Sa journée, c'est celle de sa mère, ou celle de la voisine qui le garde.
        toddle(people, i, tribe, mother, W);
        continue;
      }
    }

    // --- Soldats en campagne : ils suivent leur armée (voir society/war.ts) ---
    if (people.army[i] >= 0) {
      soldierHour(people, i, tribe, hours, climate, tile, rng);
      for (let q = 0; q < hours; q++) inventHour(people, i, people.action[i] as Action, tribe, world, climate, tile, rng, chronicle, tick);
      continue;
    }

    // Au tournoi, les chevaliers vivent dans leurs tentes au bord du pré.
    if (people.joust[i]) {
      joustHour(people, i, world, tick);
      continue;
    }

    if (tribe.posted.length && tribe.posted.includes(i)) {
      postHour(people, i, tribe, W, tick, hours);
      continue;
    }

    if (isApart(tribe, i)) {
      apartHour(people, i, tribe, W, tick, hours);
      continue;
    }

    if (tribe.outlaws.length && isOutlaw(tribe, i)) {
      outlawHour(people, i, tribe, W, tick, hours);
      continue;
    }

    if (tribe.hunting && inHunt(tribe, i)) {
      huntHour(people, i, tribe, W, tick, hours);
      continue;
    }

    // Tout juste sorti d'une bataille, on court chez soi sans penser à autre chose.
    if (people.homeward.has(i)) continue;

    if (wholeDay) dailyRound(people, i, tribe, world, climate, fire, rng, W, H, heat > 0.2 && wildHeat < heat, chronicle, tick);
    // Au temps des usines, on sait le matin ce que l'on fera de sa journée : inutile d'y réfléchir (voir modern/industry.ts).
    if (isPupil(people, i, tribe) && people.hunger[i] < 0.75 && people.thirst[i] < 0.75 && !(wildHeat > 0) && toSchool(people, i, tribe, wholeDay, wholeDay || !night, worked, W, H, tick)) continue;
    if (people.job[i] === Job.Worker && people.hunger[i] < 0.75 && people.thirst[i] < 0.75 && !(wildHeat > 0) && toWork(people, i, tribe, wholeDay, wholeDay || !night, worked, W, H)) continue;

    // --- Perception et mémoire ---
    if (act !== Action.Sleep && (act === Action.Explore || hours > 1 || (i + tick) % 3 === 0)) perceive(people, i, world, climate, tile, day);

    const asleep = act === Action.Sleep && night && wildHeat <= 0 && people.thirst[i] <= 0.8 && people.hunger[i] <= 0.85 && people.cold[i] <= 0.5;

    // --- Décision : chaque action possible est notée, la meilleure l'emporte ---
    // Pour économiser du calcul, on ne réfléchit qu'une heure sur deux, sauf urgence ou arrivée à destination.
    const urgent =
      hours > 1 ||
      people.thirst[i] > 0.8 ||
      people.hunger[i] > 0.85 ||
      people.cold[i] > 0.5 ||
      wildHeat > 0 ||
      Math.abs(people.targetX[i] - people.x[i]) + Math.abs(people.targetY[i] - people.y[i]) < 0.05;
    // Un dormeur ne se réveille pour réfléchir que toutes les quatre heures (sauf danger ou besoin pressant).
    const think = (tile: number) => {
      const ctx: DecideContext = { people, world, climate, fire, rng, tribe, tile, night, day, company };
      const choice = decide(i, ctx);
      if (tribe.besieged >= 0 && !INDOORS.has(choice.action) && dist(people.x[i], people.y[i], tribe.campX, tribe.campY, W) < 0.8) shutIn(people, i, choice);
      else if (attacked.has(tribe.id) && choice.action !== Action.Flee && choice.action !== Action.Sleep) takeCover(people, i, tribe, choice, W);
      if (choice.target) {
        people.targetX[i] = choice.target[0];
        people.targetY[i] = choice.target[1];
      }
      if (choice.action !== people.action[i]) fireFirsts(people, i, choice.action, tribe, chronicle, tick);
      people.action[i] = choice.action;
      people.reason[i] = choice.reason;
    };
    if (asleep ? ((i + tick) & 3) === 0 : urgent || ((i + tick) & 1) === 0) think(tile);

    // --- Action ---
    const step = () => walk(people, i, world, W, H);
    // Un dormeur ne fait rien d'autre que dormir.
    if (people.action[i] === Action.Sleep) continue;
    // D'une journée entière, les mêmes gestes se suivent : ce qu'ils apprennent se compte en une fois.
    let same = 0, doing = -1;
    for (let q = 0; q < worked; q++) {
      // Boire ou manger prend une heure, un trajet s'arrête à l'arrivée : ensuite, on passe à autre chose.
      const here = q > 0 ? tileAt(world, people.x[i], people.y[i]) : tile;
      if (q > 0 && (BRIEF.has(people.action[i]) || (WALKING.has(people.action[i]) && arrivedAt(people, i)))) think(here);
      if (!performFireAction(people, i, people.action[i] as Action, tribe, world, fire, rng, here, chronicle, tick, step))
        if (people.action[i] === Action.MakeClothes) performMakeClothes(people, i, rng);
        else if (people.action[i] === Action.Work) performWork(people, i, tribe, world, rng, tick);
        else if (people.action[i] === Action.Build && tribe.site && tribe.shelter >= 0.5) {
          performRaise(people, i, tribe, world, chronicle, tick);
          // Qui sait tracer un angle droit et monter une poulie va plus vite.
          const skilled = engineering(tribe);
          if (skilled && tribe.site && rng.chance(skilled)) performRaise(people, i, tribe, world, chronicle, tick);
        }
        else if (people.action[i] === Action.Build || (people.action[i] === Action.Shelter && people.kBuild[i] < KNOWS && world.wood[here] > 40))
          // En se serrant contre le froid, on peut avoir l'idée d'appuyer des branches pour couper le vent.
          performBuild(people, i, tribe, world, here, rng, chronicle, tick);
        else if (people.action[i] === Action.Haul) performHaul(tribe, world);
        else if (people.action[i] === Action.Plant) arrivedAt(people, i) ? tribe.saplings++ : step();
        else if (people.action[i] === Action.Store) performStore(people, i, tribe, rng, chronicle, tick);
        else if (people.action[i] === Action.TakeStore) performTakeStore(people, i, tribe, heat > 0.2 && wildHeat < heat);
        else if (people.action[i] === Action.Sow) performSow(people, i, tribe, rng);
        else if (people.action[i] === Action.Harvest) performHarvest(people, i, tribe, Math.floor(tick / TICKS_PER_DAY));
        else if (people.action[i] === Action.Tend) performTend(people, i, tribe, rng);
        else if (people.action[i] === Action.Knap) performKnap(people, i, tribe, world, rng, here, chronicle, tick, step);
        else perform(people, i, people.action[i] as Action, world, climate, fire, rng, here, W, H, heat > 0.2 && wildHeat < heat, chronicle, tick);
      if (!wholeDay) inventHour(people, i, people.action[i] as Action, tribe, world, climate, here, rng, chronicle, tick);
      else {
        if (doing !== people.action[i] && same) (inventHour(people, i, doing as Action, tribe, world, climate, here, rng, chronicle, tick, same), (same = 0));
        doing = people.action[i];
        same++;
        if (q === worked - 1) inventHour(people, i, doing as Action, tribe, world, climate, here, rng, chronicle, tick, same);
      }
      // En mangeant au camp ce qu'on a cueilli, on jette des graines par terre.
      if ((people.action[i] === Action.EatProvisions || people.action[i] === Action.TakeStore) && dist(people.x[i], people.y[i], tribe.campX, tribe.campY, W) < CAMP_RADIUS)
        dropSeeds(tribe, world, tileAt(world, tribe.campX, tribe.campY));
    }
  }

  // Rencontres entre tribus voisines.
  if (tick % 3 === 0) encounters(people, rng, chronicle, tick, W);

  // Chaque matin : couples, naissances, scissions.
  if (hour === 8) {
    updateFamilies(people, world, climate, rng, chronicle, tick, Math.floor(day));
    dailyFire(people, chronicle, tick);
    dailyDisease(people, rng, chronicle, tick);
    dailyPlague(people, world, rng, chronicle, tick, Math.floor(day));
    dailyMedicine(people, chronicle, tick, W);
    dailyPrestige(people, chronicle, tick);
    dailyNicknames(people, chronicle, tick, Math.floor(day));
    dailyTools(people, chronicle, tick);
    dailyInventions(people, chronicle, tick);
    dailyCraft(people, world, climate, rng, chronicle, tick);
    dailyStore(people, chronicle, tick, Math.floor(day));
    dailyFarm(people, world, climate, rng, chronicle, tick, Math.floor(day));
    dailyHerd(people, world, climate, rng, chronicle, tick);
    dailyPlough(people, world, Math.floor(day));
    dailyMills(people, world, climate, chronicle, tick, Math.floor(day));
    dailyWater(people, world, climate, rng, chronicle, tick, Math.floor(day));
    dailyForest(people, world, climate, rng, chronicle, tick, Math.floor(day));
    dailyCityFire(people, world, climate, rng, chronicle, tick, Math.floor(day));
    dailyWorkshops(people);
    dailyTrades(people, rng, chronicle, tick, Math.floor(day));
    dailyBondage(people, rng, chronicle, tick, world);
    dailyPolity(people, rng, chronicle, tick, Math.floor(day));
    dailyFactions(people, rng, chronicle, tick, Math.floor(day), W);
    dailySpeech(people, rng, chronicle, tick);
    dailyLand(people, land, chronicle, tick);
    growLand(people, land, world, Math.floor(day));
    dailyNeeds(people, world, climate, rng, chronicle, tick, Math.floor(day));
    dailyFarms(people, world, rng, chronicle, tick, Math.floor(day));
    dailyArms(people, rng, chronicle, tick, Math.floor(day));
    dailyDiplomacy(people, rng, chronicle, tick, W);
    dailyWar(people, world, climate, rng, chronicle, tick);
    dailySea(people, rng, chronicle, tick, Math.floor(day), W, H);
    dailyPiracy(people, world, rng, chronicle, tick, Math.floor(day));
    dailyBridges(people, world, rng, chronicle, tick, Math.floor(day));
    dailyRealm(people, world, rng, chronicle, tick, Math.floor(day));
    dailyLords(people, rng, chronicle, tick, Math.floor(day));
    dailyCrown(people, W, rng, chronicle, tick, Math.floor(day));
    dailyDiet(people, rng, chronicle, tick, Math.floor(day));
    monthlyCustom(people, rng, chronicle, tick, Math.floor(day));
    dailyCastles(people, world, rng, chronicle, tick, Math.floor(day));
    dailyEstates(people, rng, chronicle, tick, Math.floor(day));
    dailyChivalry(people, world, climate, rng, chronicle, tick, Math.floor(day));
    dailyCourt(people, world, climate, rng, chronicle, tick, Math.floor(day));
    dailyOutlaws(people, world, rng, chronicle, tick, Math.floor(day));
    dailyMoney(people, world, rng, chronicle, tick, Math.floor(day));
    dailyHansa(people, W, rng, chronicle, tick, Math.floor(day));
    dailyCharter(people, world, rng, chronicle, tick, Math.floor(day));
    dailyWorks(people, world, rng, chronicle, tick, Math.floor(day));
    dailySuburb(people, world, rng, chronicle, tick, Math.floor(day));
    dailyUpgrades(people, rng, tick, Math.floor(day));
    dailyGoods(people, world, rng, chronicle, tick, Math.floor(day));
    dailyScholars(people, world, rng, chronicle, tick, Math.floor(day));
    dailySky(people, world, chronicle, tick, Math.floor(day));
    dailyMoving(people, rng, chronicle, tick, Math.floor(day), W);
    dailyBeliefs(people, rng, chronicle, tick, Math.floor(day));
    dailyFaith(people, rng, chronicle, tick, Math.floor(day));
    dailyCloister(people, world, rng, chronicle, tick, Math.floor(day));
    dailyVoyages(people, world, rng, chronicle, tick, Math.floor(day));
    dailyExchange(people, world, rng, chronicle, tick, Math.floor(day));
    dailyFirearms(people, chronicle, tick, Math.floor(day));
    dailyPatrons(people, rng, chronicle, tick, Math.floor(day));
    dailyReform(people, rng, chronicle, tick, Math.floor(day));
    dailyRoamers(people, world, rng, chronicle, tick, Math.floor(day));
    dailyIntrigue(people, world, rng, chronicle, tick, Math.floor(day));
    dailyTable(people, world, rng, chronicle, tick, Math.floor(day));
    dailyThrone(people, W, rng, chronicle, tick, Math.floor(day));
    dailyFriars(people, rng, chronicle, tick, Math.floor(day));
    dailyFestival(people, rng, chronicle, tick, Math.floor(day), W);
    dailyEpics(people, rng, chronicle, tick, Math.floor(day));
    dailyCompanions(people, world, climate, rng, chronicle, tick, Math.floor(day));
    dailyMonuments(people, world, rng, chronicle, tick, Math.floor(day));
    dailyModern(people, world, rng, chronicle, tick, Math.floor(day));
    dailyVeins(people, world, rng, chronicle, tick, Math.floor(day));
    dailyStature(people, chronicle, tick, Math.floor(day));
    dailyGenius(people, chronicle, tick, Math.floor(day));
    dailyLaurels(people, chronicle, tick, Math.floor(day));
    dailyWarfare(people, world, rng, chronicle, tick, Math.floor(day));
    dailyNavy(people, world, rng, chronicle, tick, Math.floor(day));
    dailyConcert(people, world, rng, chronicle, tick, Math.floor(day));
    dailyDesigns(people, W, rng, chronicle, tick, Math.floor(day));
    dailyRivals(people, W, rng, chronicle, tick, Math.floor(day));
    dailyBorders(people, world, rng, chronicle, tick, Math.floor(day));
    dailyDaughters(people, world, rng, chronicle, tick, Math.floor(day));
    dailyAnnals(people, chronicle, tick);
    dailyFigures(people, chronicle, tick, Math.floor(day));
    dailyCulture(people, world, chronicle, tick);
  }

  for (const tribe of people.tribes) {
    if (tribe.population <= 0) continue;
    const local = Math.floor(localHour(tick, tribe.campX, W));
    // Le soir (19 h chez elle), autour du camp, on se raconte où trouver à manger.
    if (local === 19) shareKnowledge(people, rng, tribe.id);
    // Une fois par jour, à midi chez elle, chaque tribu décide si elle déplace son camp.
    if (local === 12) maybeMoveCamp(people, tribe, world, climate, chronicle, tick, Math.floor(day));
  }
}

/** On y va. Faux tant que l'on est en chemin. */
function reach(p: People, i: number, x: number, y: number, wholeDay: boolean, hours: number, W: number): boolean {
  p.targetX[i] = x;
  p.targetY[i] = y;
  const far = dist(p.x[i], p.y[i], x, y, W);
  // Heure par heure, on fait le chemin ; il est court en ville, et une charrette ou un train mène plus loin.
  const step = Math.max(0.12, far * 0.5) * hours;
  if (!wholeDay && far > 0.02 && far > step) {
    let dx = x - p.x[i];
    dx -= Math.round(dx / W) * W;
    p.x[i] = (p.x[i] + (dx * step) / far + W) % W;
    p.y[i] += ((y - p.y[i]) * step) / far;
    p.action[i] = Action.Wander;
    return false;
  }
  p.x[i] = x;
  p.y[i] = y;
  return true;
}

const AT_SCHOOL = 'est à l’école';
/** De six à quatorze ans, cinq jours sur sept : là où il y a assez de bancs, un enfant passe sa journée à l'école, et non plus aux champs. */
function toSchool(p: People, i: number, t: Tribe, wholeDay: boolean, day: boolean, hours: number, W: number, H: number, tick: number): boolean {
  if (!day || t.besieged >= 0 || t.shut) return false;
  if (hash(i, 89) >= t.modern.desks) return toMill(p, i, t, wholeDay, hours, W, H, tick);
  if (Math.floor(tick / TICKS_PER_DAY) % 7 > 4) return false;
  if (!wholeDay) {
    const hour = localHour(tick, t.campX, W);
    if (hour < 8 || hour >= 16) return false;
  }
  const at = schoolFor(p, t, i, tick);
  if (!at) return false;
  // Dans la cour, devant la porte.
  const a = hash(i, 91) * Math.PI * 2, r = 0.03 + 0.07 * hash(i, 97);
  p.reason[i] = reach(p, i, (at.x + Math.cos(a) * r + W) % W, Math.min(H - 0.01, Math.max(0, at.y + 0.09 + Math.sin(a) * r * 0.5)), wholeDay, hours, W) ? ((p.action[i] = Action.Idle), AT_SCHOOL) : 'part à l’école, le cartable au dos';
  return true;
}

/** Dix ans, et déjà un métier : on passe là où un adulte ne passe pas, six jours sur sept, jusqu'à ce qu'une loi l'interdise. */
function toMill(p: People, i: number, t: Tribe, wholeDay: boolean, hours: number, W: number, H: number, tick: number): boolean {
  if (p.age[i] < 8 || hash(i, 89) < 1 - t.modern.minors || Math.floor(tick / TICKS_PER_DAY) % 7 > 5) return false;
  const at = millFor(p, t, i, tick);
  if (!at || dist(at.x, at.y, t.campX, t.campY, W) > 5) return false;
  const a = hash(i, 91) * Math.PI * 2, r = 0.02 + 0.06 * hash(i, 97);
  if (!reach(p, i, (at.x + Math.cos(a) * r + W) % W, Math.min(H - 0.01, Math.max(0, at.y + 0.07 + Math.sin(a) * r * 0.5)), wholeDay, hours, W)) {
    p.reason[i] = 'part à l’atelier avant le jour';
    return true;
  }
  p.action[i] = Action.Work;
  p.reason[i] = MILLS.get(at.works.id)!;
  at.works.hours += 0.4 * hours;
  return true;
}

/** Il va à son travail, et il y travaille. Faux quand ce n'est pas l'heure, ou qu'il n'y a plus de travail. */
function toWork(p: People, i: number, t: Tribe, wholeDay: boolean, day: boolean, hours: number, W: number, H: number): boolean {
  const b = benchOf(p, i);
  if (!b || !day || t.besieged >= 0) return false;
  const a = hash(i, 79) * Math.PI * 2, r = (0.3 + 0.7 * hash(i, 83)) * 0.12;
  // Un puits au bout du désert : on y part pour la saison, et l'on ne compte pas ses pas (le train ou le navire s'en charge).
  const away = dist(b.x, b.y, t.campX, t.campY, W) > 5.5, bx = away ? t.campX : b.x, by = away ? t.campY + 0.1 : b.y;
  const x = (bx + Math.cos(a) * r + W) % W, y = Math.min(H - 0.01, Math.max(0, by + 0.05 + Math.sin(a) * r * 0.6));
  if (!reach(p, i, x, y, wholeDay, hours, W)) {
    p.reason[i] = 'part au travail';
    return true;
  }
  p.action[i] = Action.Work;
  p.reason[i] = shiftWords(p, i);
  return workShift(p, i, hours);
}

/** Un petit passe sa journée près de sa mère si elle est au village, sinon entre les maisons. */
function toddle(p: People, i: number, t: Tribe, mother: number, W: number): void {
  const far = Math.max(CAMP_RADIUS, t.reach), withHer = p.army[mother] < 0 && p.tribe[mother] === t.id && atHome(p, mother, t, W, far);
  const a = hash(i, 71) * Math.PI * 2, r = 0.03 + 0.05 * hash(i, 73);
  if (withHer) {
    p.x[i] = (p.x[mother] + Math.cos(a) * r + W) % W;
    p.y[i] = p.y[mother] + Math.sin(a) * r;
  }
  p.targetX[i] = p.x[i];
  p.targetY[i] = p.y[i];
  p.action[i] = Action.Idle;
  p.reason[i] = withHer ? 'joue près de sa mère' : 'sa mère est loin, une voisine le garde';
}

/** Une nuit chez soi, de l'eau et des repas : ce que l'on fait chaque jour sans y réfléchir. S'il manque de quoi, la soif et la faim restent, et l'on y pensera. */
function dailyRound(p: People, i: number, t: Tribe, world: World, climate: Climate, fire: Fire, rng: Rng, W: number, H: number, byCampFire: boolean, chronicle: Chronicle, tick: number): void {
  const country = countryHome(p, i, t, tick / TICKS_PER_DAY), homeX = country ? country.x : t.campX, homeY = country ? country.y : t.campY;
  if (dist(p.x[i], p.y[i], homeX, homeY, W) > CAMP_RADIUS * 0.9) {
    const a = rng.next() * Math.PI * 2, r = 0.15 * Math.sqrt(rng.next());
    p.x[i] = p.targetX[i] = (homeX + Math.cos(a) * r + W) % W;
    p.y[i] = p.targetY[i] = Math.min(H - 0.01, Math.max(0, homeY + Math.sin(a) * r));
  }
  const home = tileAt(world, homeX, homeY);
  // L'eau du village, sinon la rivière que l'on connaît, si l'on en revient dans la journée.
  if (climate.water[home] >= WATER_MIN || atWell(p, i, W) || t.carried) {
    perform(p, i, Action.Drink, world, climate, fire, rng, home, W, H, byCampFire, chronicle, tick);
    p.thirst[i] = Math.min(p.thirst[i], 0.15);
  } else if (p.knowsWater[i] && dist(homeX, homeY, p.waterX[i], p.waterY[i], W) < 0.6) {
    const river = tileAt(world, p.waterX[i], p.waterY[i]);
    if (climate.water[river] >= WATER_MIN) {
      perform(p, i, Action.Drink, world, climate, fire, rng, river, W, H, byCampFire, chronicle, tick);
      p.thirst[i] = Math.min(p.thirst[i], 0.2);
    }
  }
  const outside = climate.plants[home] * (world.plants[home] / 255) + climate.game[home];
  const lean = outside < 0.2 || climate.temperature[home] < 4 || p.job[i] !== Job.None || !(t.fireFirsts & FireFirst.Dried);
  for (let meal = 0; meal < 4 && p.hunger[i] > 0.12; meal++) {
    if ((lean || p.hunger[i] > 0.75) && t.store + grainFor(p, t, i) > 0.05) performTakeStore(p, i, t, byCampFire);
    else if (p.provisions[i] > 0.05) perform(p, i, Action.EatProvisions, world, climate, fire, rng, home, W, H, byCampFire, chronicle, tick);
    else break;
  }
  if (!country) dropSeeds(t, world, home);
}

let sharedSun: Sun | null = null;
function sunFor(W: number, H: number): Sun {
  if (!sharedSun || sharedSun.worldW !== W || sharedSun.worldH !== H) sharedSun = new Sun(W, H);
  return sharedSun;
}

function perform(people: People, i: number, act: Action, world: World, climate: Climate, fire: Fire, rng: Rng, tile: number, W: number, H: number, byCampFire: boolean, chronicle: Chronicle, tick: number) {
  switch (act) {
    case Action.Scavenge: {
      // Des bêtes tuées par le feu : de la viande facile à prendre (et déjà cuite).
      if (fire.carcass[tile] > 0.02) {
        let food = 0.6;
        const eat = Math.min(food, people.hunger[i]);
        people.hunger[i] -= eat;
        food -= eat;
        people.provisions[i] = Math.min(1, people.provisions[i] + food * 0.7);
        fire.carcass[tile] = Math.max(0, fire.carcass[tile] - 0.03);
        learn(people, i, 'food', 0.05);
      } else walk(people, i, world, W, H);
      break;
    }
    case Action.Flee:
      // On court pour échapper aux flammes.
      for (let k = 0; k < 6; k++) walk(people, i, world, W, H);
      break;
    case Action.WatchFire:
    case Action.WarmByFire:
    case Action.Drink:
      // Un ruisseau à sec ne donne que quelques gorgées.
      people.thirst[i] = Math.max(0, people.thirst[i] - (climate.water[tile] >= WATER_MIN || atWell(people, i, W) ? 0.6 : drinksCarried(people, i, W) ? 0.4 : 0.12));
      // Qui sait pêcher en profite pour attraper du poisson (bien plus avec un filet ou une pirogue).
      // Au bord de la mer il y a toujours quelque chose à prendre : coquillages, crabes, poissons des flaques.
      const seaside = people.know.fish[i] >= KNOWS && !!people.sea && people.sea.harbour(people.x[i], people.y[i]) >= 0;
      if (people.know.fish[i] >= KNOWS && (climate.water[tile] >= 60 || seaside)) {
        const chance = 0.12 * (people.know.net[i] >= KNOWS ? 2.5 : 1) * (people.know.boat[i] >= KNOWS ? 1.4 : 1) * Math.min(1, Math.max(climate.water[tile] / 150, seaside ? 0.8 : 0));
        if (rng.chance(chance)) {
          let food = 0.45;
          const eat = Math.min(food, people.hunger[i]);
          people.hunger[i] -= eat;
          food -= eat;
          people.provisions[i] = Math.min(1, people.provisions[i] + food * 0.7);
        }
      }
      break;
    case Action.EatProvisions: {
      const eat = Math.min(people.provisions[i], 0.3);
      people.provisions[i] -= eat;
      // Cuite sur le feu du camp, la nourriture rassasie mieux (et on le remarque).
      people.hunger[i] = Math.max(0, people.hunger[i] - eat * (byCampFire ? 2 : 1.5));
      if (byCampFire) learn(people, i, 'food', 0.03);
      break;
    }
    case Action.Gather: {
      const plants = climate.plants[tile] * (world.plants[tile] / 255);
      if (rng.chance(plants)) {
        // On mange d'abord, le reste va dans les provisions.
        let food = 0.3;
        const eat = Math.min(food, people.hunger[i]);
        people.hunger[i] -= eat;
        food -= eat;
        // Avec un panier, on rapporte tout ce qu'on a cueilli.
        people.provisions[i] = Math.min(1, people.provisions[i] + food * (people.know.basket[i] >= KNOWS ? 1.1 : 0.6));
        climate.plants[tile] = Math.max(0.05, climate.plants[tile] - 0.0015);
      }
      chewHerbs(people, i, people.tribes[people.tribe[i]], world, climate, tile, rng, chronicle, tick);
      break;
    }
    case Action.Hunt: {
      // Chasser à plusieurs réussit bien mieux ; les téméraires prennent plus de risques et réussissent plus.
      const hunters = 1 + countNear(people, i, NEAR, 5, Action.Hunt);
      // Une pointe de pierre aide à tuer, une lame à découper : plus de viande par bête.
      const tool = toolBonus(people, i);
      // Un épieu durci au feu, puis l'arc, qui tue de loin ; encore faut-il avoir le sien (voir society/arms.ts).
      const band = people.tribes[people.tribe[i]];
      const weapon = (people.know.spear[i] >= KNOWS ? 1 + 0.25 * band.speared : 1) * (people.know.bow[i] >= KNOWS ? 1 + 0.4 * band.bowed : 1) * (people.know.bronze[i] >= KNOWS ? 1.25 : people.know.copper[i] >= KNOWS ? 1.1 : 1);
      const chance = climate.game[tile] * 0.25 * (1 + 0.5 * (hunters - 1)) * (0.7 + 0.6 * (1 - people.caution[i])) * (1 + 0.5 * tool) * weapon * (1 + 0.25 * pack(band)) * gift(people, band, 'chasseur', 0.15);
      if (rng.chance(chance)) {
        let food = 1.2 * (1 + 0.3 * tool);
        // La pierre polie s'émousse moins, le métal encore moins.
        wearTool(people, i, people.know.bronze[i] >= KNOWS ? 0.015 : people.know.copper[i] >= KNOWS ? 0.02 : people.know.polish[i] >= KNOWS ? 0.03 : 0.08);
        gainHide(people, i);
        if (++people.kills[i] % 15 === 0) honor(people, i, 0.15, people.sex[i] ? 'grand chasseur' : 'grande chasseuse');
        catchYoung(people, i, people.tribes[people.tribe[i]], hunters, rng, W);
        const eat = Math.min(0.7, people.hunger[i]);
        people.hunger[i] -= eat;
        food -= eat;
        people.provisions[i] = Math.min(1, people.provisions[i] + food * 0.7);
        // Ceux qui honorent l'esprit qui nourrit chassent avec mesure.
        climate.game[tile] = Math.max(0, climate.game[tile] - (believes(people.tribes[people.tribe[i]], 'nourriture') ? 0.0028 : 0.004));
      }
      break;
    }
    case Action.Share: {
      // On donne à la personne la plus affamée à côté de soi.
      const j = hungriestNear(people, i);
      if (j >= 0 && people.provisions[i] > 0.05) {
        const give = Math.min(people.provisions[i], 0.3);
        people.provisions[i] -= give;
        people.hunger[j] = Math.max(0, people.hunger[j] - give * 1.5);
        honor(people, i, 0.004);
      }
      break;
    }
    // Dans une bataille, c'est war.ts qui place chacun ; ici, on se bat entre les maisons.
    case Action.Fight:
    case Action.Assemble:
      // La place est à deux pas : on y est vite.
      for (let k = 0; k < 6; k++) walk(people, i, world, W, H);
      break;
    case Action.GoDrink:
    case Action.GoEat:
    case Action.GoCamp:
    case Action.Wander:
    case Action.Socialize:
    case Action.Explore:
      walk(people, i, world, W, H);
      break;
  }
}

/** La première fois qu'une tribu vit quelque chose avec le feu, la chronique le raconte. */
function fireFirsts(people: People, i: number, act: Action, tribe: Tribe, chronicle: Chronicle, tick: number) {
  const first = (flag: FireFirst, text: string) => {
    if (tribe.fireFirsts & flag) return;
    tribe.fireFirsts |= flag;
    chronicle.add(tick, text, tribe.id);
  };
  if ((tribe.fireFirsts & 15) === 15 || (act !== Action.Flee && act !== Action.WatchFire && act !== Action.WarmByFire && act !== Action.Scavenge)) return;
  const n = people.names[i], e = people.sex[i] ? '' : 'e';
  const trait = describeTraits(people.traitsOf(i), people.sex[i] === 1)[0];
  const who = trait ? `${n} (${trait})` : n;
  if (act === Action.Flee) first(FireFirst.Seen, `Pour la première fois, la tribu ${tribe.name} voit un incendie. ${n} prend peur et s'enfuit.`);
  else if (act === Action.WatchFire) {
    first(FireFirst.Seen, `Pour la première fois, la tribu ${tribe.name} voit un incendie.`);
    first(FireFirst.Approached, `${who} est l${e ? 'a' : 'e'} premi${e ? 'ère' : 'er'} de la tribu ${tribe.name} à s'approcher du feu.`);
  } else if (act === Action.WarmByFire) first(FireFirst.Warmed, `${who} découvre qu'on a chaud près des braises d'un incendie.`);
  else if (act === Action.Scavenge) first(FireFirst.AteCooked, `${who} mange des bêtes tuées par le feu : la viande est cuite.`);
}

/** Est-il au village, près d'un puits ? */
export function atWell(people: People, i: number, W: number): boolean {
  const t = people.tribes[people.tribe[i]];
  if (people.post[i] >= 0 && dist(people.x[i], people.y[i], t.campX, t.campY, W) >= CAMP_RADIUS) return atHome(people, i, t, W); // chaque ferme a son puits
  return (t.well || pipedWater(t)) && dist(people.x[i], people.y[i], t.campX, t.campY, W) < CAMP_RADIUS;
}

/** Au village, on boit l'eau que des porteurs rapportent d'un hameau ou de chez un voisin. */
const drinksCarried = (people: People, i: number, W: number): boolean => {
  const t = people.tribes[people.tribe[i]];
  return t.carried && dist(people.x[i], people.y[i], t.campX, t.campY, W) < CAMP_RADIUS;
};

/** Ce que l'habitant voit autour de lui entre dans sa mémoire. */
function perceive(people: People, i: number, world: World, climate: Climate, tile: number, day: number) {
  const W = world.width;
  // Les explorateurs regardent plus loin.
  const radius = people.action[i] === Action.Explore ? 1 : 0;
  const x0 = Math.floor(people.x[i]), y0 = Math.floor(people.y[i]);
  const stale = day - people.foodDay[i] > 30;
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const y = y0 + dy;
      if (y < 0 || y >= world.height) continue;
      const j = y * W + ((x0 + dx + W) % W);
      if (world.elevation[j] < 0) continue;
      const cx = x0 + dx + 0.5, cy = y + 0.5;
      // On retient le point d'eau le plus proche du camp actuel.
      const tribe = people.tribes[people.tribe[i]], home = countryHome(people, i, tribe, day);
      const homeX = home ? home.x : tribe.campX, homeY = home ? home.y : tribe.campY;
      if (
        climate.water[j] >= WATER_MIN &&
        (!people.knowsWater[i] ||
          dist(cx, cy, homeX, homeY, W) < dist(people.waterX[i], people.waterY[i], homeX, homeY, W) - 0.5)
      ) {
        people.knowsWater[i] = 1;
        people.waterX[i] = cx;
        people.waterY[i] = cy;
      }
      // On remplace un souvenir s'il est moins bon, ou trop vieux (la nourriture change avec les saisons).
      const value = climate.plants[j] * (world.plants[j] / 255) + climate.game[j];
      const sameSpot = Math.floor(people.foodX[i]) === x0 + dx && Math.floor(people.foodY[i]) === y;
      if (value > people.foodValue[i] * 1.05 || stale || sameSpot) {
        people.foodX[i] = cx;
        people.foodY[i] = cy;
        people.foodValue[i] = value;
        people.foodDay[i] = day;
      }
    }
  }
  void tile;
}

/** Combien de gens peuvent écouter un même conteur. */
const CIRCLE = 40;

/** Le soir, les gens sociables racontent aux autres le meilleur coin de nourriture qu'ils connaissent. */
function shareKnowledge(people: People, rng: Rng, tribeId: number) {
  const members = people.members[tribeId] ?? [];
  const n = members.length;
  const tribe = people.tribes[tribeId];
  // Dans une grande ville, deux fois moins de conteurs, que l'on écoute deux fois mieux : le même savoir passe, en moitié moins de calcul.
  const big = n > 8 * CIRCLE ? 2 : 1;
  const told = big * eloquence(tribe) * (tribeHas(tribe, 'ochre') ? 1.4 : 1); // les peintures aident à raconter
  // À l'époque des écoles, une conversation ne porte que sur quelques sujets ; ils en ressortent d'autant mieux sus.
  // Et presque tout s'apprend désormais à l'école ou à l'atelier : la veillée ne transmet plus grand-chose.
  const quarter = bygone(tribe), rare = quarter ? 4 * big : big;
  for (const i of members) {
    if (!people.alive[i] || !rng.chance((people.sociability[i] * 0.5) / rare)) continue;
    // Autour d'un feu on n'est qu'une quarantaine : dans un grand village, chaque conteur a son cercle.
    const start = n > CIRCLE ? rng.int(n) : 0;
    let tell: ReturnType<typeof storyteller> | null = null;
    for (let k = 0; k < Math.min(n, CIRCLE); k++) {
      const j = members[(start + k) % n];
      if (j === i || !people.alive[j]) continue;
      if (Math.abs(people.x[j] - people.x[i]) > NEAR || Math.abs(people.y[j] - people.y[i]) > NEAR) continue;
      (tell ??= storyteller(people, i, told))(j, quarter ? rng.int(QUARTERS) : -1);
      if (people.foodValue[i] > people.foodValue[j] * 1.2 && people.foodDay[i] >= people.foodDay[j] - 10) {
        people.foodX[j] = people.foodX[i];
        people.foodY[j] = people.foodY[i];
        people.foodValue[j] = people.foodValue[i];
        people.foodDay[j] = people.foodDay[i];
      }
    }
  }
}

/**
 * Le camp est déplacé sur décision du ou de la doyenne de la tribu, selon son caractère :
 * un chef prudent attend plus longtemps, un chef curieux part plus loin.
 * Les lieux mémorisés par les membres comptent : la tribu va là où quelqu'un a vu à manger.
 */
function maybeMoveCamp(people: People, tribe: Tribe, world: World, climate: Climate, chronicle: Chronicle, tick: number, day: number) {
  const leader = leaderOf(people, tribe);
  // On ne lève pas le camp avec l'ennemi aux portes, ni pendant que les siens sont à la guerre.
  if (leader < 0 || people.armies.some((a) => a.tribe === tribe.id || a.target === tribe.id)) return;
  let hunger = 0, thirst = 0, n = 0;
  for (const i of people.members[tribe.id] ?? []) if (people.alive[i]) (hunger += people.hunger[i]), (thirst += people.thirst[i]), n++;
  hunger /= Math.max(1, n);
  thirst /= Math.max(1, n);
  // Plus d'eau au camp et la soif monte : on part sans attendre, vers l'eau.
  const dry = thirst > 0.45 && climate.water[tileAt(world, tribe.campX, tribe.campY)] < WATER_MIN;
  const parched = dry && !tribe.carried && !digWell(people, tribe, world.moisture[tileAt(world, tribe.campX, tribe.campY)], chronicle, tick);
  // Une ville ne lève pas le camp : elle a des murs, des rues et des morts. Un village qu'une ville éclaire non plus. La guerre et la soif ont leurs propres départs.
  if (tribe.city ? !parched || bygone(tribe) : eraSeen(tribe) > 0) return;
  const patience = 7 + 14 * people.caution[leader];
  if (!parched && day - tribe.lastMoveDay < patience) return;
  const here = tileAt(world, tribe.campX, tribe.campY);
  const clothed = clothedShare(people, tribe);
  // Il manque quelque chose par ici, et la bande a choisi d'aller le chercher plus loin.
  const roaming = day - tribe.lastMoveDay >= ROAM_REST && roams(tribe);
  const spots = waterways(world);
  const score = (j: number) => {
    if (world.elevation[j] < 0) return -1;
    // Un lac ou une rivière prend toute la place : on ne campe pas dans l'eau.
    if (!spots.campSpot(j)) return -1;
    const food = climate.plants[j] * (world.plants[j] / 255) + climate.game[j];
    const water = climate.water[j] >= WATER_MIN ? (parched ? 2 : 0.4) : 0;
    // Une tribu qui sait se vêtir craint moins le froid.
    const warmth = climate.temperature[j] < 5 ? -0.4 * (1 - 0.7 * clothed) : 0;
    // Des voisins fâchés font peur à une bande qui cherche où s'arrêter ; un village déjà bâti, lui, reste sur ses terres.
    if (j === here && tribe.fireFirsts & FireFirst.Village) return food + water + warmth;
    // On évite de s'installer près d'une tribu hostile.
    if (hostileNear(people, tribe, (j % world.width) + 0.5, Math.floor(j / world.width) + 0.5, world.width)) return -1;
    // Ni chez une autre tribu qui n'est pas amie.
    if (foreignLand(people.land, tribe, j)) return -1;
    // Avec des pirogues, on trouve toujours à manger au bord de la mer, même quand la terre dort.
    const shore = tribeHas(tribe, 'boat') && people.sea && people.sea.harbour((j % world.width) + 0.5, Math.floor(j / world.width) + 0.5) >= 0 ? 0.2 : 0;
    return food + water + warmth + shore + (roaming ? pull(tribe, j, world, climate) - ROAM_TOIL * dist((j % world.width) + 0.5, Math.floor(j / world.width) + 0.5, tribe.campX, tribe.campY, world.width) : 0);
  };
  const restless = 0.45 + 0.2 * people.caution[leader] - 0.15 * people.curiosity[leader];
  // Un champ qui pousse ou du grain en réserve retiennent la tribu.
  // On ne quitte pas facilement l'endroit où reposent les ancêtres.
  const stay = attachment(tribe) + (believes(tribe, 'ancetres') ? 0.25 : 0) + (tribeHas(tribe, 'burial') ? 0.1 : 0);
  // Un camp que l'incendie vient de ravager, on le quitte pour un endroit qui n'a pas brûlé.
  // Un village, lui, rebâtit : ses champs et son grenier valent mieux qu'une terre inconnue.
  const scorched = tick - tribe.lastBurn < 60 * TICKS_PER_DAY && !(tribe.fireFirsts & FireFirst.Village);
  if (!scorched && !parched && !roaming && hunger < restless + stay && score(here) > 0.6 - stay) return;

  const radius = roaming ? ROAM : parched ? 3 : 1 + Math.round(2 * people.curiosity[leader]);
  let best = findNear(world, tribe.campX, tribe.campY, radius, score);
  let bestScore = best ? score(tileAt(world, best[0], best[1])) : -1;
  // Les coins de nourriture dont les membres se souviennent.
  for (let i = 0; i < people.count; i++) {
    if (!people.alive[i] || people.tribe[i] !== tribe.id || people.foodValue[i] <= 0) continue;
    const d = Math.hypot(people.foodX[i] - tribe.campX, people.foodY[i] - tribe.campY);
    if (d > 6) continue;
    const s = score(tileAt(world, people.foodX[i], people.foodY[i])) / (1 + 0.1 * d);
    if (s > bestScore) (bestScore = s), (best = [people.foodX[i], people.foodY[i]]);
  }
  if (!best || tileAt(world, best[0], best[1]) === here || bestScore < score(here) + 0.1 + stay - (scorched ? 1 : 0)) return;
  const spot = spots.campSpot(tileAt(world, best[0], best[1]));
  if (!spot) return;
  const from = world.biome[here];
  // Le feu ne suit la tribu que si quelqu'un sait le transporter.
  if (tribe.campFire > 0 && !(people.members[tribe.id] ?? []).some((j) => people.kCarry[j] >= KNOWS)) tribe.campFire = 0;
  [tribe.campX, tribe.campY] = spot;
  // Avec des bêtes pour les porter, les tentes suivent ; sur des chariots, presque tout suit.
  const wagons = haul(tribe);
  addHomes(tribe, -tribe.homes * (tribe.herd >= 3 && !(tribe.fireFirsts & FireFirst.Village) ? 0.4 - 0.3 * wagons : 1));
  leaveHamlets(tribe);
  // Le tas de bois et de pierre reste où il est : c'est trop lourd.
  tribe.wood = tribe.stone = tribe.clay = 0;
  // Les réserves sèches se portent ; un tas de nourriture fraîche reste sur place.
  if (!(people.members[tribe.id] ?? []).some((j) => people.kDry[j] >= KNOWS)) tribe.store = 0;
  else tribe.store = Math.min(tribe.store, 0.3 * 2 * tribe.population);
  if (tribe.fireFirsts & FireFirst.Village) {
    // On n'est plus un village quand on reprend la route.
    tribe.fireFirsts &= ~(FireFirst.Village | FireFirst.BigVillage);
    abandonTrades(people, tribe);
    chronicle.add(tick, `La tribu ${tribe.name} abandonne son village et reprend la route.`, tribe.id);
  }
  // Le champ reste sur place ; on emporte un peu de grain.
  tribe.field = tribe.crop = tribe.volunteer = tribe.tilled = 0;
  tribe.grain = Math.min(tribe.grain, (0.6 + 2 * wagons) * tribe.population);
  tribe.lastMoveDay = day;
  // Seuls les départs vers un autre type de paysage entrent dans la chronique.
  const to = world.biome[tileAt(world, best[0], best[1])];
  if (parched) {
    chronicle.add(tick, `L'eau a tari près du camp : la tribu ${tribe.name} part chercher une rivière.`, tribe.id);
  } else if (scorched) {
    tribe.lastBurn = tick - 60 * TICKS_PER_DAY; // on n'en reparle plus
    chronicle.add(tick, `La tribu ${tribe.name} quitte les cendres de son camp et s'installe plus loin.`, tribe.id);
  } else if (to !== from) {
    const who = `${people.names[leader]}, ${describeTraits(people.traitsOf(leader), people.sex[leader] === 1)[0]}`;
    chronicle.add(tick, `Menée par ${who}, la tribu ${tribe.name} part vers ${biomeLabel(to as Biome)}.`, tribe.id);
  }
}

/** Champs d'une nouvelle tribu qui ne dépendent de rien (mémoire, catastrophes). */
export function freshTribeState() {
  return {
    memory: {} as Record<number, Memory[]>,
    warSince: {} as Record<number, number>,
    truce: {} as Record<number, number>,
    offered: {} as Record<number, number>,
    deaths: 0,
    plague: 0,
    plagueDeaths: 0,
    immuneUntil: -1e9,
    hardship: [] as { id: number; kind: string; deaths: number }[],
    lastBurn: -1e9,
    healers: 0,
    chief: -1,
    /** Les petites découvertes que la tribu porte encore. */
    found: [] as Invention[],
    /** 0 Paléolithique, 1 Mésolithique, 2 Néolithique. */
    age: 0,
    capacity: 0,
    askedAt: -1e9,
    heldBack: {},
    ...freshModern(),
    ...freshStature(),
    ...freshGenius(),
    ...freshTrades(),
    ...freshRealm(),
    ...freshLords(),
    ...freshCrown(),
    ...freshPlough(),
    ...freshCastles(),
    ...freshWorks(),
    ...freshSuburb(),
    ...freshUpgrades(),
    ...freshWorkshops(),
    ...freshCharter(),
    ...freshCloister(),
    ...freshEstates(),
    ...freshChivalry(),
    ...freshCourt(),
    ...freshOutlaws(),
    ...freshHansa(),
    ...freshFriars(),
    ...freshRoamers(),
    ...freshPosted(),
    ...freshVoyages(),
    ...freshExchange(),
    ...freshFirearms(),
    ...freshPatrons(),
    ...freshReform(),
    ...freshThrone(),
    ...freshIntrigue(),
    ...freshDesigns(),
    ...freshDaughters(),
    ...freshTable(),
    ...freshPlague(),
    ...freshDiet(),
    ...freshFaith(),
    ...freshMonuments(),
    ...freshMills(),
    ...freshWater(),
    ...freshGoods(),
    ...freshMoving(),
    ...freshScholars(),
    ...freshFestival(),
    ...freshForest(),
    ...freshPlanting(),
    ...freshCityFire(),
    ...freshEpics(),
    ...freshCompanions(),
    ...freshSeafaring(),
    ...freshPiracy(),
    ...freshBridges(),
    ...freshFactions(),
    ...freshWar(),
    ...freshPolity(),
    ...freshNeeds(),
    ...freshCountry(),
    ...freshMaterials(),
    ...freshPacts(),
    ...freshFeuds(),
    ...freshOres(),
    ...freshVeins(),
    ...freshArms(),
    ruler: -1,
    dynasty: 0,
  };
}

/** Le chef : la personne la plus respectée de la tribu (voir society/prestige.ts). */
export function leaderOf(people: People, tribe: Tribe): number {
  const c = tribe.chief;
  if (c >= 0 && people.alive[c] && people.tribe[c] === tribe.id) return c;
  tribe.chief = mostRespected(people, tribe);
  return tribe.chief;
}

function walk(people: People, i: number, world: World, W: number, H: number) {
  let dx = people.targetX[i] - people.x[i];
  if (dx > W / 2) dx -= W;
  if (dx < -W / 2) dx += W;
  const dy = people.targetY[i] - people.y[i];
  const d = Math.hypot(dx, dy);
  if (d < 1e-6) return;
  // Entre sa ferme et le village, on suit un chemin que l'on connaît ; et l'on court si l'ennemi arrive. Les petits sont portés.
  const small = people.age[i] < 6 && people.mother[i] >= 0;
  const onRoad = people.post[i] !== AT_VILLAGE && d > (small ? 0.05 : 0.3) && (small || people.action[i] === Action.GoCamp || people.action[i] === Action.GoDrink);
  let road = onRoad ? (small || people.tribes[people.tribe[i]].refuge ? 5 : 3) : 1;
  // Hors du village aussi : un petit que sa mère distance est porté jusqu'à elle, ou ramené à la maison.
  if (small && (people.action[i] === Action.Socialize || people.action[i] === Action.GoCamp) && d > 0.05) road = Math.max(road, 5);
  // Un village est dessiné bien plus grand que nature : on le traverse, avec ses champs, en deux ou trois heures. Compté pour ceux qui vont planter, et pour rentrer.
  const own = people.tribes[people.tribe[i]], back = (people.action[i] === Action.GoCamp || people.action[i] === Action.GoDrink) && d > 0.3 && own.planting > 0;
  if (people.action[i] === Action.Plant || (back && dist(people.x[i], people.y[i], own.campX, own.campY, W) < own.reach + 1.2)) road = Math.max(road, ACROSS);
  const speed = Math.min(d, road * WALK_SPEED * (1 - 0.3 * people.fatigue[i]));
  // On essaie d'aller tout droit ; si la mer barre le chemin, on la contourne (±45°, ±90°).
  const angle = Math.atan2(dy, dx);
  for (const turn of [0, 0.785, -0.785, 1.571, -1.571]) {
    const nx = (((people.x[i] + Math.cos(angle + turn) * speed) % W) + W) % W;
    const ny = Math.min(H - 0.01, Math.max(0, people.y[i] + Math.sin(angle + turn) * speed));
    if (world.elevation[tileAt(world, nx, ny)] >= 0) {
      people.x[i] = nx;
      people.y[i] = ny;
      return;
    }
  }
  // Bloqué : la cible est abandonnée.
  people.targetX[i] = people.x[i];
  people.targetY[i] = people.y[i];
}

/** Nombre de membres de la même tribu à proximité (au plus `max`), éventuellement occupés à une action donnée. */
export function countNear(people: People, i: number, radius: number, max: number, action = -1): number {
  const folk = people.members[people.tribe[i]] ?? [], size = folk.length, x = people.x[i], y = people.y[i];
  if (size < 2 || max <= 0) return 0;
  // On cherche d'abord là où l'on a trouvé quelqu'un la dernière fois : le compte est le même, et l'on s'arrête bien plus tôt.
  const from = beside[i] < size ? beside[i] : 0;
  let n = 0;
  for (let k = 0, at = from; k < size; k++, at++) {
    if (at === size) at = 0;
    const j = folk[at];
    if (j === i || (action >= 0 && people.action[j] !== action)) continue;
    if (Math.abs(people.x[j] - x) >= radius || Math.abs(people.y[j] - y) >= radius || !people.alive[j]) continue;
    if (!n) beside[i] = at;
    if (++n >= max) break;
  }
  return n;
}
/** Où commencer à chercher les voisins de chacun, dans la liste de sa tribu. Un simple raccourci : il ne change aucun résultat. */
const beside: number[] = [];

/** La personne la plus affamée à côté (même tribu), parmi celles qui ont vraiment faim, ou -1. */
export function hungriestNear(people: People, i: number): number {
  let best = -1;
  for (const j of people.hungry[people.tribe[i]] ?? people.members[people.tribe[i]] ?? []) {
    if (j === i || !people.alive[j]) continue;
    if (Math.abs(people.x[j] - people.x[i]) > NEAR || Math.abs(people.y[j] - people.y[i]) > NEAR) continue;
    if (best < 0 || people.hunger[j] > people.hunger[best]) best = j;
  }
  return best;
}

/** Meilleure case terrestre dans un rayon (en cases), selon un score ; null si aucune. */
export function findNear(world: World, cx: number, cy: number, radius: number, score: (i: number) => number): [number, number] | null {
  const W = world.width, H = world.height;
  const x0 = Math.floor(cx), y0 = Math.floor(cy);
  let best: [number, number] | null = null, bestScore = 0;
  for (let dy = -radius; dy <= radius; dy++) {
    const y = y0 + dy;
    if (y < 0 || y >= H) continue;
    for (let dx = -radius; dx <= radius; dx++) {
      const x = (x0 + dx + W) % W;
      const j = y * W + x;
      if (world.elevation[j] < 0) continue;
      // Les cases proches sont préférées.
      const s = score(j) / (1 + 0.15 * Math.hypot(dx, dy));
      if (s > bestScore) (bestScore = s), (best = [x0 + dx + 0.5, y + 0.5]);
    }
  }
  return best;
}

export function tileAt(world: World, x: number, y: number): number {
  const W = world.width;
  const xx = ((Math.floor(x) % W) + W) % W;
  const yy = Math.min(world.height - 1, Math.max(0, Math.floor(y)));
  return yy * W + xx;
}

export function dist(x1: number, y1: number, x2: number, y2: number, W: number): number {
  let dx = Math.abs(x1 - x2);
  if (dx > W / 2) dx = W - dx;
  const dy = y1 - y2;
  return Math.sqrt(dx * dx + dy * dy); // bien plus rapide que Math.hypot, et appelé des milliers de fois par heure de jeu
}

function tileDistance(a: number, b: number, W: number): number {
  return dist(a % W, Math.floor(a / W), b % W, Math.floor(b / W), W);
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

function biomeLabel(b: Biome): string {
  const labels: Partial<Record<Biome, string>> = {
    [Biome.Tundra]: 'la toundra',
    [Biome.Taiga]: 'la taïga',
    [Biome.TemperateForest]: 'une forêt tempérée',
    [Biome.Grassland]: 'la prairie',
    [Biome.Shrubland]: 'la garrigue',
    [Biome.Desert]: 'le désert',
    [Biome.Savanna]: 'la savane',
    [Biome.TropicalForest]: 'une forêt tropicale',
    [Biome.Rainforest]: 'la forêt équatoriale',
    [Biome.Mountain]: 'les montagnes',
    [Biome.Beach]: 'la côte',
  };
  return labels[b] ?? 'une nouvelle région';
}

/** Ce que l'affichage reçoit des habitants vivants (plusieurs fois par seconde). */
export interface PeopleView {
  id: Int32Array;
  x: Float32Array;
  y: Float32Array;
  tribe: Uint16Array;
  action: Uint8Array;
  sex: Uint8Array;
  /** Un numéro par foyer : ceux qui vivent sous le même toit ont le même. */
  hearth: Uint16Array;
  age: Float32Array;
  hunger: Float32Array;
  thirst: Float32Array;
  fatigue: Float32Array;
  cold: Float32Array;
  health: Float32Array;
  loneliness: Float32Array;
  boredom: Float32Array;
  provisions: Float32Array;
  names: string[];
  /** De reasons à status : les textes de la fiche. La page ne reçoit que ceux de l'habitant dont la fiche est ouverte ; pour les autres, la case est vide. */
  reasons: string[];
  traits: string[][];
  /** Une ligne sur la famille (partenaire, parents, enfants, grossesse). */
  family: string[];
  /** Ce que la personne sait du feu. */
  knows: string[];
  /** Ce pour quoi on connaît chacun (« grand chasseur », « a fait naître le feu »…), ou ''. */
  fame: string[];
  /** D'où vient son surnom, ou ''. */
  byname: string[];
  /** Son métier (« potier »), ou '' s'il n'en a pas ; captif, endetté… ou ''. */
  job: string[];
  status: string[];
  /** Libre (0), captif (1) ou serviteur pour une dette (2). */
  bound: Uint8Array;
  /** Tombeaux, phares, théâtres… bâtis, en chantier ou en ruine. */
  monuments: Monument[];
  /** Les grands gisements connus, et ceux qui marchent vers eux (voir veins/). */
  lodes: { veins: VeinView[]; treks: TrekView[] };
  /** Voies ferrées, télégraphes, autoroutes ; exploits déjà faits ; degrés gagnés par la planète (voir modern/). */
  lines: Line[];
  feats: FeatDone[];
  ledger: First[];
  raids: Raid[];
  blasts: Blast[];
  warmth: number;
  /** Le virus en cours et ses morts, et depuis quand l'on s'est promis de moins salir le ciel, et de se parler (-1 : pas encore). */
  virus: { name: string; dead: number; cure: boolean } | null;
  accord: number;
  nations: number;
  concert: ConcertView;
  /** Le livre des guerres, de la plus vieille à la plus récente. */
  wars: War[];
  /** Les grandes figures, en vie ou non. */
  figures: FigureView[];
  rivals: RivalsView;
  /** Les tours au bout des terres (voir borders/). */
  posts: PostView[];
  /** Les bases de la Lune (rien tant que personne n'y vit, voir moon/). */
  moon: MoonView | null;
  marvels: MarvelView[];
  laurels: LaurelsView;
  torch: Uint8Array;
  /** Porte un vêtement de peau (1) ; porte un outil de pierre (1). */
  clothes: Uint8Array;
  tool: Uint8Array;
  /** Ce que porte un soldat, en bits (voir Gear dans society/war.ts), 0 pour les autres. */
  gear: Uint32Array;
  generation: Uint16Array;
  leaders: number[];
  tribes: TribeView[];
  armies: ArmyView[];
  battles: BattleView[];
  seaFights: SeaFightView[];
  bridges: BridgeView[];
  /** Les expéditions en mer, et les terres qu'elles ont nommées. */
  voyages: VoyageView[];
  lands: FarLand[];
  /** Ceux qui sont partis fonder une ville, ou en rejoindre une jeune. */
  convoys: ConvoyView[];
}

const NO_REALM: RealmView = { overlord: -1, bond: '', tribute: 0, strain: 0, governor: '', empire: '', relays: false, lord: '', lineage: 0, kin: 0, franchise: false, lords: false, unions: [], vassals: [], kingdom: false, rank: '', custom: 'partage', league: '', roads: [] };
const NO_SEA: SeaView = { port: 0, ships: 0, harbour: -1, sail: false, caravel: false, galleon: false, lanes: [], mother: -1, colonies: [], power: false };

/** Ce que l'affichage reçoit d'une tribu. */
export interface TribeView {
  id: number;
  name: string;
  color: [number, number, number];
  culture: Culture;
  campX: number;
  campY: number;
  population: number;
  campFire: number;
  /** Réserves totales (nourriture + grain), puis le détail. */
  store: number;
  food: number;
  grain: number;
  field: number;
  crop: number;
  /** Terres défrichées, semées ou non, et rayon du village (en cases). */
  tilled: number;
  reach: number;
  /** Plantes nées des graines jetées autour du camp. */
  volunteer: number;
  /** Abri du camp, 0..1. */
  shelter: number;
  /** Maisons debout, et charges de bois, d'argile ou de peaux prêtes pour bâtir (voir society/homes.ts). */
  homes: number;
  /** Nombre de bêtes gardées au camp. */
  herd: number;
  /** Quelques mots de la langue de la tribu (chose → mot). */
  words: Record<string, string>;
  /** Les esprits auxquels croit la tribu. */
  beliefs: { kind: string; name: string }[];
  /** Sait sécher la viande au feu ; est devenue un village. */
  dries: boolean;
  village: boolean;
  /** Tribus alliées et ennemies, et ce que la tribu pense de chacune de ses voisines (avec ses raisons). */
  allies: number[];
  atWar: number[];
  ties: TieView[];
  realm: RealmView;
  sea: SeaView;
  /** Ce pour quoi on le connaît, et sa troupe (voir society/genius.ts). */
  genius: GeniusView;
  /** Les couronnes qu'elle porte, et depuis quand (voir society/laurels.ts). */
  laurels: { id: LaurelId; since: number }[];
  /** Ce qu'elle veut de ses guerres, ses otages, ce que vaut sa parole. */
  pacts: PactView;
  /** Qui décide, les lois écrites, ceux qui ont perdu leur liberté. */
  polity: PolityView;
  /** Son trésor, son marché, la monnaie qu'elle utilise. */
  money: MoneyView;
  /** Ses religions, la plus suivie d'abord. */
  faiths: FaithView[];
  /** Armes de métal, chevaux, et l'armée qui l'assiège (-1 : aucune). */
  arms: number;
  /** Le métal que ses forges travaillent le mieux, en français. */
  metal: string;
  horses: number;
  /** Ses réserves et ses armes, comptées pour sa fiche. */
  stock: StockView;
  besieged: number;
  /** Le chef et son caractère. */
  chief: string;
  /** Malades de la fièvre en ce moment (0 = pas d'épidémie). */
  sick: number;
  /** Ce qu'elle sait faire (petites découvertes) et son âge (Paléolithique…). */
  found: string;
  age: string;
  /** Rang de cet âge (0 : Paléolithique inférieur). */
  ageRank: number;
  /** Chaque savoir de la tribu, et la part de ses gens qui le portent (0..1). */
  skills: { thing: string; share: number }[];
  /** Le prochain âge et ce qui lui manque (null : rien de plus avant l'Antiquité). */
  next: { name: string; missing: string[]; done: number; total: number } | null;
  /** Combien de monde la terre autour du camp peut nourrir ; combien de cases elle tient. */
  capacity: number;
  land: number;
  /** Combien de gens peuvent vivre ensemble, et ce qui les lie (voir society/cohesion.ts). */
  limit: number;
  bonds: string[];
  /** Grenier et temple ou palais (0..1), métiers en mots, part prélevée sur les récoltes, colère, chantier. */
  granary: number;
  hall: number;
  hallKind: '' | 'temple' | 'palais';
  /** Ont-ils déjà été achevés une fois ? (Sinon, ce que l'on voit est un premier chantier, et non un bâtiment usé.) */
  stood: { hall: boolean; granary: boolean };
  jobs: string;
  levy: number;
  grudge: number;
  site: Site;
  well: boolean;
  /** Rempart (0..1) ; nom de la cité, ou ''. */
  wall: number;
  city: string;
  /** Catastrophes en cours sur le camp ('secheresse', 'froid', 'pluie'). */
  hardship: string[];
  /** Ce qui lui manque et ce qu'elle y fait ; ses hameaux, loin du village. */
  needs: NeedView[];
  veins: VeinsView;
  hamlets: { x: number; y: number; need: Need; ore: Ore | '' }[];
  /** Ses fermes loin du village, et combien de maisons elles ont. */
  farms: { x: number; y: number; homes: number; people: number; name: string; was?: number }[];
  /** Ses moulins et ses charrettes. */
  mill: MillView;
  /** Tout ce qui vient après la Renaissance (voir modern/), et les bâtiments que ses maisons contournent. */
  modern: ModernView;
  /** Rang du lieu (voir society/stature.ts), et depuis quand. */
  stature: number;
  statureAt: number;
  blocks: Block[];
  /** Sa charte, ses guildes, ses foires. */
  town: TownView;
  /** Ses maisons à étages, sa muraille, ses pavés, sa grange ; et combien de gens de plus logent ces étages. */
  better: BetterView;
  shops: ShopView;
  court: CourtView;
  bandits: OutlawView;
  hanse: HansaView;
  friars: boolean;
  roam: RoamView;
  voyages: VoyagesView;
  exchange: ExchangeView;
  patrons: PatronView;
  reform: ReformView;
  throne: ThroneView;
  /** Ce qu'elle prépare (voir society/designs.ts). */
  design: DesignView | null;
  /** Fille d'une autre ville : années pendant lesquelles on y donne encore de la terre (0 : elle est grande). */
  young: number;
  intrigue: IntrigueView;
  table: TableView;
  rooms: number;
  /** Ses moines, ses reliques, ses pèlerins. */
  cloister: CloisterView;
  /** Ses serfs, ceux qui prient, ceux qui se battent, son tournoi. */
  estates: EstatesView;
  /** La peste, la quarantaine, la famine, et les bras qui manquent. */
  plague: PlagueView;
  /** L'assemblée du royaume, la grande charte et l'armée payée. */
  diet: DietView;
  /** Ses canaux, ses égouts, son aqueduc, et ce que l'eau lui coûte. */
  water: WaterView;
  /** Ce que valent encore les bois d'alentour (-1 : ce n'est pas un village), et ses pentes nues, 0..1 (voir society/forest.ts). */
  nearWood: number;
  bare: number;
  /** L'habitude de replanter (0..1), et les jeunes arbres en ce moment (voir society/planting.ts). */
  planting: number;
  grove: { x: number; y: number; n: number } | null;
  /** Le feu qui court dans ses rues, 0..1, et la part des toits en tuiles (voir society/cityfire.ts). */
  blaze: number;
  tiles: number;
  /** Les chants qu'elle sait (voir society/epics.ts). */
  songs: SongView[];
  /** Ses chiens, ses chats, et les souris de son grenier (voir society/companions.ts). */
  pets: PetsView;
  /** Pirates, navires de guerre et prisonniers à racheter (voir society/piracy.ts). */
  piracy: PiracyView;
  /** Le rival de celui qui gouverne, les combats de rue et les bannis (voir society/factions.ts). */
  factions: FactionView;
  goods: GoodsView;
  moving: MovingView;
  /** La ville où ce petit peuple est entré tout entier (-1 : non). */
  into: number;
  learning: ScholarView;
  festival: FestivalView;
}


/** Le foyer de chacun : le couple, et les enfants avec leur mère. */
function hearthOf(p: People, i: number): number {
  const who = p.age[i] < 16 && p.mother[i] >= 0 && p.alive[p.mother[i]] ? p.mother[i] : i, with_ = p.partner[who];
  return (with_ >= 0 && p.alive[with_] ? Math.min(who, with_) : who) & 0xffff;
}

/** Ce que l'affichage garde d'un instantané au suivant (voir pageOf). */
export interface Kept {
  turn: number;
  pages: Map<number, ReturnType<typeof pageOf>>;
}
/** Une page de peuple se relit un instantané sur six : une seconde de retard au plus, pour des chiffres qui changent en mois. */
const PAGE_ROUND = 6;

/** Ce qu'on lit dans la page d'un peuple et qui demande de compter tout le monde : ses savoirs, ses métiers, ses liens. */
function pageOf(p: People, t: Tribe, tick: number) {
  return {
    ties: ties(p, t),
    realm: realmView(p, t),
    laurels: laurelsOf(p, t),
    polity: polityView(p, t),
    money: moneyView(p, t),
    stock: stockView(p, t),
    faiths: faithView(p, t),
    better: betterView(t),
    reform: reformView(p, t),
    patrons: patronView(p, t),
    needs: needsView(p, t),
    town: townView(p, t),
    estates: estatesView(p, t),
    learning: scholarView(p, t),
    songs: songsView(p, t),
    pets: petsView(t),
    factions: factionView(p, t),
    found: foundLine(t),
    skills: tribeSkills(p, t),
    next: nextAge(t),
    jobs: jobsLine(p, t),
    cloister: cloisterView(p, t),
    voyages: voyagesView(p, t),
    moving: movingView(p, t, tick),
    pacts: pactView(p, t),
    modern: modernView(p, t, tick),
    ...cohesion(p, t),
  };
}

/**
 * Tout ce que l'affichage voit des habitants, à un instant.
 * @param detail la seule personne dont on veut les textes de la fiche (caractère, famille, savoirs…), -1 pour personne ; sans elle, tout le monde.
 * @param kept ce que l'on garde de l'instantané d'avant, pour ne pas relire toutes les pages à chaque fois
 */
export function packPeople(p: People, detail?: number, tick = 0, kept?: Kept): PeopleView {
  const n = p.population;
  const gear = gearOf(p, tick);
  const f = () => new Float32Array(n);
  const v: PeopleView = {
    id: new Int32Array(n),
    x: f(),
    y: f(),
    tribe: new Uint16Array(n),
    action: new Uint8Array(n),
    sex: new Uint8Array(n),
    hearth: new Uint16Array(n),
    age: f(),
    hunger: f(),
    thirst: f(),
    fatigue: f(),
    cold: f(),
    health: f(),
    loneliness: f(),
    boredom: f(),
    provisions: f(),
    names: [],
    reasons: [],
    traits: [],
    monuments: p.monuments,
    lodes: lodeViews(p, tick),
    lines: p.lines,
    feats: p.feats,
    ledger: p.ledger,
    raids: p.raids,
    blasts: p.blasts,
    warmth: warmth(p),
    virus: p.virus && { name: p.virus.name, dead: p.virus.dead, cure: p.virus.cure >= 0 },
    accord: p.accord,
    nations: p.nations,
    concert: concertView(p, tick),
    wars: p.annals.wars,
    figures: figuresView(p),
    rivals: rivalsView(p),
    posts: bordersView(p, tick),
    moon: moonView(p, tick),
    marvels: marvelViews(p),
    laurels: laurelsView(p),
    family: [],
    knows: [],
    fame: [],
    byname: [],
    job: [],
    status: [],
    bound: new Uint8Array(n),
    torch: new Uint8Array(n),
    clothes: new Uint8Array(n),
    tool: new Uint8Array(n),
    gear: new Uint32Array(n),
    armies: armyViews(p, tick),
    battles: battleViews(p, tick),
    seaFights: seaFightViews(p),
    bridges: bridgeViews(p),
    voyages: voyageViews(p, tick),
    convoys: convoyViews(p, tick),
    lands: p.lands,
    generation: new Uint16Array(n),
    leaders: p.tribes.map((t) => leaderOf(p, t)),
    tribes: p.tribes.map(({ id, name, color, culture, campX, campY, population, campFire, store, grain, field, crop, tilled, reach, volunteer, shelter, homes, fireFirsts, herd, words, beliefs, granary, hall, hallKind, levy, grudge, site, well, wall, city, arms, horses, besieged, nearWood, bare, blaze, tileRoofs, into }) => ({
      nearWood,
      bare,
      planting: 0,
      grove: null,
      blaze,
      tiles: tiled({ homes, tileRoofs }),
      herd,
      words,
      beliefs: beliefs.map(({ kind, name }) => ({ kind, name })),
      id,
      name,
      color,
      culture,
      campX,
      campY,
      population,
      campFire,
      store: store + grain,
      food: store,
      grain,
      field,
      crop,
      tilled,
      reach,
      volunteer,
      shelter,
      homes,
      dries: (fireFirsts & FireFirst.Dried) !== 0,
      village: (fireFirsts & FireFirst.Village) !== 0,
      allies: [],
      atWar: [],
      ties: [],
      realm: NO_REALM,
      sea: NO_SEA,
      genius: NO_GENIUS,
      laurels: [],
      pacts: NO_PACT,
      polity: NO_POLITY,
      money: NO_MONEY,
      faiths: [],
      arms,
      metal: { '': 'métal', copper: 'cuivre', bronze: 'bronze', iron: 'fer' }[metalOf(p.tribes[id])],
      horses,
      stock: NO_STOCK,
      besieged,
      chief: '',
      sick: 0,
      found: '',
      age: '',
      ageRank: 0,
      skills: [],
      next: null,
      capacity: 0,
      land: 0,
      limit: 0,
      bonds: [],
      granary,
      hall,
      hallKind,
      stood: { hall: false, granary: false },
      jobs: '',
      levy,
      grudge,
      site,
      well,
      wall,
      city,
      hardship: [],
      needs: [],
      veins: NO_VEINS,
      hamlets: [],
      farms: [],
      mill: NO_MILL,
      modern: NO_MODERN,
      stature: 0,
      statureAt: 0,
      blocks: NO_BLOCKS,
      town: NO_TOWN,
      better: NO_BETTER,
      shops: NO_SHOPS,
      court: NO_COURT,
      bandits: NO_OUTLAWS,
      hanse: NO_HANSA,
      friars: false,
      roam: NO_ROAM,
      voyages: NO_VOYAGES,
      exchange: NO_EXCHANGE,
      patrons: NO_PATRONS,
      reform: NO_REFORM,
      throne: NO_THRONE,
      design: null,
      young: 0,
      intrigue: NO_INTRIGUE,
      table: NO_TABLE,
      rooms: 0,
      cloister: NO_CLOISTER,
      estates: NO_ESTATES,
      plague: NO_PLAGUE,
      diet: NO_DIET,
      water: NO_WATER,
      songs: [],
      pets: NO_PETS,
      piracy: NO_PIRACY,
      factions: NO_FACTION,
      goods: NO_GOODS,
      moving: NO_MOVING,
      into,
      learning: NO_SCHOLARS,
      festival: NO_FESTIVAL,
    })),
  };
  for (const v2 of v.tribes) {
    const t = p.tribes[v2.id];
    if (t.population <= 0) continue;
    const page = (kept && (kept.turn + t.id) % PAGE_ROUND && kept.pages.get(t.id)) || pageOf(p, t, tick);
    kept?.pages.set(t.id, page);
    Object.assign(v2, page);
    v2.allies = t.allies.filter((id) => p.tribes[id].population > 0);
    v2.atWar = t.atWar.filter((id) => p.tribes[id].population > 0);
    v2.sea = seaView(p, t);
    v2.genius = geniusView(t, tick);
    const c = v.leaders[t.id];
    if (c >= 0) v2.chief = `${p.names[c]}, ${describeTraits(p.traitsOf(c), p.sex[c] === 1).slice(0, 2).join(' et ')}`;
    if (t.plague) for (const i of p.members[t.id] ?? []) if (p.sick[i] > 0) v2.sick++;
    v2.better = betterView(t);
    v2.stood = { hall: (t.told & TOLD_HALL) !== 0, granary: (t.told & TOLD_GRANARY) !== 0 };
    v2.shops = { ...shopView(t), state: shopStates(p, t, tick) };
    v2.court = courtView(p, t);
    v2.bandits = outlawView(p, t);
    v2.hanse = hansaView(p, t);
    v2.friars = t.friars;
    v2.roam = roamView(p, t);
    v2.exchange = exchangeView(t);
    v2.throne = throneView(p, t);
    v2.intrigue = intrigueView(p, t);
    v2.design = designView(t);
    v2.young = t.cradle > tick ? Math.max(1, Math.round((t.cradle - tick) / TICKS_PER_YEAR)) : 0;
    v2.table = tableView(t);
    v2.rooms = t.rooms;
    v2.hardship = t.hardship.map((h) => h.kind);
    v2.veins = veinsView(p, t, tick);
    v2.mill = millView(t);
    // (Les bancs de l'école se comptent plus bas, et les navires bougent.)
    v2.modern = page.modern.open ? { ...page.modern, classes: 0, navy: navyView(p, t, tick) } : page.modern;
    v2.stature = t.stature < 0 ? statureOf(p, t) : t.stature;
    v2.statureAt = t.statureAt;
    v2.blocks = t.modern.blocks;
    v2.plague = plagueView(p, t);
    v2.diet = dietView(t);
    v2.water = waterView(t);
    v2.goods = goodsView(p, t);
    v2.festival = festivalView(p, t);
    v2.piracy = piracyView(p, t);
    v2.planting = t.planting;
    v2.grove = groveView(t);
    v2.hamlets = t.hamlets.map(({ x, y, need, ore }) => ({ x, y, need, ore }));
    v2.farms = t.farms.map(({ x, y, homes, people, name, was }) => ({ x, y, homes, people, name, was }));
    v2.age = AGES[t.age];
    v2.ageRank = t.age;
    v2.capacity = Math.round(t.capacity);
    v2.land = t.land;
  }
  if (kept) kept.turn++;
  // Nombre d'enfants vivants de chaque personne : pour les fiches, donc pour rien si aucune n'est ouverte.
  const children = new Map<number, number>();
  for (let i = 0; i < p.count && detail !== -1; i++) {
    if (!p.alive[i]) continue;
    for (const parent of [p.mother[i], p.father[i]]) if (parent >= 0) children.set(parent, (children.get(parent) ?? 0) + 1);
  }
  let k = 0;
  for (let i = 0; i < p.count; i++) {
    if (!p.alive[i]) continue;
    v.id[k] = i;
    v.x[k] = p.x[i];
    v.y[k] = p.y[i];
    v.tribe[k] = p.tribe[i];
    v.action[k] = p.action[i];
    v.sex[k] = p.sex[i];
    v.hearth[k] = hearthOf(p, i);
    v.age[k] = p.age[i];
    v.hunger[k] = p.hunger[i];
    v.thirst[k] = p.thirst[i];
    v.fatigue[k] = p.fatigue[i];
    v.cold[k] = p.cold[i];
    v.health[k] = p.health[i];
    v.loneliness[k] = p.loneliness[i];
    v.boredom[k] = p.boredom[i];
    v.provisions[k] = p.provisions[i];
    v.names.push(p.names[i]);
    v.generation[k] = p.generation[i];
    if (p.reason[i] === AT_SCHOOL) v.tribes[p.tribe[i]].modern.classes++;
    // Ces textes sont longs à écrire et à envoyer : seule la fiche ouverte en a besoin.
    if (detail === undefined || detail === i) writeSheet(p, v, i, k, tick, children);
    v.bound[k] = p.job[i] === Job.Monk && !p.status[i] ? MONK_LOOK : !p.status[i] && (isPenitent(p, p.tribes[p.tribe[i]], i) || isLeper(p.tribes[p.tribe[i]], i)) ? PENITENT_LOOK : p.status[i];
    v.torch[k] = p.torch[i] > 0 || (p.action[i] === Action.Assemble && p.reason[i] === WATCHING) ? 1 : 0;
    v.clothes[k] = p.clothes[i] > 0.05 ? 1 : 0;
    v.tool[k] = p.tool[i] > 0 ? 1 : 0;
    v.gear[k] = gear.get(i) ?? 0;
    k++;
  }
  return v;
}

/** Les textes de la fiche d'un habitant : ce qu'il fait et pourquoi, son caractère, les siens, ce qu'il sait, son métier. */
function writeSheet(p: People, v: PeopleView, i: number, k: number, tick: number, children: Map<number, number>): void {
  const home = p.tribes[p.tribe[i]], late = bygone(home), male = p.sex[i] === 1, use = (id: Parameters<typeof useOf>[1]) => useOf(home, id);
  v.reasons[k] = p.army[i] >= 0 ? soldierReason(p, i, tick) : late && !isAloft(home, i) ? modernReason(p.reason[i], use) : p.reason[i];
  v.traits[k] = describeTraits(p.traitsOf(i), male);
  v.family[k] = familyLine(p, i, children);
  v.knows[k] = late ? modernSkills(p.age[i], p.know.writing[i] >= KNOWS, p.kSow[i] >= KNOWS && hash(i, 311) < 0.4, use, (n) => hash(i, 313 + n)) : knowledgeLine(p, i, inventionVerbs(p, i));
  v.fame[k] = p.fame[i] ?? '';
  v.byname[k] = p.byname[i] ?? '';
  const knight = squireOf(p, i);
  v.job[k] = isAloft(home, i) ? moonJob(p, i) : knight >= 0 ? `${male ? 'écuyer' : 'écuyère'} de ${p.names[knight]}` : apprenticeWords(p, i) || craftWords(p, i) || (jobNames(p.job[i], home.modern.open ? home.age : 0) ?? JOB_NAMES[p.job[i] as Job])[male ? 0 : 1];
  v.status[k] = heldForRansom(p, i) ? `${male ? 'chevalier prisonnier' : 'chevalière prisonnière'}, on attend sa rançon` : statusLine(p, i, tick) || hostageLine(p, i);
}

/** La famille, avec les vivants cliquables dans la fiche (data-person = identifiant). */
function familyLine(p: People, i: number, children: Map<number, number>): string {
  const who = (x: number) => (p.alive[x] ? `<button class="person-link" data-person="${x}">${p.names[x]}</button>` : `${p.names[x]} †`);
  const parts: string[] = [];
  const male = p.sex[i] === 1;
  const pa = p.partner[i];
  if (pa >= 0) parts.push(`en couple avec ${who(pa)}`);
  const m = p.mother[i], f = p.father[i];
  if (m >= 0) parts.push(`${male ? 'fils' : 'fille'} de ${[m, f].filter((x) => x >= 0).map(who).join(' et ')}`);
  const g = p.age[i] < 12 ? grandmother(p, i) : -1;
  if (g >= 0) parts.push(`sa grand-mère ${who(g)} veille sur ${male ? 'lui' : 'elle'}`);
  const c = children.get(i) ?? 0;
  if (c) {
    const kids: number[] = [];
    for (let k = i + 1; k < p.count && kids.length < 5; k++) if (p.alive[k] && (p.mother[k] === i || p.father[k] === i)) kids.push(k);
    parts.push(`${c > 1 ? 'enfants' : 'enfant'} : ${kids.map(who).join(', ')}${c > kids.length ? '…' : ''}`);
  }
  if (p.pregnantSince[i] >= 0) parts.push('enceinte');
  return parts.join(' · ');
}
