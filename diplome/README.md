# Garçon Printemps · diplôme souvenir

Site mobile où le public récupère son diplôme souvenir après un concert de la tournée 2026–2027.

Parcours : accueil 3D (rue, school bus) → montée dans le bus → cérémonie 3D → 1/3 choix du concert → 2/3 prénom, nom, signature → 3/3 diplôme à télécharger (HD, version story 9:16, photo de classe seule).

Site 100 % statique : pas de serveur, pas de base de données, aucune donnée envoyée. Tout se passe dans le téléphone du visiteur.

## Fichiers

| Fichier | Rôle |
|---|---|
| `index.html` | Accueil 3D, montée dans le bus, cérémonie |
| `date.html` | 1/3 · choix du concert |
| `nom.html` | 2/3 · prénom, nom, signature au doigt |
| `diplome.html` | 3/3 · diplôme, photo de classe, téléchargements |
| `assets/data.js` | **Les dates de la tournée et les photos de fin de concert : c'est le seul fichier à modifier au quotidien** |
| `assets/reve3d.js` | Moteur des scènes 3D (Three.js r149) |
| `assets/diplome-base.jpg` | Fond du diplôme officiel |
| `assets/photos/` | Photos de fin de concert (une par date) |

## Ajouter une date ou une photo de fin de concert

Dans `assets/data.js`, une ligne par concert :

```js
['2026-12-05', 'Rennes', 'La Place', 'Bars en Trans', 'rennes-2026-12-05.jpg'],
```

- Une date dans le futur s'affiche grisée (« Bientôt ») et s'ouvre automatiquement le jour du concert.
- Déposer la photo dans `assets/photos/` et mettre son nom en 5e colonne. Sans photo, le diplôme n’a pas de photo. Plusieurs photos : les séparer par |, la personne choisit la sienne.
- `GP_CONTACT` (même fichier) : lien « Écris-nous » sous la liste des dates, vide = pas de lien.

## Tester en local

```bash
python3 -m http.server 8000
# puis ouvrir http://localhost:8000
```

## Mettre en ligne

N'importe quel hébergeur de site statique convient, sans étape de build :

- **Netlify** : « Add new site » → « Import from GitHub » → ce dépôt. Laisser la commande de build vide, dossier de publication `/`.
- **Vercel** : « Add New Project » → ce dépôt, framework « Other », sans build.
- **GitHub Pages** : Settings → Pages → Branch `main`, dossier `/ (root)`.

Le QR code des diplômes papier jetés au public peut ensuite pointer vers l'adresse du site.
