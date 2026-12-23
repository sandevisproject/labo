# Site musical façon live coding

Site statique, sans installation : `index.html`, `style.css`, `morceau.js` (le morceau et ses variations), `app.js` (le moteur).
Le son est généré dans le navigateur par Strudel.

En local : `python -m http.server 5173 --bind 127.0.0.1`, puis http://localhost:5173

## Licences
- Ce site : AGPL-3.0-or-later (`LICENSE`)
- Strudel (`@strudel/web` 1.4.0) : AGPL-3.0-or-later, https://codeberg.org/uzu/strudel
- JetBrains Mono : SIL Open Font License 1.1 (`fonts/LICENSE-JetBrainsMono.txt`)
- Sons (`sons/`) : fabriqués par calcul avec `outils/fabrique_sons.py`, CC0 1.0

## Logo

Le logo affiché en arrière-plan (dans `index.html`) appartient à son auteur et n’est pas couvert par la licence AGPL du code : tous droits réservés.
