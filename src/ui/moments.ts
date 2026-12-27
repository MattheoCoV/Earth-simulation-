import type { ChronicleEvent } from '../events/chronicle';
import type { TribeView } from '../agents/people';
import { dateLabel, escapeHtml } from './chronicle';
import { STYLES, type StyleId } from './album/styles';
import { icon } from './icons';
import { modernKind } from './modern-moments';
import type { FigureView } from '../society/figures';
import { medal } from './figures';

/** Ce qu'un événement raconte : son icône, son ton, et combien il compte (pour choisir quand il en arrive dix à la fois). */
export interface MomentKind {
  icon: string;
  tone: '' | 'rude' | 'doux';
  weight: number;
}
const KINDS: [RegExp, MomentKind][] = [
  // Ce qui revient sans cesse : dans la chronique, jamais sur une carte.
  [/^Menée par .+ part vers|a maintenant un mot pour|quitte les cendres|considère désormais le pays|envoie du grain à son alliée/, { icon: 'book-open', tone: '', weight: 1 }],
  [/ se tourne vers .+ devient (son|sa) chef|^On pose le bâton de |^Trois veillées, deux disputes|est désormais plus écoutée? |\) apprend d(e |')| ne se voient plus guère/, { icon: 'users', tone: '', weight: 2 }],
  [/C’est la ruée|la ruée commence/, { icon: 'pickaxe', tone: 'doux', weight: 9 }],
  [/pose une pioche brisée|apporte trois mots à|avant le jour et emportent/, { icon: 'swords', tone: 'rude', weight: 9 }],
  [/est épuisé\. Le dernier mineur|le gisement s’épuise|les canons .+ muets/, { icon: 'pickaxe', tone: 'rude', weight: 8 }],
  [/on dit « la couronne|ne vendra plus|jure de ne plus rien lui acheter|une erreur de calcul/, { icon: 'coins', tone: '', weight: 8 }],
  [/attaquent .+ à l’aube|reprend .+, que creusaient|ferment .+ et rendent leurs pioches|Le convoi qui descendait|des chariots .+ n’arrivent pas/, { icon: 'swords', tone: 'rude', weight: 7 }],
  [/part pour .+ en espérant être la première|plante (?:son signe|un drapeau)|avec leurs pioches|creuser .+, contre|rallume les lampes|l’on se promet de n’en parler|Le gisement est |plus vieux mineurs/, { icon: 'pickaxe', tone: '', weight: 6 }],
  [/âge de glace|La mer a gelé/, { icon: 'mountain-snow', tone: 'rude', weight: 9 }],
  [/par l’(est|ouest) après en être|La Terre est ronde : on ne le calcule plus|« Terre ! »|Sur la carte d|toutes seules, ou presque/, { icon: 'sailboat', tone: 'doux', weight: 9 }],
  [/venu de la mer|jamais vu ces taches/, { icon: 'biohazard', tone: 'rude', weight: 9 }],
  [/ne demande plus où|prend les clés de la réserve|scorbut|toucher? une autre côte|touchent une autre côte|Plus une seule n’est|plus une seule n’est en vie|navires quittent|navires et \d+ personnes quittent|embarquent à|posent leurs coffres|sortent des arbres|tire dans un arbre|embarquera des citrons|au pied du mât/, { icon: 'sailboat', tone: '', weight: 8 }],
  [/compagnie|comptoir, sur/, { icon: 'coins', tone: '', weight: 8 }],
  [/ce n’est pas le ciel qui tourne|elle tourne|la Terre ne bouge pas|met le soleil au milieu/, { icon: 'telescope', tone: '', weight: 9 }],
  [/édit de tolérance|chacun priera comme|portes à la craie|cloue une page/, { icon: 'landmark', tone: 'rude', weight: 9 }],
  [/mécène|cherche un peintre|son propre nom|finit « |décrocher « |moutons au charbon|a maintenant son palais|compter les fenêtres/, { icon: 'palette', tone: 'doux', weight: 7 }],
  [/on donne « |ne parle plus que de « |une lune en papier|maintenant son théâtre/, { icon: 'clapperboard', tone: 'doux', weight: 7 }],
  [/courtisans|dernier argument|arquebus|mousquet|pistolet|caravelles\.$|galion/, { icon: 'target', tone: '', weight: 8 }],
  [/fait jaillir une flamme/, { icon: 'flame', tone: 'doux', weight: 9 }],
  [/assemblée du royaume|L’assemblée (accorde|écoute)|personne ne rentre avant|Cinq mois sans solde/, { icon: 'scale', tone: '', weight: 8 }],
  [/canon|poudre|pointus comme une étoile/, { icon: 'flame', tone: 'rude', weight: 8 }],
  [/\bpeste\b|quarantaine|des morts qui dansent/, { icon: 'biohazard', tone: 'rude', weight: 9 }],
  [/famine|Il pleut chez|Le soleil revient/, { icon: 'wheat', tone: 'rude', weight: 7 }],
  [/faux et leurs fourches|plus de terre que de bras|demandent le double/, { icon: 'users', tone: 'rude', weight: 8 }],
  [/c'est l'empire|s'est effondré|c'est un royaume|se partagent le royaume|achève .+(merveille|bâti de tel)/, { icon: 'crown', tone: '', weight: 9 }],
  [/est devenu une cité|invente l'écriture/, { icon: 'landmark', tone: '', weight: 9 }],
  [/entre dans (un nouvel âge|le (Paléo|Méso|Néo|Chalco)|l'âge du bronze|l'Antiquité|le Moyen Âge|la Renaissance)/, { icon: 'milestone', tone: '', weight: 8 }],
  [/a disparu\./, { icon: 'skull', tone: 'rude', weight: 8 }],
  [/à la guerre contre|^Bataille |assaut|siège|pille/, { icon: 'swords', tone: 'rude', weight: 7 }],
  [/incendie|en fumée|Grand Feu|même feu a|le feu s’est arrêté|Le feu s'éteint enfin/, { icon: 'flame', tone: 'rude', weight: 6 }],
  [/c'est un (duché|comté)|comme (le vrai roi|la vraie reine)/, { icon: 'crown', tone: '', weight: 7 }],
  [/hors la loi|bande de la forêt|la forêt de |pendue? (à|au bord)|hors-la-loi|devant leur porte|les bois|une fumée monte/, { icon: 'target', tone: 'rude', weight: 7 }],
  [/seigneur brigand|chaîne barre|décrocher la chaîne|ligue (de|des) villes|Les milices de/, { icon: 'swords', tone: '', weight: 8 }],
  [/pieds nus sur la place|frères mendiants|hérésie/, { icon: 'users', tone: '', weight: 8 }],
  [/lunettes|horloge|boussole|imprimerie|copistes/, { icon: 'lightbulb', tone: 'doux', weight: 8 }],
  [/(sa|la) forge|four d[eu] potier|(sa|la) tannerie|atelier de tissage|(sa|la) brasserie|armurerie|fonderie/, { icon: 'hammer', tone: '', weight: 7 }],
  [/régente?\b|la couronne|sa couronne|ne voit plus/, { icon: 'crown', tone: '', weight: 8 }],
  [/banqu(e|iers)|bouffon|troubadour|mystères|chant(e|é) (ce soir|dans)/, { icon: 'users', tone: 'doux', weight: 7 }],
  [/complot|derrière la tapisserie|arête de poisson|goûte la soupe/, { icon: 'swords', tone: 'rude', weight: 9 }],
  [/ours apprivoisé|septième|compte les insultes|canne creuse|aiguilles/, { icon: 'users', tone: '', weight: 7 }],
  [/taverne|vigne|tonneaux de poisson|le Jugement|recompter/, { icon: 'users', tone: 'doux', weight: 6 }],
  [/alchimiste|eau-de-vie|l’or de|sourcils|livre de voyage|quatre villes/i, { icon: 'lightbulb', tone: 'doux', weight: 7 }],
  [/lèpre|lépreux/, { icon: 'biohazard', tone: 'rude', weight: 6 }],
  [/fer rouge|jury|douze voisins/i, { icon: 'scale', tone: '', weight: 7 }],
  [/boîte vide|relique volée|pluie de fleurs/, { icon: 'swords', tone: 'rude', weight: 8 }],
  [/carnaval|le monde à l’envers|cors sonnent|son signe :|sur tous les boucliers/, { icon: 'flag', tone: 'doux', weight: 6 }],
  [/a son château|le château de .+ (est achevé|sera refait)|dans son château|chevali(er|ère)|rançon|tombés? de cheval|trébuchet|traverse la cotte|haie de piques|cotte de mailles/, { icon: 'shield', tone: '', weight: 7 }],
  [/monastère|grand sanctuaire|reli(que|gion)|Paix !|exclue?\.|pieds nus|université|pèlerins/, { icon: 'landmark', tone: 'doux', weight: 7 }],
  [/tournoi|chevalier dans un pré/, { icon: 'flag', tone: 'doux', weight: 8 }],
  [/\bserfs?\b|serve\./, { icon: 'users', tone: '', weight: 5 }],
  [/charte|guilde|foire|lettre de change|l’air de la ville/, { icon: 'coins', tone: 'doux', weight: 6 }],
  [/moulin à vent|par le vent|achève (le beffroi|la tour du)/, { icon: 'house', tone: 'doux', weight: 6 }],
  [/apprend à entretenir le feu|raconte que la foudre|la viande est cuite|l'esprit des anciens|peint des bêtes|un son en sort/, { icon: 'lightbulb', tone: 'doux', weight: 7 }],
  [/en guerre contre|pren(d|nent) les armes contre|la guerre entre .+ est finie|attaque (le (camp|village)|[A-ZÀ-Ý])/, { icon: 'swords', tone: 'rude', weight: 6 }],
  [/fièvre/, { icon: 'biohazard', tone: 'rude', weight: 5 }],
  [/sécheresse|La pluie revient/, { icon: 'thermometer-sun', tone: 'rude', weight: 4 }],
  [/hiver terrible|grand froid/, { icon: 'thermometer-snowflake', tone: 'rude', weight: 4 }],
  [/foudre|orage/, { icon: 'zap', tone: 'rude', weight: 2 }],
  [/fonde la tribu|fondent? /, { icon: 'flag', tone: '', weight: 6 }],
  [/alliées|font la paix|baissent les armes|s'entend avec|troc/, { icon: 'handshake', tone: 'doux', weight: 4 }],
  [/premier village|grand village|monument|achève|temple|rempart|port|pont/, { icon: 'house', tone: 'doux', weight: 5 }],
  [/découvre|remarque|invente|[Pp]remi(er|ère)|Pour la première fois|(sait|connaît) (maintenant|désormais)|La tribu \S+ (sait|connaît) |la tribu \S+ (sait|connaît) |commence à garder des animaux/, { icon: 'lightbulb', tone: 'doux', weight: 5 }],
  [/ne connaît|ne sait|savoirs? (est|sont) perdu/, { icon: 'leaf', tone: 'rude', weight: 3 }],
  [/devient (son|sa|chef|cheffe)|hérite/, { icon: 'users', tone: '', weight: 2 }],
  [/manque/, { icon: 'wheat', tone: 'rude', weight: 1 }],
];
const PLAIN: MomentKind = { icon: 'book-open', tone: '', weight: 3 };
/** En dessous, ce n'est pas un grand moment : mieux vaut aucune carte qu'une carte pour rien. */
export const WORTH_A_CARD = 3;

export const momentKind = (text: string): MomentKind => modernKind(text) ?? KINDS.find(([re]) => re.test(text))?.[1] ?? PLAIN;
/** Une phrase sur une grande figure porte le signe de ce qu'elle fait ; les autres se devinent à leurs mots. */
export const kindOf = (e: Pick<ChronicleEvent, 'text' | 'about'>): MomentKind => (e.about ? { icon: e.about.sign, tone: e.about.sign === 'triangle-alert' ? 'rude' : 'doux', weight: e.about.weight ?? 6 } : momentKind(e.text));

interface Card {
  icon: string;
  tone: string;
  head: string;
  text: string;
  tribe: number;
  weight: number;
  /** Où mène la carte, quand ce n'est ni à une tribu ni au carnet ; et ce que dit alors son bouton. */
  go?: () => void;
  see?: string;
  /** Un visage, à la place du signe. */
  face?: string;
}

const SHOWN_MS = 8000;
/** Pas plus d'une carte toutes les deux secondes et demie : en accéléré, on n'aurait le temps d'en lire aucune. */
const EVERY_MS = 2500;

/**
 * Les cartes des grands moments : la plus importante de l'instant, avec un bouton pour aller voir.
 * On peut la garder sous les yeux en posant le doigt ou la souris dessus.
 */
export class Moments {
  /** Aller voir la tribu concernée. */
  onSee: ((tribe: number) => void) | null = null;
  onCarnet: (() => void) | null = null;
  /** Lire la vie d'une grande figure. */
  onFigure: ((who: number) => void) | null = null;
  /** Aller voir une base de la Lune, et cette personne. */
  onMoon: ((base: number, who: number) => void) | null = null;
  /** Une carte arrive : de quoi l'accompagner d'un son. */
  onShow: ((icon: string, tone: string) => void) | null = null;
  private next: Card | null = null;
  private current: Card | null = null;
  private shownAt = -1e9;
  private held = false;

  constructor(private readonly el: HTMLElement) {
    el.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('.shut')) return this.hide();
      if (!this.current) return;
      const { tribe, go } = this.current;
      this.hide();
      if (go) go();
      else if (tribe >= 0) this.onSee?.(tribe);
      else this.onCarnet?.();
    });
    el.addEventListener('pointerenter', () => (this.held = true));
    el.addEventListener('pointerleave', () => ((this.held = false), (this.shownAt = Math.max(this.shownAt, performance.now() - SHOWN_MS / 2))));
    setInterval(() => this.tick(), 250);
  }

  /** (Les nouvelles du peuple que l'on a choisi, `own`, passent devant les autres.) */
  add(events: ChronicleEvent[], tribes: TribeView[], own = -1, figures: FigureView[] = []): void {
    for (const e of events) {
      const kind = kindOf(e), who = e.about ? figures.find((f) => f.who === e.about!.who) : undefined;
      if (kind.weight < WORTH_A_CARD) continue;
      const t = tribes[e.tribe], base = e.about?.base;
      this.offer({
        icon: kind.icon,
        tone: kind.tone,
        head: `${dateLabel(e.tick)}${t ? ` · <span class="mark" style="background:rgb(${t.color.join(',')})"></span>${escapeHtml(t.city || t.name)}` : ''}`,
        text: escapeHtml(e.text),
        tribe: t && t.population > 0 ? e.tribe : -1,
        weight: kind.weight + (own >= 0 && e.tribe === own ? 2.5 : 0) + (who ? who.rank - 1 : 0),
        ...(who ? { face: medal(who, tribes[who.tribe], 44), go: () => this.onFigure?.(who.who), see: who.died < 0 ? 'Qui est-ce ?' : 'Sa vie' } : {}),
        ...(base !== undefined ? { go: () => this.onMoon?.(base, e.about!.who), see: 'Voir la Lune' } : {}),
      });
    }
  }

  /** Une page du carnet vient de se remplir. */
  deed(title: string, name: string, sign: string, breath: number): void {
    this.offer({ icon: sign, tone: 'page', head: `Nouvelle page du carnet${breath ? ` · +${breath} souffle` : ''}`, text: `<b>${title}</b>${name ? ` Tribu ${escapeHtml(name)}.` : ''}`, tribe: -1, weight: 20 });
  }

  /** Une nouvelle de la famille que l'on suit. */
  kin(n: { tick: number; text: string; icon: string; weight: number }): void {
    this.offer({ icon: n.icon, tone: n.icon === 'skull' ? 'rude' : 'doux', head: `${dateLabel(n.tick)} · Votre famille`, text: escapeHtml(n.text), tribe: -1, weight: n.weight });
  }

  /** La première image d'une nouvelle sorte entre dans l'album. */
  print(l: { tick: number; place: string; style: StyleId }, go: () => void): void {
    this.offer({ icon: 'image-plus', tone: 'page', head: `Une image pour l’album · ${escapeHtml(l.place)}`, text: `${STYLES[l.style].how}`, tribe: -1, weight: 6, go });
  }

  private offer(c: Card): void {
    if (!this.next || c.weight >= this.next.weight) this.next = c;
  }

  private tick(): void {
    const now = performance.now();
    if (this.held) return;
    if (this.next && now - this.shownAt > EVERY_MS * (this.current?.tone === 'page' ? 2 : 1)) {
      const c = (this.current = this.next);
      this.next = null;
      this.shownAt = now;
      this.el.className = `moment ${c.tone}`;
      this.el.innerHTML = `${c.face ?? `<span class="sign">${icon(c.icon, 20)}</span>`}<div><p class="head">${c.head}</p><p>${c.text.replace(/ ([:;!?»])/g, '\u00a0$1')}</p>${c.see || c.tribe >= 0 || c.tone === 'page' ? `<button class="see">${c.see ?? (c.tribe >= 0 ? 'Aller voir' : 'Ouvrir le carnet')}</button>` : ''}</div><button class="shut" aria-label="Fermer">${icon('x', 16)}</button>`;
      this.el.hidden = false;
      this.onShow?.(c.icon, c.tone);
      // Redémarre l'entrée en scène.
      this.el.style.animation = 'none';
      void this.el.offsetWidth;
      this.el.style.animation = '';
    } else if (this.current && now - this.shownAt > SHOWN_MS) this.hide();
  }

  private hide(): void {
    this.current = null;
    this.held = false;
    this.el.hidden = true;
  }

  clear(): void {
    this.next = null;
    this.hide();
  }
}
