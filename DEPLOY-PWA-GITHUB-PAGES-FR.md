# Publier Budget for Two gratuitement avec GitHub Pages

Ce guide sert à obtenir l'adresse HTTPS nécessaire à l'installation sur iPhone.

1. Créer un compte GitHub gratuit si nécessaire.
2. Créer un dépôt public nommé `budget-for-two`.
3. Copier le contenu du dossier `app/src/main/assets/www/` à la racine du dépôt.
4. Dans **Settings → Pages**, choisir **Deploy from a branch**, branche `main`, dossier `/ (root)`, puis enregistrer.
5. Attendre que GitHub Pages publie le site. L'adresse ressemble à `https://<nom-utilisateur>.github.io/budget-for-two/`.
6. Ouvrir cette adresse dans Safari sur l'iPhone, puis Partager → Sur l'écran d'accueil → Ajouter.

Le dépôt public expose le code de l'application, jamais les données financières stockées dans le navigateur. Ne jamais committer de sauvegarde JSON, codes SDP, clé secrète ou données personnelles.

GitHub Pages est un service tiers gratuit dont les conditions et limites peuvent changer. Cette étape nécessite un compte GitHub et une publication manuelle par le propriétaire du compte.

## Publication automatisée incluse dans cette archive

Deux workflows GitHub Actions sont fournis :
- `Build Android APK` compile `app-debug.apk` et le publie comme artefact téléchargeable dans l'exécution Actions.
- `Publish iPhone PWA` publie le dossier web sur GitHub Pages.

Après avoir créé le dépôt public et poussé tous les fichiers sur `main`, activer GitHub Pages avec la source **GitHub Actions** dans Settings → Pages. Lancer les workflows depuis l'onglet Actions si nécessaire. La compilation distante n'a pas encore été exécutée pour ce projet; son succès doit être confirmé dans GitHub avant de considérer l'APK utilisable.
