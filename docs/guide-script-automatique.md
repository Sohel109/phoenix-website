# Mise à jour automatique du script Google

À chaque fusion dans `main` qui modifie `google-apps-script.js`, GitHub lance les tests puis met le script en ligne.
L'adresse du script ne change pas. Si le nouveau script ne répond pas, la version précédente est remise.

## Réglage, une seule fois

Sur un ordinateur, avec le compte Google **propriétaire du script**.

1. Ouvrir <https://script.google.com/home/usersettings> et activer « API Google Apps Script ».
2. Installer [Node.js](https://nodejs.org) si besoin, puis dans un terminal :

   ```bash
   npx @google/clasp@3.4.1 login
   ```

   Une page Google s'ouvre : choisir le bon compte et tout accepter.
3. Le fichier `.clasprc.json` vient d'être créé dans votre dossier personnel
   (Mac : `/Users/votre-nom/`, Windows : `C:\Users\votre-nom\`). L'ouvrir et copier **tout** son contenu.
4. Dans Apps Script, ouvrir Paramètres du projet (roue dentée) et copier l'« ID du script ».
5. Sur GitHub : Settings > Secrets and variables > Actions > New repository secret. Créer :
   - `CLASPRC_JSON` : le contenu du fichier de l'étape 3 ;
   - `APPS_SCRIPT_ID` : l'identifiant de l'étape 4.

Le dépôt est public : ne jamais mettre ces valeurs dans un fichier du projet, un message ou une capture d'écran.

## Lancer à la main

GitHub > Actions > « Mettre à jour le script Google » > Run workflow (branche `main`).

## À savoir

- Ne plus modifier le code dans l'éditeur Apps Script : la prochaine mise à jour remplacerait ces changements.
- Si le script a besoin d'un nouveau droit Google, lancer une fois `autoriserTout` dans l'éditeur Apps Script.
- Pour couper l'accès : <https://myaccount.google.com/connections>, retirer « clasp », puis supprimer les deux secrets.
- Lors d'un changement de compte propriétaire, refaire le réglage avec le nouveau compte.
