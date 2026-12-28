# Plan du simulateur de civilisation

> Objectif : observer une civilisation qui naît et évolue toute seule, à partir de choix que personne n'a écrits à l'avance.
> V1 réussie = des habitants qui prennent des décisions et qui découvrent, par exemple, le feu.

Ce document résume ce que tu as répondu, les choix techniques que je propose (et pourquoi), l'architecture, les étapes jusqu'à la V1, et les questions qui restent ouvertes.

---

## 1. Ce que tu as demandé

| Sujet | Ta réponse | Ce que ça implique |
|---|---|---|
| Vision | Évolution d'une civilisation depuis le début, avec des choix non voulus | Rien n'est scénarisé : on code les règles du monde, pas l'histoire |
| Échelle | Individus **et** populations | Individus détaillés d'abord, regroupement en populations quand ils deviennent nombreux |
| Monde | 2D | Carte vue de dessus, en tuiles |
| Ce qui évolue | Climat, ressources, saisons, etc. | Un vrai monde vivant, même sans habitants |
| Interaction | Observation seulement | Pas d'outils « dieu » pour l'instant, mais de bons outils pour **regarder** |
| Support / langage | Le plus optimisé / le plus adapté | Je choisis (voir section 2) |
| Méthode | Je produis, je pose des questions, j'explique | Une étape = une PR expliquée, que tu testes |

---

## 2. Choix techniques

### Navigateur web (TypeScript)
- **Pourquoi** : tu l'ouvres sur ton téléphone Android comme sur un PC, sans rien installer. Un simple lien suffit.
- **TypeScript** plutôt que JavaScript : le typage évite beaucoup de bugs dans une simulation qui va grossir.
- **Vite** pour construire le projet : rapide, simple, standard.

### Simulation séparée de l'affichage (Web Worker)
- La simulation tourne dans un **Web Worker** (un fil d'exécution à part). L'affichage ne fait que dessiner ce que la simulation lui envoie.
- **Pourquoi** : l'écran reste fluide même quand la simulation calcule beaucoup, et on peut accélérer le temps (x1, x10, x100…) sans tout bloquer.

### Données « à plat » pour la vitesse
- Les habitants et la carte sont stockés dans des **tableaux typés** (`Float32Array`, `Uint16Array`…), une colonne par propriété, plutôt qu'un objet par habitant.
- **Pourquoi** : c'est beaucoup plus rapide (mémoire compacte, peu de travail pour le ramasse-miettes) et ça se transfère au dessin presque gratuitement. On vise des milliers d'habitants fluides sur téléphone.
- Si un jour ça ne suffit plus, le cœur pourra passer en **Rust/WebAssembly** sans changer le reste. Pas nécessaire au début.

### Affichage : Canvas 2D, puis WebGL si besoin
- Canvas 2D au départ : simple et largement assez rapide pour une carte en tuiles et quelques centaines d'habitants.
- Passage à WebGL (ex. PixiJS) seulement si on manque de performance.

### Graine aléatoire (interne)
- Tout le hasard vient d'un générateur à **graine** (seed). Même graine = même monde = même histoire.
- **Pourquoi** : pas de fonction « rejouer » pour toi, mais c'est indispensable pour reproduire et corriger un bug.

### Hébergement
- **GitHub Pages**, gratuit : chaque version publiée est jouable à une adresse fixe depuis ton téléphone.

---

## 3. Le point clé : comment rendre les découvertes « non scriptées »

Simuler la vraie chimie du feu est impossible. Le bon compromis :

- **On code les lois du monde, pas les découvertes.** Le feu existe dans la nature : la foudre tombe pendant les orages, plus souvent en saison sèche, et enflamme la végétation sèche. Le feu se propage, chauffe, éclaire, fait fuir les animaux, cuit la viande, et s'éteint sous la pluie.
- **Les habitants ne savent rien au départ.** Ils ont des besoins (faim, soif, froid, fatigue, peur), des sens, une mémoire et de la curiosité.
- **Ils apprennent par expérience.** Un habitant qui s'approche d'un feu par curiosité ressent la chaleur, mange une viande cuite plus nourrissante, se brûle… Chaque expérience renforce ou affaiblit une association (« feu → chaleur », « feu → douleur »).
- **Le savoir se transmet ou se perd.** Les autres imitent ceux qu'ils voient réussir, les parents transmettent aux enfants. Si le seul qui savait meurt, le savoir disparaît.
- **Les étapes sont des possibilités, pas un scénario.** Il existe une liste d'actions *possibles* avec leurs conditions physiques (ex. « entretenir un feu » demande d'avoir vu un feu et du bois sec à portée ; « allumer un feu par friction » demande d'avoir déjà entretenu un feu et beaucoup manipulé du bois). **Qui** les découvre, **quand**, et **si** ça se répand, c'est la simulation qui en décide. Certaines tribus trouveront, d'autres jamais.

---

## 4. Architecture

```
src/
  core/        graine aléatoire, horloge, boucle de simulation (ticks)
  world/       génération de la carte, biomes, ressources, végétation
  climate/     saisons, température, pluie, orages, jour/nuit
  agents/      habitants : corps, besoins, perception, mémoire
  mind/        prise de décision, apprentissage, transmission du savoir
  society/     familles, groupes, puis populations agrégées
  events/      chronique des événements marquants
  worker/      point d'entrée du Web Worker
  render/      dessin de la carte et des habitants, caméra
  ui/          inspecteur, chronique, graphiques, contrôle du temps
```

**Boucle de simulation** : temps découpé en *ticks* (1 tick = 1 heure de jeu à proposer). À chaque tick : climat → végétation et feux → animaux → habitants (percevoir, décider, agir) → chronique. L'affichage reçoit un instantané et dessine.

**Prise de décision (« utility AI »)** : chaque habitant note toutes les actions possibles selon ses besoins, ce qu'il voit, ce dont il se souvient et ce qu'il sait faire, puis choisit la meilleure avec une part de hasard et de personnalité (curieux, prudent, sociable…). C'est simple, rapide, et ça produit des comportements très variés et lisibles. On peut expliquer chaque choix (« Ana va au feu : froid élevé, se souvient que le feu réchauffe »).

**Individus et populations** : en V1, tout le monde est simulé individuellement (quelques dizaines à quelques centaines). Plus tard, quand un groupe devient très grand ou très éloigné de ce qu'on regarde, il passe en mode « population » (des chiffres : nombre, nourriture, savoirs), et redevient des individus quand on zoome dessus.

---

## 5. Étapes jusqu'à la V1

Chaque étape donne une version que tu peux ouvrir sur ton téléphone. Une étape = une PR.

1. **Socle** : projet Vite + TypeScript, Web Worker, boucle de ticks, graine, mise en ligne sur GitHub Pages. *Tu vois : une page avec un compteur de temps et des boutons pause/vitesse.*
2. **Monde** : carte générée (relief, humidité, température selon la latitude), biomes (forêt, prairie, désert, toundra, eau), ressources (baies, bois, pierre, eau), caméra tactile (glisser, pincer pour zoomer). *Tu vois : une planète réaliste, différente à chaque partie.*
3. **Climat et saisons** : cycle jour/nuit, saisons, température, pluie, orages, végétation qui pousse et meurt, animaux simples (troupeaux qui broutent et migrent). *Tu vois : le monde vivre et changer avec les saisons.*
4. **Habitants** : plusieurs tribus apparaissent, éloignées les unes des autres, chaque habitant avec un nom. Corps et besoins (faim, soif, froid, fatigue), mort, déplacement, cueillette, boire, dormir, chercher un abri. *Tu vois : des gens qui survivent… ou pas.*
5. **Décisions et mémoire** : utility AI, personnalité, mémoire des lieux (« il y avait des baies là-bas »), chasse en groupe. Inspecteur : touche un habitant pour voir ses besoins, ce qu'il pense et pourquoi. *Tu vois : chaque choix expliqué.*
6. **Vie sociale** : couples, naissances, enfants, vieillissement, familles, groupes qui se séparent quand ils deviennent trop nombreux. *Tu vois : des générations.*
7. **Feu naturel** : foudre, propagation selon le vent et la sécheresse, extinction, effets (chaleur, lumière, peur des animaux, cuisson). *Tu vois : des feux de forêt en été.*
8. **Apprentissage et découverte** : curiosité, expériences, associations, imitation, transmission aux enfants, oubli. Feu observé → feu transporté et entretenu → feu allumé par friction. **Chronique** des événements (« An 3, été : Ana est la première à rapporter une braise au camp »). *Tu vois : la V1.*

**Après la V1** (Mat, 20/12 : « enchaîne tout »). Même principe : on code les lois du monde et ce qu'un humain peut tenter, jamais les découvertes elles-mêmes.

9. **Outils en pierre** : en cassant des pierres, un éclat coupant ; tailler devient un savoir. Chasse plus efficace, découpe (plus de viande par bête), outils qui s'usent. *Tu vois : des tribus outillées et d'autres non.*
10. **Peaux, vêtements et abris** : les peaux des bêtes chassées protègent du froid, les abris de branches protègent du vent et le feu de la pluie. Les tribus peuvent alors vivre plus au nord. *Tu vois : l'humanité s'étendre vers le froid.*
11. **Rencontres entre tribus** : territoires, méfiance ou curiosité selon le caractère, échanges de savoirs (une tribu apprend le feu d'une autre), mariages entre tribus, conflits pour les bons coins. *Tu vois : les savoirs voyager.*
12. **Conservation et stocks** : un tas de nourriture au camp pourrit en quelques jours ; posée dans la fumée du feu, la viande sèche et se garde des mois. Celui qui le remarque l'apprend aux autres, la tribu fait des réserves et n'y touche qu'en temps maigre (icône 🍖). *Tu vois : des tribus qui passent l'hiver sans famine.*
13. **Agriculture** : en mangeant au camp ce qu'on a cueilli, on jette des graines qui germent à la belle saison. Un curieux finit par remarquer que les plantes poussent là où on jette les graines et en enterre exprès. Le champ mûrit en trois mois environ, gèle l'hiver, rend 3 à 8 fois ce qui a été semé, et le grain se garde. Un champ retient la tribu : après trois ans sans partir, c'est un village (champ 🌾 dessiné à côté du camp). *Tu vois : les premiers villages.*
14. **Populations agrégées** : au-delà de quelques centaines d'habitants, les groupes lointains passent en mode « chiffres » pour garder la simulation fluide.
15. **Jour, nuit et vue détaillée** (demande de Mat, 20/12) : une vitesse très lente (une heure de jeu par seconde, une journée dure 24 s) pour voir le jour se lever et la nuit tomber. Le soleil est réaliste : la nuit avance d'est en ouest sur la carte, les jours sont longs en été et courts en hiver, il y a des nuits polaires, et chaque habitant dort quand il fait nuit chez lui. La nuit, seuls les feux éclairent. Plus on zoome, plus on voit de détails : arbres, herbe, rochers, dunes, rivières et lacs, troupeaux, puis le camp (huttes, foyer et fumée, séchoir à viande, paniers de grain, champ qui mûrit) et les habitants en petits personnages dont la pose montre ce qu'ils font. *Tu vois : une journée au camp.*

**Suite** (Mat, 20/12 : « enchaîne, go pour tout faire »), dans l'ordre :

16. **Élevage** : à la chasse, on attrape parfois un petit vivant. Ramené au camp, il s'enfuit ou meurt vite, sauf si quelqu'un a l'idée de le nourrir. Les bêtes gardées font des petits tant qu'il y a de l'herbe autour du camp, donnent du lait, et on abat celles en trop (ou une bête en cas de famine). Il faut des gardiens : un troupeau laissé seul se disperse. *Tu vois : des troupeaux près des camps (🐐).*
17. **Langage** : chaque tribu a ses mots (eau, viande, soleil…) et en invente un à chaque découverte (« la tribu X a maintenant un mot pour le feu : … »). Les mots changent lentement : deux tribus sœurs finissent par ne plus se comprendre. Entre amis, on s'emprunte des mots, et souvent le mot vient avec le savoir. Plus deux tribus se comprennent, mieux elles apprennent l'une de l'autre ; plus une tribu a de mots, mieux elle raconte ce qu'elle sait. Les mots s'affichent quand on touche un habitant.
18. **Territoires** : là où une tribu chasse et cueille jour après jour, elle se sent chez elle ; la marque s'efface si plus personne n'y passe. Croiser des étrangers sur ses terres rend la rencontre plus tendue et les bagarres plus probables (sauf entre amis), et une tribu évite de s'installer sur les terres d'une autre. Les territoires sont teintés de la couleur de chaque tribu sur la carte vue de loin.
19. **Échanges et conflits** : entre gens bien disposés, on troque ce qu'on a en trop (une peau, un outil de pierre) contre de la nourriture, et chaque troc rapproche les tribus. Deux tribus très amies qui commercent deviennent alliées, et les ennemis de l'une deviennent peu à peu ceux de l'autre. Une tribu qui hait sa voisine, qui a faim ou envie ses réserves et ses bêtes, et dont le chef est téméraire, peut attaquer son camp : le plus fort l'emporte et repart avec du butin, il y a des blessés et parfois des morts. Sans nouvelles rencontres, les rancunes s'estompent et la paix revient.
20. **Croyances** : ce qui frappe une tribu (la foudre près du camp, les famines, la mort des anciens) reste dans les mémoires ; quand le souvenir est fort, un conteur en fait un récit et la tribu se met à croire en un esprit qu'elle nomme dans sa langue. L'esprit du feu fait mieux veiller sur le feu, l'esprit qui nourrit fait faire des provisions et chasser avec mesure, les ancêtres retiennent la tribu là où ils reposent. Chaque saison, un rite réunit toute la tribu, qui se raconte ce qu'elle sait. Une croyance que rien ne ravive finit par se perdre. Les croyances s'affichent quand on touche un habitant.
21. **Catastrophes** : de mauvaises années frappent des régions entières. Les grandes sécheresses durent une à deux saisons ; la pluie ne vient plus, l'herbe jaunit, le gibier part et tout devient bon à brûler. Les hivers terribles apportent un froid de plusieurs semaines qui gèle champs et plantes. Les fièvres naissent là où l'on vit nombreux avec des bêtes et passent d'une tribu à l'autre lors des rencontres ; elles frappent surtout les petits, les vieux et ceux qui ont faim, et qui y a survécu en reste protégé. Un incendie qui atteint un camp y détruit abris, réserves, champ et bêtes. La chronique dit le début de chaque épreuve, sa fin et ce qu'elle a coûté. Sur la carte vue de loin, un voile ocre marque les sécheresses et un voile bleu pâle les grands froids.
22. **Diplomatie raisonnée** : chaque tribu retient ce que les autres lui ont fait : pillage, morts, coups, chasse sur ses terres, mais aussi trocs, aide pendant une famine et parenté. Ces souvenirs s'estompent en quelques années. Tous les dix jours, le chef pèse ces souvenirs avec son caractère et décide :
    - **la guerre**, plus vite si le chef est téméraire, si la tribu a faim ou si l'ennemi est l'allié d'un ennemi ;
    - **la paix**, quand les pertes et le temps usent les combattants, suivie d'une trêve de quatre ans ;
    - **l'alliance**, avec ceux qui l'ont aidée ou qui ont le même ennemi ; un allié peut suivre dans la guerre ou refuser, et cela se paie ;
    - **l'aide** : un chef généreux nourrit un voisin affamé.

    La chronique donne chaque fois les raisons. La fiche d'une tribu (toucher son nom en haut) montre son chef, ses épreuves et ce qu'elle pense de chaque voisine, avec ses raisons. Sur la carte, un trait vert relie les alliés et des tirets rouges relient les tribus en guerre.
23. **Peaufinage** :
    - **Le feu au camp** : une tribu dont le camp vient de brûler part s'installer ailleurs.
    - **L'eau en sécheresse** : les sources et les petits ruisseaux tarissent, seules les grandes rivières tiennent. Les habitants oublient les points d'eau taris et cherchent plus loin quand la soif devient grave.
    - **Les bonnes rencontres** laissent un bon souvenir, ce qui rend les alliances possibles. L'entraide marche aussi entre alliés et pour une tribu frappée par une catastrophe ou une fièvre.
    - **La chronique** montre par défaut les grands moments, sans les naissances ni les morts ordinaires ; on peut tout afficher. Le bandeau ne montre que les grands moments.
    - **La fiche d'une tribu** raconte son histoire récente.
24. **Dix nouveautés (choisies en autonomie)** :
    - **Les plantes qui soignent** (majeur) : un malade qui cueille peut découvrir des herbes qui le soulagent. Ce savoir se transmet ; les guérisseurs soignent les malades du camp, et une tribu qui a des guérisseurs perd moins de tout-petits.
    - **Prestige et chefs** (majeur) : chasses, raids, partage, découvertes et générosité rendent un habitant respecté. Le chef est le plus écouté ; à sa mort, la tribu se tourne vers quelqu'un d'autre, et la chronique le raconte. Les habitants connus le sont « pour » quelque chose (grand chasseur, guérisseuse…).
    - **L'histoire des tribus** (majeur) : une courbe de la population de chaque tribu depuis le début, avec les grands moments (sécheresses, hivers, fièvres, guerres, alliances, incendies) placés sur le temps.
    - **Survivre à la sécheresse** (majeur) : quand l'eau tarit, on creuse le lit des ruisseaux à sec pour quelques gorgées, on va vers un point d'eau proche et la tribu déplace son camp vers l'eau.
    - **Suivre un habitant** avec la caméra.
    - **La famille cliquable** dans la fiche d'un habitant (parents, conjoint, enfants), et le chef dans la fiche d'une tribu.
    - **« Prochain moment »** : la simulation file à pleine vitesse jusqu'au prochain grand moment, puis se met en pause.
    - **Pluie et neige** visibles quand on zoome.
    - **Une légende** de la carte.
    - **Partager sa planète** (lien avec sa graine).
25. **Une longue préhistoire** (demande de Mat : « la préhistoire a été longue, ils ont appris plein de trucs avant l'Antiquité ») :
    - **16 petites découvertes**, chacune née d'un geste ordinaire au bon endroit, et seulement si l'on sait déjà ce qui précède : cordes, pêche, épieux durcis au feu, paniers, parures, peintures à l'ocre, musique, sépultures, aiguilles en os, filets, arc, poterie, pierre polie, meules, calendrier d'encoches, pirogues.
    - Chacune change vraiment la vie : l'arc et l'épieu font mieux chasser, le filet et la pirogue pêcher, le panier rapporter la cueillette, la poterie garder l'eau et les réserves, l'aiguille tenir chaud, la meule et le calendrier mieux nourrir avec le champ ; la musique, les peintures et les tombes soudent la tribu.
    - Elles se transmettent, s'échangent entre tribus et se perdent comme les autres savoirs ; les coutumes s'oublient moins vite que les gestes.
    - **L'agriculture arrive tard** : il faut des paniers et au moins cinq autres petits savoirs avant d'avoir l'idée de semer.
    - **Les âges** : Paléolithique, puis Mésolithique (arc, filets ou pirogues, et au moins sept savoirs), puis Néolithique (champs, poterie, pierre polie et meules). Chaque passage est un grand moment de la chronique et un repère sur la courbe d'histoire.
    - **L'Antiquité** ne viendra que bien plus tard, sous conditions (Néolithique installé depuis longtemps, gros village, calendrier, puis métal et écriture) : ce sera l'étape suivante.
    - Plus de limite cachée à 4096 naissances : les tableaux s'agrandissent.
26. **Une population qui suit ses terres** : chaque tribu sait ce que la terre autour de son camp peut nourrir (gibier, plantes, poisson si elle pêche, champ et troupeau). Quand elle est à l'étroit, il naît moins d'enfants, comme chez les vrais chasseurs-cueilleurs. Les découvertes (pêche, filets, champs, meules) augmentent ce que la terre peut nourrir : le progrès fait grandir la population. La fiche de tribu le dit (« Ses terres »).
27. **IA locale (Ollama), en option, sur PC** (demande de Mat) :
    - Le cerveau rapide garde les gestes de tous les jours.
    - Les grandes questions (guerre, paix, alliance) sont posées à une vraie IA qui joue le chef, avec son caractère, ce que sa tribu a vécu et ce que lui dit son instinct. Au plus une question par an et par tribu, seulement quand le chef hésite vraiment. Le temps s'arrête pendant que le conseil délibère (45 s au plus, sinon le chef décide d'instinct). Les mots du chef entrent dans la chronique.
    - Un conteur raconte l'histoire d'une tribu à partir de sa chronique (bouton dans sa fiche).
    - Panneau « IA locale » : activer, adresse, modèle, test de connexion, et comment installer Ollama (avec `OLLAMA_ORIGINS` pour autoriser le site).
    - Un journal, dans le même panneau, liste chaque question posée à l'IA, ce qui a pesé, sa réponse et les mots du chef. Un « non » de l'IA tient un an : l'instinct ne passe pas outre.
28. **Voir le territoire des tribus** (demande de Mat : « on n'a que le cercle ») : les terres de chaque tribu (là où ses gens chassent et cueillent tous les jours) sont dessinées avec un aplat léger et une frontière nette aux coins adoucis, à tous les zooms ; le pays qu'elle parcourt de temps en temps est entouré de pointillés. On se souvient plus longtemps des pays où l'on a vécu (la marque s'efface en ~1 an et demi au lieu de ~5 mois). La fiche de tribu dit combien de cases elle tient. Les contours (`territoryOutlines`) servent aussi à la vue 3D.
29. **Retours de Mat (22/12)** : les boutons des tribus répondent toujours (la barre se redessinait plusieurs fois par seconde en ×20 et le clic se perdait : on ne la redessine plus pendant un appui, et bouton par bouton) ; la préhistoire compte sept âges (Paléolithique inférieur, moyen, supérieur, Mésolithique, Néolithique, Chalcolithique, âge du bronze) avec deux nouvelles découvertes, le cuivre et le bronze (outils plus durables, chasse et combat plus forts), et l'Antiquité reste pour plus tard ; la fiche de tribu devient pratique (boutons « Le camp », « Ses terres », « Suivre le chef », évolution de la population sur un an, âge et ce qui manque pour le suivant, enfants/adultes/anciens, santé, faim, soif, ce que font ses gens, part de la tribu qui porte chaque savoir) ; la légende est complète (carte, âges, boutons) ; les territoires restent visibles de près : frontières nettes case par case en 3D (pleines pour les terres, en tirets pour le pays parcouru), traits plus épais en 2D quand on zoome.

**S'y retrouver avec beaucoup de tribus** (demande de Mat, 22/12) :
    - **Une couleur par tribu** : 24 couleurs distinctes au lieu de 6 (dès la 7e tribu, deux tribus portaient la même), et plus jamais deux tribus du même nom à la naissance d'une nouvelle.
    - **L'histoire en grand** : presque tout l'écran. Population, terres ou savoirs ; tout, 50 ans ou 10 ans. Les 8 plus grandes tribus sont en couleur, les autres en gris ; la liste classée sert de légende et permet de choisir qui comparer. « Une par une » donne à chaque tribu son petit graphique, à la même échelle. Les grands moments sont rangés sur une ligne par sorte.
    - **Des cartes à thème**, en 2D et en relief (`render/mapModes.ts`) : territoires, diplomatie (tout le monde, ou vue par une tribu), âges. « Voir de près » saute d'une région habitée à l'autre.
    - **Des noms qui ne se chevauchent plus** sur la carte (`render/tribeMarks.ts`).

### Vers l'Antiquité (Mat, 22/12)

L'Antiquité n'est pas « un roi de plus » : cités, ligues, royaumes, vassaux et empires y vivent côte à côte. Recherche et conception : https://claude.ai/artifact/33CMdzASgbmw3mTMhtBpdm. Une seule partie, la normale : chaque peuple part de zéro, il n'y a pas de départ avancé. L'entrée dans l'Antiquité se fera par la ville et l'écriture.

30. **Les grands villages** :
    - **Vivre ensemble** : une bande se sépare toujours vers 40 personnes (jusqu'à 55 avec des coutumes communes). Un village est tenu par ses champs, ses rites, son grenier, un chef respecté. Depuis l'étape 43, aucun nombre ne l'oblige à se séparer (`society/cohesion.ts`).
    - **Partir** : ceux qui quittent un village sont 35 au plus, le village reste debout. On part aussi quand la terre ne nourrit plus tout le monde. La chronique dit pourquoi.
    - **Cultiver plus grand** : haches polies, bêtes, métal et calendrier permettent d'ouvrir plus de champs, donc de nourrir plus de monde. Dans un village qui a du grain, les naissances se rapprochent.
    - **Rester** : un village tient davantage à ses champs ; s'il reprend la route, il cesse d'être un village, et peut en refonder un plus tard.
    - **Voir** : les huttes forment un deuxième puis un troisième cercle, en 2D et en relief. La fiche de tribu dit combien de gens peuvent vivre ensemble et grâce à quoi.
    - **Calcul plus rapide** : environ deux fois, pour que la longue préhistoire passe mieux.
31. **Greniers et métiers** (`society/trades.ts`) :
    - **Métiers** : quand le grain le permet, un village nourrit un gardien du grenier, des potiers, des artisans, des prêtres et des gardes, selon ses besoins et le don de chacun. Si le grain manque, ils retournent aux champs.
    - **Ce que ça change** : grenier et jarres gardent mieux le grain, les artisans équipent tout le monde, les prêtres font durer les croyances, les gardes défendent le village et sauvent une partie du grain.
    - **Partager ou prélever** : un chef avare garde une part des récoltes et nourrit plus de métiers. Si les autres ont faim devant un grenier plein, la colère monte : il cède ou il est renversé.
    - **Bâtir** : le grenier d'abord, puis un temple (croyances fortes) ou la grande maison du chef (impôt), qui aident le village à rester uni. Sans bois, on bâtit en terre.
    - **Durer** : un village à sec creuse un puits si la terre est assez humide, et rebâtit après un incendie au lieu de partir. Ses terres défrichées arrêtent une partie des flammes.
32. **Cités et écriture** :
    - **Compter** : quand le grain est trop abondant pour s'en souvenir, un artisan peut inventer les sceaux, puis l'écriture. Ces savoirs passent de maître à apprenti : sans scribe pour la suite, l'écriture se perd.
    - **Rempart** : un village attaqué ou très peuplé s'entoure d'un mur, qui décourage les raids et aide à les repousser.
    - **Cité** : plus de 130 habitants, un grenier, un temple ou un palais, des métiers. Elle reçoit un nom et des maisons de brique ; elle cesse d'être une cité si elle se vide.
    - **Grandir encore** : des scribes et des règles écrites repoussent la limite de ceux qui peuvent vivre ensemble au-delà de 200.
    - **L'Antiquité** : une cité et l'écriture, avec ou sans métal.
33. **Soumettre ou s'allier** (`society/realm.ts`) :
    - **Exiger** : un chef ambitieux dont le village déborde ou dont le palais a besoin de grain demande une part des récoltes à un voisin plus faible. Il cède, ou refuse et risque la guerre. Une victoire peut soumettre au lieu de piller.
    - **Jurer** : un village menacé ou affamé offre sa fidélité contre une protection. Une alliance très inégale peut finir de la même façon.
    - **Tenir** : le tribut part chaque année et se perd en partie en chemin. La faim, la distance et les rancunes usent la fidélité ; un suzerain généreux et des croyances communes l'entretiennent. Un suzerain doit défendre ses vassaux.
    - **Rompre** : le serment est juré à une personne. À la mort du chef, chaque vassal jure de nouveau ou s'en va, et d'autres peuvent suivre.
    - **Ligues** : trois villages alliés et de force comparable se promettent une défense commune, sans maître.
    - **Successions** : quand le chef a un palais et du grain à lui, son enfant hérite. Un frère ou un rival peut contester et diviser la tribu.
    - **Routes** : à force d'allées et venues, un chemin devient une route, qui rapproche les villages. Des villages voisins se rendent visite et échangent leurs surplus.
    - Un vassal peut avoir ses propres vassaux. Le jeu reconnaît un royaume (une cité ou un palais, et au moins deux vassaux), il ne le décide jamais.
34. **Empires** (`society/realm.ts`) :
    - **Provinces** : une cité qui sait écrire peut remplacer le chef d'un village soumis par un gouverneur choisi parmi les siens. Le tribut augmente, mais les gens du pays peuvent le renvoyer.
    - **Ambition** : un gouverneur hardi peut garder le tribut et se proclamer maître chez lui quand la capitale faiblit.
    - **Relais** : bâtis sur les routes et nourris par le grain de la capitale, ils rapprochent les provinces. Sans grain, ils sont abandonnés.
    - **Loin de proche en proche** : avec des scribes, on soumet des villages plus lointains en passant par ses vassaux, et les armées partent du village soumis le plus proche.
    - **Trop grand** : plus il y a de sujets, plus il est dur de tous les tenir. Une mort, une disette ou une défaite peut tout emporter.
    - Le jeu reconnaît un empire : une cité avec des scribes qui commande au moins 4 villages de plusieurs peuples. Il raconte aussi son effondrement. Sur la carte diplomatique, un domaine prend la couleur de celle qui le commande.
35. **Rythme et vitesse** (partie normale jusqu'à l'Antiquité) :
    - **Des tours plus longs** quand il y a du monde : chacun agit pour 1, 2 puis 4 heures d'un coup. Faim, soif, fatigue et froid restent les mêmes. De près (vitesse lente), tout reste heure par heure.
    - **Le feu** : une torche ne durait pas jusqu'au camp et personne ne savait la nourrir. On apprend maintenant à la nourrir en la portant, et une étincelle de silex peut allumer le foyer.
    - **La pierre et la chasse** : on trouve vraiment la pierre la plus proche, on chasse davantage, et les savoirs se perdent moins vite.
    - **Le métal** se découvre aussi au four des artisans.
    - Ce qui décrit un habitant (raisons, famille, savoirs) n'est préparé que pour celui qu'on regarde.
36. **La mer** (`world/sea.ts`, `society/seafaring.ts`, dessin dans `render/ships.ts` et `render3d/ships3d.ts`) :
    - **Lois** : la mer nourrit qui sait pêcher. Une pirogue longe la côte, une voile traverse. L'hiver, des tempêtes prennent des navires et leurs équipages.
    - **Ports** : un village au bord de la mer, avec des pirogues et du grain, bâtit un port et nourrit des marins. À force de vivre sur l'eau, ils découvrent la voile.
    - **Routes de mer** : les marins trouvent des peuples qu'aucun marcheur n'aurait atteints. Ils échangent du grain, des outils, des mots, des savoirs (l'étain du bronze, l'écriture) et des fièvres.
    - **Colonies** : quand il y a trop de monde, des familles embarquent avec des braises du foyer commun et fondent un village libre sur un autre rivage, attaché à sa cité mère.
    - **Par-dessus la mer** : tribut, serments et guerres passent par bateau quand c'est plus court. Le jeu reconnaît une puissance de la mer quand ses navires relient au moins 4 autres rivages.
37. **Fer, chevaux et armées** (`society/war.ts`, `world/paths.ts`, dessin dans `render/armies.ts` et `render3d/armies3d.ts`) :
    - **Lois** : le bronze demande de l'étain, le minerai de fer se trouve presque partout. Le fer ne rend pas plus fort, il arme plus de monde. Les chevaux vivent dans les prairies.
    - **Pourquoi** : une offense, la faim, un chef ambitieux, et surtout la terre. Deux villages voisins qui grandissent finissent par vouloir les mêmes champs, comme Lagash et Umma pendant près de cent cinquante ans.
    - **Armées** : ce sont de vrais habitants qui quittent leurs champs. Ils marchent sur la carte, dorment la nuit, prennent la mer avec leurs navires, mangent ce qu'ils portent. On part à la belle saison, une fois la moisson rentrée. Les alliés, les vassaux et les ligues envoient les leurs, ou viennent au secours d'un village attaqué.
    - **Batailles** : on tient tant qu'on ose ; la peur vient avec les pertes. La plupart des vaincus s'enfuient, peu meurent. Un village trop faible ouvre ses portes sans combattre.
    - **Sièges** : devant un rempart, l'armée plante ses tentes. Dedans on a faim et soif ; dehors aussi, et la fièvre aime les camps. À force d'attendre, quelqu'un invente le bélier.
    - **Après** : le vaincu devient vassal ou il est pillé. Le grain, les bêtes et les chevaux font vraiment le chemin du retour.
    - **Soldats de métier** : un chef qui prélève du grain et tient du métal peut nourrir des soldats toute l'année.
    - **Voir une bataille** : en accéléré elle passe en un clin d'œil. Le temps ralentit quelques secondes quand il s'en prépare une, et un bouton propose d'aller regarder (réglage dans la légende).
38. **Lois, conseils et citoyens, captifs et dettes** (`society/laws.ts`, `society/polity.ts`, `society/bondage.ts`) :
    - **Lois écrites** : les mêmes torts reviennent (vengeances, dettes, impôts, captifs, mesures truquées, héritages disputés). Le plus lourd finit gravé sur une pierre dressée devant le temple ou la grande maison. Deux cités n'ont donc pas les mêmes lois, et un chef avide repousse celles qui lui coûtent, jusqu'à la révolte.
    - **Qui gouverne** : on ne se passe pas de l'avis de ceux dont on a besoin. Quand les armes, le grain et le commerce viennent de tous, la mort d'un chef ou une révolte peut laisser la place à un **conseil**, puis à une **assemblée de citoyens** qui élit quelqu'un pour un an. Quand le pouvoir vit du tribut, des captifs et de soldats payés, il se referme, et quelqu'un peut tout reprendre pour lui seul.
    - **Décider à plusieurs** : le caractère qui pèse dans la guerre, la paix ou l'impôt est celui de tous les votants, plus celui du seul chef. On voit les citoyens s'asseoir sur la place, le matin.
    - **Captifs** : une armée victorieuse ramène des gens. Ils travaillent aux champs sans voix ni armes, s'échappent, se marient, sont libérés, ou se soulèvent et fondent leur propre tribu.
    - **Dettes** : qui a faim emprunte au grenier du chef ; qui ne peut plus rendre finit par le servir. Une loi peut effacer les dettes.
39. **Monnaie et marchés** (`society/money.ts`, dessin dans `render/market.ts` et `render3d/market3d.ts`) :
    - **L'argent** sort de quelques montagnes. Ailleurs, on l'obtient en vendant ce que l'on fabrique : il va vers les villages d'artisans et de marchands, par les routes et par la mer.
    - **Marchés** : un village bien relié voit des étals se dresser devant sa porte, et des gens vivre du seul commerce. Un marché nourrit plus de métiers et aide une cité à rester unie.
    - **Pièces** : on pèse d'abord l'argent. Une cité qui commerce et paie beaucoup de monde finit par le découper en morceaux égaux et y frapper sa marque (un cheval, une voile, un épi…). Les voisins l'adoptent, de marché en marché.
    - **Confiance** : un pouvoir à court d'argent met du cuivre dans ses pièces. Les marchands s'en aperçoivent, et l'on ressort les balances.
    - **À quoi sert un trésor** : acheter du grain quand la récolte manque, verser un tribut qui ne se perd pas en route, et payer des soldats.
    - **Soldats payés** : des jeunes d'un pays où la terre manque viennent se battre pour une solde. Ils ne sont ni citoyens ni captifs. La paix venue, ils rapportent les pièces chez eux ; sans solde, ils se paient dans le grenier.
    - Une carte des **monnaies** montre jusqu'où circulent les pièces de chaque cité.
40. **Seigneurs, alliés soldats et mariages** (`society/lords.ts`) :
    - **Seigneurs** : un roi confie un village soumis à quelqu'un de sa famille, surtout s'il n'a pas de scribes pour y envoyer des ordres. Le seigneur verse peu, vient avec ses guerriers, et sa place passe à ses enfants. Les cadets d'une maison royale partent aussi fonder leur village.
    - **La parenté s'use** : à chaque génération, le roi et ses seigneurs deviennent des cousins plus éloignés. Les guerriers viennent moins nombreux, un seigneur peut devenir plus fort que son roi, puis ne plus aller à la cour (comme sous les Zhou, en Chine).
    - Le jeu reconnaît un **royaume de seigneurs** quand au moins trois villages sont tenus ainsi.
    - **Alliés soldats** : une cité gouvernée par un conseil ou des citoyens ne prend pas de grain aux vaincus, elle leur demande des soldats. Après quelques guerres, ils veulent y voter. Elle partage, ou ils se lèvent ensemble (comme les alliés de Rome).
    - **Mariages** : deux familles de chefs s'unissent pour sceller une paix, une alliance ou un serment. Tant que le couple vit, on se fait moins facilement la guerre.
41. **Religions, monuments et merveilles** (`society/faith.ts`, `society/monuments.ts`, dessins dans `render/buildings.ts`) :
    - **Le dieu d'une cité** : quand un esprit très prié a une grande maison et des prêtres, il devient un dieu, et la cité lui appartient. Il suit ses marchands, ses colonies et ceux qui lui obéissent.
    - **La parole d'un sage** : dans un pays qui sait écrire et qui souffre (faim, guerre, captifs, colère), quelqu'un demande comment il faut vivre. Sa parole passe d'un village à l'autre par les chemins, d'abord chez les plus malheureux, sans s'arrêter aux langues.
    - **Ceux qui gouvernent prennent parti** : ils la font leur (les captifs sont libres, on juge avec mesure) ou la persécutent, et ceux qui s'enfuient la portent ailleurs.
    - **Sanctuaires** : un dieu prié dans trois villages a un lieu où l'on vient une fois par an, avec des offrandes ; pendant la fête, on pose les armes. Partagé par des peuples qui ne se comprennent pas, c'est une religion.
    - **Monuments** : une cité riche et en paix bâtit pendant des années ce qui compte pour elle : le tombeau d'un roi, la maison d'un dieu, un phare (moins de naufrages), un lieu d'assemblée, une maison des écrits (les savoirs ne se perdent plus), des géants qui gardent le pays. Le premier du genre sur la planète est une **merveille**. Quand la cité meurt, il reste en ruine.
    - **À chaque pays les siens** (choix de Mat), 37 formes tirées de l'histoire (`render/monument-shapes.ts`) : pyramide lisse, obélisques, salle aux cent colonnes et sphinx au désert ; ziggourat, temple à colonnes, mausolée, théâtre et colosse au pays sec ; pyramides étroites, grande enceinte, stèle et arbre à palabres dans la savane ; pyramide à degrés, temple aux cinq tours, jeu de balle et têtes géantes dans la jungle ; kourgane, pierres aux cerfs, grande tente et guerriers de pierre dans la steppe ; tertre, cercle de pierres et alignements en forêt ; navire de pierres, temple de bois et totems au nord ; tombeau taillé dans la falaise et terrasses du soleil en montagne. Certaines datent de bien après l'Antiquité (Grand Zimbabwe, Angkor, moaïs) : on garde la façon de bâtir du pays, pas la date.
    - Nouvelle carte à thème « Religions », et lignes « Sa religion » et « Ses monuments » dans la fiche d'une tribu.
42. **Ce qui manque, et ce qu'on y fait** (`society/needs.ts`, demande de Mat du 22/12) : une seule logique pour tous les besoins et pour toutes les communautés, de la bande à la cité.
    - **Cinq besoins** mesurés tous les dix jours : manger (la faim, ou une terre qui porte trop de monde), boire (la soif, un ruisseau à sec sans puits), se loger (des maisons à refaire sans bois autour), se couvrir (des gens sans peaux au froid), s'outiller (plus de pierre à portée, ou pas d'étain pour les forges).
    - **Trois réponses** quand un besoin n'est plus couvert. *S'étendre* : un village fonde un hameau sur une terre libre qui a ce qui lui manque, une bande va camper plus loin. *Échanger* : un voisin en a trop, on lui donne ce qu'on a en trop (grain, viande, outils, jarres, bêtes, peaux, argent) ; un ami fait crédit, un vassal ou un allié s'entraide. *Conquérir* : le manque devient une raison de guerre au conseil ; après la victoire, une partie des terres change de mains.
    - **Le choix n'est pas écrit d'avance** : il dépend de la terre libre, de ce que les voisins ont, de la distance, des souvenirs, du rapport de force et du caractère de ceux qui décident. Un prudent cherche une terre libre, un sociable commerce, un téméraire égoïste attaque.
    - **On apprend** : une réponse qui ne change rien en un an perd la confiance de la tribu, une réponse qui marche en gagne. Les tribus qui naissent d'elle en héritent.
    - Avec le grain d'un voisin viennent aussi des semences : une tribu qui ne sait pas ou ne sait plus semer peut l'apprendre. Quand la faim menace, on sème davantage.
    - Fiche de tribu : « Ce qui lui manque » et « Ses hameaux ». Les hameaux se voient sur la carte et en relief.
    - **Des maisons partout** (Mat : « certaines tribus passent à l'âge du bronze et font du commerce sans maison, pas normal »). La cause : on n'apprenait à bâtir qu'en ayant froid, donc un peuple des pays chauds n'apprenait jamais. On bâtit maintenant aussi pour la pluie, ou parce qu'on vit longtemps au même endroit, et l'on apprend des voisins. Dans la steppe, on tend des peaux sur des perches ; ceux qui ont des bêtes emportent leurs tentes. Il faut des maisons pour être un village et pour entrer dans le Néolithique ou l'âge des métaux.
43. **De vraies villes, maison par maison** (demandes de Mat du 23/12).
    - **De vraies maisons** (`society/homes.ts`) : quelqu'un rapporte le bois, l'argile ou les peaux, puis on bâtit, une maison pour cinq personnes. Une maison en chantier montre sa charpente. Les maisons s'usent, brûlent, et les vides tombent vite. On bâtit et l'on cherche du bois selon le nombre de gens sans toit ; dans un village où l'on s'entasse, il naît moins d'enfants. Fiche de tribu : « Logement ».
    - **Pas de séparation forcée** : une bande se sépare toujours vers 40 personnes, mais un village grandit tant que la terre le nourrit. Des familles ne le quittent que si elles ont faim, si elles ont des navires et plus assez de terre (les colonies grecques), ou si la colère contre ceux qui commandent dépasse ce qui unit la ville.
    - **Des fermes loin de la ville** (`society/farms.ts`) : quand la terre proche est chargée, des familles vont bâtir à quelques cases de là, sur de bonnes terres libres, avec leurs propres champs. Au plus 45 % des gens vivent ainsi. Leur récolte nourrit la ville, un peu moins quand la route est longue. Elles tiennent la terre autour d'elles, et on les perd si un voisin la prend. Source : Thucydide, II, 14 et 16 (la plupart des Athéniens vivaient à la campagne). Limite : les habitants dessinés restent au village, on ne les voit pas encore marcher jusqu'aux fermes.
    - **Des territoires qui ne fondent plus** (`society/territory.ts`) : des chasseurs de passage et des bandes effaçaient les terres des cités. Un étranger qui passe ne marque plus la terre d'un village, seul un autre village peut la disputer, à la lisière, et l'on ne perd jamais les abords de ses maisons.
44. **La roue et les moulins** (`society/mills.ts`, demande de Mat du 23/12) : cinq découvertes de plus, jamais imposées, chacune née d'un geste.
    - **Le tour de potier** : un potier de métier fait deux fois plus de jarres.
    - **La roue** : chez ceux qui gardent des bêtes, dans un pays ouvert, bien plus souvent avec du métal. Au nord de la mer Noire et en Europe centrale, vers 3500 av. J.-C. (pot de Bronocice, 3631 à 3380 av. J.-C. ; roue des marais de Ljubljana, vers 3200 : [Wheel](https://en.wikipedia.org/wiki/Wheel)). Une charrette ne vaut rien en jungle ou en montagne. Elle rentre la récolte de plus loin, porte mieux le grain acheté, et les nomades emportent presque toutes leurs tentes.
    - **La meule tournante**, à la main : milieu du Ier millénaire av. J.-C., dans le nord-est de l'Espagne et le sud de la France (Els Vilars, seconde moitié du VIe siècle : [meules du premier âge du fer](https://una-editions.fr/early-iron-age-querns-in-northeast-of-iberian-peninsula)).
    - **Le moulin tourné par un âne** : épave d'El Sec, IVe siècle av. J.-C. ([Mills Archive](https://new.millsarchive.org/from-quern-to-computer-the-history-of-flour-milling/5)).
    - **Le moulin à eau** : vers le milieu du IIIe siècle av. J.-C., date encore discutée ; le premier moulin à blé cité par un auteur est celui de Cabira, avant 71 av. J.-C. ([Watermill](https://en.wikipedia.org/wiki/Watermill)). Il faut le bâtir au bord d'une vraie rivière. Il s'arrête quand elle est basse ou gelée, ou pendant un siège.
    - **Effet des moulins** : ils ne rendent pas le grain plus nourrissant, ils libèrent des bras pour les métiers (jusqu'à 5 % des habitants, choix du jeu).
    - Pas de moulin à vent : les moulins à vent pour le grain sont bien plus tardifs.
    - À voir : la maison du moulin et sa roue qui tourne, l'âne autour de sa meule près du grenier, les charrettes à bœufs des marchands ; lignes « Pour moudre » et « Pour porter » dans la fiche d'une tribu.
45. **Mines, armes, guerres qui ont un but, paroles tenues** (demande de Mat du 23/12 : compléter conquêtes, alliances, armes, ressources et besoins). Constat de départ, sur trois planètes et 150 à 170 ans : des raids entre bandes, mais aucune armée, aucun siège, aucun captif.
    - **Les gisements** (`society/ores.ts`) : cuivre dans les collines de pierre, étain dans quelques montagnes, fer presque partout, sel au bord des mers chaudes et à de rares sources. Ils ne dépendent que de la planète. Un village creuse ce qui est à trois cases, ou là où il a un hameau de mineurs. Une arme de bronze mange neuf parts de cuivre pour une d'étain ; l'épave d'Uluburun portait à peu près dix fois plus de cuivre que d'étain, un étain venu en partie d'Asie centrale ([Powell et al. 2022](https://pmc.ncbi.nlm.nih.gov/articles/PMC9710885)).
    - **Deux besoins de plus**, le sel et le métal, avec les mêmes réponses que les autres : fonder un hameau, échanger, ou prendre. La viande salée se garde mieux. À Provadia-Solnitsata, on tirait du sel d'une source au VIe millénaire av. J.-C., et la ville s'est entourée de murs ([Solnitsata](https://en.wikipedia.org/wiki/Solnitsata)).
    - **De vraies armes** (`society/arms.ts`) : lances, arcs, frondes, boucliers, cuirasses et chars sont faits avec du bois et des peaux, s'usent, partent avec l'armée, se perdent et se ramassent. Les flèches volent avant le choc, les boucliers en arrêtent, des lances serrées arrêtent chevaux et chars. Boucliers de cuir : essayés par J. Coles, ils résistent bien mieux que la tôle de bronze ([Archaeology by experiment](https://core.tdar.org/document/414275/archaeology-by-experiment-bronze-age-shields-made-at-cambridge-which-establish-that-leather-was-for-use-bronze-for-ritual-and-show)). Chars à roues à rayons : steppes de Sintashta, vers 2000 av. J.-C. ([Lindner 2020](https://www.cambridge.org/core/journals/antiquity/article/chariots-in-the-eurasian-steppe-a-bayesian-approach-to-the-emergence-of-horsedrawn-transport-in-the-early-second-millennium-bc/C4FDF8C5E7D1D20A28BEB7F6C50A9AF4)). Les chiffres des combats sont des choix du jeu.
    - **Des guerres qui ont un but** (`society/pacts.ts`) : terres, mine, tribut, vengeance, butin. Celui qui perd paie dans cette monnaie-là, selon l'ampleur de ses défaites. Un petit reste de survivants entre chez le vainqueur.
    - **Les otages** : l'enfant du chef vaincu grandit chez l'autre, la paix tient mieux, et il rentre six ans plus tard avec ce qu'il a vu. Philippe de Macédoine, otage à Thèbes dans sa jeunesse, y a côtoyé les meilleurs généraux grecs de son temps ([Philippe II](https://en.wikipedia.org/wiki/Philip_II_of_Macedon)).
    - **Des alliés utiles** : qui attaque une tribu trouve ses alliés devant lui, comme le promettait le traité entre l'Égypte et les Hittites, vers 1259 av. J.-C. ([traité de Qadesh](https://en.wikipedia.org/wiki/Egyptian%E2%80%93Hittite_peace_treaty)). Ceux qui ne se battent pas envoient armes, métal ou grain. Des voisins se rapprochent quand l'un devient trop fort. Une parole trahie se sait pendant une dizaine d'années.
    - **L'arbitrage** : deux ennemis qui respectent la même voisine lui demandent de tracer la frontière. Mesilim, roi de Kish, l'a fait entre Lagash et Umma, vers 2550 av. J.-C. ([Gu-Edin](https://en.wikipedia.org/wiki/Gu-Edin)).
    - **Un seul peuple** : après une trentaine d'années sans colère, une tribu soumise parle la langue de l'autre et ne cherche plus à partir.
    - **Pourquoi personne ne se battait** : les tribus ne connaissaient qu'un ou deux voisins, rien ne faisait naître de querelle entre elles, et un chef comparait ses seuls guerriers à tous les adultes d'en face, si bien qu'il aurait fallu être deux fois plus nombreux pour oser. Il compte maintenant ceux qui défendraient vraiment. Un village trop petit pour lever une armée envoie une petite troupe. Sept hommes suffisent pour une expédition : vers 690, la loi du roi Ine appelait « voleurs » jusqu'à sept hommes, « bande » jusqu'à trente-cinq, « armée » au-delà ([Dooms of Ine](https://constitution.org/1-History/sech/sech_004.htm)). Un rempart protège les maisons, pas la moisson : une armée peut venir la brûler et attendre.
    - **Les querelles** (`society/feuds.ts`) : des jeunes hardis et sans bêtes vont en voler la nuit. S'ils sont surpris, il y a parfois un mort, et ses proches veulent le venger. Un chef qui veut la paix rend les bêtes et paie le sang ; sinon la rancune finit en guerre. Le vol de bétail est au cœur des plus vieux récits indo-européens ([Lincoln 1976](https://www.journals.uchicago.edu/doi/10.1086/462755)), et les Nuer réglaient un meurtre en bétail ([Evans-Pritchard 1940](https://ehrafworldcultures.yale.edu/cultures/fj22/documents/001)). On se massacrait déjà entre villages vers 5000 av. J.-C. ([Schöneck-Kilianstädten](https://pmc.ncbi.nlm.nih.gov/articles/PMC4568710)).
    - **Les nouvelles** passent de voisin en voisin : un ami commun fait connaître deux peuples qui ne se sont jamais vus.
    - Une alliance qui ne sert plus à rien (ni visites, ni échanges, ni ennemi commun) s'oublie, sans que personne la rompe.
    - Mesuré en reprenant deux parties à l'an 170, sur 20 et 30 ans : 6 et 5 armées en route, 1 et 2 batailles, des sièges, des otages, jusqu'à 10 villages soumis sur 35 tribus. Avant ces réglages, sur les mêmes années : aucune armée. La population suit à peu près la même courbe.
    - À voir : la carte « Ressources », les mines, le sel et chaque arme dans la fiche de tribu, le but de chaque guerre et qui a l'avantage, les otages, les archers, les boucliers et les chars à l'écran.
46. **Des planètes que l'on garde, une campagne habitée** (idées ajoutées après l'étape 45, avec l'accord de Mat). Les premières guerres entre villages viennent vers l'an 170, et fermer la page faisait tout perdre avant de les voir.
    - **La sauvegarde** (`core/save.ts`, `worker/shelf.ts`) : la planète s'enregistre toute seule dans le navigateur, toutes les 30 secondes et quand on quitte la page. En revenant, on la retrouve où on l'avait laissée, avec sa chronique et ses courbes. Rien n'est envoyé ailleurs.
    - La reprise est exacte : après 60 jours de plus, une planète reprise et la même jamais arrêtée sont identiques octet par octet (essayé avec 1 089 habitants : 4 Mo, 20 millisecondes pour enregistrer).
    - **Le panneau « Planètes »** remplace le bouton « Nouvelle planète » : en commencer une autre, reprendre une ancienne, en emporter une dans un fichier (du Mac au téléphone, par exemple), en effacer une. On en garde huit ; au-delà, la plus jeune laisse sa place.
    - Une planète commencée avant une mise à jour du site continue : ce qui lui manque est complété, et elle est essayée pendant huit jours avant de s'afficher.
    - **La campagne** (`society/country.ts`) : des familles entières vivent dans les fermes lointaines et les hameaux. Elles y dorment, y sèment et y élèvent leurs enfants, et reviennent au village quelques fois par an. Une ferme ou une mine vide ne donne plus rien.
    - **La guerre passe par là** : quand une armée approche, les paysans courent derrière le rempart, et la ville assiégée doit les nourrir aussi. Les assiégeants vident les fermes et les brûlent. En 431 av. J.-C., les Athéniens firent entrer femmes, enfants et mobilier dans leurs murs pendant que les Spartiates ravageaient l'Attique ([Thucydide, II, 14 et 18 à 23](https://scaife.perseus.org/library/passage/urn:cts:greekLit:tlg0003.tlg001.1st1K-eng1:2.14-2.24/text)).
    - Les révoltes ont été mesurées, pas ajoutées : sur trois parties reprises vers l'an 180, pendant 6 à 8 ans, un village s'est soulevé contre son chef et deux tribus soumises ont refusé le tribut.
    - La chronique regroupe ce qui arrive en même temps : les alliés qui entrent en guerre ensemble, les gens endettés quand ils deviennent nombreux.
    - En relief, la couleur du territoire s'efface quand on s'approche : une terre bleue ressemblait à de l'eau.
    - À voir : le panneau « Planètes », une ferme lointaine de près (ses habitants y dorment la nuit et y travaillent le jour), et ce qu'elle devient pendant un siège.
47. **L'eau que l'on conduit** (étapes 47 à 51 : Mat a demandé le 23 décembre de continuer avec d'autres améliorations et toutes les mécaniques d'une vraie civilisation). Voir `society/water.ts`.
    - **Les canaux** : une rivière proche arrose les champs si assez de bras creusent. Plus le pays est sec, plus on y gagne. Les plus vieux connus ont environ 8 000 ans ([Choga Mami](https://en.wikipedia.org/wiki/Choga_Mami)). Il faut les curer chaque année, sinon la vase les comble ; une loi peut y obliger, comme celles de Hammurabi, articles 53 à 56 ([texte](https://en.wikisource.org/wiki/Codex_Hammurabi_(King_translation))).
    - **La terre salée** : dans un pays chaud et sec, l'eau s'en va et le sel reste. Les champs blanchissent, l'orge remplace le blé, puis plus rien ne pousse ([Jacobsen et Adams 1958](https://keibi.uni-tuebingen.de/Record/KEI00116827)). Un chef prudent laisse reposer la terre, un chef avide continue.
    - **L'eau de l'autre** : par temps sec, ceux d'aval en veulent à ceux d'amont qui remplissent leurs canaux.
    - **La saleté des villes** : elle attire la fièvre et tue des nourrissons. Des égouts couverts la font reculer, comme à Mohenjo-daro ([hygiène de l'Indus](https://www.wikipedia.org/wiki/Sanitation_of_the_Indus_Valley_civilisation)).
    - **L'aqueduc** : il prend une source plus haute que la cité, si personne d'autre ne la tient. Le plus ancien pont-aqueduc de pierre encore visible est à [Jerwan](https://en.wikipedia.org/wiki/Jerwan) (703 à 690 av. J.-C.). Il suit les collines au ras du sol et ne monte sur des arches que près de la ville : l'[Aqua Marcia](https://en.wikipedia.org/wiki/Aqua_Marcia) courait surtout sous terre pendant 80 km sur 91. Un assiégeant peut le couper.
48. **Ce que chaque pays fait de mieux** (`society/goods.ts`, `render/trade.ts`) : étoffes, bière, vin, huile, encens, ivoire, plumes, tapis, miel, ambre, fourrures et lapis.
    - Chacun ne vient que de son pays, et certains villages y deviennent meilleurs que les autres. Le vin a au moins 7 900 ans ([Géorgie](https://pmc.ncbi.nlm.nih.gov/articles/PMC5715782)).
    - Ils passent de marché en marché. Personne ne fait toute la route, et tout devient plus cher en chemin : l'ambre de la Baltique arrivait à Mycènes ([Getty](https://www.getty.edu/publications/ambers/intro/11/)), le lapis d'Afghanistan à Ur ([importations d'Ur](https://www.wikipedia.org/wiki/Imports_to_Ur)). Une guerre coupe la route.
    - Une ville où l'on trouve de belles choses retient mieux ses habitants. Le vainqueur d'un siège les emporte.
49. **Partir vivre ailleurs** (`society/moving.ts`) : la faim, un pillage, un chef que l'on ne supporte plus ou l'envie de la grande ville font partir des familles, vers des gens qu'elles connaissent et qui ont du pain.
    - Elles emportent leurs savoirs, leur religion et leurs mots. À Rome, les dents de plusieurs morts montrent une enfance passée ailleurs ([Killgrove et Montgomery 2016](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC4749291/)).
    - L'étranger travaille et paie, mais n'a pas de voix, comme les [métèques](https://en.wikipedia.org/wiki/Metic) d'Athènes. Une loi peut en faire quelqu'un d'ici. Une ville pleine et inquiète ferme ses portes.
50. **Écoles, savants, éclipses** (`society/scholars.ts`, `society/eclipse.ts`).
    - Un scribe apprend à écrire à quelques enfants, pendant des années ([eduba](https://en.wikipedia.org/wiki/Eduba), [maison F de Nippour](https://isac.uchicago.edu/backtoschool)). Peu de gens savent lire : William Harris estime que l'Antiquité ne dépassait guère une personne sur dix ([Kolb 2018](https://www.hist.uzh.ch/dam/jcr:228d4a10-6769-4cf4-9d96-18d87a12db39/2018%20Kolb%20Literacy%20Results.pdf)).
    - Une cité riche nourrit des savants, qui étudient ce qui la tracasse : le ciel, les nombres, le corps ou la terre. Cela sert à semer au bon jour, bâtir plus vite, mieux soigner et trouver sa route en mer. Un jour, quelqu'un mesure le tour de la planète avec deux ombres, comme [Ératosthène](https://www.aps.org/apsnews/2006/06/eratosthenes-measures-earth). Une cité prise perd ses livres, ou les voit partir, comme vers la [bibliothèque d'Assurbanipal](https://en.wikipedia.org/wiki/Library_of_Ashurbanipal).
    - Les éclipses ont un calendrier fixe, propre à chaque planète, que l'on peut finir par deviner. Une bataille peut s'arrêter net, comme celle des Lydiens et des Mèdes ([éclipse de Thalès](https://en.wikipedia.org/wiki/Eclipse_of_Thales)).
51. **Fêtes et grands jeux** (`society/festival.ts`).
    - Le grain rentré, on danse deux soirs autour du grand feu. On se réconcilie, on se marie, et un chef généreux y gagne du respect.
    - Des villages qui s'entendent finissent par se mesurer tous les quatre ans : course, lutte, lancer, chevaux, chars et chant. Une trêve laisse passer les voyageurs ([trêve olympique](https://olympics.com/ioc/news/the-history-of-the-olympic-truce), [jeux antiques](https://en.wikipedia.org/wiki/Ancient_Olympic_Games)). Au bout de deux fois, la cité peut vouloir un stade, un hippodrome ou un cercle de lutte.
    - Mesuré en reprenant trois parties entre l'an 178 et l'an 196, sur 11 à 15 ans : 128, 102 et 119 habitants venus d'une autre tribu, des jeux arrivés à leur troisième édition dans les trois, des écoles dans les cités, et l'ivoire, les tapis et le miel échangés là où les villages vivent dans des pays différents. Quand tous les voisins font la même chose, il n'y a presque pas d'échange. La population suit la même courbe qu'avant ces étapes (1 859 habitants vers l'an 194, contre 1 887 vers l'an 196 sans elles).
    - À voir : la carte « Produits », les canaux entre les champs, les champs pâlis par le sel, un aqueduc, la ronde du soir après la moisson, et dans la fiche d'une tribu son école, ses savants, ses jeux et ceux qui sont venus y vivre.
52. **La forêt recule** (étapes 52 à 54 : suite de la même demande de Mat). Voir `society/forest.ts`.
    - Tout le monde brûle du bois, et l'on coupe d'abord au plus près. Une forêt repousse en une cinquantaine d'années ; une grande ville coupe plus vite. Autour d'elle s'ouvre une clairière de souches, visible sur la carte et en relief.
    - Sur une pente nue, la pluie emporte la terre : les récoltes baissent et la rivière déborde. Platon disait de l'Attique qu'il n'en restait que « les os d'un corps malade » ([Critias](https://gutenberg.org/cache/epub/1571/pg1571-images.html)).
    - Qui n'a plus de bois envoie des bûcherons plus loin, en achète ou se bat pour une forêt. L'Égypte faisait venir ses cèdres de Byblos ([Digital Egypt](https://www.ucl.ac.uk/museums-static/digitalegypt/foreignrelations/oldkingdom.html)).
    - Une loi peut protéger les arbres : vers 350 à 300 av. J.-C., un prêtre d'Apollon interdisait de couper du bois dans son sanctuaire, sous peine de cinquante drachmes ([inscription](https://atticinscriptions.com/inscription/Axon/350)). La forêt revient alors, et plus encore quand la ville disparaît.
53. **Les villes brûlent** (`society/cityfire.ts`) : plus les maisons sont nombreuses et serrées, plus une braise peut tout emporter.
    - Le temps sec et le vent poussent le feu. Une rivière, un puits, un aqueduc et des bras l'arrêtent. Pendant un siège, il suffit d'une flèche. En 64, Rome brûla neuf jours, et dix de ses quatorze quartiers furent touchés ([grand incendie](https://en.wikipedia.org/wiki/Great_Fire_of_Rome)).
    - Après un grand feu, un potier peut avoir l'idée des tuiles. On en couvrait déjà un toit à Lerne, vers 2400 av. J.-C. ([maison des Tuiles](https://en.wikipedia.org/wiki/House_of_the_Tiles)). Les toits passent un à un de la paille au rouge, ce qui coûte de l'argile et du bois.
    - Une loi peut écarter les maisons et garder de l'eau dans chaque rue, comme après l'incendie de Rome. Un chef généreux ouvre ses réserves, comme Néron ouvrit ses jardins et baissa le prix du grain ([Tacite, Annales, XV, 39 et 43](https://penelope.uchicago.edu/Thayer/E/roman/Texts/Tacitus/Annals/15B*.html)) ; sinon, on murmure.
54. **Les grandes histoires** (`society/epics.ts`) : quand quelqu'un qui a fait de grandes choses est mort, un poète peut en faire un chant.
    - Personne ne chante deux fois la même chose. Dans les années 1930, en Yougoslavie, Milman Parry et Albert Lord ont enregistré des chanteurs qui recomposaient leurs récits à chaque fois ([The Singer of Tales](https://en.wikipedia.org/wiki/The_Singer_of_Tales)). Ici aussi, le héros grandit avec les années et les voyages, jusqu'à avoir une déesse pour mère.
    - Un chant passe de peuple en peuple, surtout aux grands jeux : Hésiode raconte qu'il gagna un trépied à Chalcis avec un hymne ([concours](https://en.wikipedia.org/wiki/Contest_of_Homer_and_Hesiod)). Ceux qui chantent les mêmes histoires se sentent parents. Chez l'ennemi, le héros devient un brigand.
    - Un chant se perd si plus personne ne sait chanter, sauf si des scribes l'ont écrit. Il peut aussi survivre au peuple qui l'a fait naître.
    - Corrigé en passant : presque tous les adultes finissaient par savoir lire, parce que chaque artisan lettré formait des apprentis sans fin. Un maître s'arrête maintenant quand il y a assez de gens pour que le métier ne se perde pas.
    - Corrigé aussi : une mère partie à la guerre laissait derrière elle un tout-petit qui marchait à sa suite et mourait de soif. On garde maintenant les petits à la maison pendant que leur mère est loin, et celle dont l'enfant a moins de trois ans ne part plus se battre. Chez les Hadza, ce sont surtout des parents qui portent les enfants à la place de la mère, et même des gens sans lien de famille aident ([Crittenden et Marlowe, 2008](https://dx.doi.org/10.1007/s12110-008-9043-3)). En chemin entre la ferme et le village, on emporte une outre. Mesuré sur un an et demi au plus, dans trois parties : plus un seul mort de soif, contre jusqu'à une vingtaine par an avant.
    - Mesuré dans trois parties reprises entre l'an 221 et l'an 247, sur 10 à 16 ans : 22 chants composés, certains connus de dix peuples, 7 mis par écrit. Deux grands incendies : Brialbram perd 8 maisons sur 26, Gusyeis 71 sur 75 en onze jours ; un an plus tard, on y cuit des tuiles, et quatre voisins l'imitent. Les lecteurs de moins de 18 ans passent de 1 052 à 386 en quatre à six ans. La population continue de monter (3 443 à 3 642, 2 855 à 3 248, 3 543 à 3 713).
    - À voir : la clairière qui s'élargit autour d'une grande ville, une ville en feu la nuit, les toits rouges qui se multiplient, et dans la fiche d'une tribu « Ses forêts », « Ses toits » et « Ce qu'on y chante ».
55. **Le chien, la souris et le chat** (étapes 55 à 59 : suite, Mat a écrit le 23 décembre au soir « Continue avec d'autres truc »). Voir `society/companions.ts`.
    - Des loups suivent les chasseurs pour les os. Les moins farouches restent, et quelqu'un de curieux finit par garder un louveteau. Le chien de [Bonn-Oberkassel](https://en.wikipedia.org/wiki/Bonn%E2%80%93Oberkassel_dog) fut enterré avec deux personnes il y a environ [14 000 ans](https://www.universiteitleiden.nl/en/news/2018/02/emotional-bond-between-humans-and-dogs-goes-back-14000-years).
    - Un chien rabat le gibier, garde les bêtes et aboie quand des voleurs viennent la nuit. Il mange une part des réserves, et disparaît d'un village qui a trop faim.
    - Un grenier plein attire les souris, qui mangent le grain et rendent malade. Le chat vient pour elles, sans que personne l'invite : à [Chypre](https://www.sciencedaily.com/releases/2004/04/040409092827.htm), on en a enterré un à côté de quelqu'un il y a environ 9 500 ans. Les chiots se donnent entre amis, et les chats voyagent sur les bateaux.
56. **La mer disputée** (`society/piracy.ts`, `render/seafight.ts`).
    - Un port pauvre qui voit passer des navires chargés peut se mettre à les prendre. Il garde l'équipage et demande une rançon. Des pirates demandèrent vingt talents pour [César](https://www.livius.org/sources/content/plutarch/plutarchs-caesar/caesar-and-the-pirates/) ; il leur en promit cinquante, resta trente-huit jours, puis revint les faire crucifier.
    - Une cité qui vit de la mer bâtit des navires de guerre, qui coûtent beaucoup de bois. Ils escortent les marchands, font peur aux pirates, et peuvent aller brûler leur repaire.
    - Une armée qui arrive par la mer peut être arrêtée avant de débarquer, comme les Peuples de la mer à la [bataille du Delta](https://en.wikipedia.org/wiki/Battle_of_the_Delta), vers 1175 av. J.-C. On voit les deux flottes se faire face, et des navires couler.
57. **Des ponts** (`society/bridges.ts`, `world/roads.ts`).
    - Là où une route très prise passe une rivière, deux villages jettent des troncs d'une rive à l'autre. Une forte crue peut les emporter. Une cité qui a des charrettes et de la pierre bâtit une arche : celle d'[Arkadiko](https://en.wikipedia.org/wiki/Arkadiko_Bridge), vers 1300 à 1190 av. J.-C., était assez large pour les chars, et on y passe encore.
    - Un pont sert aussi à l'ennemi. Quand une armée approche, on peut le couper, et elle perd des jours à chercher un gué.
    - Les chemins longent maintenant l'eau sans marcher dedans, et passent les rivières tout droit, là où le pont est posé. Les armées suivent les routes.
58. **Deux camps dans la ville** (`society/factions.ts`).
    - Dans une ville, les mécontents se rangent derrière quelqu'un : un rival connu et ambitieux, d'autant plus suivi que la ville est grande, que des gens doivent du grain ou qu'un malheur vient d'arriver.
    - Cela peut finir par une réconciliation, un bannissement, ou des combats autour de barricades. À [Corcyre](https://klio.uoregon.edu/tx/gr/corcyra.htm), en 427 av. J.-C., chaque camp promit la liberté aux captifs et appela une puissance étrangère, et des maisons brûlèrent.
    - Là où les citoyens votent, chacun écrit un nom sur un tesson, et celui qui sort le plus souvent part dix ans sans perdre ses biens ([ostracisme](https://www.worldhistory.org/Ostracism)).
    - Un banni vit chez un voisin et rêve de rentrer. Il peut revenir avec une armée ennemie et se faire ouvrir une porte la nuit, comme [Hippias](https://en.wikipedia.org/wiki/Hippias_(tyrant)) guida les Perses à Marathon vingt ans après son départ.
59. **Replanter** (question de Mat, le même soir : « On a des personnes qui replante ? »). Voir `society/planting.ts`.
    - Personne n'y pense tant que le bois est à portée de main. L'idée vient à une personne âgée qui a vu la forêt reculer, qui sait semer, et dont le village mange à sa faim. Elle ne verra pas ces arbres grands.
    - À l'automne et au printemps, quelques habitants partent chaque jour planter derrière les derniers champs. Les arbres reviennent plus vite autour du village, et la terre tient mieux sur les pentes. Caton conseillait des ormes et des peupliers au bord des champs et des routes, et des boutures de peuplier au bord de l'eau ([De l'agriculture, 3 et 6](https://penelope.uchicago.edu/Thayer/E/Roman/Texts/Cato/De_Agricultura/A*.html)).
    - L'habitude passe d'un village ami à l'autre, et se perd quand on a trop faim.
    - Corrigé en mesurant : les jeunes arbres étaient si loin que ceux qui partaient planter n'arrivaient jamais. On traverse maintenant son village et ses champs en deux ou trois heures.
    - Mesuré pour les étapes 55 à 59, dans trois parties reprises entre l'an 231 et l'an 260, sur 6 à 9 ans : des chiens chez 13 à 43 tribus, des chats chez 9 à 38, 10 à 44 ponts debout, 2 à 6 navires de guerre, 4 ou 5 villages qui replantent. Un navire pris en mer, sa voyageuse rendue au bout de 38 jours contre 21 mesures de grain, puis des pirates arrêtés par une escorte. Une ville où les citoyens ont voté l'exil d'un rival. Dans un essai précédent, un banni est revenu avec l'armée ennemie et a fait ouvrir une porte la nuit. La population monte comme avant (3 642 à 4 103, 3 248 à 3 853, 3 713 à 4 179).
    - À voir : les ponts sur les rivières, un port quand deux flottes se battent, les barricades autour de la place quand une ville se déchire, les gens qui plantent au printemps, et dans la fiche d'une tribu ses bêtes, ses navires, ses ponts, ses deux camps et ses plantations.

60. **De vraies durées de vie** (demande de Mat du 24/12 : une analyse critique du jeu, puis les corrections). Voir `society/lifespan.ts`.
    - Avant, personne ne dépassait 55 ans : aucun ancien, aucune grand-mère. Or, chez les chasseurs-cueilleurs étudiés, qui atteint l'âge adulte vit souvent jusque vers 70 ans, et l'espérance de vie est basse surtout parce que beaucoup de petits meurent ([Gurven et Kaplan, 2007](https://gurven.anth.ucsb.edu/sites/secure.lsit.ucsb.edu.anth.d7_gurven/files/sitefiles/papers/GurvenKaplan2007pdr.pdf)).
    - Le risque de mourir suit maintenant cette courbe. Un orphelin risque plus, un petit dont la grand-mère vit au camp risque moins ([Sear et Mace, 2008](https://hraf.yale.edu/ehc/documents/1074)). Une naissance peut coûter la vie à la mère. Les anciens enseignent et racontent mieux que les autres.
    - Les âges se suivent mieux : une tribu qui a la roue et des canaux ne reste plus au Mésolithique faute d'un seul savoir.
    - Mesuré sur deux parties de 75 et 85 ans : âge moyen à la mort de 20 à 24 ans avant, 31 à 33 ans après ; 39 % des morts ont moins de 5 ans, environ un quart ont plus de 60 ans. La population monte toujours.
61. **Le carnet et le souffle** (`society/deeds.ts`, `ui/carnet.ts`). Des dizaines de pages à remplir, de la première pierre taillée à l'empire. Chaque page donne un souffle, dix années aussi. La page retient, d'une planète à l'autre, ce que l'on a déjà vu et en quel an au plus tôt. Le carnet ne touche jamais au hasard de la partie.
62. **Agir sur la nature** (`society/powers.ts`, `ui/powers-bar.ts`). Pluie, troupeaux, guérison, rêve, signe de paix, foudre, sécheresse, grand froid : on choisit, on touche l'endroit, cela coûte du souffle. On n'agit jamais sur les gens : la foudre peut donner le feu à une tribu, mais c'est elle qui le garde ou non, et le rêve ne fait trouver qu'une chose que la tribu était prête à comprendre. Sans y toucher, une planète vit seule comme avant.
63. **Le mode cinéma** (`ui/director.ts`, `render/flight.ts`). Le temps file vu de haut, ralentit quand il se passe quelque chose, et la caméra descend voir les gens. Toutes les caméras volent maintenant d'un lieu à l'autre au lieu de sauter ([van Wijk et Nuij, 2003](https://typeset.io/pdf/smooth-and-efficient-zooming-and-panning-339ds7zmn1.pdf)).
64. **Des menus plus clairs.** Une carte illustrée pour chaque grand moment, une fiche de tribu en cinq onglets avec portraits, une chronique par année, tous les réglages dans un panneau, un seul bouton pour les cartes (monnaies, religions et produits n'y apparaissent que lorsqu'il y en a). Sur téléphone, le reste passe dans un menu.
65. **La planète vue de loin.** Mer sans reflets blancs, hauts-fonds adoucis, nuages plus fins et absents des cartes à thème, pluie seulement quand on descend. Une nouvelle planète s'ouvre en entier, puis la caméra rejoint le premier camp.

### Le Moyen Âge (demande de Mat du 25/12)

Recherches et plan complet, étapes 66 à 74 : [Moyen Âge : recherches et plan](https://claude.ai/artifact/YDj3LBicuJGXuRVDBQKTUu). Comme pour l'Antiquité, rien n'est écrit d'avance : le jeu reconnaît les formes quand elles apparaissent.

66. **Rois, ducs et comtes** (`society/crown.ts`). Mat demandait si un royaume pouvait avoir des duchés : oui.
    - Un roi qui a plus de trois vassaux directs ne peut plus tous les entendre. Il confie ceux d'une région à un seigneur sûr : c'est un duché (deux vassaux ou plus) ou un comté (un vassal, ou une ville). Le roi souffle, mais le duc devient fort, et ses vassaux le suivent d'abord lui. Au XIe siècle, en France, les pouvoirs se sont [émiettés](https://courses.lumenlearning.com/suny-worldhistory/chapter/feudalism/) de cette façon.
    - Le rang se lit dans les liens et change avec eux. On dit alors le roi, la duchesse, le comte, la dame.
    - Un seigneur mort sans famille rend sa terre au roi, et l'héritier paie pour la garder ([fief](https://en.wikipedia.org/wiki/Fief)). Qui trahit et perd la guerre perd aussi ses vassaux, comme Jean d'Angleterre perdit la Normandie en [1204](https://en.wikipedia.org/wiki/Crown_lands_of_France).
    - Les enfants d'un roi se partagent d'abord son royaume, comme à [Verdun en 843](https://en.wikipedia.org/wiki/Treaty_of_Verdun). Une famille qui s'en souvient finit par tout laisser à un seul. Les autres reçoivent une terre ([apanage](https://en.wikipedia.org/wiki/Appanage)), ou prennent les armes avec un seigneur mécontent.
    - Une cité où l'on vote n'a ni duc ni roi : elle peut entrer dans le Moyen Âge à sa façon.
67. **Labourer autrement** (`society/plough.ts`).
    - La charrue lourde retourne les terres humides, et n'apporte rien ailleurs. Au Danemark, les pays d'argile se sont couverts de villes [après l'an mil](https://ideas.repec.org/p/hes/wpaper/0070.html). Il faut du fer et des bœufs.
    - Le [collier d'épaule](https://en.wikipedia.org/wiki/Horse_collar) laisse le cheval tirer sans s'étrangler. Les [trois champs](https://en.wikipedia.org/wiki/Three-field_system) ne marchent que là où il pleut l'été.
    - L'âge « Moyen Âge » demande le fer, deux savoirs de la terre ou de l'eau, et une terre tenue par serment (ou une cité sans chef qui en commande d'autres). L'ampleur des récoltes est un choix du jeu.
    - À voir : la carte « Royaumes » (une couleur par royaume, une nuance par grand vassal), et dans la fiche d'une tribu son rang, ses grands vassaux et la façon dont la couronne se transmet.

68. **Châteaux et chevaliers** (`society/castles.ts`, dessins dans `render/monument-shapes.ts`). Un rempart antique protège une cité ; un château protège une famille. C'est ce que le Moyen Âge a de nouveau.
    - **L'hommage** (`society/lords.ts`) : un serment de dix ans ou plus devient un fief qui passe aux enfants. Sans lui, aucune partie laissée libre n'arrivait aux châteaux.
    - **Mesuré** sur trois planètes laissées libres jusque vers l'an 180 : sur deux d'entre elles, premier château en l'an 177 et 179, serfs en 177 et 180 ; la troisième a une grande cité libre, sans vassaux. Peste, tournois et canons n'ont été vus que dans des scènes préparées.
    - Un seigneur qui tient sa terre d'un serment (ou un roi qui en reçoit) et qui a peur (guerre, vassaux ou paysans en colère, voisin qui vient de bâtir le sien) fait lever une **motte** en quelques semaines, puis, des années plus tard, un château qui dure. Onze formes selon le pays : donjon, brique, double enceinte, murs plissés de la steppe, tour à étages, tours de terre, coupoles, nid d'aigle… Les paysans y donnent des journées, et cela les fâche.
    - Le village peut tomber sans que le château tombe : le vainqueur pille et s'en va, il ne règne pas. Une tour de bois, elle, brûle souvent. Un vassal qui a un château obéit moins ; une révolte y réussit moins.
    - **Chevaliers** : une terre, un cheval, une cuirasse. Ils s'exercent autour du village et partent en tête. L'enfant d'un chevalier est écuyer de 14 à 20 ans, puis adoubé si la terre peut en nourrir un de plus.
    - **Quarante jours** : passé ce délai, le vassal rentre chez lui, même au milieu d'un siège, sauf si son suzerain paie.
    - **Rançon** : un chevalier à terre n'est pas tué. On le garde à table, on écrit aux siens ; faute d'argent pendant cinq ans, il part sur parole.

69. **Les armes du Moyen Âge** (`society/arms.ts`, `society/war.ts`).
    - **Arbalète** : lente, mais elle traverse le bouclier et la cotte, et un mois suffit pour apprendre. La première fois qu'un inconnu à pied abat un chevalier, les seigneurs crient à la honte.
    - **Cotte de mailles** : presque aucune lame ne passe. Elle coûte un hiver de forge.
    - **Piquiers** : l'idée ne vient qu'à des gens à pied qui voient arriver des chevaliers. Devant une haie de piques, les chevaux s'arrêtent.
    - **Trébuchet** : monté devant le rempart en une semaine, avec les arbres du pays. Le mur s'écroule en deux mois au lieu de tenir une saison, et les châteaux de pierre ne sont plus sûrs.
    - Qui a des chevaliers ne fait plus de chars.

70. **Des villes sur la terre d'un autre** (`society/charter.ts`, `society/works.ts`).
    - **Moulin à vent** : pas besoin de rivière. Sur pivot, en tour, ou à nattes debout entre deux murs, selon le pays. Il est au seigneur, et l'on paie pour y moudre.
    - **Charte** : une ville achète par écrit le droit de se gouverner, ou l'arrache. Un vainqueur peut la déchirer. Un serf qui s'y cache un an et un jour est libre.
    - **Guildes** : même prix, même qualité, sept ans d'apprentissage, et pas trop de maîtres.
    - **Foires** de deux semaines là où trois routes se croisent, puis **lettres de change**. **Beffroi**, tour du tambour ou tour du crieur.
71. **La foi, un pouvoir à côté des rois** (`society/cloister.ts`).
    - **Monastères** : on y défriche, on y recopie, on y garde du grain pour les affamés. Un par pays : cloître, coupole blanche, cloches de pierre, murs accrochés à la pente.
    - **Grands sanctuaires**, huit formes, une génération de chantier. **Reliques**, pèlerins sur les routes, reliques volées par le vainqueur.
    - **Paix jurée** entre gens de même foi (Charroux, 989), et **exclusion** de qui la viole : ses vassaux ne lui doivent plus rien, jusqu'à ce qu'il vienne pieds nus.
    - **Universités** : école, ville libre et livres.
72. **Ceux qui prient, ceux qui se battent, ceux qui travaillent** (`society/estates.ts`, `society/chivalry.ts`).
    - **Serfs** : la peur des pillards fait donner son champ au seigneur. Des journées dues, des enfants attachés aussi. Les captifs deviennent serfs.
    - **Duel** de deux champions plutôt qu'une guerre ; **tournois** de six jours dans un pré clos, avec tribune, tentes et spectateurs.
73. **La grande peste et ce qui vient après** (`society/plague.ts`).
    - Elle ne naît que dans un monde de villes et de marchands, et suit leurs routes, leurs foires, leurs navires et leurs armées. Un malade sur deux meurt ; une ville frappée perd autour d'un tiers de ses habitants, comme l'Europe entre [1347 et 1351](https://en.wikipedia.org/wiki/Black_Death). Qui en guérit ne la reprend plus : elle revient chercher les enfants.
    - Processions, fosse commune ou bûcher, voisins accusés, danse des morts sur un mur. Qui l'a déjà vue ferme ses portes quarante jours : la **quarantaine**.
    - Ensuite, les bras manquent : on libère les serfs, ou l'on fait une loi pour l'empêcher. Alors les fourches montent au château. Le plus souvent, elles perdent.
    - **Pluies sans fin** (1315) : le grain pourrit debout, et la famine est reconnue quand elle dure.
74. **La fin du Moyen Âge** (`society/diet.ts`, `society/arms.ts`, `society/castles.ts`).
    - **Assemblée du royaume** quand le roi manque d'argent : prêtres, seigneurs et villes. Elle accorde, refuse, ou fait signer à la couronne ce qu'elle n'a plus le droit de faire (1215).
    - Un impôt qui revient chaque année paie des **soldats toute l'année**. Sans solde, ils se servent chez les gens.
    - **Poudre** : bâtons à feu, et canons en batterie derrière des paniers de terre. Un rempart tombe en quelques jours, un château de pierre ne protège presque plus. Les villes répondent par des murs bas et en étoile.
75. **Des bâtiments qui s'améliorent, et ceux du Moyen Âge** (`society/upgrades.ts`, `society/suburb.ts`, `render/town-shapes.ts`, `render/suburb-shapes.ts`). Demande de Mat du 25/12.
    - Une ville ne change plus d'un coup : on refait **une maison à la fois**. Quand le rempart serre, on ajoute des [étages](https://en.wikipedia.org/wiki/Jettying) qui logent plus de monde ; un marchand riche se bâtit un hôtel. Refaire toute une ville prend une génération.
    - Après les arbalètes et les trébuchets, on refait le mur en **muraille à tours**, avec une vraie porte ; après les canons, en murs bas et en étoile. Les rues se pavent (Paris, [vers 1186](https://fr.wikisource.org/wiki/Dictionnaire_raisonn%C3%A9_de_l%E2%80%99architecture_fran%C3%A7aise_du_XIe_au_XVIe_si%C3%A8cle/Pavage)). Le grenier devient une grande grange, la maison du seigneur un logis.
    - La roue du moulin soulève des **marteaux** pour fouler le drap et battre le fer ([Lucas, 2005](https://muse.jhu.edu/journals/technology_and_culture/v046/46.1lucas.pdf)).
    - Hors les murs : halle, hospice (les [102 hôpitaux](https://en.wikipedia.org/wiki/Arogayasala) de Jayavarman VII, l'Hôtel-Dieu, les bimaristans), bains, collège, relais, colombier, maison des guildes. Chacun a son effet, et sa forme selon le pays.
    - Personne ne les commande : ils viennent d'un manque, d'une peste, de la pluie sur le drap, de la richesse, et il faut le savoir, les bras et les matériaux.
76. **La cour et la rue** (`society/court.ts`, `render/crest.ts`). Demande de Mat du 25/12 : « Continue d'alimenter ».
    - **Blasons** : sous un casque fermé, on ne se reconnaît plus, alors chaque maison peint un signe sur ses boucliers ([origine au 12e siècle](https://www.worldhistory.org/Medieval_Heraldry/)). Elle le choisit d'après ce qu'elle a : une tour, un port, des bêtes. Un vassal reprend souvent celui de son seigneur, avec une marque en plus. Une bannière flotte près de la porte.
    - **Chasse** : le seigneur garde une forêt pour lui. Le gibier y revient, la colère aussi, et qui y prend un lièvre un jour de faim est battu.
    - **Guet et couvre-feu** : une cloche dit de [couvrir les braises](https://www.slate.fr/story/199269/couvre-feu-histoire-confinement-nocturne), et des habitants marchent la nuit avec une lanterne, chacun son tour. Le feu prend moins souvent.
    - **Carnaval** : on couronne un pauvre pour rire, et la colère s'use. Quand il y en a trop, la fête tourne mal, comme à [Romans en 1580](https://content.time.com/time/magazine/article/0,9171,923887,00.html).
    - **Ce qui n'arrivait jamais** : loin des prairies, aucun royaume n'avait de chevaux, donc ni chevaliers ni tournois. On s'y bat maintenant à pied, en armure, et le tournoi devient une mêlée. Un relais n'a plus besoin de la roue : les [tambos](https://en.wikipedia.org/wiki/Tambo_(Incan_structure)) des Incas servaient des porteurs. La peste peut naître dès cinq peuples reliés, au lieu de sept.
    - **Défaut corrigé** : une personne frappée à mort pouvait se remettre dans l'heure en mangeant, ou grâce à un guérisseur. La peste annonçait donc des centaines de morts alors que la ville restait pleine.
    - **Vitesse** : la recherche des voisins, des élèves et des rencontres coûte moins, et au-delà de 1 800 habitants chacun vit six heures d'un coup au lieu de quatre. Comparé sur un an et demi depuis la même planète : même population, mêmes besoins.
77. **Hors la loi, ligues et inventions** (`society/outlaws.ts`, `society/hansa.ts`, `society/friars.ts`). Demande de Mat du 25/12 : « Il faudrait en rajouter encore plus ».
    - **Bandes de la forêt** : qui fuit le juge, l'impôt ou une dette part la nuit avec quelques autres ([les Folville](https://en.wikipedia.org/wiki/Folville_gang), [les Coterel](https://en.wikipedia.org/wiki/Coterel_gang)). On les craint ou on les nourrit ; on les pend, ou on leur pardonne contre une guerre.
    - **Seigneurs brigands et ligues de villes** : un [péage forcé](https://en.wikipedia.org/wiki/Robber_baron_(feudalism)) sous un château, et des villes qui se jurent aide, comme la [ligue du Rhin](https://en.wikipedia.org/wiki/Rhine_league).
    - **Pieds nus sur la place** : un prêcheur pauvre devient un ordre mendiant si le pouvoir le laisse faire, une hérésie si on le fait taire ([Pierre Valdo](https://www.wikipedia.org/wiki/Peter_Waldo), [les Pauvres catholiques](https://en.wikipedia.org/wiki/Poor_Catholics)).
    - **Boussole, lunettes, horloge, imprimerie** : chacune change la mer, l'étude ou l'école. La tour à eau vient de [Su Song](https://www.wikipedia.org/wiki/Su_Song), les planches gravées de [l'Asie de l'Est](https://www.wikipedia.org/wiki/History_of_printing_in_East_Asia).
78. **Pas de métier sans son atelier** (`society/workshops.ts`). Demande de Mat du 25/12 : à partir d'une époque, il faut le bon bâtiment pour produire.
    - Avant cette époque, rien ne change : on polit la pierre, on cuit les pots dans un feu de branches, on tisse le soir.
    - **Forge** (dès le cuivre) : sans elle, ni outils ni armes de métal, le forgeron retourne à la pierre. **Tannerie** (dès le bronze) : pas de cuirasses sans elle. **Armurerie** : mailles et arbalètes. **Fonderie** : canons et bâtons à feu ; les fondeurs de cloches faisaient souvent [d'autres métiers du métal, dont les armes à feu](https://en.wikipedia.org/wiki/Bellfounding), et moulaient dans une fosse.
    - **Four de potier** (dès le tour), **tissage** et **brasserie** (dans une cité qui a le fer) : sans eux, il reste 35 à 40 % de la production. À la fin du Moyen Âge, la bière passe [de la maison à des ateliers de huit à dix personnes](https://en.wikipedia.org/wiki/History_of_beer).
    - Un incendie ou un pillage peut arrêter un atelier jusqu'à ce qu'on le rebâtisse. Durées et parts sont des choix du jeu.
    - La forge, le four et la tannerie n'étaient que des dessins, présents d'un coup. On les voit maintenant monter, et chaque façon de bâtir a les siens. Une petite ville serrée peut manquer de place pour les montrer tous.
    - Une planète d'avant ces règles garde les ateliers des métiers qu'elle connaissait déjà.
79. **Ceux qui passent** (`society/roamers.ts`). Demande de Mat du 25/12 : ajouter le plus de choses possible.
    - **Grands voyageurs** : quelqu'un de curieux suit des marchands et marche vraiment de ville en ville, quelques mois dans chacune. Au retour, il rapporte ce qu'il a appris et dicte un livre ([la Rihla d'Ibn Battûta](https://wikipedia.com/wiki/The_Rihla)). **Troubadours** : de cour en cour, avec les chants de leur tribu.
    - **Mystères** : au début de l'été, les guildes d'une ville jouent sur des chariots, devant la porte ([York](https://en.wikipedia.org/wiki/York_Mystery_Plays)). Le toit des chariots est celui du pays.
    - **Alchimiste** : payé par un seigneur, il ne trouve jamais d'or, mais parfois l'eau-de-vie, ou la poudre à ses dépens. **Lépreux** : une cloche, une vie hors de la porte, puis [une maison à eux](https://blog.nationalarchives.gov.uk/living-with-leprosy-in-late-medieval-england).
80. **Autour du trône** (`society/throne.ts`).
    - **Enfant roi** : un régent gouverne jusqu'à ses 18 ans, puis rend la couronne ou non, selon son caractère ([Édouard V](https://en.wikipedia.com/wiki/Edward_V)).
    - **Banques** : elles prêtent aux princes, et un prince qui ne rend rien les ruine ([les Bardi](https://en.wikipedia.org/wiki/Compagnia_dei_Bardi)).
    - **Justice** : [le fer rouge](https://en.wikipedia.org/wiki/Trial_by_ordeal), puis douze voisins qui jurent. **Bouffon** : il peut faire baisser l'impôt, ou perdre sa place.
    - **Relique volée** : les villes de même foi peuvent partir ensemble la reprendre.
    - Nouveaux bâtiments, deux formes chacun selon le pays : maison des lépreux, banque, tour de l'alchimiste. Durées et chances sont des choix du jeu.
81. **Ce qui se dit à voix basse** (`society/intrigue.ts`). Demande de Mat du 25/12 : « Continue ».
    - **Ambassadeurs** : ils marchent jusqu'à l'autre cour avec des cadeaux, bien reçus ou humiliés selon l'hôte et le passé. **Espions** : des mois chez le voisin pour rapporter un savoir, comme [les moines aux œufs de vers à soie](https://en.wikipedia.org/wiki/Smuggling_of_silkworm_eggs_into_the_East_Roman_Empire), ou la corde.
    - **Complots** : une personne ambitieuse, des amis recrutés un par un, des langues trop longues. Poison, pardon ou exécution. Ensuite, un **goûteur** mange avant le prince.
82. **La table et la terre** (`society/table.ts`).
    - **Vignes** : des années avant de boire, un gel de printemps qui en détruit une partie, une cuve devant la porte à la vendange. **Tavernes** : une personne sur cinq y passe la soirée.
    - **Poisson gardé** au sel ou à la fumée dans les ports, ouvert quand le grain manque.
    - **Grand compte** : un roi fait compter ses terres, une fois par règne ([le Domesday Book](https://EN.wikipedia.com/wiki/Domesday)).
    - Défaut corrigé : une ville de plaine très basse (moins de 12 m) n'avait ni champs, ni fermes, ni ateliers dessinés autour d'elle. Les villes serrées cherchent aussi un peu plus loin.
83. **Un premier lot de confort** (choix de Mat du 25/12, après la revue des meilleurs ajouts).
    - **Enfants morts de soif** : deux causes trouvées dans `agents/people.ts` (une mère ni assez près pour porter, ni assez loin pour confier son enfant ; un village plus petit que la vraie ville), et une troisième dans `mind/decide.ts` (un petit dormait « contre sa mère » alors qu'elle était ailleurs).
    - **Noms courts et surnoms** (`society/nicknames.ts`) : on naît avec un nom court, et la vie en ajoute un autre (une cicatrice, un exploit, un métier, un caractère). Aucun hasard de la partie n'est utilisé.
    - **Départs tout prêts** (`ui/starts.ts`, `public/planetes/`) : trois planètes laissées seules 130 à 220 ans, à reprendre là où elles en sont. `npm run planetes` en fabrique d'autres. « Nouvelle planète » part toujours de l'an 1.
    - **Application** : installable sur Android, et jouable sans réseau après la première visite (`src/sw.js`, écrit par `vite.config.ts` à chaque version).
    - Une carte de grand moment ne s'affiche plus quand il n'y a rien de grand à dire.
84. **Une vraie vitesse sur les planètes peuplées**. Dans une tribu nombreuse que rien ne presse, chacun vit sa journée d'un coup (`morningCalls` et `dailyRound` dans `agents/people.ts`) : 24 heures de besoins, 11 heures de travail. Une tribu sans réserves, assiégée ou en fuite vit toujours heure par heure : lui donner des journées entières l'affamait. Mesuré à 1 557 habitants : 12 à 13 s de calcul par année simulée, contre 35 à 55 s avant.
85. **Le son** (`ui/sound.ts`, ce que l'on entend : `ui/ears.ts`). Tout est fabriqué par l'appareil, sans aucun fichier : mer, rivière, vent, pluie, feu, voix, grillons, bêtes, marteaux, et un air propre à chaque peuple. Il ne commence qu'après un premier geste, et se coupe avec la touche M.
86. **Suivre une famille** (`society/house.ts`, `ui/family.ts`) : on choisit quelqu'un, l'arbre de sa famille se dessine, des cœurs la montrent sur la carte, et la caméra passe d'une génération à l'autre.
87. **Le film de la planète** (`society/reel.ts`, `ui/film.ts`) : une image par an est gardée (deux ou trois mille octets). Le film les rejoue en une minute au plus et un peu, choisit ce qu'il raconte (`storyboard`), va voir le peuple dont il parle (`flightPath`), et peut être gardé en vidéo.
88. **Un âge de glace** (`climate/iceage.ts`) : quarante ans de froid, un peu à l'équateur et beaucoup aux pôles, comme au [dernier maximum glaciaire](https://fr.wikipedia.org/wiki/Dernier_maximum_glaciaire). La neige ne fond plus, la mer gèle, il pleut un tiers de moins, des gelées noircissent les champs. Il en vient un tout seul une fois sur trois par tranche de 140 ans, jamais avant l'an 140 ; un pouvoir l'appelle, ou amène le dégel. Durée et force sont des choix du jeu.
89. **Des défis** (`society/trials.ts`, `ui/trials.ts`) : six choses à réussir, toujours sur les mêmes planètes, avec les seuls pouvoirs sur la nature et un souffle plein au départ. Trois médailles chacun, gardées sur l'appareil. Les seuils sont réglés sur des parties témoins : ne toucher à rien ne donne pas de médaille. Dans les défis de paix, le jeu s'arrête quand une guerre éclate, pour laisser le temps d'agir.

Étape 14 (simuler les foules en groupe) : faite en partie par les tours plus longs de l'étape 35. Le reste attendra des cités bien plus grandes.

### La Renaissance et les grandes découvertes (demande de Mat du 25/12)

Un dixième âge. Recherches et notes : [Renaissance et grandes découvertes](https://claude.ai/artifact/MQu3e2Gu8TFfNzSZAeuMk1). Rien n'a de date ni de pays : tout dépend de ce que les gens savent, possèdent et veulent. Les durées et les chances sont des choix du jeu.

90. **L'âge et ses savoirs** (`mind/inventions.ts`) : arquebuse, feu roulant, platine à rouet, mousquet, caravelle, sabords, perspective, longue-vue. On y entre avec des arquebuses ou des caravelles, l'imprimerie, et deux savoirs parmi les lunettes, l'horloge, la boussole et la perspective.
91. **Les armes à feu** (`society/arms.ts`, `society/firearms.ts`). [L'arquebuse](https://en.wikipedia.org/wiki/Arquebus) s'apprend en quelques semaines : elle remplace l'arbalète, le mousquet perce tout, le pistolet va aux cavaliers. Les chevaliers rangent leur armure, un roi qui a des canons est mieux obéi. Canons et bâtons à feu peuvent se couler en bronze quand le fer manque.
92. **Les forts en étoile** (`society/castles.ts`, `render/village.ts`). Contre les canons, [des murs bas, épais, en pointes](https://acoup.blog/2021/12/17/collections-fortification-part-iv-french-guns-and-italian-lines/), avec fossé et ouvrages avancés. On ne les prend qu'avec des mois de tranchées.
93. **Les expéditions** (`society/voyages.ts`). De vrais habitants embarquent, avec leurs vivres. Tempête, [scorbut](https://www.usni.org/magazines/naval-history/2021/february/finding-cure-scurvy) après 45 jours sans rien de frais, mutinerie, terres à nommer, peuples à rencontrer, tour du monde, ou aucun retour.
    - **Monde connu** (`render/chart.ts`) : une carte de parchemin où n'est dessiné que ce que quelqu'un a vu. Les cartes se copient, se vendent et s'impriment.
    - Caravelles et [galions](https://www.worldhistory.org/Galleon/) dessinés en 2D et en relief.
94. **L'échange entre les mondes** (`society/exchange.ts`). [Plantes nouvelles](https://www.kellogg.northwestern.edu/faculty/qian/resources/NunnQianJEP.pdf) qui nourrissent plus de monde, écorce contre la fièvre, [prix qui montent](https://en.wikipedia.org/wiki/Price_revolution) avec l'argent lointain, [compagnies](https://www.worldhistory.org/Dutch_East_India_Company), comptoirs, colonies. Le métal qui manque aux forges peut venir de l'autre rive. Un peuple resté à part perd une grande partie des siens, de maladies qu'il n'avait jamais rencontrées : la chronique le dit comme un malheur.
95. **Mécènes et artistes** (`society/patrons.ts`) : maîtres, élèves, œuvres signées qui ont chacune leur sujet, statues dans la ville, théâtre. Palais, scène et observatoire ont trois formes selon le pays.
96. **Les idées** (`society/reform.ts`) : la longue-vue, la Terre qui tourne, le procès ; puis [la page imprimée](https://www.worldhistory.org/article/1632/the-printing-revolution-in-renaissance-europe/) qui coupe une foi en deux, les nuits d'émeute, l'exil ou l'édit de tolérance. Fois inventées, aucune religion réelle.
97. **Autour** : fiche de tribu, seize pages de carnet, luth, et un quatrième départ tout prêt, « Le temps des caravelles » (an 236).
    - Défauts corrigés en regardant : dans une ville du bord de mer, des bâtiments se posaient au milieu de l'eau (ils reviennent au sec tout seuls sur les planètes déjà commencées), et les navires s'amarraient dans les rues quand la ville avait grandi.

### Du siècle des sciences à l'âge des étoiles (mission de Mat du 25/12, 21 h 47 UTC)

Sept âges de plus, et un moteur piloté par des tableaux (`src/modern/`) : 99 technologies, 47 bâtiments, 36 métiers, 21 matières. Les chiffres sont des choix du jeu. Rien n'a de date : tout dépend de ce qu'une ville sait, possède, et de ce qui la presse.

98. **Le moteur** (`modern/ids.ts`, `techs.ts`, `edifices.ts`, `crafts.ts`, `recipes.ts`, `stuff.ts`). Chaque ligne de tableau dit ce qu'il faut (savoirs, bâtiment, matières) et ce que cela donne. Ajouter une technologie ou un métier, c'est ajouter une ligne : un test vérifie que tout se tient. Tout ce qu'une tribu en retient est dans un seul champ (`tribe.modern`, voir `state.ts`), qu'une vieille planète ajoute en s'ouvrant.
99. **Chercher, trouver, copier, adopter** (`research.ts`, `needs.ts`, `eras.ts`). Une mine noyée pousse à chercher une pompe, une guerre un fusil. Une idée voyage par les livres, le commerce, la conquête, les étudiants partis à l'étranger (`abroad.ts`). Savoir n'est pas utiliser : chaque technologie entre peu à peu dans la vie. Il y a des pionniers, des copieurs, des villes qui refusent.
100. **L'usine et ce qu'elle mange** (`industry.ts`, `yards.ts`, `seams.ts`). De vrais habitants y travaillent. Pas de charbon, pas de fonte ; pas de fonte, pas de rails. Marchés, salaires, grèves, crises, dettes, impôts, bâtiments qui s'usent, brûlent et se réparent. Charbon, pétrole et uranium ont leurs veines.
101. **Ce que cela change pour les gens** (`life.ts`, `oldjobs.ts`, `words.ts`). On mange mieux, on meurt moins, on fait moins d'enfants, on respire plus mal. L'école remplace le champ, puis l'enfant quitte l'usine. Les vieux métiers s'éteignent un par un. Chacun a sa maison, y dort la nuit et sort le jour (`render/streets.ts`).
102. **Ce qui relie les villes** (`lines.ts`, `tracks.ts`, `worldwide.ts`) : voies ferrées, télégraphe, autoroutes, vapeurs, avions, sur la carte et en relief.
103. **La guerre moderne** (`army.ts`, `warfare.ts`, `render/modern-war.ts`) : uniformes, tranchées, chars, raids, navires de fer, bombe, et la peur qu'elle fait.
104. **Qui commande** (`regimes.ts`, `programs.ts`, `rights.ts`) : parlements, républiques, dictatures, partis, élections. Une ville choisit où va son argent. Six lois naissent de torts vécus : enfants à l'usine, heures, voix, air, route, retraite.
105. **Aujourd'hui** (`today.ts`, `feats.ts`, `farewell.ts`, `renown.ts`) : virus et confinement, canicules, digues, accord pour le ciel, exploits (premier vol, premier pas), villes connues pour ce qu'elles font, et tout ce qui finit (remparts, serfs, veilleurs, léproseries).
106. **Les villes** (`society/stature.ts`, `render/quarters.ts`, `render/town-shapes.ts`) : du camp à la ville-monde, quartiers nommés, immeubles puis tours au centre, faubourgs, fumées, fenêtres allumées.
107. **L'écran « Savoirs »** (`ui/lore/`) : arbre des techniques, encyclopédie (bâtiments, métiers, matières, pouvoir), économie d'une ville, peuples côte à côte, frise des premières fois.
108. **Un cinquième départ tout prêt**, « Le temps de la vapeur » (an 271).
    - Défauts trouvés en mesurant : une ville de 2 250 habitants n'avait que 312 employés (les services embauchent maintenant les bras libres) ; les usines vidaient les fermes ; la peste tuait 632 personnes en plein âge atomique ; les sécheresses étaient racontées ville par ville.
    - En partie libre (graine 77, ans 278 à 295) : les six lois sont votées d'elles-mêmes, la retraite en dernier (an 292).
109. **Des tribus aux pays** (`events/nations.ts`). Depuis les usines, la chronique, les fiches, les courbes et les batailles disent « Tartur » et non plus « la tribu Bialial ». Ce qui est déjà écrit dans l'histoire garde les mots de son temps. Deux villes ne portent plus le même nom.
110. **Vitesse**. Rencontres rangées par carreaux, liste des vivants, flammes et braises distinguées : 102 à 70 s de calcul par année simulée avec 7 600 habitants (mesuré ici). La carte 2D recopie les ombres, et peint moins finement quand l'appareil peine (`render/sharpness.ts`), puis revient au plus fin.
111. **On s'habille comme son époque** (`render/wear.ts`) : lin, laine teinte, bas blancs, noir du charbon et casquettes, puis robes, jeans et bras nus. On grisonne plus tard quand on vit plus vieux. Au centre des villes, un hôtel de ville et des silos à la place du palais et des greniers de paille ; personne ne marche plus dans la fontaine.
112. **Un sixième départ tout prêt**, « Le monde moderne » (an 287, 8 500 habitants) : quatre villes ont des fusées, huit tribus chassent encore.
113. **Le temps de voir passer les âges** (`modern/research.ts`, `HARDER`). Les cités traversaient tout le XXe siècle en douze ans, 3 à 6 ans par âge. Chaque recherche moderne demande maintenant plus de travail, et le reste (écoles, mines, usines, lignes, commerce) décide toujours de qui va plus vite que l'autre.
    - Mesuré en partie libre (graine 77, ville de tête) : siècle des sciences de l'an 238 à 249, Lumières de 247 à 256, industrie jusque vers 266, moteur jusque vers 275, atome jusque vers 286, numérique jusque vers 293, puis les étoiles.
114. **Chacun rentre dormir chez soi**. Les écoliers d'une grande ville dormaient « à la belle étoile » près d'une école trop loin du centre (`isPupil` dans `agents/people.ts`), et les tout-petits suivaient leur mère à la mine (`motherAway` dans `society/country.ts`) : ils restent en ville et une voisine les garde. En relief, on marche jusqu'à son lit au lieu d'y glisser couché, et la nuit se voit entre deux réverbères.
115. **Un sixième de calcul en moins** au-delà de 8 000 habitants (60 jours simulés : 13,7 s, puis 11,3 s). Les rencontres entre peuples ne regardent plus que les carreaux où l'on peut se croiser, à résultat identique ; là où tout s'apprend à l'école, on ne remontre plus aux voisins des gestes que tous savent (vérifié sur trois ans : 100 % des 10 à 16 ans les savent encore).
116. **L'âge des étoiles** : huit technologies (captage, étages, cuve, thérapie, quantique, recyclage, quatre jours, base sur la Lune) et trois bâtiments. L'usine à nettoyer le ciel fait vraiment baisser la chaleur de la planète (`fx.puits`), l'usine de tri fait de l'acier et des puces sans mine, la serre haute nourrit la ville.
    - Vu en partie libre (graine 77) : les huit arrivent entre les ans 293 et 302 ; la planète monte à +1,15 degré en l'an 301 puis redescend à +0,93 en l'an 313.
117. **Tous les bâtiments suivent leur âge** (demande de Mat du 26/12). Avant, une ville numérique gardait ses halles de chaume, ses moulins de bois et ses huttes.
    - Les **ouvrages** (`modern/later.ts`, 28 formes : hallefer, piscine, stade…) : la ville refait le plus vieux d'abord, un ou deux à la fois, quand la technologie est entrée dans la vie et qu'elle a de quoi payer (`modern/renewal.ts`). Pendant les travaux, il ne sert plus. On ne touche ni aux châteaux ni aux sanctuaires.
    - Les **maisons** (`flatsOf`) : façades, rangées, immeubles, barres, tours de verre, maisons-jardins, une par âge ; la vieille ville reste au milieu.
    - Les **fermes et ateliers** (`render/ages.ts`, 13 formes) changent d'allure un par un, à l'affichage seulement.
    - Les **villages** (`modern/countryside.ts`) suivent leur ville avec un âge de retard : tuiles, charrue, courant, route. Ils y gagnent un peu de récolte et de santé, et gardent tout si la ville les quitte.
    - Tuiles et ardoises au lieu du chaume, sol pavé puis planté, routes de gravier puis de goudron, ponts de fer puis de béton, fenêtres allumées jusque dans les vieilles pierres.
    - Ajouter une forme : une ligne dans `later.ts`, un dessin dans `render/later-shapes.ts` ; `tests/modern-buildings.test.ts` et `tests/culture.test.ts` vérifient qu'elle existe dans les six styles, et que chaque pays y met sa touche.
    - Les **petits villages** et les **postes de mine** (étapes « De plus grands champs » et « La ruée vers les ressources ») passent aussi par `lookNow` : maisons à façade, pavillons, mairie-école, chevalement. Vus de loin, les grands champs ne finissent plus au bord d'un carré.
118. **L'état civil** (`modern/registry.ts`). Quand les droits de chacun entrent dans la vie d'une ville, un commis écrit un nom de famille pour tous, en un an : un surnom (« le Jeune », Lejeune), un lieu (Dupont), un métier (Potier) ou un aïeul. Il passe aux enfants, par le père ou par la mère selon le peuple. Impôt et ordre un peu meilleurs. Les surnoms d'avant sont plus variés (362 « Langue-Pendue » sur 9 398 habitants, avant). Vérifié : `tests/registry.test.ts`, et la fiche d'une ville et d'une famille à l'écran.
119. **Une chronique qui se lit** (`events/news.ts`, `events/nations.ts`). La chronique d'une planète peuplée répétait la même phrase dix fois. Désormais, un orage, une épidémie, une visite où l'on apprend trois gestes ou la perte de dix savoirs font une seule phrase. Un suzerain appelle tous ses vassaux d'un coup, et quand il signe la paix, ceux qui l'avaient seulement suivi rentrent le même jour (avant, leurs guerres continuaient). Dès qu'une cité a un nom, on dit son nom, comme sur la carte. Au-delà de douze peuples, un premier troc ou une fièvre sans mort entre deux hameaux ne se raconte plus. Un village éclairé par une ville ne perd plus le feu ni ses gestes. Les gisements ont des mots pour l'époque des usines (« ses conserveries ferment », et non « ses épées plient »). Vérifié : `tests/readable.test.ts`, et deux planètes rejouées cinq ans, avant et après.
120. **Le génie des peuples** (`society/genius.ts`, `render/elite.ts`, `ui/genius-rows.ts`). Dans un jeu de civilisations, on choisit la sienne dans une liste ; ici, elle vient de ce que l’on fait. Une fois par mois, on compare les villages de 40 habitants et plus sur dix choses : la mer, le marché, les mines, les champs, les soldats, les chevaux, le savoir, les grands bâtiments, les troupeaux, la prière. Seul un peuple sur sept prend le pli de chacune, et il faut cinq ans pour que ce soit un talent. On en a deux au plus, et on les perd en six ans environ quand on cesse de les exercer.
    - Chaque talent change une vraie règle : navires bâtis plus vite et plus nombreux, étals qui rapportent moitié plus, mines qui rendent un tiers de plus (et sapeurs plus durs pour les remparts), récolte plus lourde d’un douzième, armées plus fortes d’un huitième, chantiers plus rapides d’un quart, inventions et recherches plus rapides d’un cinquième, troupeaux qui grossissent plus vite, colères qui retombent.
    - Un peuple de talent qui a 90 habitants et des soldats (ou une guerre) forme sa troupe : les Rameurs, les Hussards bleus, les Fusiliers marins pourpres. Son nom et ses armes suivent cinq temps, de l’Antiquité à l’atome. Une victoire la rend célèbre, et sa gloire compte dans la force de l’armée, donc aussi quand un voisin hésite à attaquer.
    - On la voit : cape et panache à bout blanc, puis plumet, écharpe et béret, en 2D et en 3D, à la guerre comme sur la place en temps de paix. Fiche (« Son génie », « Sa troupe »), écran Savoirs, chronique, deux pages de carnet, légende.
    - Une planète d’avant s’ouvre sans rien perdre : on y reconnaît en un an ou deux les talents que ses peuples avaient déjà.
    - Mesuré sur trois parties laissées seules (an 131 à 141, 218 à 226, 271 à 276) : 3 peuples connus sur 4, 5 sur 10 et 9 sur 26, les dix talents jamais tous réunis, population dans la lignée des parties d’avant.
121. **De vraies armées après la poudre** (`mind/inventions.ts`, `modern/catchup.ts`, `society/arms.ts`, `render3d/crowd.ts`). Mesuré en laissant vivre des planètes : le mousquet n’était jamais inventé, nulle part. Il attendait la pique, et la pique attendait une charge de chevaliers que personne n’avait jamais vue. Sans mousquet, pas de fusil, donc ni régiments, ni artillerie, ni mitrailleuse, ni char, ni arsenal, ni caserne : des villes éclairées à l’électricité se battaient avec des arcs.
    - Le mousquet et le fusil n’attendent plus que l’arquebuse ; un soldat qui craint les chevaux du voisin peut trouver la pique à l’exercice. Un test vérifie qu’aucune technologie n’attend un savoir né seulement au combat.
    - Une planète d’avant reçoit en s’ouvrant ce que son âge savait déjà, daté du même temps, sans le raconter.
    - La poudre met les vieilles armes au grenier, une par une : fronde et char à la Renaissance, bouclier et arbalète au siècle des sciences, arc aux Lumières. Plus de bélier ni de trébuchet dans une armée à canons, plus d’archers sur les quais, plus de « guerriers » au temps des soldats (`troops` dans `events/news.ts`).
    - En relief, on ne dessinait que les 1 500 premiers habitants inscrits sur la planète : les batailles des villes récentes étaient presque vides. On montre maintenant les plus proches de ce que l’on regarde.
    - Une armée débarquée cherche la plage pour planter ses tentes, au lieu de les perdre dans l’eau.
    - Planètes laissées libres avec ces changements : en l’an 276, Tartur (1 813 habitants) a 706 fusils et des régiments en capote ; en l’an 291, les six grandes villes ont toutes régiments, artillerie et chars. Population mesurée l’an 276 : 7 745 habitants, contre 7 608 sans ces changements.
122. **Les grandes puissances** (`modern/concert.ts`, `modern/freedom.ts`, `ui/lore/powers.ts`), pour pousser l’esprit Empire Earth demandé par Mat. Avant, les villes modernes vivaient côte à côte : deux pays aux deux bouts de la mer ne se faisaient jamais face.
    - **Six puissances au plus** : une ville souveraine, au moins au siècle des sciences, avec 300 habitants dans son domaine. Entre deux d’entre elles, une tension de 0 à 1, comptée chaque mois à partir de ce qui existe vraiment : mines que l’autre tient et dont on manque, frontière commune, armes, routes de mer, façon de gouverner, vieille rancune, taille.
    - **Neuf crises** (la carte, le filon, le cargo, le protégé, l’espion, l’attentat, l’avion, les fusées, le match) : elles éclatent quand la tension est haute, et finissent par un recul, un accord ou la guerre. Avec des fusées des deux côtés, on recule presque toujours.
    - **Deux camps** : les puissances menacées par la même ville signent un pacte, et arment les ennemis de leur rivale au lieu de se battre elles-mêmes. Quand cinq villes au moins sont entraînées, la chronique l’appelle la Grande Guerre, et une conférence de paix libère les vassaux du vaincu.
    - **Les indépendances** : une ville vassale de 110 habitants, à l’âge des Lumières ou après, peut vouloir son drapeau. Son suzerain la laisse partir ou se bat ; la puissance rivale envoie des « tracteurs ». Un pays libéré n’est plus soumis de force pendant quinze ans.
    - **Des armées qui volent** : avec des avions, du carburant et une cible à plus de 30 cases, les soldats partent en avion de transport, vus en 2D et en 3D. C’est ce qui rend possible une guerre entre deux continents.
    - Écran « Puissances » dans Savoirs : rivalités, raisons, pactes, bilan des guerres. Relation « rivale » sur la carte des alliances et dans la fiche, quatre exploits, cinq moments filmés.
    - La carte ne montre plus qu’un trait de guerre entre deux empires, au lieu d’un par paire de vassales. Trois paix signées le même matin font une seule phrase.
    - Une planète d’avant s’ouvre sans rien perdre : les tensions se comptent dès le premier mois.
123. **La mer des grandes puissances** (`modern/navy.ts`, `modern/outport.ts`). Une guerre entre deux continents se jouait seulement par avion ; et les plus grandes villes, nées loin des côtes, n’avaient pas de port du tout.
    - **L’avant-port** : une ville des Lumières ou d’après, à moins de huit cases de la mer, choisit une plage libre (ou chez une vassale), y bâtit des quais en dix mois, une route, puis une voie ferrée. Des familles s’y installent, les chantiers navals et les grues s’y regroupent. S’il est rasé, la ville perd la mer.
    - **Trois technologies** (110 en tout) : le cuirassé, le sous-marin, le porte-avions. Chaque navire coûte de l’acier d’usine, demande un chantier et brûle du charbon ou du carburant. On n’en construit que si une rivale inquiète.
    - **Le blocus** : une flotte assez forte s’assoit devant le port ennemi. Les marchés, les achats de minerai, les voyages et les débarquements par la mer s’arrêtent ; il reste la route et l’avion. Le port rouvre à la paix, ou quand la flotte n’est plus assez forte.
    - **Les batailles** : deux flottes qui se valent se cherchent ; des navires coulent avec leurs marins. **Les sous-marins** coulent des cargos, torpillent ceux qui ferment leur port, et parfois le paquebot d’une ville qui ne se battait pas, qui peut alors entrer en guerre.
    - À l’écran, en 2D et en 3D : cuirassés, porte-avions et sous-marins, cordon de navires gris devant un port fermé, ligne « port fermé par » dans l’écran Puissances et dans la fiche, un exploit, moments filmés.
    - Une armée qui arrive par la mer débarque sur une plage ; avant, elle attendait ses alliés debout dans l’eau. Une ville moderne qui a deux ans de grain ne fait plus la guerre pour manger.
    - Vu en partie libre (graine 77, an 284 à 291) : Tartur ouvre Vianvair, y mène le train, lance son premier cuirassé ; Vetchat ouvre Etchat ; Vetchat ferme le port de Chiate, et une bataille coule quatre navires au large.
124. **Des chemins qui se rejoignent, des villes lisibles** (`world/network.ts`). Autour d’une grande ville, chaque paire de villages avait sa propre route : 238 traits autour de Tartur, et des centaines de points de couleur par-dessus les toits.
    - **Un réseau** : si passer par le village d’à côté n’allonge pas trop (moins de 28 %), on ne trace pas de route directe, et le passage use l’autre. Il en reste 81. Caravanes, pèlerins, armées et ponts prennent ces chemins-là ; un pont qui ne sert plus est démonté.
    - **Les passants** rapetissent dans une grande ville : on voit de nouveau les toits.
    - **La sirène** : une ville moderne attaquée rappelle ses ouvriers à quatre cases à la ronde, et ne se rend plus « sans combat » parce qu’ils étaient à l’usine.
    - **Le juge** : les villages protégés par une ville moderne ne se font plus de petites guerres. Elle envoie quelqu’un tracer la borne. En six ans de partie libre, deux guerres au lieu d’une vingtaine.
125. **Les merveilles modernes** (`modern/wonders.ts`, dessins dans `render/wonder-shapes.ts`). Neuf bâtiments dont il n’existera qu’un exemplaire au monde : palais de verre, tour de fer, géante du port, tour des nuages, opéra aux voiles, grande oreille, grand anneau, forêt sous verre, échelle du ciel.
    - **Une course** : seule une grande ville libre, en paix et bien nourrie s’y lance, à l’âge où cela se fait. Une autre peut commencer la même. On se surveille, on se fâche, et une rivale vraiment détestée peut mettre le feu aux échafaudages.
    - **Une seule gagne.** L’autre revend la moitié de l’acier et transforme son chantier en gare, en bureaux ou en antenne, ou laisse une carcasse.
    - **Un vrai usage** : chacune a ses employés et ses effets (savoir, trésor, air plus propre, port…). Des visiteurs paient, des familles choisissent cette ville, et les autres peuples l’aiment un peu plus.
    - **À l’écran** : dans les six styles, en 2D et en relief ; le câble de l’échelle du ciel monte plus haut que l’écran. Page « Puissances » : qui a fini quoi, et où en sont les chantiers.
126. **Une carte que l’on peut lire** (`render/mapModes.ts`, `render/labels.ts`, `render/peopleLayer.ts`). Vers l’an 290, soixante villages ont chacun dix amis : la carte Paysage, vue de loin, disparaissait sous des centaines de traits verts.
    - **Les liens** : au-delà de vingt-quatre, on ne trace plus que les guerres, les rivalités et ce qui lie les huit plus grandes tribus libres. Toucher une tribu montre tous les siens. La carte Diplomatie fait de même, et le dit.
    - **Les noms** : villes, quartiers, villages et gisements se partagent la place. Un nom glisse un peu ou attend que l’on zoome, et rien ne s’écrit sous le bandeau du haut.
    - **Les habitants** vus de haut n’occupent jamais plus de quatre dixièmes du sol de leur village.
127. **Une ville ne lève pas le camp** (`agents/people.ts`, `society/monuments.ts`). En l’an 302 d’une partie laissée libre, une ville du numérique de 557 habitants, brouillée avec une voisine à moins de trois cases, a tout abandonné pour repartir sur la route, puis s’est divisée en une quinzaine de bandes.
    - La règle datait des nomades : un voisin fâché rendait l’endroit invivable. Elle ne vaut plus que pour une bande qui cherche où s’arrêter ; un village bâti reste sur ses terres.
    - Une ville, ou un village qu’une ville éclaire, ne part plus de lui-même. Seule une ville d’avant les Lumières peut encore être chassée par la soif, si aucun puits ne donne.
    - Quand un lieu se vide, une seule phrase parle de tous ses ouvrages au lieu d’une par ouvrage.
128. **Les mêmes noms à plat et en relief** (`render/quarters.ts`, `render3d/view3d.ts`). En relief, « Vetchat · 1916 » s’écrivait par-dessus ses quartiers ; à plat, un village sans ville n’avait pas de nom du tout.
    - Une seule fonction écrit désormais les noms des deux vues : villes, tribus sans ville, quartiers, puis villages. Chacun prend sa place ou attend que l’on zoome.
129. **De vraies rues dans les villes modernes** (`render/avenues.ts`, `render/fields.ts`, `render/modern-map.ts`, `render3d/camp3d.ts`). Les usines, les écoles et les gares étaient posées sur l’herbe, loin les unes des autres, sans rien qui les relie.
    - Chaque bâtiment rejoint la ville par le chemin qui demande le moins de peine : il évite la mer, les pentes et la cour du voisin, et préfère une rue déjà ouverte. Une rue très empruntée est plus large. Deux voisins trop loin l’un de l’autre par le centre reçoivent une traverse.
    - Dès les Lumières, une ville sans muraille a un boulevard à la place du rempart. Avant, un simple chemin de terre va de la porte aux ouvrages.
    - Les maisons des faubourgs se rangent le long des rues et les regardent, avec des arbres. Les champs commencent après elles.
    - Les voitures roulent dans ces rues le jour, les réverbères les éclairent la nuit, à plat et en relief.
    - Ce n’est que de l’affichage : rien n’est ajouté aux planètes gardées. Le tracé n’est refait que si la ville change, et l’ancien reste un instant quand plusieurs villes changent à la fois. Mesuré à 9 500 habitants : même cadence d’affichage qu’avant, et 0,7 s de plus, une seule fois, à l’ouverture de la planète.
130. **Moins de comptages refaits pour rien** (`society/upgrades.ts`, `society/diplomacy.ts`). À chaque heure de chantier, la ville recomptait tous ses marchands ; à chaque conseil, chaque chef recomptait les guerriers de tout le monde, plusieurs fois.
    - On ne compte plus les marchands que si leur nombre peut changer quelque chose, et les guerriers qu’une fois par conseil.
    - Mesuré à 9 500 habitants : 8 % de calcul en moins par jour simulé. Trois planètes rejouées 24 à 60 jours donnent exactement la même sauvegarde qu’avant.
    - Essayé et retiré, car sans gain mesurable : l’oubli rangé par savoir, et les rencontres limitées aux tribus proches.
131. **Les trois couronnes** (`society/laurels.ts`). Dès qu’il y a trois villes d’au moins cent habitants, les voyageurs comparent : laquelle est la plus riche, la plus forte, la plus savante du monde ? L’idée vient des couronnes d’Empire Earth II, mais personne ne les distribue.
    - Pour prendre une couronne, il faut faire nettement mieux que la première pendant un an. Une rivale qui faiblit se fait oublier. Si la première disparaît, la suivante prend sa place aussitôt.
    - Chacune sert : les étals de la plus riche rapportent un septième de plus et l’on vient y vivre de loin ; les vassaux de la plus forte se révoltent moins ; la plus savante trouve et invente un dixième plus vite. Entre deux grandes puissances, une couronne disputée fait monter la tension.
    - Une ville qui porte les trois pendant un an donne son nom à son siècle, jusqu’à la première couronne perdue.
    - L’écran Puissances montre qui porte quoi, qui talonne qui, et un ruban des règnes aux couleurs des villes. Trois petits signes suivent le nom de la ville sur la carte. Deux pages de plus dans le carnet.
    - Mesuré sur des planètes gardées entre l’an 220 et l’an 304 : chaque couronne passe d’une ville à l’autre deux fois, tous les quinze à cinquante ans.
132. **Les petits peuples rejoignent la ville** (`modern/boroughs.ts`). Tartur avait deux mille habitants, des tours et le train, et une tribu de dix-huit personnes campait encore à une case de la place, depuis cinquante ans. Mesuré sur une planète en l’an 305 : 47 des 68 peuples vivants avaient moins de soixante habitants.
    - Un petit peuple (soixante habitants au plus, huit fois moins que la ville) dont le camp touche les rues d’une ville moderne y entre en un an ou deux : ses gens restent où ils sont, avec leurs maisons, leurs bêtes, leurs terres et leurs vieilles pierres, et leur nom devient celui d’un quartier. Une bande de nomades amie s’arrête de la même façon. Plus loin dans la campagne, un village vassal rejoint le pays de la ville quand il est devenu le même peuple (`blend`), en sept ans environ.
    - Personne n’y est forcé : pas en guerre, pas chez une ville que l’on n’aime pas, pas quand on dépend d’une autre. Treize récits, repris à tour de rôle.
    - La fiche de la ville les compte parmi « Ses quartiers », et celle du petit peuple dit où vivent ses gens au lieu de « Disparue ».
    - Vu en vérifiant : dans les villes d’usines, tous les jeunes prenaient une place à l’atelier et les villages gardaient vingt-six maisons pour quatre personnes. Les anciens s’y installent maintenant, et les maisons que personne n’habite sont démontées.
    - Vu aussi : quand une mère partait se marier ailleurs, un enfant mort le jour même était compté du voyage. Quelques peuples se croyaient plus ou moins nombreux de deux personnes ; c’est corrigé, et les vieilles sauvegardes sont recomptées à l’ouverture.
133. **Votre peuple** (`society/chosen.ts`, `society/ambitions.ts`). Mat veut pousser l’esprit des jeux de stratégie « même si faut oublier un peu le côté simu ». Jusqu’ici on regardait tout le monde de la même façon ; on peut maintenant choisir un camp. On n’y commande toujours personne.
    - Le bouton « Choisir ce peuple » de la fiche, ou l’onglet « Mon peuple » du carnet. Une étiquette au-dessus de la carte dit où il en est, un drapeau marque son nom, ses nouvelles passent devant les autres, et l’on voit son rang parmi tous : habitants, richesse, force, savoir.
    - **Les ambitions** : trois à la fois, de sortes différentes, tirées d’un tableau de vingt-six (garder un feu, bâtir un rempart, remplir les coffres, tenir un gisement, ouvrir le prochain âge, gagner la guerre, quinze ans de paix, une ligne de chemin de fer, une merveille, un siècle à son nom…). Elles n’apparaissent que si elles ont un sens ce jour-là. Réussie, une ambition donne du souffle et entre dans la chronique ; perdue, elle ne coûte rien. En ajouter une : une ligne du tableau.
    - **Les idées soufflées la nuit à celui qui mène** : grandir, commercer, s’armer, apprendre, apaiser. Il écoute ou non, selon son caractère, ce que vit son peuple et ce que nos ambitions ont donné. La page dit d’avance s’il est d’humeur, et pourquoi. Suivie, l’idée change vraiment des choses pendant huit ans, et chacune a son revers (s’armer : un dixième de force en plus, des marchés qui rapportent moins).
    - Qui ne choisit personne a exactement la même planète qu’avant : rien ici ne touche au hasard de la partie.
134. **La petite carte et le passage d’un âge** (`ui/minimap.ts`, `ui/new-age.ts`, `render/age-party.ts`). Deux repères des jeux de stratégie que l’on n’avait pas.
    - *La petite carte*, dans le coin : les terres de chacun, les villes, le cadre de ce que l’on regarde (penché et tourné comme la vue en relief). Elle montre cinq fois la largeur de l’écran, toute la planète quand on est loin, et disparaît quand on voit déjà tout. On la touche pour y aller. Une bataille, une ville prise, une grande nouvelle y font signe. Elle se coupe dans les réglages.
    - *Le passage d’un âge* : une fête sur la carte avec les moyens de l’époque (un grand feu et ses braises, des lanternes à partir de l’Antiquité, des fusées à partir de la Renaissance, des essaims de lumières à partir de l’âge numérique), à plat comme en relief.
    - *La page de l’âge* : trois bâtiments dessinés à la façon de ce peuple, puis ce que l’époque ouvre (à apprendre, à bâtir, merveilles, pour se battre, sous la terre). Ce que le peuple sait déjà est en couleur. Tout vient des tableaux du jeu, sauf les bâtiments d’avant les Lumières, écrits dans `FACES`. Elle s’ouvre pour notre peuple, ou pour le premier du monde si l’on n’en a pas choisi, jamais pendant le cinéma ou le film.
    - Affichage seulement : rien dans la sauvegarde, rien dans le hasard.
135. **Des villes plus belles, un récit qui se répète moins** (`render/pavement.ts`, `events/telling.ts`, `society/disasters.ts`).
    - **Un vrai sol de ville** : à partir des Lumières, des pavés autour de chaque maison et le long des grandes rues (la couleur suit l’époque, et ils sont d’autant plus francs que la ville est grande). Le bord suit les maisons. Des jardins dans les coins où personne n’a bâti (deux aux Lumières, une dizaine à l’âge des étoiles pour mille habitants), avec allées, bassins et arbres ; des arbres le long des rues ; des voitures garées selon ce que les gens en ont. Tout est tiré du plan du village, rien n’entre dans la partie, et rien ne pousse sur une maison, une rue ou dans l’eau.
    - **Moins de noms** (`namesFor`) : plus la foule est dense, moins on écrit de noms ; une douzaine au centre d’une ville de deux mille habitants, au lieu d’une cinquantaine.
    - **Ce que deux planètes laissées seules ont montré** (ans 221 à 247 et 130 à 201, en comptant les phrases qui reviennent le plus) : en seize ans, le même feu de camp s’éteignait quatre-vingts fois avec la même phrase, et un seul incendie de forêt donnait douze lignes.
    - **Le Grand Feu** (`People.wildfires`) : le premier camp brûlé est raconté, les autres d’un coup quand le feu est éteint, avec leur nombre et la durée. Un village de l’âge du cuivre ou plus qui a déjà brûlé garde une bande de terre nue autour de lui : un feu moyen passe au large, et la chronique le dit.
    - **Plusieurs façons de le dire** (`anew`, qui les prend l’une après l’autre) : foyers éteints, orages, sécheresses, élections, successions, vivres envoyés, forges, toits de tuiles, villages. Les vassaux d’un même seigneur jurent en une seule phrase. Un peuple en retard n’annonce plus « le premier métal » quand ses voisins impriment des livres. On n’écrit une élection qu’une année sur trois ou quatre.
    - **Une mort déjà racontée** (`toldDeath`) n’a plus de deuxième ligne : le bandit dont « on raconte qu’il s’est échappé » ne meurt plus « de ses blessures » juste après.
136. **La lunette** (`ui/spyglass.ts`). Une petite image en direct au-dessus de la petite carte, comme la vue dans la vue d’Empire Earth 2.
    - *Elle s’ouvre seule* quand il se passe quelque chose ailleurs : bataille, combat de navires, siège, ville qui brûle, émeute, raid d’avions, de fusées ou de drones, grande nouvelle. Le plus grave passe devant, et ce qui touche notre peuple encore avant. On la touche pour y aller, une croix la referme.
    - *Elle ne papillonne pas* (`Lookout`) : elle reste un peu après la fin, se repose avant de se rouvrir, ne change que pour bien plus grave, et se ferme si l’on regarde déjà l’endroit ou si une page le recouvre.
    - *« Garder à l’œil »*, dans la fiche d’un peuple : sa ville reste dans la lunette quand il ne se passe rien d’autre.
    - Dessinée avec la carte à plat, même quand la grande vue est en relief, dix fois par seconde au plus et jamais plus d’un dixième du temps de l’appareil. Une case des réglages la coupe. Rien dans la sauvegarde, rien dans le hasard.
137. **Des ports pour les grandes cités, cinq crises de plus, et une peste de son temps** (`modern/outport.ts`, `modern/concert.ts`, `society/plague.ts`). Trouvé en relisant vingt ans de deux planètes sans une seule guerre entre grandes villes.
   - Une cité loin de la côte peut ouvrir son port dès l'Antiquité (420 habitants, deux ans et demi de travaux), et plus seulement au temps de la vapeur.
   - Les grandes puissances comptent dès la Renaissance. Une cause de plus (la foi) et cinq crises de plus : un salut mal rendu, une fenêtre, une dot, une oreille, un couloir.
   - La peste suit son époque : murailles, médecins, puis microbes. Une ville industrielle qui connaît les microbes ne perd plus la moitié des siens.
   - Une vieille invention apprise par une ville moderne (l'arbalète, le mot pour « arc ») ne fait plus une nouvelle.
138. **Le livre des guerres** (`society/annals.ts`, `ui/lore/wars.ts`, `ui/war-end.ts`). Chaque guerre où l'on s'est battu garde son nom, ses camps, ses batailles, ses morts et son vainqueur.
   - Onglet « Guerres » de l'écran Savoirs : celles qui durent d'abord, puis celles qui sont finies.
   - Le jour de la paix, une page de comptes s'ouvre pour notre peuple, ou pour une très grande guerre quand on n'a choisi personne.
   - Le livre ne fait que noter : il ne touche ni aux batailles ni au hasard. Soixante guerres finies au plus, les plus petites partent d'abord.
139. **Les visées** (`society/designs.ts`, `render/designs.ts`, `ui/designs.ts`). Ce que veulent ceux qui commandent, et qu'ils préparent pendant des années.
   - *Pourquoi* : sur deux planètes laissées seules, chaque région finissait sous une seule ville, et plus personne ne se battait (une bataille en 75 ans). Un peuple qui a fini par se confondre avec celui de sa suzeraine ne se fâche plus jamais. Son seigneur, si.
   - *La couronne* : un seigneur assez fort et assez ambitieux cherche des amis, forge, attend que son maître soit occupé, puis reprend sa parole. Un maître généreux qui l'apprend l'invite à dîner ; un autre envoie ses soldats.
   - *La conquête* : une ville libre regarde une ancienne vassale, une mine, un port. Entre grandes puissances, les crises du concert suffisent.
   - *À l'écran* : une grande flèche de la couleur de celle qui prépare, une ligne dans sa fiche, « Ce qui se prépare » dans l'onglet Puissances.
   - Le conseil « apaiser » soufflé à notre peuple lui fait ranger ses plans ; « armer » les avance.
   - Deux ennemies trop éloignées pour se voisiner peuvent maintenant faire la paix, à toutes les époques. Un village à un contre dix se défend au lieu d'ouvrir ses portes.
140. **Les cités filles** (`society/daughters.ts`, `render/convoys.ts`, `ui/convoys.ts`). Une ville trop pleine en fonde une autre, loin d'elle.
   - *Pourquoi* : à l'an 261, plus des deux tiers des bonnes terres étaient vides, et des continents entiers n'avaient personne. Une seule grande ville par région, donc pas de rivale.
   - *Le départ* : quelqu'un en a envie (un cadet, un mécontent, une rêveuse), et 34 à 80 personnes suivent, avec du grain, des bêtes et des braises. Personne n'est chassé, et la ville mère garde ses neuf dixièmes.
   - *La route* : à pied (0,8 case par jour, on dort la nuit) ou en bateau ; de l'autre côté de l'océan, dans les baies que ses marins connaissent.
   - *La ville* : libre dès le premier soir, amie de sa mère. Pendant quinze ans, on y donne de la terre : des familles viennent de sa mère et des villes trop pleines, et aucun roi ne lui demande de se soumettre.
   - *Fille d'une ville moderne* : elle bâtit comme on y bâtit (`modern.lent`), et connaît les techniques, sans les usines.
   - *À l'écran* : bœufs et charrettes sur la route, en rond autour d'un feu la nuit, navires en mer, petit drapeau à l'arrivée ; la lunette les montre ; une ligne dans les fiches.
   - *Mesuré* : Eiei (2 370 habitants) fonde Noura en l'an 201 ; dix ans plus tard, 348 habitants.
141. **L'album de la planète** (`ui/album/`). Le jeu garde une image des grands moments, faite comme on savait en faire ce jour-là.
   - *Douze manières, une par époque* (`styles.ts`) : paroi de grotte, jarre à frises, fresque écaillée, mosaïque, enluminure bordée d'or, huile sur toile, gravure, gravure coloriée, photographie sur verre, noir et blanc, couleurs, image numérique. Des fonctions pures : des points entrent, des points sortent. En ajouter une = une fonction et sa ligne.
   - *Ce qui mérite une image* (`roll.ts`) : les nouvelles qui pèsent le plus, surtout celles qui se voient (bataille, départ, arrivée, chantier) et celles du peuple choisi. Aux premiers âges, une viande cuite suffit. Une bataille se peint là où l'on se bat, un convoi sur sa route, une petite tribu là où ses gens se serrent. Une ville n'en a pas deux la même année.
   - *Soixante images par planète* : quand l'album est plein, on retire la moins forte là où elles se serrent dans le temps ; après trois siècles, il raconte encore toutes les époques. Celles que l'on prend soi-même (« Garder ce que je regarde », à plat ou en relief) ne partent jamais seules.
   - *Rangé à part de la planète* (`store.ts`, IndexedDB `album`) : les sauvegardes ne changent pas et ne grossissent pas. Un fichier de planète n'emporte donc pas ses images. L'album d'une planète effacée part avec elle.
   - *Sans ralentir* : le dessin reprend celui de la lunette (`paintPlace` dans main.ts), le changement de manière se fait dans un autre fil (`develop.worker.ts`), cinq secondes au moins entre deux images.
   - *Arriver sur une ville sans à-coup* (`unhurried` dans building-sprites.ts) : ses images de bâtiments se préparent en plusieurs passages. Sur le monde moderne, le plus long arrêt passe de 1,7 à 0,7 seconde (machine d'essai sans carte graphique).
142. **La vitesse des grandes planètes** (`core/roomy.ts`). À 7 000 habitants, une année durait plus d'une minute, même à la vitesse la plus haute.
    - **La cause** : au-delà de 128 propriétés, le navigateur range un objet comme un dictionnaire, et chaque lecture y cherche le nom. Une tribu en a 421. Une planète reprise d'une sauvegarde rangeait aussi ses habitants ainsi. `roomy` et `blankWith` font le même objet avec la place réservée d'avance. Un essai demande au moteur lui-même s'il est d'accord. La limite est à 504 propriétés : au-delà, il faudra ranger des champs dans un sous-objet, comme `modern`.
    - **Des calculs évités, à résultat égal** : les rencontres entre peuples ne regardent que là où deux peuples se touchent ; on ne compte les chasseurs que si cela peut changer le choix ; un conteur cherche une fois ce qu'il sait, et non pour chacun de ceux qui l'écoutent ; les terres d'une tribu s'étendent sans relire toute la lisière.
    - **Des calculs moins fréquents** : une grande tribu oublie tous les dix jours, dix fois plus ; des braises à six cases ne tiennent plus tout un village en éveil heure par heure, seulement celles que l'on voit.
    - **Ce que reçoit l'écran** se prépare quatre fois plus vite : les pages des peuples (savoirs, métiers, liens) se relisent un instantané sur six, et seule la fiche ouverte reçoit ses textes.
    - Mesuré dans le vrai jeu, à la vitesse la plus haute : planète de 7 100 habitants, une année en 37 secondes au lieu de 71 ; planète « monde moderne », 8 600 habitants, 49 secondes au lieu de 60. Avant les calculs moins fréquents, trois planètes vécues vingt jours donnaient exactement la même histoire que l'ancienne version, au bit près.
143. **Le carnet, relu.** Vingt-quatre ans de chronique lus d'un bout à l'autre, sur deux planètes.
    - **Une ville fondée par une autre ne recommence pas la préhistoire.** La fille d'une ville électrique racontait son premier potier, son feu gardé un mois et sa première récolte. Ce que sa mère savait n'est plus une nouvelle (`reborn` dans `events/news.ts`, drapeaux transmis dans `society/daughters.ts`). Au bout d'un an, une seule phrase fait les comptes : combien ils sont, combien de berceaux, quels métiers.
    - **Plusieurs façons de dire** ce qui revient le plus : mines ouvertes, filons trouvés, crues, arches, fièvres guéries, chefs, convois, familles qui rejoignent une cité, guet, maisons hautes, monnaies, plantes venues de loin, côtes découvertes.
    - **Chaque ressource dans ce qu'il lui faut** : des barils de pétrole, des sacs de sel, des caisses d'uranium, et non plus des paniers pour tout (`load` dans `veins/kinds.ts`). Quand les noms de lieux manquent, onze terminaisons tournent au lieu d'une seule.
    - **Une même leçon ne se raconte qu'une fois en dix ans**, et une même crise ne se joue plus deux fois de suite entre des puissances différentes.
    - **Un défaut de la simulation, trouvé en lisant** : les équipages mouraient de froid en mer, vingt personnes d'un coup, même au temps de l'électricité. Un navire a maintenant un poêle, et un convoi son feu. À la vapeur, une expédition va deux fois et demie plus vite et craint moins les tempêtes ; les conserves la gardent du scorbut.
144. **Les grandes figures.** L'idée vient des héros d'Empire Earth, mais personne ne les choisit : ce sont des habitants que leurs actes font connaître.
    - **Onze affaires** (`society/callings.ts`) : capitaine, savant, bâtisseur, voyageur, prospecteur, artiste, guérisseur, meneur, juste, champion, chasseur. Chaque haut fait que la planète racontait déjà (`honor`) compte pour l'une d'elles. En ajouter une : une ligne, ce qui y mène, et l'effet là où il sert (`gift`).
    - **Trois rangs, avec du temps entre eux** (`society/figures.ts`) : connu chez les siens, connu partout, une légende dont un pont ou une école porte le nom. Une ville a peu de places (une, puis une de plus tous les 220 habitants, cinq au plus), et jamais deux figures pour la même affaire.
    - **Elles servent.** Un capitaine rend les siens plus forts et plus tenaces, un savant fait trouver plus vite, un bâtisseur avance les chantiers, un prospecteur trouve les filons, un guérisseur sauve des malades, un voyageur ramène ses équipages, un artiste ou un juste apaise les voisins, un meneur garde les vassaux tranquilles.
    - **Elles vivent.** Elles prennent un élève, qui part avec un peu d'avance ; elles changent de ville, et c'est l'autre ville qui en profite ; elles meurent, et leur effet dure cinq ans, ou douze si l'élève est là. Deux capitaines qui se retrouvent sur un champ de bataille, on commence à le raconter.
    - **À l'écran** : un médaillon au-dessus d'elles, à plat et en relief, que l'on touche pour lire leur vie ; une page « Figures » dans Savoirs, les vivantes puis celles dont on se souvient ; leur portrait sur la carte des grands moments ; une ligne dans la fiche de leur peuple. Quatre pages de carnet et une ambition de plus.
    - Une planète d'avant ouvre son livre avec ses gens les plus respectés, neuf au plus, sans rien annoncer d'un coup. Mesuré sur une planète de 8 900 habitants : 0,02 milliseconde par jour, 27 Ko dans une sauvegarde de 31 Mo.
145. **Les villes rivales** (`society/rivals.ts`, `society/stunts.ts`). Mesuré sur six planètes : presque toutes les villes étaient amies, parce que mille petites douceurs s'ajoutaient sans rien en face. Or on ne se compare vraiment qu'à celle qui nous ressemble, et que l'on voit de sa fenêtre.
    - **Une rivale par ville.** Deux voisines de taille comparable, à partir du Chalcolithique, finissent par se comparer. Huit raisons s'additionnent : les toits que l'on voit, la taille, une mine que les deux veulent, une première place, la même couronne à qui plaire, de vieux comptes, les dieux, les mêmes clients. La fiche dit lesquelles.
    - **Quinze affaires, qui ont toutes lieu pour de vrai** : la borne qui marche prend des champs, l'artisan débauché change de maison avec ses outils, le péage remplit une bourse et vide l'autre, la mine s'arrête trois mois, la cloche volée se garde jusqu'à ce qu'on vienne la reprendre, et plus tard les plans copiés, la gazette qui se moque, le derby. En ajouter une : une ligne de tableau.
    - **Se comparer fait travailler** : on bâtit et l'on cherche jusqu'à un dixième plus vite sous le regard de l'autre. Mais l'alliance ne tient plus à mi-chemin, et l'on s'aime moins.
    - **Quand cela déborde** : la guerre, si l'une pense la gagner, avec la dernière affaire pour raison ; sous une même couronne, c'est la couronne qui tranche, et elle a ses préférées. Après, on souffle quelques années.
    - **Et cela peut finir bien** : un ennemi commun, une noce entre les deux, des chariots de grain un mauvais hiver. Deux villes devenues de grandes puissances continuent dans `modern/concert.ts`, avec des ambassadeurs.
    - **À l'écran** : « Sa rivale » dans la fiche, « Les villes rivales » à la page Puissances de Savoirs, le trait de rivalité sur la carte diplomatique, trois pages de carnet, une ambition.
    - Réparé en chemin : les gens d'une même couronne se reprochaient sans fin de chasser les uns chez les autres, et des paires restaient ennemies pour toujours sans raison. Un bourg qui tisse depuis cent ans ne « découvre » plus le vêtement.
146. **Les frontières gardées** (`borders/`). Les villes se craignaient sans jamais rien bâtir entre elles. Mesuré avant : zéro ou une tour par planète, parce que les royaumes couvrent des continents ; après, de six à dix-neuf au bout de huit à douze ans.
    - **Quatre raisons de guetter** (`daily.ts`) : une voisine que l'on craint, une rivale, la mer d'où viennent les pirates et les flottes, la forêt d'où sortent les brigands. Entre amies, on ne bâtit rien.
    - **Cinq bâtiments, un par âge** (`ranks.ts`) : le guet en bois, la tour de pierre, la redoute et ses canons, le fort de béton, la station radar. Une redoute remplace une tour quand la poudre arrive. Chaque peuple bâtit les siens à sa manière. En ajouter un : une ligne de tableau et une forme.
    - **Ils servent** (`road.ts`) : une armée qui passe est vue, le feu s'allume, la ville s'arme et rentre ses bêtes avant l'assaut. L'ennemi perd des jours et des hommes à la prendre, ou la contourne. Moins de convois volés près d'un poste, moins de pirates près d'une vigie, une petite taxe à la barrière, un radar qui voit venir les avions.
    - **De vrais habitants y vivent** : trois à douze gardes, relevés chaque année, qui mangent sur les réserves de leur ville. Le calme revenu, on ferme ; la tour tombe en ruine, et une autre ville peut la relever.
    - **Dix-sept petites histoires** (`scenes.ts`) : le troupeau de moutons pris pour une armée, la flûte par-dessus le ravin, le banc de sardines, l'enfant perdu dans la brume. Chacune change quelque chose, un peu.
    - **À l'écran** : à plat, en relief, sur les cartes des territoires et de la diplomatie, « Ses frontières » dans l'onglet Monde, et une fiche avec son portrait, ses gardes et son histoire.
    - Au passage, sur téléphone : la fiche ouverte cachait la ville, la personne ou le lieu que l'on regardait. La vue se décale pour qu'il paraisse au-dessus.
    - Au passage, en mesurant le coût des tours : un monde plein de voiliers refaisait les mêmes calculs d'océan cinquante fois par mois (`OCEANS` dans `world/sea.ts`). On garde maintenant quarante océans au lieu de dix, chacun un tiers plus léger. Même histoire au bit près, et une planète de 4 700 habitants à l'âge des caravelles se calcule en 150 millisecondes par jour au lieu de 270.
147. **Une Lune habitée** (`moon/`). Le dernier âge manquait d'un but, et les grandes villes ne savaient plus que faire de leur acier et de leur carburant. Une ville qui a une base de lancement, la technologie « base lunaire » et des réserves pleines peut maintenant poser une maison là-haut. Mesuré sur la planète moderne prête à jouer : la première base au bout de deux ans environ.
    - **Dix-huit endroits, cinq sortes de sol** (`ground.ts`) : cratère de glace, mer de poussière, plateau de métal, crête toujours au soleil, tunnel de lave. Le sol décide de ce que la base deviendra. Les premiers arrivés lui donnent son nom.
    - **Quatorze modules** (`modules.ts`), une ligne de tableau chacun, payés avec les vraies réserves de la ville et montés par ceux qui sont là-haut. Sans courant, plus d'eau ; sans eau, plus de serre ; sans serre, on attend la fusée. En ajouter un : une ligne, une place et une forme (`render3d/moon/models.ts`).
    - **Cela sert en bas** (`moonGifts`) : la recherche va plus vite, le gaz de la Lune éclaire la ville sans fumée, le métal se vend. Tout s'arrête si la base s'éteint.
    - **De vrais habitants** : ils quittent leur ville pour deux ans environ, avec leur métier et leur famille, et redescendent. Il faut trois ans en bas avant de repartir. Sous la coupole, un enfant peut naître, et certains ne rentrent plus.
    - **Dix-huit histoires** (`scenes.ts`) : la pierre qui traverse le toit, les batteries qui lâchent au début d'une nuit de quatorze jours et la voisine qui vient avec des câbles et une soupe, le match où l'on attend que le ballon redescende. Puis un traité, qui dit que la Lune n'est à personne, et une seule ville avec son maire.
    - **À l'écran** (`ui/moon/`, `render3d/moon/`) : un bouton « La Lune » mène à une vue en relief, avec le jour et la nuit de quatorze jours, la planète dans le ciel telle qu'elle est ce jour-là, les gens au travail et la fiche de chaque base. Chargée seulement quand on l'ouvre. Sur la carte, la fusée décolle de sa base de lancement, et la capsule redescend sous ses parachutes (`render/liftoff.ts`).
    - Cinq pages de carnet et une ambition. Les planètes d'avant commencent avec une Lune vide.
148. **La fluidité, et du grain qui sert.** Mesuré sur un téléphone simulé (processeur ralenti, sans puce graphique : seules les proportions comptent).
    - *La carte à plat* (`render/still.ts`) : le sol (terrain, territoires, routes, bosquets, avenues, camps) est peint une fois, un peu plus large que l'écran, puis recopié tant que rien n'y change. De 9,9 à 17 images par seconde sur une ville de 1 400 habitants, et l'image reste la même au pixel près. Champs, avenues et circulation ne sont recalculés que lorsqu'ils changent.
    - *La vue en relief* (`render3d/sight.ts`) : ce qui est hors de l'écran n'est plus préparé. 40 % de triangles en moins, 24 ms de calcul par image au lieu de 35.
    - *Arriver sur une grande ville* (`render/building-sprites.ts`) : ses bâtiments apparaissent d'abord en images simples, puis s'affinent. Sur le même appareil ralenti, ils sont tous là en huit secondes ; avant, il en manquait encore après vingt-cinq.
    - *Le grain en trop* (`modern/cattle.ts`) : une ville moderne récoltait quatre fois ce qu'elle mangeait, et la moitié pourrissait. Dès qu'elle a plus de six mois de réserves, elle nourrit des bêtes, qui donnent du lait et de la viande (santé et confort). Elle sème moins quand ses greniers débordent. Si le grain manque ou si l'ennemi est aux portes, on abat les bêtes et on les mange. Sur cinq ans, une ville garde 90 à 250 jours de grain par habitant, au lieu de 140 à 730, et autant d'habitants.
    - *Les prés* (`render/meadows.ts`) : les terres que l'on ne sème plus deviennent des prés clos où paissent des vaches, à plat comme en relief. La fiche de la ville compte ses bêtes.
    - *Limites* : aucune mesure sur un vrai téléphone. Rien ne change avant l'époque moderne (mêmes empreintes sur quatre planètes, soixante jours). Une vache affichée ne correspond pas à une bête précise : les prés en montrent d'autant plus que l'élevage est grand.

### La ruée vers les ressources (demande de Mat du 26/12)

Plus d'esprit « jeu de stratégie », quitte à oublier un peu la simulation. Tout est dans `src/veins/` ; les étapes 113 et suivantes de l'autre chantier (PR 39) ne sont pas touchées, celles-ci portent donc des lettres.

- **A. Rien dans l'eau** (`world/waterways.ts`, `afloat`) : maisons, remparts, étals, fermes, monuments et mines restent au sec. Seuls les quais, ponts, moulins à eau et ports y ont droit. Un bâtiment d'une vieille sauvegarde posé dans la mer revient à terre.
- **B. Treize ressources, un tableau** (`kinds.ts`) : obsidienne, sel, cuivre, étain, or, fer, pierres précieuses, salpêtre, charbon, pétrole, bauxite, uranium, terres rares. Qui s'en sert, combien, où elle dort, ce qu'elle vaut, ce qui arrive sans elle. En ajouter une : une ligne, neuf noms de lieux, et l'effet là où il sert.
- **C. De grands gisements nommés** (`land.ts`, `monthly.ts`) : peu nombreux, inégalement partagés, avec une réserve qui baisse. Personne ne les voit avant de savoir s'en servir. Des prospecteurs cherchent de plus en plus loin ; la nouvelle voyage par les marchands, les alliés, les espions. Une montagne d'or se sait tout de suite : c'est la ruée.
- **D. Ce que l'on fait quand on en manque** (`claims.ts`) : y aller le premier, acheter (plus cher quand c'est rare), demander à creuser chez l'autre contre une part, menacer, se battre pour ce gisement-là. Le caractère du chef, la force et les liens décident. Un poste se prend sans raser la ville ; la paix le cède ou impose un tribut en minerai. Embargo, et clients qui s'entendent contre celui qui tient tout.
- **E. De vrais effets** (`effects.ts`) : meilleures lames, forges plus ou moins vives, canons muets sans salpêtre, chars et avions au garage sans pétrole, chaînes d'usine à l'arrêt. « Juste de quoi vivre » ne change rien à avant.
- **F. À l'écran** (`render/veins.ts`, `ui/veins.ts`) : poste de mine à plat et en relief, chariots sur la route, signe avec un anneau (à qui, et combien il reste), carte « Ressources », fiche d'un gisement avec son histoire, ligne des ressources dans la fiche d'une tribu, quatre pages de carnet.
- Une planète déjà commencée reçoit ses gisements le premier jour. Un pays habité plus tard reçoit les siens quand on s'y installe.

### L'aspect : 32 ou 64 bits, et une architecture par culture (Mat, 22/12)

- **Quatre styles** en vue en relief, au choix dans un menu : 16 bits (l'ancien), **32 bits** (par défaut : pixels plus fins, 32 768 couleurs, contours teintés, arêtes éclairées), 64 bits (image nette, textures fines) et réaliste. Adresse : `?style=16|32|64|reel`.
- **Six façons de bâtir** (`society/culture.ts`) : maisons rondes, longues maisons, terrasses de terre, pilotis, tentes de feutre, toits d'herbe. Chacune a son abri de camp, sa maison de village, sa maison de cité, son grenier, son temple, sa maison de chef et son rempart. Un peuple reçoit au départ celle qu'inspire son pays, plutôt une que les autres n'ont pas.
- **Une culture se transmet** : une tribu qui se sépare garde la façon de bâtir de ses parents, mais change souvent de motif ou de couleur. Si elle s'installe dans un pays où ses maisons ne tiennent pas, elle apprend à bâtir autrement, comme ses amis du même pays s'il y en a.
- **Le pays donne les matériaux** : terre rouge de la savane, bois sombre de la taïga, brique pâle du désert…
- **Le plan du village** suit la culture. Personne ne bâtit dans une rivière, et le rempart s'interrompt là où elle passe (`render/village.ts`).
- Les bâtiments sont décrits une seule fois (`render/buildings.ts`), pour la carte 2D et la vue en relief. Rien de tout cela n'utilise le hasard de la partie : une même graine donne la même histoire qu'avant.

### Des villages qui grandissent avec leurs habitants (Mat, 22/12)

- **Maisons** : une pour cinq personnes, jusqu'à un millier d'habitants. Le rempart, les sièges et les batailles suivent la taille du village (`Tribe.reach`).
- **Champs** (`render/fields.ts`) : la terre défrichée (`Tribe.tilled`) suit ce que la tribu sème, donc sa population et ses outils. Le pays autour du camp est découpé en parcelles irrégulières : en bandes au bord des rivières, en travers des pentes, plus longues ou plus rondes selon la culture. On défriche d'abord la terre proche, plate, fertile et près de l'eau. Une parcelle déjà ouverte ne bouge plus. Quand la tribu diminue, les plus lointaines retournent en friche.
- **Chemins** : la largeur dépend du passage. Les ruelles se rejoignent en une grande rue jusqu'à la porte sud ; les sentiers des champs s'élargissent en approchant du village ; les routes sont plus larges près des grands villages et contournent le rempart.
- **Territoire** (`growLand`) : environ une case pour trois habitants, gagnée de proche en proche, vite en plaine fertile, mal en montagne, jamais sur la mer. Entre voisins, la frontière se fixe là où chacun est aussi présent. Avant, un village de 100 personnes qui ne bougeait plus finissait avec 3 cases.

### De plus grands champs, et de petits villages (Mat, 26/12)

- **Ce qui n'allait pas** : à 1 600 habitants, une ville cultivait de quoi couvrir 14,5 cases, et l'on n'en voyait que 3,5. Les usines, les monuments, les voisins et la mer prenaient toute la place autour d'elle, et le reste de ses champs n'était dessiné nulle part.
- **Champs** (`render/fields.ts`) : une même récolte occupe 75 % de terre en plus. Ce que le bourg n'a pas la place de cultiver chez lui l'est autour de ses fermes et de ses villages (`FieldPlan.short`, `farmstead`). La frontière entre deux champs penche du côté du plus petit. Depuis l'âge du moteur, les parcelles sont réunies et plus larges. Le sable des plages ne se laboure qu'en dernier.
- **Petits villages** (`society/farms.ts`) : à partir de 150 habitants, puis un de plus tous les 150 (12 au plus), une ferme bien placée devient un village, avec un nom, des ruelles, un lieu où l'on se réunit et ses propres champs. On y habite vraiment (`society/country.ts`). Au moins 3 personnes sur 10 vivent à la campagne, et 1 ou 2 sur 10 quand des machines font le travail. Une armée en brûle quatre maisons à la fois.
- La fiche d'une tribu donne le nom et la population de chacun, et la carte écrit leur nom.

### Des villages que personne n'a dessinés (Mat, 22/12)

- **Dans les murs** (`render/village.ts`) : chaque tribu a son propre plan, et chaque maison sa taille et son orientation. Cours de famille pour les maisons rondes, pâtés mitoyens posés de travers pour les terrasses, ruelles courbes pour les pilotis, tentes éparpillées dos au vent, longues maisons presque parallèles qui dévient peu à peu vers la gauche (mesuré au Néolithique, [Müller-Scheeßel et al. 2020](https://pmc.ncbi.nlm.nih.gov/articles/PMC6953813/)). Le rempart n'est plus un ovale parfait.
- **Hors les murs** (`outskirts` dans `render/fields.ts`), à partir d'une cinquantaine d'habitants, jusqu'à 3 maisons sur 10 :
  - les fermes, au milieu des champs (Thucydide, II, 14 et 16 : la plupart des Athéniens vivaient à la campagne) ;
  - la forge, dès qu'elle est bâtie (étape 78), au bord du chemin près de la porte : feu, fumée et clients de passage ([forge du XIIe siècle](https://the-past.com/feature/iron-in-the-time-of-anarchy-investigating-a-smithy-site-forged-in-12th-century-civil-war/)) ;
  - la tannerie, dès qu'elle est bâtie, près de l'eau et loin des maisons, à cause de l'odeur : on y fait vêtements et chaussures ;
  - le four du potier, à l'écart et près de l'eau, comme au Céramique d'Athènes ;
  - les chasseurs, plus loin que les fermes (choix du jeu, pas une source précise).
- Ces maisons toutes proches restent un dessin : ceux qui y vivent sont comptés au village. Les fermes lointaines, elles, sont vraiment habitées depuis l'étape 46.

### Les réserves et les armes d'une tribu (Mat, 23/12)

- La fiche de tribu montre ce qu'elle garde (viande, grain, bêtes, chevaux, peaux, outils, jarres, argent), en quantité et en jours de nourriture, puis ses armes, au village ou parties avec l'armée. On ne fait que compter ce que la simulation suit déjà (`society/stock.ts`, affiché par `ui/stock.ts`).
- **Bois, pierre et argile** (`society/materials.ts`) sont de vrais tas au camp, comptés en charges (ce qu'une personne porte sur son dos). Les habitants les refont quand rien ne presse ; le grenier, le port, le rempart, le temple, le palais, les monuments, la forge, le potier et le feu en consomment. Si le tas est vide, l'ouvrier passe son heure à aller chercher ce qui manque. Une bande qui lève le camp laisse son tas derrière elle.
- Lances, arcs et boucliers sont devenus de vrais objets à l'étape 45.

---

### Le graphisme des villes (demande de Mat du 27/12)

Au premier regard : l'époque, la culture, la richesse et le rôle de chaque quartier. L'inspiration vient d'Age of Empires 3 (bâtiments chaleureux, abords vivants) et d'Empire Earth 2 (une ville qui change à chaque époque), sans rien leur prendre. Affichage seulement : la même graine garde la même histoire.

- **A. Un seul plan** (`render/townplan.ts`) : une place, le bâtiment du pouvoir, le sanctuaire, la cour des réserves, les ateliers près de l'eau, le port, l'enclos, puis les maisons le long des rues. Les rues suivent le relief, l'eau et les portes. Chaque bâtiment est un vrai bâtiment de la simulation ; seuls les petits objets sont décoratifs.
- **B. Une seule description** (`city-parts.ts`, `city-homes.ts`, `city-shapes.ts`, `city-modern.ts`, `townscape.ts`) : une forme et une liste d'objets, pour la 2D comme pour le relief, dans les six façons de bâtir et à toutes les époques.
- **C. Les réserves se voient** (`reserves.ts`) : grenier, tas de bois, de pierre, d'argile ou de métal, puis silos à jauge, charbon, acier, ciment et fûts. Leur hauteur suit le vrai stock, et des tests le vérifient.
- **D. Les ateliers aussi** (`society/shopstate.ts`) : fumée quand il tourne, volets clos ou barrière quand il est arrêté. Toucher un bâtiment (`ui/building-card.ts`) dit son rôle, son stock ou sa production, et ce qui lui manque.
- **E. La vie** : porteurs et camionnettes (`porters.ts`), fenêtres et lanternes la nuit, neige sur les toits (`materials.ts`), chantiers, usure, incendies et maisons brûlées (`ruins.ts`).
- **F. La vitesse** : images de bâtiments gardées par finesse (`building-sprites.ts`), objets regroupés et détails selon la distance en relief (`buildings3d.ts`).
- *Limites* : la simulation n'a pas d'entrepôt ni de caserne à part ; la cour montre donc les réserves de la tribu, et le râtelier ses armes. Les ruines ne sont retenues que le temps de la visite. Les camps de nomades gardent leur dessin.

---

### Le mode Conquête (demande de Mat du 27/12)

Un jeu de stratégie en temps réel, « style Age of Empires pour les troupes », où il faut battre un adversaire. C'est une page à part (`conquete.html`, code dans `src/rts/`) : la planète et ses habitants autonomes ne changent pas. Six étapes prévues : la bataille seule, la ville et le siège, l'économie, l'adversaire, le contenu, la finition.

**Étape 1, le bac à sable de bataille.** Deux armées égales, de 25 à 100 soldats par camp, sur un vrai coin de planète.

- **Un combat à part** (`battle.ts`). Celui de la planète (`society/war.ts`) avance d'heure en heure et ne peut pas obéir à un ordre direct. Celui-ci avance vingt fois par seconde ; mêmes ordres, même bataille.
- **Les troupes sont un tableau** (`units.ts`) : lancier, archer, cavalier et trébuchet au Moyen Âge ; piquier, mousquetaire, cavalier et canon à l'âge de la poudre. La lance arrête le cheval, le cheval rattrape le tireur, le tireur use la ligne de loin, l'engin punit les rangs serrés.
- **De vrais projectiles** : la corde se tire, la flèche part, vole, puis touche quelqu'un, un bouclier ou la terre. Un boulet rebondit. Rien n'est joué en boucle (`motion.ts`, `troops3d.ts`).
- **Des ordres** : avancer en combattant ou marcher, attaquer, tenir, s'arrêter, se replier. Les troupes gardent leurs rangs (`ranks.ts`) et contournent l'eau et les bois (`field.ts`).
- **L'adversaire** (`captain.ts`) donne les mêmes ordres que le joueur, sans tricher. Il est simple : le vrai adversaire est l'étape 4.
- **La fluidité se mesure sur l'appareil** (`meter.ts`) : la fin de bataille donne la moyenne et les pires moments. Le but est 200 soldats à l'écran à 30 images par seconde sur le téléphone de Mat. En dessous, on allège le dessin, puis on essaie WebGPU.
- *Limites* : pas de moral ni de fuite, pas de brouillard, le relief du champ est aplati pour que rien ne se cache derrière une bosse, et les hauteurs ne donnent aucun avantage.

## 6. Décisions prises (20/12/2026)

| Question | Décision | Conséquence dans le plan |
|---|---|---|
| Planète | Inspirée de la vraie Terre | Carte générée, mais avec des règles terrestres : continents, latitude, climats, biomes réalistes. Pas une copie exacte de la Terre |
| Départ | Plusieurs tribus éloignées | Étape 4 : 3 à 5 tribus placées loin les unes des autres, dans des biomes différents. On pourra comparer qui découvre le feu, et qui non |
| Vitesse | 1 vie ≈ 10 minutes réelles, paramétrable plus tard | Vie moyenne ~35 ans de jeu → ~1 an ≈ 17 s à vitesse x1. Le réglage sera une seule constante, exposée dans l'interface plus tard |
| Style de la vue en relief (22/12) | Pixel 32 bits par défaut ; 16 bits, 64 bits et réaliste au choix | Voir « L'aspect » |
| Style de la carte 2D | Réaliste | Carte aux couleurs naturelles (relief ombré, végétation, neige, eau), habitants petits et discrets, pas de pixel art |
| Extinction | Autorisée | Si tout le monde meurt, la chronique l'annonce et on relance une nouvelle planète. Pas d'aide cachée pour les sauver |
| Appareil | Téléphone et PC | Interface adaptative : tactile (glisser, pincer) et souris/clavier, dès l'étape 1 |
| Rejouer | Non | Pas de bouton « rejouer ». La graine reste en interne, uniquement pour corriger les bugs |
| Noms | Oui | Chaque habitant reçoit un nom généré, et la chronique raconte leurs exploits |
