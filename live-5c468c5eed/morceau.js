/*
Le morceau : le code affiché, et les variations de chaque valeur cliquable.
Copyright (C) 2026. Licence GNU AGPL-3.0-or-later.

{nom}   valeur cliquable        {@piste} nom de piste (couper / remettre)
{~nom}  valeur d'un curseur      {+piste} outils ajoutés à la piste
{=nom}  tonalité du morceau
Toutes les notes suivent la même gamme : n'importe quelle combinaison sonne juste.
Les liens partagés retiennent la place de chaque valeur : on ajoute à la fin des listes, on ne déplace rien.
*/
window.MORCEAU = {
  blocs: [
    { piste: null, lignes: [
      'setcpm({~tempo}/4)',
      'let filtre = slider({~filtre}, 400, 4000)',
      'let espace = slider({~espace}, 0, 1), crasse = slider({~crasse}, 0, 3)',
    ] },
    { piste: 'drums', lignes: [
      '{@drums}: stack(',
      '  s({kick}).n({kickson}).distort(crasse).gain(1.1).duckorbit("2:3:4:5:6").duckattack(.17).duckdepth({pompe}).postgain(slider({~v_kick}, 0, 1.5)),',
      '  s({clap}).n({clapson}).gain(.7).room(espace).postgain(slider({~v_clap}, 0, 1.5)),',
      '  s({charley}).n({charleyson}).gain("[.4 .22 .55 .28]*4").postgain(slider({~v_charley}, 0, 1.5)),',
      '  s({shaker}).n({shakerson}).gain(.6).room(sine.range(0, .8).slow(8)).orbit(5).postgain(slider({~v_shaker}, 0, 1.5)),',
      ')',
      '  {+drums}',
    ] },
    { piste: 'bassline', lignes: [
      '{@bassline}: n({basse})',
      '  .add(n({voix})).scale({=grave}).distort(crasse).distortvol(crasse.mul(-.2).add(1))',
      '  .layer(x => x.s({grain}).gain(.5), x => x.s("supersaw").gain(1.1)).detune(sine.range(.12, .45).slow(16))',
      '  .lpf(filtre).ftype(\'24db\').lpq({acide}).release(.09).sustain(.8).room(espace.mul(.4)).orbit(2).postgain(slider({~v_bassline}, 0, 1.5))',
      '  {+bassline}',
    ] },
    { piste: 'arp', lignes: [
      '{@arp}: n({arpnotes}).fast({vitesse}).scale({=aigu}).s({arpson})',
      '  .sometimesBy(.15, x => x.scaleTranspose(7)).decay({pince}).sustain(0)',
      '  .lpf(filtre).lpq(4).gain(1.2).room(espace).roomsize(4).orbit(3).postgain(slider({~v_arp}, 0, 1.5))',
      '  {+arp}',
    ] },
    { piste: 'chops', lignes: [
      '{@chops}: s({sample}).slice(8, {tranches}).clip(1).note({=hauteur}).speed({lecture})',
      '  .hpf(180).gain(.8).room(espace).orbit(4).postgain(slider({~v_chops}, 0, 1.5))',
      '  {+chops}',
    ] },
    { piste: 'lead', lignes: [
      '{@lead}: n({leadnotes}).scale({=aigu}).s({leadson}).release(.15)',
      '  .lpf(filtre).lpq(3).distort(crasse.mul(.5)).gain(.7).delay(.35).room(espace).orbit(6).postgain(slider({~v_lead}, 0, 1.5))',
      '  {+lead}',
    ] },
    // les transitions : écrites selon les options de la partie ({&…})
    { piste: null, fx: true, lignes: [
      '{&nom}: stack(',
      '  {&souffle},',
      '  {&roulement},',
      '  {&impact},',
      ').room(espace).postgain(slider({~v_fx}, 0, 1.5))',
    ] },
  ],

  curseurs: {
    tempo: { nom: 'tempo', min: 120, max: 180, depart: 150, pas: 1, aide: 'plus lent ou plus rapide' },
    filtre: { nom: 'filtre', min: 400, max: 4000, depart: 900, pas: 1, log: true, aide: 'à gauche sourd, à droite brillant' },
    espace: { nom: 'réverbération', min: 0, max: 1, depart: 0.3, pas: 0.01, aide: 'plus ou moins d’espace' },
    crasse: { nom: 'saturation', min: 0, max: 3, depart: 0.4, pas: 0.01, aide: 'plus ou moins sale' },
    ...Object.fromEntries(['kick', 'clap', 'charley', 'shaker', 'bassline', 'arp', 'chops', 'lead', 'fx']
      .map((id) => ['v_' + id, { nom: 'volume', min: 0, max: 1.5, depart: 1, pas: 0.01, aide: 'volume de ce son' }])),
  },

  // la tonalité : note de base et gamme, pour tout le morceau
  // les samples ne contiennent que la do ré mi sol, communs aux trois gammes
  bases: [
    { nom: 'la', grave: 'A1', aigu: 'A4', hauteur: 36, demi: 9 },
    { nom: 'do', grave: 'C2', aigu: 'C5', hauteur: 39, demi: 0 },
    { nom: 'ré', grave: 'D2', aigu: 'D5', hauteur: 41, demi: 2 },
    { nom: 'mi', grave: 'E1', aigu: 'E4', hauteur: 31, demi: 4 },
    { nom: 'fa', grave: 'F1', aigu: 'F4', hauteur: 32, demi: 5 },
    { nom: 'sol', grave: 'G1', aigu: 'G4', hauteur: 34, demi: 7 },
  ],
  gammes: [
    { nom: 'mélancolique', code: 'minor', pas: [0, 2, 3, 5, 7, 8, 10] },
    { nom: 'sombre', code: 'phrygian', pas: [0, 1, 3, 5, 7, 8, 10] },
    { nom: 'planante', code: 'dorian', pas: [0, 2, 3, 5, 7, 9, 10] },
  ],

  // chaque ligne : [ce qui s'écrit dans le code, l'aide au survol]
  // on part de rien : les sons à ajouter un par un
  // element : une ligne de la batterie ; sinon une piste entière
  ajouts: [
    { id: 'kick', element: true, nom: 'grosse caisse' },
    { id: 'clap', element: true, nom: 'claquement' },
    { id: 'charley', element: true, nom: 'cymbales' },
    { id: 'shaker', element: true, nom: 'shaker' },
    { id: 'bassline', nom: 'basse' },
    { id: 'arp', nom: 'arpège' },
    { id: 'chops', nom: 'voix et bruits' },
    { id: 'lead', nom: 'mélodie' },
  ],
  // quand on ajoute un son : la question, puis les valeurs à choisir (le son, le rythme ou les notes, le reste)
  choix: {
    kick: ['quelle grosse caisse ?', 'kickson', 'kick', 'pompe'],
    clap: ['quel claquement ?', 'clapson', 'clap'],
    charley: ['quelles cymbales ?', 'charleyson', 'charley'],
    shaker: ['quel shaker ?', 'shakerson', 'shaker'],
    bassline: ['quelle basse ?', 'grain', 'basse', 'voix', 'acide'],
    arp: ['quel arpège ?', 'arpson', 'arpnotes', 'vitesse', 'pince'],
    chops: ['quelle voix, quel bruit ?', 'sample', 'tranches', 'lecture'],
    lead: ['quelle mélodie ?', 'leadson', 'leadnotes'],
  },
  // les parties d'un morceau. Une nouvelle partie part de la partie la plus fournie :
  // garde / sans : sons gardés ou retirés ; plus : sons ajoutés ; filtre : mouvement ; coupure : silence avant la suite ; debut, vers : transitions
  parties: [
    { id: 'intro', nom: 'intro', aide: 'le début, presque nu', mesures: 8, garde: ['kick', 'charley', 'arp'], vers: 'souffle' },
    { id: 'trame', nom: 'trame', aide: 'la base du morceau', mesures: 8 },
    { id: 'montee', nom: 'montée', aide: 'sans grosse caisse ni basse, le son s’ouvre', mesures: 4, sans: ['kick', 'bassline'], filtre: 'ouvre', coupure: true, vers: 'tout' },
    { id: 'pont', nom: 'pont', aide: 'on respire : sans batterie ni basse', mesures: 8, sans: ['kick', 'clap', 'charley', 'shaker', 'bassline'], debut: 'impact', vers: 'souffle' },
    { id: 'drop', nom: 'drop', aide: 'tout revient, plus fort', mesures: 8, plus: ['kick', 'clap', 'charley'], debut: 'impact' },
    { id: 'fin', nom: 'fin', aide: 'on enlève, le son se ferme', mesures: 4, garde: ['kick', 'arp', 'chops'], filtre: 'ferme' },
    { id: 'libre', nom: 'libre', aide: 'partie vide, à toi de tout faire', mesures: 8, garde: [] },
  ],
  // ce que change chaque valeur, en mots simples
  noms: {
    fx: 'transitions', drums: 'batterie', bassline: 'basse', arp: 'arpège', chops: 'voix', lead: 'mélodie', mix: 'tempo et ambiance',
    kick: 'grosse caisse', pompe: 'pompage', clap: 'claquement', charley: 'cymbales', shaker: 'shaker',
    basse: 'notes', voix: 'accord', grain: 'son', acide: 'acidité', arpnotes: 'notes', vitesse: 'vitesse', arpson: 'son', pince: 'longueur',
    kickson: 'son du kick', clapson: 'son du claquement', charleyson: 'son des cymbales', shakerson: 'son du shaker',
    sample: 'son', tranches: 'rythme', lecture: 'lecture', leadnotes: 'notes', leadson: 'son',
  },

  valeurs: {
    kickson: [
      ['0', 'ronde'],
      ['1', 'dure'],
      ['2', 'sèche'],
      ['3', 'profonde'],
      ['4', 'hardcore'],
    ],
    clapson: [
      ['0', 'mains'],
      ['1', 'caisse claire'],
      ['2', 'rim'],
      ['3', 'doigts'],
    ],
    charleyson: [
      ['0', 'métal'],
      ['1', 'sèches'],
      ['2', 'cloche'],
    ],
    shakerson: [
      ['0', 'shaker'],
      ['1', 'tambourin'],
      ['2', 'clic'],
    ],
    leadnotes: [
      ['"<[4@6 3@2 2@8] [0@6 2@2 3@8]>"', 'plainte'],
      ['"<[7@3 6@3 4@10] [7@3 9@3 6@10]>"', 'haute'],
      ['"[0@3 2@3 4@2 7@3 4@3 2@2]"', 'dansante'],
      ['"<[4@12 ~@4] [6@12 ~@4] [3@12 ~@4] [2@12 ~@4]>"', 'lente'],
      ['"[7 ~ 7 ~ 6 ~ 4 ~ 7 ~ 9 ~ 6 ~ 4 ~]"', 'saccadée'],
      ['"<[0@2 4@2 3@4 2@2 0@6] [0@2 4@2 6@4 7@8]>"', 'question'],
      ['"<[0@2 ~@2 1@2 ~@2 0@8] [0@2 ~@2 3@2 ~@2 1@8]>"', 'menaçante'],
      ['"[0@2 0 0 3@2 0 0 4@2 0 0 3@2 2@2]"', 'entêtante'],
      ['"<[7@2 ~ 7 ~@2 6@2 ~@4 4@4] [7@2 ~ 7 ~@2 9@2 ~@4 6@4]>"', 'appel'],
      ['"<0 2 1 3>"', 'nappe'],
    ],
    leadson: [
      ['"supersaw"', 'rave'],
      ['"square"', 'creux'],
      ['"sawtooth"', 'tranchant'],
      ['"triangle"', 'doux'],
      ['"pulse"', 'nasal'],
      ['"sine"', 'sifflet'],
      ['"sawtooth,square"', 'épais'],
      ['"supersaw,sine"', 'large'],
    ],
    kick: [
      ['"bd*4"', 'droit'],
      ['"bd bd bd [bd bd]"', 'relance'],
      ['"bd ~ ~ bd ~ ~ bd ~"', 'cassé'],
      ['"bd [~ bd] bd [bd ~ ~ bd]"', 'nerveux'],
      ['"bd*8"', 'double'],
      ['"bd ~ bd ~"', 'aéré'],
      ['"<[bd*4] [bd bd bd [bd bd bd bd]]>"', 'roulement'],
      ['"bd [bd ~ ~ bd] bd [~ ~ bd ~]"', 'galop'],
      ['"bd ~ [~ bd] ~"', 'lent'],
      ['"bd ~ ~ ~ ~ ~ bd ~ ~ ~ bd ~ ~ ~ ~ ~"', 'breakbeat'],
      ['"bd ~ [~ ~ bd ~] bd"', 'trébuche'],
      ['"bd(5,16)"', 'tribal'],
    ],
    pompe: [
      ['.8', 'normal'],
      ['.95', 'fort'],
      ['1', 'à fond'],
      ['.3', 'à peine'],
      ['.5', 'léger'],
      ['.65', 'souple'],
    ],
    clap: [
      ['"~ cp ~ cp"', 'classique'],
      ['"~ cp ~ [cp ~ ~ cp]"', 'rebond'],
      ['"~ ~ cp ~"', 'rare'],
      ['"~ cp ~ [cp cp cp cp]"', 'rafale'],
      ['"~ [cp ~ ~ cp] ~ cp"', 'syncopé'],
      ['"<~ [~ ~ ~ cp]>"', 'discret'],
      ['"~ ~ ~ cp"', 'en fin'],
      ['"~ cp [~ cp] ~"', 'décalé'],
      ['"cp(3,8)"', 'tribal'],
      ['"<[~ cp ~ cp] [~ cp ~ [cp cp]]>"', 'relance'],
    ],
    charley: [
      ['"hh*16"', 'régulier'],
      ['"[hh hh hh*2 hh]*4"', 'roulements'],
      ['"[hh hh oh hh]*4"', 'ouvert'],
      ['"[hh*4 hh*8]*2"', 'élastique'],
      ['"hh*32"', 'double'],
      ['"[~ oh]*4"', 'espacé'],
      ['"[~ hh]*4"', 'contretemps'],
      ['"hh(11,16)"', 'tribal'],
      ['"[hh ~ oh ~]*4"', 'respire'],
      ['"hh*8"', 'simple'],
      ['"[hh hh ~ hh]*4"', 'à trous'],
    ],
    shaker: [
      ['"sh*16"', 'continu'],
      ['"[sh ~ sh sh]*4"', 'sautille'],
      ['"[~ sh]*8"', 'contretemps'],
      ['"sh*8"', 'calme'],
      ['"[sh sh*2]*4"', 'galope'],
      ['"sh*24"', 'triolets'],
      ['"sh(7,16)"', 'tribal'],
      ['"[~ ~ sh sh]*4"', 'relance'],
      ['"[sh ~ ~ sh]*4"', 'boite'],
    ],
    basse: [
      ['"<[0@3 0@2 2@3 0@5 -1@3] [0@3 0@2 3@3 2@5 -1@3] [-2@3 -2@2 0@3 -2@5 -3@3] [-1@3 -1@2 2@3 -1@6 3@2]>"', 'bancale'],
      ['"<[0@7 0@3 -1@6] [-2@7 -2@3 -1@6]>"', 'lourde'],
      ['"<[0@3 0@3 0@2 2@3 0@3 -1@2] [-2@3 -2@3 -2@2 0@3 -1@3 -1@2]>"', 'dansante'],
      ['"<[0@10 2@6] [-2@10 0@6] [-1@10 3@6] [-3@10 -1@6]>"', 'triste'],
      ['"<[0 0@2 0 0@2 2 0@2 0 -1@2 0@4]>"', 'hypnotique'],
      ['"<[0@3 4@2 3@3 2@5 0@3] [-2@3 2@2 0@3 -1@5 -3@3]>"', 'rave'],
      ['"[~ 0 0 0]*4"', 'roulante'],
      ['"[~ 0]*4"', 'contretemps'],
      ['"<[0@3 0@3 0@2 0@3 0@3 1@2] [0@3 0@3 0@2 0@3 1@3 -1@2]>"', 'menaçante'],
      ['"[0 0 7 0 ~ 0 3 0 0 7 0 ~ 1 0 -1 0]"', 'acide'],
      ['"[0 7 0 0 5 0 7 3 0 0 7 0 4 0 2 7]"', 'acide folle'],
      ['"<0 0 -2 -1>"', 'longue'],
    ],
    voix: [
      ['"0,4,9"', 'ouvert'],
      ['"0,4,7"', 'puissant'],
      ['"0,6,9"', 'triste'],
      ['"0,7,9"', 'tendu'],
      ['"0,7,11"', 'haut'],
      ['"0,2,4"', 'épais'],
      ['"0"', 'une note'],
      ['"0,7"', 'octave'],
    ],
    grain: [
      ['"square"', 'creux'],
      ['"sawtooth"', 'sale'],
      ['"triangle"', 'rond'],
      ['"square,sawtooth"', 'gros'],
      ['"sine"', 'profond'],
      ['"pulse"', 'nasal'],
      ['"sawtooth,triangle"', 'sale rond'],
    ],
    acide: [
      ['6', 'un peu'],
      ['8', 'plus'],
      ['10', 'beaucoup'],
      ['0', 'zéro'],
      ['2', 'lisse'],
      ['4', 'à peine'],
      ['14', 'couine'],
      ['18', 'hurle'],
    ],
    arpnotes: [
      ['"0 2 4 7 4 2 9 7"', 'vague'],
      ['"0 7 2 7 4 7 9 7"', 'rebond'],
      ['"0 0 7 0 0 9 0 7"', 'obsédant'],
      ['"0 ~ 4 7 ~ 2 4 ~"', 'troué'],
      ['"0 3 4 6 7 6 4 3"', 'mystère'],
      ['"9 7 4 2 7 4 2 0"', 'cascade'],
      ['"0 0 1 0 0 0 3 0"', 'gratte'],
      ['"0 4 7 11 7 4"', 'sauts'],
      ['"[0,4] ~ ~ [0,4] ~ ~ [2,6] ~"', 'accords'],
      ['"7 7 7 7 6 6 4 4"', 'escalier'],
      ['"0 ~ ~ 2 ~ ~ 4 ~"', 'boite'],
    ],
    vitesse: [
      ['"<2 4>"', 'alterne'],
      ['"<2 3>"', 'triolets'],
      ['"<4 3>"', 'rapide'],
      ['"<1 2>"', 'lente'],
      ['"<2 2 2 4>"', 'accélère'],
      ['"<1 4>"', 'grand écart'],
      ['"1"', 'posée'],
      ['"2"', 'régulière'],
      ['"4"', 'très rapide'],
    ],
    arpson: [
      ['"square"', 'console'],
      ['"sawtooth"', 'tranchant'],
      ['"triangle"', 'doux'],
      ['"supersaw"', 'large'],
      ['"pulse"', 'fin'],
      ['"sine"', 'gouttes'],
      ['"sawtooth,square"', 'épais'],
      ['"supersaw,square"', 'énorme'],
    ],
    pince: [
      ['.06', 'très court'],
      ['.1', 'moyen'],
      ['.2', 'long'],
      ['.03', 'clic'],
      ['.14', 'plein'],
      ['.08', 'court'],
      ['.3', 'résonne'],
      ['.5', 'nappe'],
    ],
    sample: [
      ['"voix"', 'voix'],
      ['"robot"', 'robot'],
      ['"modem"', 'modem'],
      ['"choeur"', 'chœur'],
      ['"radio"', 'radio'],
      ['"metal"', 'cloches'],
      ['"sirene"', 'sirène'],
      ['"cri"', 'cris'],
      ['"stab"', 'accord rave'],
      ['"gouttes"', 'gouttes'],
    ],
    tranches: [
      ['"<[0 ~ 3 [1 1] ~ 6 2 ~] [4 ~ [7 7] ~ 5 ~ 0 3]>"', 'à trous'],
      ['irand(8).seg(16).degradeBy(.4)', 'hasard'],
      ['"0 1 2 3 4 5 6 7"', 'dans l’ordre'],
      ['"[0 0 0 ~] ~ [4 4*2] ~"', 'bégaie'],
      ['"~ 0 ~ 5"', 'rare'],
      ['irand(8).seg(32).degradeBy(.5)', 'haché'],
      ['"0 ~ ~ ~"', 'une fois'],
      ['"~ ~ 0 ~ ~ 3 ~ ~"', 'répond'],
      ['"[0 1]*4"', 'aller-retour'],
      ['"<[0 ~ ~ ~] [~ ~ 4 ~]>"', 'très rare'],
    ],
    lecture: [
      ['1', 'normale'],
      ['"<1 2>"', 'octave'],
      ['"1 -1"', 'à l’envers'],
      ['2', 'aiguë'],
      ['.5', 'grave'],
      ['"<1 1 [2 1] -1>"', 'folle'],
    ],
  },

  // la grille de chaque piste : valeur modifiée, lignes, façon de jouer
  // tenue : une case = une note courte, qui peut être prolongée ; seule : une note à la fois
  grilles: {
    drums: { pas: [16, 32], lignes: [['kick', 'bd', 'kick'], ['clap', 'cp', 'clap'], ['charley', 'hh', 'charley'], ['charley', 'oh', 'ouvert'], ['shaker', 'sh', 'shaker']] },
    bassline: { pas: [8, 16], tenue: true, valeur: 'basse', degres: [7, 6, 5, 4, 3, 2, 1, 0, -1, -2, -3, -4, -5] },
    arp: { pas: [4, 6, 8, 12, 16], valeur: 'arpnotes', degres: [11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0] },
    chops: { pas: [8, 16], seule: true, valeur: 'tranches', degres: [7, 6, 5, 4, 3, 2, 1, 0], noms: (d) => `tranche ${d + 1}` },
    lead: { pas: [8, 16], tenue: true, valeur: 'leadnotes', degres: [11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0] },
  },

  // les outils à empiler : # est la valeur, cliquable dans le code
  outils: {
    ply: { nom: 'répète', code: '.ply(#)', v: ['"<1 2>"', '2', '"<1 1 2 4>"', '3'], aide: 'chaque son est répété' },
    trous: { nom: 'troue', code: '.degradeBy(#)', v: ['.3', '.5', '.15'], aide: 'enlève des sons au hasard' },
    rev: { nom: 'à l’envers', code: '.rev()', aide: 'joue la mesure à l’envers' },
    palin: { nom: 'aller-retour', code: '.palindrome()', aide: 'une mesure à l’endroit, une à l’envers' },
    iter: { nom: 'tourne', code: '.iter(#)', v: ['4', '8', '2'], aide: 'commence un peu plus loin à chaque mesure' },
    every: { nom: 's’emballe', code: '.every(#, x => x.fast(2))', v: ['4', '2', '8', '3'], aide: 'double de vitesse de temps en temps' },
    swing: { nom: 'swing', code: '.swingBy(#, 8)', v: ['1/3', '1/6', '1/2'], aide: 'balance le rythme' },
    struct: { nom: 'rythme imposé', code: '.struct(#)', v: ['"x(5,8)"', '"x(3,8)"', '"x(7,16)"', '"x(9,16)"', '"x*16"'], aide: 'force un rythme syncopé', pistes: ['bassline', 'arp', 'lead', 'chops'] },
    module: { nom: 'module', code: '.scaleTranspose(#)', v: ['"<0 2 -1 3>"', '"<0 0 4 2>"', '"<0 -2 -1 -3>"', '"<0 1 2 4>"'], aide: 'la mélodie monte et descend au fil des mesures', pistes: ['bassline', 'arp', 'lead'] },
    harmonie: { nom: 'harmonie', code: '.superimpose(x => x.scaleTranspose(#))', v: ['2', '4', '-3', '"<2 4>"'], aide: 'ajoute une deuxième voix', pistes: ['arp', 'lead'] },
    octave: { nom: 'octave', code: '.scaleTranspose(#)', v: ['"<0 7>"', '7', '"<0 0 0 7>"', '"0 7"'], aide: 'saute à l’octave', pistes: ['bassline', 'arp', 'lead'] },
    echo: { nom: 'écho aigu', code: '.off(#, x => x.scaleTranspose(7).gain(.4))', v: ['1/8', '3/16', '1/4', '1/16'], aide: 'une copie plus haute répond', pistes: ['bassline', 'arp', 'lead'] },
    delay: { nom: 'écho', code: '.delay(#)', v: ['.4', '.6', '.8'], aide: 'répétitions qui s’éloignent' },
    trem: { nom: 'hachoir', code: '.tremolosync(#)', v: ['8', '16', '4', '"<4 8 16>"'], aide: 'coupe le son en rythme' },
    phaser: { nom: 'phaser', code: '.phaser(#)', v: ['2', '.5', '4', '8'], aide: 'balayage liquide' },
    crush: { nom: 'écrase', code: '.crush(#)', v: ['5', '4', '3', '7'], aide: 'son numérique abîmé' },
    coarse: { nom: 'pixelise', code: '.coarse(#)', v: ['6', '12', '20', '3'], aide: 'vieille console' },
    vowel: { nom: 'voyelles', code: '.vowel(#)', v: ['"<a e i o>"', '"<a o>"', '"a i u e"', '"<i u>"'], aide: 'fait parler le son' },
    fm: { nom: 'métal', code: '.fm(#)', v: ['2', '4', '8', '1'], aide: 'timbre métallique', pistes: ['bassline', 'arp', 'lead'] },
    vib: { nom: 'vibrato', code: '.vib(#).vibmod(.25)', v: ['5', '7', '3'], aide: 'la note tremble', pistes: ['bassline', 'arp', 'lead'] },
    laser: { nom: 'laser', code: '.penv(#).pdecay(.07)', v: ['12', '24', '36', '-12'], aide: 'attaque qui plonge' },
    allege: { nom: 'allège', code: '.hpf(#)', v: ['300', '700', '1500'], aide: 'enlève les graves' },
    pan: { nom: 'gauche-droite', code: '.pan(sine.fast(#))', v: ['1', '2', '4', '.25'], aide: 'se promène entre les oreilles' },
    jux: { nom: 'miroir stéréo', code: '.jux(rev)', aide: 'à l’endroit à gauche, à l’envers à droite' },
    longue: { nom: 'notes longues', code: '.clip(#)', v: ['2', '4', '8', '"<1 4>"'], aide: 'les notes durent plus longtemps', pistes: ['bassline', 'lead'] },
  },

  // nom dans le code -> fichiers ; .n(1) joue le deuxième
  sons: {
    bd: ['bd', 'bd_dur', 'bd_sec', 'bd_rond', 'bd_gabber'],
    cp: ['cp', 'cp_caisse', 'cp_rim', 'cp_doigts'],
    hh: ['hh', 'hh_sec', 'hh_ride'], oh: ['oh', 'oh_sec', 'oh_ride'],
    sh: ['sh', 'sh_tamb', 'sh_clic'],
    voix: ['voix'], robot: ['robot'], modem: ['modem'], choeur: ['choeur'], radio: ['radio'], metal: ['metal'],
    sirene: ['sirene'], cri: ['cri'], stab: ['stab'], gouttes: ['gouttes'], impact: ['impact'],
  },

  // les départs tout prêts : place des valeurs dans les listes ci-dessus ; plusieurs = une au hasard
  styles: [
    { id: 'hard', nom: 'hard techno', aide: 'sombre, saturé, qui fonce', gamme: 1, tempo: [148, 155], filtre: 1500, espace: 0.2, crasse: 1.1, sons: ['kick', 'clap', 'charley', 'bassline', 'chops'],
      v: { kick: [0, 1, 6], kickson: 1, pompe: 1, clap: [0, 3, 8], clapson: [0, 1], charley: [6, 0], charleyson: 1, basse: [6, 8], voix: 6, grain: 1, acide: [0, 5], sample: [7, 1, 6], tranches: [4, 6, 3], arpnotes: [6, 2], arpson: 1, vitesse: 7, leadnotes: 6, leadson: [2, 6] },
      outils: { bassline: [null, ['crush', 3]], chops: [['delay', 0], ['laser', 0]] } },
    { id: 'acid', nom: 'acid', aide: 'la basse qui couine', gamme: [0, 1], tempo: [134, 142], filtre: 1100, espace: 0.2, crasse: 1.2, sons: ['kick', 'clap', 'charley', 'bassline'],
      v: { kick: 0, kickson: [0, 2], pompe: [4, 5], clap: [0, 1], clapson: [0, 3], charley: [6, 8, 2], charleyson: [0, 1], basse: [9, 10], voix: 6, grain: [1, 0], acide: [6, 7], arpnotes: [6, 2], arpson: 1, vitesse: 6, sample: [1, 9], tranches: 4, leadnotes: 7, leadson: 2 },
      outils: { bassline: [null, ['octave', 2], ['delay', 0]] } },
    { id: 'hypno', nom: 'hypnotique', aide: 'une boucle qui tourne sans fin', gamme: [0, 2], tempo: [130, 136], filtre: 1000, espace: 0.55, crasse: 0.3, sons: ['kick', 'charley', 'shaker', 'bassline', 'arp'],
      v: { kick: 0, kickson: [0, 3], pompe: 0, clap: 2, clapson: 2, charley: [6, 7, 10], charleyson: [2, 1], shaker: [2, 6, 8], shakerson: [0, 2], basse: [4, 7], voix: [6, 7], grain: 2, acide: 4, arpnotes: [6, 1, 10], arpson: [2, 5], vitesse: [6, 7], pince: [2, 4], sample: [9, 3], tranches: 4, leadnotes: 9, leadson: 3 },
      outils: { arp: [['iter', 0], ['module', 1], ['phaser', 1]] } },
    { id: 'dub', nom: 'dub techno', aide: 'accords noyés dans l’écho', gamme: [0, 2], tempo: [122, 128], filtre: 1300, espace: 0.75, crasse: 0.1, sons: ['kick', 'charley', 'shaker', 'bassline', 'arp'],
      v: { kick: 0, kickson: 3, pompe: 5, clap: 6, clapson: 2, charley: [6, 9], charleyson: 0, shaker: [2, 3], basse: [11, 3], voix: 7, grain: 4, acide: 3, arpnotes: 8, arpson: [3, 1], vitesse: 6, pince: [2, 6], sample: 8, tranches: [6, 7], leadnotes: 9, leadson: 3 },
      outils: { arp: [['delay', 1], ['delay', 0]], chops: [['delay', 1]] } },
    { id: 'rave', nom: 'rave', aide: 'accords et mélodie à pleins poumons', gamme: 0, tempo: [142, 148], filtre: 2400, espace: 0.35, crasse: 0.6, sons: ['kick', 'clap', 'charley', 'bassline', 'chops', 'lead'],
      v: { kick: [0, 1], kickson: [0, 2], pompe: 0, clap: [0, 9], clapson: [0, 1], charley: [2, 8], charleyson: [0, 1], basse: [6, 5], voix: [0, 1], grain: 1, acide: 0, sample: [8, 0], tranches: [0, 8], arpnotes: [0, 7], arpson: 1, vitesse: 7, leadnotes: [2, 1, 7], leadson: 0 },
      outils: { lead: [null, ['harmonie', 0]] } },
    { id: 'planant', nom: 'mélodique', aide: 'doux et mélancolique', gamme: [2, 0], tempo: [124, 130], filtre: 1800, espace: 0.6, crasse: 0.05, sons: ['kick', 'charley', 'shaker', 'bassline', 'arp', 'lead'],
      v: { kick: 0, kickson: 3, pompe: 0, clap: 0, clapson: 3, charley: [6, 9], charleyson: [0, 2], shaker: [3, 2], basse: [3, 1], voix: [6, 1], grain: 2, acide: 3, arpnotes: [0, 7, 1], arpson: [2, 5], vitesse: 7, pince: [2, 4], sample: [3, 9], tranches: [6, 7], leadnotes: [0, 3, 5], leadson: [3, 0] },
      outils: { arp: [['delay', 0], ['echo', 1]], lead: [['delay', 0]] } },
    { id: 'indus', nom: 'industriel', aide: 'machines et métal', gamme: 1, tempo: [136, 145], filtre: 1200, espace: 0.4, crasse: 1.8, sons: ['kick', 'clap', 'charley', 'shaker', 'bassline', 'chops'],
      v: { kick: [2, 9, 10], kickson: [1, 0], pompe: 0, clap: [2, 6, 8], clapson: 1, charley: [7, 10], charleyson: [1, 2], shaker: [6, 1], shakerson: [1, 2], basse: [1, 8], voix: [6, 3], grain: 1, acide: 5, sample: [5, 2, 4], tranches: [3, 7, 5], lecture: [4, 0, 2], arpnotes: 3, arpson: 1, vitesse: 7, leadnotes: 6, leadson: 2 },
      outils: { chops: [['crush', 1], ['coarse', 0]], bassline: [['fm', 0], null] } },
    { id: 'gabber', nom: 'hardcore', aide: 'très vite, très fort', gamme: 1, tempo: [168, 176], filtre: 2600, espace: 0.25, crasse: 1.4, sons: ['kick', 'charley', 'chops', 'lead'],
      v: { kick: [0, 1, 6], kickson: 4, pompe: 2, clap: [0, 3], clapson: 1, charley: 6, charleyson: 1, basse: 8, voix: 6, grain: 1, sample: [7, 8, 6], tranches: [3, 6, 0], leadnotes: [2, 7, 4], leadson: [0, 2], arpnotes: 2, arpson: 1, vitesse: 7 },
      outils: { lead: [null, ['octave', 0]] } },
  ],

  // ordre d'arrivée des pistes quand le morceau se construit tout seul
  construction: ['bassline', 'arp', 'drums', 'chops', 'lead'],

  // hauteur de chaque élément de batterie dans la punchcard
  batterie: { bd: 0, cp: 1, hh: 2, oh: 2, sh: 3 },
};

// plusieurs basses, plusieurs mélodies : des copies complètes, réglables à part
// (on ajoute à la fin, on ne renomme rien : les liens partagés en dépendent)
for (const [comme, id, rang, apres] of [['bassline', 'bassline2', 1, 'bassline'], ['lead', 'lead2', 1, 'lead'], ['lead', 'lead3', 2, 'lead2']]) {
  const M = window.MORCEAU, n = rang + 1, [question, ...values] = M.choix[comme], nom = `${M.noms[comme]} ${n}`;
  const after = (list, test, item) => list.splice(list.findIndex(test) + 1, 0, item);
  const bloc = M.blocs.find((b) => b.piste === comme);
  after(M.blocs, (b) => b.piste === apres, { piste: id, lignes: bloc.lignes.map((l) => l.replace(/\{([~@+]?)(\w+)\}/g, (all, kind, name) => (name === comme ? `{${kind}${id}}` : name === 'v_' + comme ? `{~v_${id}}` : values.includes(name) ? `{${kind}${name}${n}}` : all))) });
  after(M.ajouts, (a) => a.id === apres, { id, nom, comme, rang, apres });
  after(M.construction, (p) => p === apres, id);
  M.choix[id] = [question, ...values.map((v) => v + n)];
  M.curseurs['v_' + id] = M.curseurs['v_' + comme];
  M.grilles[id] = { ...M.grilles[comme], valeur: M.grilles[comme].valeur + n };
  M.noms[id] = nom;
  for (const v of values) { M.valeurs[v + n] = M.valeurs[v]; M.noms[v + n] = M.noms[v]; }
  for (const o of Object.values(M.outils)) if (o.pistes?.includes(comme)) o.pistes.push(id);
}
