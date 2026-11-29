/* ==========================================================
   ACADÉMIE GARÇON PRINTEMPS — DARK SCHOOL MUSICAL TOUR
   Fichier de configuration : c'est le seul fichier à modifier
   pour ajouter un concert ou les photos d'Erwane.
   ----------------------------------------------------------
   Ajouter des photos :
   1. Mettre les fichiers dans  assets/photos/<id-du-concert>/
   2. Écrire leurs noms dans la liste "photos" du concert.
   ========================================================== */

window.GP_CONFIG = {
  photographe: "Erwane",
  serie: "POP ALTERNATIVE SECTION SOUL",
  mention: "TRÈS BIEN (ON SAIT PAS COMMENT)",

  concerts: [
    { id: "dijon-2026-09-04",   date: "2026-09-04", ville: "DIJON",   dept: "021", salle: "LALALIB",            photos: [] },
    { id: "paris-2026-09-26",   date: "2026-09-26", ville: "PARIS",   dept: "075", salle: "LES TROIS BAUDETS",  photos: [] },
    { id: "paris-2026-10-08",   date: "2026-10-08", ville: "PARIS",   dept: "075", salle: "LA GAÎTÉ LYRIQUE",   photos: [] },
    { id: "paris-2026-10-17",   date: "2026-10-17", ville: "PARIS",   dept: "075", salle: "CRIMSON SESSIONS",   photos: [] },
    { id: "auxerre-2026-10-23", date: "2026-10-23", ville: "AUXERRE", dept: "089", salle: "LE SILEX",           photos: [] },
    // Photos de DÉMO : à remplacer par celles d'Erwane
    { id: "paris-2026-11-18",   date: "2026-11-18", ville: "PARIS",   dept: "075", salle: "SALLE PLEYEL",
      photos: ["01.webp", "stand-01.webp", "tondeuse.webp"] },
    { id: "lyon-2026-11-19",    date: "2026-11-19", ville: "LYON",    dept: "069", salle: "MARCHÉ GARE",        photos: [] },
    { id: "rennes-2026-12-05",  date: "2026-12-05", ville: "RENNES",  dept: "035", salle: "BARS EN TRANS",      photos: [] },
    { id: "nantes-2027-01-21",  date: "2027-01-21", ville: "NANTES",  dept: "044", salle: "LE FERRAILLEUR",     photos: [] },
    { id: "lille-2027-01-22",   date: "2027-01-22", ville: "LILLE",   dept: "059", salle: "LE SPLENDID",        photos: [] }
  ],

  /* Le bulletin de la "mauvaise élève" : 4 matières tirées au hasard */
  bulletin: [
    ["Chant",        "6",  "Chante plus fort que l'artiste. Faux, mais fort."],
    ["Danse",        "3",  "A dansé sur le pied du voisin. Deux fois."],
    ["Ponctualité",  "2",  "Arrivé·e pendant le rappel."],
    ["Téléphone",    "0",  "A filmé tout le concert en 0,5x."],
    ["Bavardage",    "19", "Excellent. Beaucoup trop."],
    ["Discrétion",   "1",  "A crié « UNE DERNIÈRE ! » 14 fois."],
    ["Vestiaire",    "4",  "A perdu son ticket. Et sa veste."],
    ["Sport",        "5",  "Pogo pendant la chanson triste."]
  ],

  /* Appréciation manuscrite sur le diplôme (une au hasard) */
  appreciations: [
    "Mauvais·e élève, mais excellent public.",
    "Insupportable en classe, inoubliable au concert.",
    "Peut mieux faire au deuxième rappel.",
    "A chanté plus fort que le micro. Bravo quand même."
  ]
};
