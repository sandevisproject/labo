// Dates de la tournée et photos de fin de concert.
// Pour ajouter une date : une ligne [date AAAA-MM-JJ, ville, salle, précision].
// Pour la photo de classe d'un concert : déposer le fichier dans assets/photos/
// et mettre son nom en 5e colonne, par exemple 'rennes-2026-12-05.jpg'.
// Deux photos pour une date : les séparer par |, elles s'affichent côte à côte sur le diplôme.
// Une date dans le futur reste grisée (« Bientôt ») jusqu'au jour du concert.
window.GP_DATES = [
  ['2026-09-04', 'Dijon', 'Lalalib', 'Concert de rentrée', ''],
  ['2026-09-26', 'Paris', 'Les Trois Baudets', '', ''],
  ['2026-10-08', 'Paris', 'La Gaîté Lyrique', '1re partie d’Ariane Bonzini', ''],
  ['2026-10-23', 'Auxerre', 'Le Silex', '1re partie de Fredz', ''],
  ['2026-11-18', 'Paris', 'Salle Pleyel', '1re partie de Folie’s', ''],
  ['2026-11-19', 'Lyon', 'Le Marché Gare', '1re partie de Myra', ''],
  ['2026-12-03', 'Paris', 'Moins c’est plus', 'Concert acoustique', ''],
  ['2026-12-05', 'Rennes', 'La Place', 'Bars en Trans', 'rennes-2026-12-05-1.jpg|rennes-2026-12-05-2.jpg'],
  ['2027-01-07', 'Clichy-sous-Bois', 'Ateliers Médicis', '', ''],
  ['2027-01-21', 'Nantes', 'Le Ferrailleur', '1re partie de Myra', ''],
  ['2027-01-22', 'Lille', 'Le Splendid', '1re partie de Myra', ''],
  ['2027-01-30', 'Nevers', 'Café Charbon', 'iNOUïS du Printemps de Bourges', ''],
  ['2027-03-20', 'Saint-Denis (La Réunion)', 'Electropicales', '', ''],
  ['2027-03-24', 'Nantes', 'Le Ferrailleur', 'Festival Nouvel Orage', '']
];
// image utilisée tant que la vraie photo d'un concert n'est pas déposée
// lien « Écris-nous » sous la liste des dates (mailto:… ou https://…) ; vide = pas de lien
window.GP_CONTACT = '';
window.GP_PHOTO_DEFAUT = 'assets/photo-exemple.jpg';

window.GP = {
  MOIS: { '01': ['JAN', 'janvier'], '02': ['FÉV', 'février'], '03': ['MARS', 'mars'], '04': ['AVR', 'avril'], '05': ['MAI', 'mai'], '06': ['JUIN', 'juin'], '07': ['JUIL', 'juillet'], '08': ['AOÛT', 'août'], '09': ['SEPT', 'septembre'], '10': ['OCT', 'octobre'], '11': ['NOV', 'novembre'], '12': ['DÉC', 'décembre'] },
  today: function () { var d = new Date(), p = function (n) { return String(n).padStart(2, '0'); }; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); },
  concerts: function () {
    var M = this.MOIS, t = this.today();
    return window.GP_DATES.map(function (r) {
      var a = r[0].split('-');
      return { iso: r[0], jour: a[2], mois: M[a[1]][0], moisLong: M[a[1]][1], an: a[0], ville: r[1], lieu: r[2], salle: r[2] + (r[3] ? ' · ' + r[3] : ''), photos: r[4] ? r[4].split('|').map(function (f) { return 'assets/photos/' + f.trim(); }) : [], soon: r[0] > t };
    });
  },
  load: function () { try { return JSON.parse(sessionStorage.getItem('gpDiplome') || '{}') || {}; } catch (e) { return {}; } },
  save: function (patch) { try { var o = this.load(); Object.assign(o, patch); sessionStorage.setItem('gpDiplome', JSON.stringify(o)); } catch (e) {} }
};
