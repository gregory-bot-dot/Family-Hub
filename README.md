# FAMILY HUB

Première version de l'espace familial de Grégory et Marion.

## Installation sur GitHub Pages

Déposer ces quatre fichiers à la racine du dépôt `Family-Hub`, sur la branche `main` :
- `index.html`
- `style.css`
- `app.js`
- `README.md`

Puis activer GitHub Pages dans **Settings → Pages**, avec la branche `main` et le dossier `/ (root)`.

## Fonctions de cette première version

- Tableau de bord familial
- Calendrier et rendez-vous
- Liste de tâches avec cases à cocher
- Liste de courses
- Saisie simple de dépenses
- Espaces Documents et Famille
- Lien vers Repas2 : https://gregory-bot-dot.github.io/Repas2/

## Important : stockage et confidentialité

Cette version est une maquette fonctionnelle locale. Les tâches, événements, courses et dépenses sont enregistrés dans le `localStorage` du navigateur utilisé. Ils ne sont **pas synchronisés entre appareils**, ne sont **pas sauvegardés dans le cloud** et il n'y a **pas encore de connexion administrateur**.

Ne pas y saisir de données sensibles ni y déposer de documents confidentiels. L'authentification Firebase, la base de données et les sauvegardes seront ajoutées dans une étape ultérieure, après configuration sécurisée du Worker Cloudflare et de Firebase.

Repas2 reste indépendant et n'est pas modifié par FAMILY HUB.

---
Ce projet est géré par AI HUB.