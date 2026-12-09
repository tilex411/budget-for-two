# Budget for Two — installation iPhone sans jailbreak

## Option retenue : application web installable (PWA)

Le projet contient maintenant les métadonnées iOS, une icône Apple Touch et un cache hors ligne. Sur iPhone, il s'installe depuis Safari sans jailbreak et sans compte développeur Apple.

### Publication gratuite nécessaire

Une PWA doit être servie depuis une adresse HTTPS. Le paquet Android local (`file:///android_asset`) ne peut pas être installé comme site iPhone. Pour rester à 0 $, publier le dossier `app/src/main/assets/www/` sur un hébergement statique gratuit comme GitHub Pages (le dépôt et le site seront publics). Aucun compte utilisateur ni données financières ne doivent être publiés : les données restent dans le stockage du navigateur sur chaque appareil.

Étapes iPhone, une fois l'adresse HTTPS publiée :
1. Ouvrir l'adresse du site dans **Safari** (pas un navigateur intégré à une autre application).
2. Toucher **Partager**.
3. Choisir **Sur l'écran d'accueil**.
4. Activer **Ouvrir comme app web** si l'option apparaît.
5. Toucher **Ajouter**.

### Limites iOS
- iOS peut suspendre une PWA en arrière-plan : la synchronisation WebRTC n'est pas garantie quand l'app est fermée ou l'écran verrouillé.
- WebRTC exige un contexte HTTPS et les deux téléphones doivent effectuer le jumelage SDP manuel actuel.
- STUN gratuit ne garantit pas une connexion P2P sur tous les réseaux; aucun relais TURN n'est inclus.
- Le stockage local du navigateur n'est pas une sauvegarde garantie. Exporter régulièrement un fichier JSON et le conserver ailleurs. Effacer les données Safari ou supprimer l'app web peut faire perdre les données locales.
- Cette version PWA n'est pas une application native signée distribuée par l'App Store.

## Autres façons d'installer une app native iOS

Une app native `.ipa` doit être signée. Avec un compte Apple gratuit, des outils comme Xcode/AltStore permettent des installations personnelles, mais les signatures gratuites expirent généralement après 7 jours et doivent être renouvelées. La distribution TestFlight/App Store demande le programme Apple Developer payant. Ce projet n'inclut pas encore de cible iOS native ni de fichier `.ipa`.
