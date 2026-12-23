/*
Le morceau : le code affiché, et les variations de chaque valeur cliquable.
Copyright (C) 2026. Licence GNU AGPL-3.0-or-later.

{nom}   valeur cliquable        {@piste} nom de piste (couper / remettre)
{~nom}  valeur d'un curseur      {+piste} outils ajoutés à la piste
Tout est en la mineur : n'importe quelle combinaison sonne juste.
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
      '  s({kick}).distort(crasse).gain(1.1).duckorbit("2:3:4:5:6").duckattack(.17).duckdepth({pompe}),',
      '  s({clap}).gain(.7).room(espace),',
      '  s({charley}).gain("[.4 .22 .55 .28]*4"),',
      '  s({shaker}).gain(.6).room(sine.range(0, .8).slow(8)).orbit(5),',
      ')',
      '  {+drums}',
    ] },
    { piste: 'bassline', lignes: [
      '{@bassline}: n({basse})',
      '  .add(n({voix})).scale("A1:minor").distort(crasse).distortvol(crasse.mul(-.2).add(1))',
      '  .layer(x => x.s({grain}).gain(.5), x => x.s("supersaw").gain(1.1)).detune(sine.range(.12, .45).slow(16))',
      '  .lpf(filtre).ftype(\'24db\').lpq({acide}).release(.09).sustain(.8).room(espace.mul(.4)).orbit(2)',
      '  {+bassline}',
    ] },
    { piste: 'arp', lignes: [
      '{@arp}: n({arpnotes}).fast({vitesse}).scale("A4:minor").s({arpson})',
      '  .sometimesBy(.15, x => x.scaleTranspose(7)).decay({pince}).sustain(0)',
      '  .lpf(filtre).lpq(4).gain(1.2).room(espace).roomsize(4).orbit(3)',
      '  {+arp}',
    ] },
    { piste: 'chops', lignes: [
      '{@chops}: s({sample}).slice(8, {tranches}).clip(1).speed({lecture})',
      '  .hpf(180).gain(.8).room(espace).orbit(4)',
      '  {+chops}',
    ] },
    { piste: 'lead', lignes: [
      '{@lead}: n({leadnotes}).scale("A4:minor").s({leadson}).release(.15)',
      '  .lpf(filtre).lpq(3).distort(crasse.mul(.5)).gain(.7).delay(.35).room(espace).orbit(6)',
      '  {+lead}',
    ] },
  ],

  curseurs: {
    tempo: { nom: 'tempo', min: 120, max: 180, depart: 150, pas: 1, aide: 'plus lent ou plus rapide' },
    filtre: { nom: 'filtre', min: 400, max: 4000, depart: 900, pas: 1, log: true, aide: 'à gauche sourd, à droite brillant' },
    espace: { nom: 'réverbération', min: 0, max: 1, depart: 0.3, pas: 0.01, aide: 'plus ou moins d’espace' },
    crasse: { nom: 'saturation', min: 0, max: 3, depart: 0.4, pas: 0.01, aide: 'plus ou moins sale' },
  },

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
    { id: 'chops', nom: 'voix' },
    { id: 'lead', nom: 'mélodie' },
  ],
  // les parties d'un morceau. Une nouvelle partie part de la partie la plus fournie :
  // garde / sans : sons gardés ou retirés ; plus : sons ajoutés ; filtre : mouvement ; coupure : silence avant la suite
  parties: [
    { id: 'intro', nom: 'intro', aide: 'le début, presque nu', mesures: 8, garde: ['kick', 'charley', 'arp'] },
    { id: 'trame', nom: 'trame', aide: 'la base du morceau', mesures: 8 },
    { id: 'montee', nom: 'montée', aide: 'sans grosse caisse ni basse, le son s’ouvre', mesures: 4, sans: ['kick', 'bassline'], filtre: 'ouvre', coupure: true },
    { id: 'pont', nom: 'pont', aide: 'on respire : sans batterie ni basse', mesures: 8, sans: ['kick', 'clap', 'charley', 'shaker', 'bassline'] },
    { id: 'drop', nom: 'drop', aide: 'tout revient, plus fort', mesures: 8, plus: ['kick', 'clap', 'charley'] },
    { id: 'fin', nom: 'fin', aide: 'on enlève, le son se ferme', mesures: 4, garde: ['kick', 'arp', 'chops'], filtre: 'ferme' },
    { id: 'libre', nom: 'libre', aide: 'partie vide, à toi de tout faire', mesures: 8, garde: [] },
  ],
  // ce que change chaque valeur, en mots simples
  noms: {
    drums: 'batterie', bassline: 'basse', arp: 'arpège', chops: 'voix', lead: 'mélodie', mix: 'tempo et ambiance',
    kick: 'grosse caisse', pompe: 'pompage', clap: 'claquement', charley: 'cymbales', shaker: 'shaker',
    basse: 'notes', voix: 'accord', grain: 'son', acide: 'acidité', arpnotes: 'notes', vitesse: 'vitesse', arpson: 'son', pince: 'longueur',
    sample: 'son', tranches: 'rythme', lecture: 'lecture', leadnotes: 'notes', leadson: 'son',
  },

  valeurs: {
    leadnotes: [
      ['"<[4@6 3@2 2@8] [0@6 2@2 3@8]>"', 'longue plainte'],
      ['"<[7@3 6@3 4@10] [7@3 9@3 6@10]>"', 'plus haute'],
      ['"[0@3 2@3 4@2 7@3 4@3 2@2]"', 'plus dansante'],
      ['"<[4@12 ~@4] [6@12 ~@4] [3@12 ~@4] [2@12 ~@4]>"', 'plus lente'],
      ['"[7 ~ 7 ~ 6 ~ 4 ~ 7 ~ 9 ~ 6 ~ 4 ~]"', 'plus saccadée'],
      ['"<[0@2 4@2 3@4 2@2 0@6] [0@2 4@2 6@4 7@8]>"', 'comme une question'],
    ],
    leadson: [
      ['"supersaw"', 'large et rave'],
      ['"square"', 'plus creux'],
      ['"sawtooth"', 'plus tranchant'],
      ['"triangle"', 'plus doux'],
      ['"pulse"', 'plus nasal'],
      ['"sine"', 'comme un sifflet'],
    ],
    kick: [
      ['"bd*4"', 'droit, sur chaque temps'],
      ['"bd bd bd [bd bd]"', 'une relance en fin de mesure'],
      ['"bd ~ ~ bd ~ ~ bd ~"', 'plus cassé'],
      ['"bd [~ bd] bd [bd ~ ~ bd]"', 'plus nerveux'],
      ['"bd*8"', 'deux fois plus rapide'],
      ['"bd ~ bd ~"', 'plus d’air'],
    ],
    pompe: [
      ['.8', 'le kick fait pomper'],
      ['.95', 'pompe plus fort'],
      ['1', 'pompe à fond'],
      ['.3', 'pompe à peine'],
      ['.5', 'pompe un peu'],
      ['.65', 'pompe souple'],
    ],
    clap: [
      ['"~ cp ~ cp"', 'classique'],
      ['"~ cp ~ [cp ~ ~ cp]"', 'avec un rebond'],
      ['"~ ~ cp ~"', 'plus rare'],
      ['"~ cp ~ [cp cp cp cp]"', 'une rafale à la fin'],
      ['"~ [cp ~ ~ cp] ~ cp"', 'plus syncopé'],
      ['"<~ [~ ~ ~ cp]>"', 'presque absent'],
    ],
    charley: [
      ['"hh*16"', 'régulier et rapide'],
      ['"[hh hh hh*2 hh]*4"', 'avec des roulements'],
      ['"[hh hh oh hh]*4"', 'plus ouvert'],
      ['"[hh*4 hh*8]*2"', 'accélère et ralentit'],
      ['"hh*32"', 'deux fois plus rapide'],
      ['"[~ oh]*4"', 'plus d’espace'],
    ],
    shaker: [
      ['"sh*16"', 'continu'],
      ['"[sh ~ sh sh]*4"', 'plus sautillant'],
      ['"[~ sh]*8"', 'à contretemps'],
      ['"sh*8"', 'plus calme'],
      ['"[sh sh*2]*4"', 'galope'],
      ['"sh*24"', 'triolets serrés'],
    ],
    basse: [
      ['"<[0@3 0@2 2@3 0@5 -1@3] [0@3 0@2 3@3 2@5 -1@3] [-2@3 -2@2 0@3 -2@5 -3@3] [-1@3 -1@2 2@3 -1@6 3@2]>"', 'bancale'],
      ['"<[0@7 0@3 -1@6] [-2@7 -2@3 -1@6]>"', 'plus lourde'],
      ['"<[0@3 0@3 0@2 2@3 0@3 -1@2] [-2@3 -2@3 -2@2 0@3 -1@3 -1@2]>"', 'plus dansante'],
      ['"<[0@10 2@6] [-2@10 0@6] [-1@10 3@6] [-3@10 -1@6]>"', 'plus mélancolique'],
      ['"<[0 0@2 0 0@2 2 0@2 0 -1@2 0@4]>"', 'plus hypnotique'],
      ['"<[0@3 4@2 3@3 2@5 0@3] [-2@3 2@2 0@3 -1@5 -3@3]>"', 'plus rave'],
    ],
    voix: [
      ['"0,4,9"', 'accord ouvert'],
      ['"0,4,7"', 'plus puissant'],
      ['"0,6,9"', 'plus triste'],
      ['"0,7,9"', 'plus tendu'],
      ['"0,7,11"', 'plus haut'],
      ['"0,2,4"', 'plus épais'],
    ],
    grain: [
      ['"square"', 'creux et massif'],
      ['"sawtooth"', 'plus sale'],
      ['"triangle"', 'plus rond'],
      ['"square,sawtooth"', 'plus gros'],
      ['"sine"', 'plus profond'],
      ['"pulse"', 'plus nasal'],
    ],
    acide: [
      ['6', 'un peu acide'],
      ['8', 'plus acide'],
      ['10', 'très acide'],
      ['0', 'tout doux'],
      ['2', 'plus lisse'],
      ['4', 'à peine acide'],
    ],
    arpnotes: [
      ['"0 2 4 7 4 2 9 7"', 'monte et redescend'],
      ['"0 7 2 7 4 7 9 7"', 'rebondit sur une note'],
      ['"0 0 7 0 0 9 0 7"', 'plus obsédant'],
      ['"0 ~ 4 7 ~ 2 4 ~"', 'plus troué'],
      ['"0 3 4 6 7 6 4 3"', 'plus mystérieux'],
      ['"9 7 4 2 7 4 2 0"', 'tombe en cascade'],
    ],
    vitesse: [
      ['"<2 4>"', 'alterne rapide et très rapide'],
      ['"<2 3>"', 'alterne avec des triolets'],
      ['"<4 3>"', 'plus rapide'],
      ['"<1 2>"', 'plus lent'],
      ['"<2 2 2 4>"', 'accélère de temps en temps'],
      ['"<1 4>"', 'grand écart'],
    ],
    arpson: [
      ['"square"', 'console de jeu'],
      ['"sawtooth"', 'plus tranchant'],
      ['"triangle"', 'plus doux'],
      ['"supersaw"', 'plus large'],
      ['"pulse"', 'plus fin'],
      ['"sine"', 'des gouttes'],
    ],
    pince: [
      ['.06', 'notes très courtes'],
      ['.1', 'un peu plus longues'],
      ['.2', 'plus longues'],
      ['.03', 'de simples clics'],
      ['.14', 'plus pleines'],
      ['.08', 'courtes'],
    ],
    sample: [
      ['"voix"', 'une voix découpée'],
      ['"robot"', 'voix de robot'],
      ['"modem"', 'vieux modem'],
      ['"choeur"', 'chœur de synthèse'],
      ['"radio"', 'radio déréglée'],
      ['"metal"', 'cloches métalliques'],
    ],
    tranches: [
      ['"<[0 ~ 3 [1 1] ~ 6 2 ~] [4 ~ [7 7] ~ 5 ~ 0 3]>"', 'découpe à trous'],
      ['irand(8).seg(16).degradeBy(.4)', 'au hasard'],
      ['"0 1 2 3 4 5 6 7"', 'dans l’ordre'],
      ['"[0 0 0 ~] ~ [4 4*2] ~"', 'bégaie'],
      ['"~ 0 ~ 5"', 'plus rare'],
      ['irand(8).seg(32).degradeBy(.5)', 'plus haché'],
    ],
    lecture: [
      ['1', 'vitesse normale'],
      ['"<1 2>"', 'saute à l’octave'],
      ['"1 -1"', 'à l’envers par moments'],
      ['2', 'plus aigu'],
      ['.5', 'plus grave'],
      ['"<1 1 [2 1] -1>"', 'plus fou'],
    ],
  },

  // la grille de chaque piste : valeur modifiée, lignes, façon de jouer
  // tenue : chaque note dure jusqu'à la suivante ; seule : une note à la fois
  grilles: {
    drums: { pas: [16, 32], lignes: [['kick', 'bd', 'kick'], ['clap', 'cp', 'clap'], ['charley', 'hh', 'charley'], ['charley', 'oh', 'ouvert'], ['shaker', 'sh', 'shaker']] },
    bassline: { pas: [8, 16], tenue: true, valeur: 'basse', degres: [7, 6, 5, 4, 3, 2, 0, -1, -2, -3, -4, -5] },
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
  },

  sons: ['bd', 'cp', 'hh', 'oh', 'sh', 'voix', 'robot', 'modem', 'choeur', 'radio', 'metal'],

  // ordre d'arrivée des pistes quand le morceau se construit tout seul
  construction: ['bassline', 'arp', 'drums', 'chops', 'lead'],

  // hauteur de chaque élément de batterie dans la punchcard
  batterie: { bd: 0, cp: 1, hh: 2, oh: 2, sh: 3 },
};
