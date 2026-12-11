# Activer l'envoi réel des formulaires du site

Le site est hébergé sur GitHub Pages : il est **statique**, il ne peut pas envoyer
de courriel lui-même. Les formulaires passent donc par un petit script Google
(Google Apps Script), hébergé gratuitement sur le compte Google de l'école.

**Sans cette installation**, les formulaires restent utilisables : le message
s'ouvre dans le logiciel de messagerie du visiteur, déjà adressé et rédigé, et il
ne lui reste qu'à cliquer sur « Envoyer ». **Avec cette installation**, l'envoi
devient automatique et silencieux pour le visiteur.

- Destinataires : `d.bougreau@lyceemarcelcallo.org` et `anciensdecallo@gmail.com`
- Durée : environ 5 minutes
- À faire une seule fois (compte Google de l'école requis)

---

## 1. Créer le script

1. Ouvrir <https://script.google.com> avec le compte **d.bougreau@lyceemarcelcallo.org**
   (n'importe lequel des deux comptes destinataires convient).
2. Cliquer sur **Nouveau projet**.
3. En haut à gauche, renommer le projet : `Formulaires anciens Callo`.
4. Effacer tout le contenu du fichier `Code.gs` affiché, puis y **coller
   intégralement** le contenu du fichier `Code.txt` de ce dossier
   (<https://anciensdecallo.github.io/outils/apps-script/Code.txt> — s'affiche
   dans le navigateur : `Ctrl+A` puis `Ctrl+C`).
5. Enregistrer (icône disquette ou `Ctrl+S`).

## 2. Vérifier l'envoi (recommandé)

1. Dans la barre de menus, choisir la fonction **`testEnvoi`** puis **Exécuter**.
2. Google demande une autorisation au premier lancement :
   - **Autoriser les accès** → choisir le compte ;
   - si un écran « Google n'a pas validé cette application » s'affiche :
     **Paramètres avancés** → **Accéder à Formulaires anciens Callo (non sécurisé)** ;
   - **Autoriser**.
3. Un courriel « Test — formulaires du site » doit arriver sur **les deux
   adresses**. Si oui, la partie envoi fonctionne.

## 3. Publier le script en application web

1. Bouton **Déployer** (en haut à droite) → **Nouveau déploiement**.
2. À gauche, cliquer sur l'icône engrenage ⚙️ → choisir le type **Application web**.
3. Renseigner :
   - **Description** : `Formulaires du site des anciens`
   - **Exécuter en tant que** : *Moi (d.bougreau@lyceemarcelcallo.org)*
   - **Qui a accès** : *Tout le monde*  ← indispensable pour un site public
4. **Déployer**, puis **copier l'URL de l'application web**. Elle ressemble à :

   ```
   https://script.google.com/macros/s/AKfycb.../exec
   ```

   Elle se termine obligatoirement par **`/exec`**.

## 4. Renseigner cette URL dans le site

1. Ouvrir le fichier `assets/js/config.js`.
2. Coller l'URL entre les guillemets de `ENDPOINT`, par exemple :

   ```js
   ENDPOINT: "https://script.google.com/macros/s/AKfycb.../exec",
   ```

3. Enregistrer, puis publier la modification sur GitHub (commit + push sur `main`).
   Le site bascule automatiquement en envoi réel : plus de fenêtre de messagerie
   chez le visiteur.

## 5. Contrôler sur le site en ligne

1. Ouvrir <https://anciensdecallo.github.io/lycee/index.html#contact> et envoyer
   un message de test ; idem depuis
   <https://anciensdecallo.github.io/inscription.html>.
2. Le message doit afficher « Merci … votre message est bien parti ».
3. Vérifier la réception sur les deux adresses.
4. Pour les inscriptions : une feuille **« Inscriptions anciens Callo (site) »**
   est créée automatiquement dans le Google Drive du compte, avec une ligne par
   inscription.

---

## 6. Mettre à jour un script déjà installé (KPI renforcé)

Le calcul du KPI a été corrigé : il compte désormais les **visiteurs uniques**
(et non les pages vues), intègre les **messages de contact**, ignore le **trafic
de test** et la **navigation interne**, et affiche une ligne **TOTAL**.

1. Ouvrir le projet sur <https://script.google.com>.
2. Remplacer **tout** le contenu de `Code.gs` par le fichier
   <https://anciensdecallo.github.io/outils/apps-script/Code.txt> (Ctrl+A, Ctrl+C, Ctrl+V).
3. Enregistrer, puis **Déployer → Gérer les déploiements → ✏️ → Version : Nouvelle version → Déployer**.
   L'URL `/exec` ne change pas : rien à modifier dans le site.
4. Contrôler : <https://script.google.com/macros/s/VOTRE_ID/exec?action=kpi>

**Fermer les contrôles à distance (facultatif, faible enjeu).** `?action=kpi`
et `?action=config` sont lisibles par n'importe qui. Ils ne renvoient que des
**compteurs agrégés** (aucune donnée personnelle) et les deux adresses de contact
déjà publiques sur le site : l'intérêt de les fermer est donc limité.

⚠️ **Ne jamais écrire le jeton dans ce fichier** : `Code.gs` et `Code.txt` sont
publiés sur un dépôt GitHub **public**, le mot serait visible de tous. Si vous
fermez l'accès, faites-le **uniquement dans l'éditeur Apps Script** (variable
`JETON_KPI`), **sans jamais coller le jeton ici ni le committer**. L'éditeur et
le dépôt divergent alors sur cette seule ligne : c'est normal et sans risque.

À noter : ce jeton ne protège **pas** contre un gonflement artificiel des visites
(`?action=visite` doit rester ouvert pour fonctionner depuis le navigateur). La
protection réelle contre les comptages en double, c'est le suivi par **visiteur
unique** introduit à l'étape 6.

> Les lignes déjà enregistrées avec les anciennes origines `site` et
> `site:anciensdecallo.github.io` sont désormais ignorées : le taux de
> conversion redevient juste sans rien effacer dans la feuille.

## 6 bis. Onglet « CONTACTS » : voir tous les contacts d'un seul coup d'œil

`CONTACTS` est un onglet **calculé** qui réunit les inscriptions (adhésion +
présence AG) et les messages reçus par le site, avec l'année de promo
normalisée. C'est la vue unique demandée pour filtrer « AG Oui / Peut-être » en
incluant ceux qui écrivent par le formulaire de contact.

**Ce que le code garantit — à ne pas assouplir :**

- `Inscriptions` et `Messages` restent la **seule source de vérité**. Le code ne
  les écrit jamais, ne les efface jamais, ne les renomme jamais : il les lit.
- Rien n'est unique dans `CONTACTS` : l'onglet peut être reconstruit à tout
  moment sans perte.
- Aucun onglet n'est supprimé. Seul le contenu de `CONTACTS` est réécrit.
- Un échec du calcul ne bloque **jamais** un formulaire (appels sous `try`).
- Aucun accès externe n'est ouvert : les données restent dans le classeur et
  héritent des droits existants. Pas d'URL, pas de jeton.

**Mise en service (5 minutes) :**

1. Coller le nouveau `Code.gs` comme à l'étape 6, puis redéployer
   (**Gérer les déploiements → ✏️ → Nouvelle version**).
2. Recharger le classeur : un menu **« Anciens de Callo »** apparaît.
3. Menu → **Reconstruire l'onglet CONTACTS** : les lignes déjà collectées sont
   reprises d'un coup (rétro-remplissage).
4. Menu → **Vérifier les compteurs** : compare les lignes des deux onglets
   sources à celles de `CONTACTS`. Doit afficher « Cohérent : rien ne manque ».

Ensuite, chaque formulaire reçu ajoute sa ligne à `CONTACTS` automatiquement.
Ne rien saisir dans cet onglet : ce serait écrasé au prochain calcul (un
avertissement est posé en note sur la cellule A1).

## 7. Mesure d'audience (Google Analytics 4)

- Le site **ne charge plus Google Analytics avant l'accord** du visiteur :
  `assets/js/consent.js` affiche un bandeau « Accepter / Refuser » et n'injecte
  `gtag.js` qu'en cas d'acceptation. Un refus n'envoie **aucune** requête à Google.
- Le choix est mémorisé dans le navigateur et modifiable via le lien
  « gérer mes préférences » des mentions légales.
- Trois événements de conversion sont envoyés (uniquement si accord) :
  `form_submit`, `generate_lead`, `form_error`, avec le paramètre `form`
  (`inscription` ou `contact`).
- **Pour les voir comme conversions** : dans GA4, *Admin → Événements* →
  marquer `generate_lead` comme **événement clé**. C'est une action à faire une
  fois depuis le compte Google propriétaire de la propriété `G-Z9DCCNGT00`.

---

## Bon à savoir

- **Quota d'envoi** : Google autorise environ 1 500 courriels par jour avec un
  compte Workspace (largement suffisant). Le compteur restant s'affiche à la fin
  du test de l'étape 2.
- **Après toute modification de `Code.gs`**, il faut redéployer : *Déployer* →
  *Gérer les déploiements* → ✏️ → *Version : Nouvelle version* → *Déployer*.
  L'URL `/exec` reste la même.
- **Modifier les destinataires** : soit la liste `DESTINATAIRES` dans `Code.gs`
  (puis redéployer), soit la liste `CONTACT_EMAILS` dans `assets/js/config.js`
  (qui sert aussi aux liens de contact affichés sur le site).
- **Désinscription / RGPD** : les données reçues servent uniquement à
  l'organisation de l'AG et à l'annuaire des anciens, et sont conservées 3 ans
  après le dernier contact (mention déjà présente sur les formulaires).

---

## Mur de photos (page `mur-photos.html`, AG du 18/12/2026)

La page de dépôt est **https://anciensdecallo.github.io/mur-photos.html**. Elle envoie le fichier au
même script, avec `type: "photo"`. Le script le range dans le Drive du compte qui l'exécute :

```
Mur-Photos-18-12-26/
└── 1996/
    └── BOISSEL Florent/
        ├── 1996 - BOISSEL Florent - 1re TE - Atelier mecanique 1994.jpg
        └── fiche 1996 - BOISSEL Florent - 1re TE - Atelier mecanique 1994.jpg.txt
```

Le nom du fichier est construit à partir de ce que la personne saisit : **année, nom prénom, classe,
titre du document**. Le commentaire libre est écrit dans la fiche, et tout est tracé dans un onglet
**Photos** (date, référence, nom, prénom, année, classe, titre, fichier, taille, lien, e-mail,
commentaire).

### Ce qu'il faut faire, une fois

1. **Coller le nouveau `Code.gs`** (ou `Code.txt`) dans le projet, *Ctrl+S*.
2. **Redéployer** : *Déployer* → *Gérer les déploiements* → ✏️ → *Version : Nouvelle version* →
   *Déployer*. L'URL `/exec` ne change pas, le site continue de fonctionner.
3. **Autoriser Drive** : au premier envoi (ou en lançant une fonction depuis l'éditeur), Google
   demande l'accès à vos fichiers Drive. C'est indispensable pour créer les dossiers et y écrire.
   Si l'écran dit « Google n'a pas validé cette application », cliquer sur *Paramètres avancés* →
   *Accéder à …* : c'est normal pour un script personnel.
4. **Vérifier `PARTAGES_MUR`** : le dossier racine est partagé en **éditeurs** à ces adresses,
   automatiquement, à chaque dépôt. Il contient déjà Damien (`d.bougreau@lyceemarcelcallo.org`) et
   la boîte commune (`anciensdecallo@gmail.com`). **Ajouter Timothée** (adresse à compléter), puis
   redéployer.

   **Où vit le dossier :** dans le Drive du compte qui exécute le script (celui qui déploie). Les
   autres adresses de `PARTAGES_MUR` y accèdent par le partage, et le voient dans
   « Partagés avec moi ». Pour qu'il apparaisse aussi dans **Mon Drive**, chacun fait deux clics :
   clic droit sur `Mur-Photos-18-12-26` → *Organiser* → *Ajouter un raccourci à Mon Drive*.
   Le raccourci est permanent et pointe toujours vers le vrai dossier, quel que soit le compte qui
   reçoit les dépôts.

### Vérifier que ça marche

- Déposer une photo depuis la page, avec une année et un titre.
- Le dossier `Mur-Photos-18-12-26/1996/NOM Prénom/` doit apparaître, avec le fichier renommé.
- L'onglet **Photos** de la feuille doit porter une ligne avec la référence `MP…`.
- Contrôle à distance, sans donnée personnelle :
  `…/exec?action=photo_ref&ref=MP…` → `{"ok":true,"trouve":true}`.

### Limites

- Une photo de téléphone est **réduite à 1800 px dans le navigateur** avant l'envoi (4 Mo → ~400 Ko).
  Les PDF ne sont pas réduits : 15 Mo maximum.
- Les fichiers comptent sur le quota du compte propriétaire du script (15 Go en gratuit).
- Le dossier est partagé avec les personnes de `PARTAGES_MUR` ; **aucun lien public** n'est créé.
