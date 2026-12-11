// =====================================================================
//  LES ANCIENS DE CALLO — réception des formulaires du site
//  Google Apps Script · à coller dans un projet sur script.google.com
//  Procédure complète : voir INSTALLATION.md (dossier outils/apps-script)
// =====================================================================
//
//  Ce script reçoit les données envoyées par les formulaires du site
//  (page d'accueil des deux versions + page d'inscription), envoie un
//  courriel aux destinataires ci-dessous et enregistre chaque demande
//  dans une feuille Google (créée automatiquement).
//
//  Onglets créés : « Inscriptions » (une ligne par inscription),
//  « Messages » (une ligne par message de contact) et « KPI » (synthèse
//  visites / inscriptions par origine de campagne).

// ----------------------------- RÉGLAGES -----------------------------

// Destinataires de tous les messages du site.
var DESTINATAIRES = [
  "d.bougreau@lyceemarcelcallo.org",
  "anciensdecallo@gmail.com"
];

// Noms des onglets de la feuille de calcul (ne pas modifier).
var TITRE_FEUILLE = "Inscriptions anciens Callo (site)";
var ONGLET_INSCRIPTIONS = "Inscriptions";
var ONGLET_MESSAGES = "Messages";
var ONGLET_VISITES = "Visites";
var ONGLET_KPI = "KPI";
// Vue consolidée (inscriptions + messages). Onglet CALCULÉ : il est
// entièrement réécrit à partir des deux onglets sources, jamais l'inverse.
var ONGLET_CONTACTS = "CONTACTS";

// Mettre true pour conserver une trace de chaque inscription dans la feuille.
var ENREGISTRER_DANS_FEUILLE = true;

// Facultatif : envoyer un accusé de réception à la personne inscrite.
var ACCUSER_RECEPTION = false;

// Facultatif : mot de passe partagé. S'il est renseigné ici, il doit être
// identique dans le site (assets/js/config.js, champ « secret »).
// Laisser vide tant qu'aucun mot de passe n'est utilisé.
var CODE_PARTAGE = "";

// Protection des contrôles à distance de la feuille (?action=kpi et
// ?action=config). Laisser vide = contrôles ouverts, comme avant.
// Pour les fermer : mettre ici un mot long et imprévisible, redéployer
// (Déployer → Gérer les déploiements → ✏️ → Nouvelle version), puis appeler
// .../exec?action=kpi&token=ce-mot. La mesure des visites reste, elle,
// toujours ouverte : elle doit fonctionner depuis le navigateur du visiteur.
var JETON_KPI = "";

// --------------------- MUR DE PHOTOS (AG du 18/12/2026) --------------
// Dossier racine, créé dans le Drive du compte qui déploie ce script.
var RACINE_MUR = "Mur-Photos-18-12-26";
var ONGLET_PHOTOS = "Photos";
// Ordre demandé : qui (nom, prénom, e-mail), filière, année, âge, commentaire,
// puis le lien du document et les colonnes techniques.
// L'onglet est RETRIÉ après chaque dépôt : filière, âge, nom, prénom.
var ENTETES_PHOTOS = ["Nom", "Prénom", "E-mail", "Filière / classe", "Année", "Âge",
                      "Commentaire", "Lien", "Fichier", "Taille", "Date", "Réf"];
// Personnes qui ont accès au dossier racine (ajoutées en éditeurs au premier
// dépôt). Le dossier vit dans le Drive du compte qui exécute ce script ; les
// adresses ci-dessous y accèdent, quel que soit ce compte.
// AJOUTER ICI l'adresse de Timothée.
var PARTAGES_MUR = [
  "d.bougreau@lyceemarcelcallo.org",   // Damien
  "anciensdecallo@gmail.com"           // boîte commune des anciens de Callo
];
// Taille maximale du fichier décodé. Le site réduit déjà les photos à 1800 px.
var TAILLE_MAX_PHOTO = 20 * 1024 * 1024;

// --------------------------- POINTS D'ENTRÉE ------------------------

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);

    if (!e || !e.postData || !e.postData.contents) {
      return reponse({ ok: false, erreur: "corps de requête vide" });
    }

    var d = JSON.parse(e.postData.contents);

    // Piège anti-spam : champ invisible rempli par un robot.
    if (d.site_web) return reponse({ ok: true, ignore: true });

    // Dépôt d'une photo du mur des anciens (page mur-photos.html).
    // Traité à part : ni accusé « inscription », ni ligne dans l'onglet Inscriptions.
    if (d.type === "photo") return traiterPhoto(d);
    if (CODE_PARTAGE && d.secret !== CODE_PARTAGE) {
      return reponse({ ok: false, erreur: "mot de passe invalide" });
    }

    var type = d.type === "inscription" ? "inscription" : "contact";

    // 1) Enregistrement dans la feuille Google (trace indépendante du courriel).
    var enregistre = false;
    if (ENREGISTRER_DANS_FEUILLE) {
      try {
        if (type === "inscription") { enregistrerInscription(d); enregistre = true; }
        else { enregistrerMessage(d); enregistre = true; }
      } catch (err) {
        // Un problème de feuille ne doit pas empêcher l'envoi du courriel.
        enregistre = "erreur : " + String(err);
      }
    }

    // 2) Envoi du courriel aux destinataires.
    MailApp.sendEmail({
      to: DESTINATAIRES.join(","),
      subject: sujet(type, d),
      body: corpsTexte(d),
      htmlBody: corpsHtml(d),
      replyTo: d.email || DESTINATAIRES[0],
      name: "Site Les Anciens de Callo"
    });

    if (ACCUSER_RECEPTION && d.email) accuser(d);

    return reponse({ ok: true, type: type, enregistre: enregistre });
  } catch (err) {
    return reponse({ ok: false, erreur: String(err) });
  } finally {
    try { lock.releaseLock(); } catch (ignore) {}
  }
}

// Permet de vérifier l'adresse dans un navigateur (doit renvoyer ok:true).
// Sert aussi de « compteur de visites » : le site appelle /exec?action=visite&…
function doGet(e) {
  var p = (e && e.parameter) || {};
  // Contrôle d'accès : ne s'applique que si JETON_KPI est renseigné.
  var protege = (p.action === "kpi" || p.action === "config");
  if (protege && JETON_KPI && String(p.token || "") !== JETON_KPI) {
    return reponse({ ok: false, erreur: "jeton requis" });
  }
  if (p.action === "visite") {
    try { enregistrerVisite(p); } catch (err) { /* ne jamais bloquer le visiteur */ }
    return reponse({ ok: true });
  }
  // Diagnostic : renvoie les destinataires réellement configurés dans ce
  // déploiement. Sert à vérifier à distance que la bonne liste est active.
  // (Ce sont des adresses de contact publiques du site.)
  if (p.action === "config") {
    return reponse({ ok: true, destinataires: DESTINATAIRES, feuille: TITRE_FEUILLE,
      onglets: [ONGLET_INSCRIPTIONS, ONGLET_MESSAGES, ONGLET_VISITES, ONGLET_KPI] });
  }
  // Contrôle du KPI : recalcule la synthèse et la renvoie. Permet de vérifier
  // à distance que le tableau se construit (aucune donnée personnelle).
  if (p.action === "kpi") {
    try {
      var t = construireKpi();
      return reponse({ ok: true, onglet: ONGLET_KPI, lignes: t.length, tableau: t });
    } catch (err) {
      return reponse({ ok: false, erreur: String(err) });
    }
  }
  // Confirmation de dépôt d'une photo : le site relit sa référence.
  // Ne renvoie AUCUNE donnée personnelle, seulement l'existence du dépôt.
  if (p.action === "photo_ref") {
    try {
      return reponse({ ok: true, trouve: photoRefExiste(String(p.ref || "")) });
    } catch (err) {
      return reponse({ ok: false, erreur: String(err) });
    }
  }
  return reponse({ ok: true, service: "Les Anciens de Callo", heure: new Date().toISOString() });
}

// ------------------------------ COURRIEL ----------------------------

function sujet(type, d) {
  var qui = [d.nom, d.prenom].filter(String).join(" ").trim() || "visiteur";
  if (type === "inscription") {
    var ou = d.ecole || d.site || "";
    return "Inscription AG du 18/12 — " + qui + (ou ? " (" + ou + ")" + presence(d.ag) : "");
  }
  return "Message du site" + (d.site ? " — " + d.site : "") + " — " + qui;
}

function presence(ag) {
  if (ag === "Oui") return " · sera présent";
  if (ag === "Peut-être") return " · peut-être";
  if (ag === "Non") return " · ne viendra pas";
  return "";
}

var LIBELLES = {
  type: "Type de demande", site: "Site", ecole: "École", ag: "Présence à l'AG",
  nom: "Nom", prenom: "Prénom", adresse: "Adresse", cp: "Code postal", ville: "Ville",
  tel: "Téléphone", email: "E-mail", promo: "Promotion", filiere: "Filière",
  precision: "Précision", fonction: "Fonction", entreprise: "Entreprise", lieu: "Lieu",
  message: "Message", optin: "Actualités par e-mail", source: "Origine de la visite"
};

function lignes(d) {
  var out = [];
  Object.keys(d).forEach(function (k) {
    if (k === "rgpd" || k === "site_web" || k === "secret") return;
    var v = d[k];
    if (v === "" || v === null || v === undefined) return;
    out.push([LIBELLES[k] || k, String(v)]);
  });
  return out;
}

function corpsTexte(d) {
  var l = lignes(d).map(function (p) { return p[0] + " : " + p[1]; });
  l.push("");
  l.push("Message reçu via le site des Anciens de Callo.");
  return l.join("\n");
}

function corpsHtml(d) {
  var r = lignes(d).map(function (p) {
    return '<tr><td style="padding:6px 14px 6px 0;color:#5E676C;vertical-align:top;white-space:nowrap">'
      + echapper(p[0]) + '</td><td style="padding:6px 0;color:#232A2E">'
      + echapper(p[1]).replace(/\n/g, "<br>") + '</td></tr>';
  }).join("");
  return '<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;color:#232A2E">'
    + '<p style="margin:0 0 14px;font-size:16px"><b>'
    + (d.type === "inscription" ? "Nouvelle inscription — AG du 18 décembre 2026" : "Nouveau message depuis le site")
    + '</b></p><table style="border-collapse:collapse">' + r + '</table>'
    + '<p style="margin:18px 0 0;font-size:12px;color:#5E676C">'
    + 'Répondre à ce courriel écrit directement à la personne si son adresse est renseignée.<br>'
    + 'Les Anciens de Callo — Lycée Marcel Callo ' + AMP() + ' Pôle Sup Callo, 21 avenue Étienne Gascon, 35600 Redon</p></div>';
}

// Construit l'esperluette HTML sans écrire la séquence littérale, pour que
// cette fonction reste intacte quel que soit le canal de copier-coller.
function AMP() {
  return String.fromCharCode(38);
}

function echapper(t) {
  var a = AMP();
  return String(t)
    .replace(/&/g, a + "amp;")
    .replace(/</g, a + "lt;")
    .replace(/>/g, a + "gt;");
}

function accuser(d) {
  MailApp.sendEmail({
    to: d.email,
    subject: d.type === "inscription" ? "Votre inscription à l'AG du 18 décembre — Les Anciens de Callo" : "Nous avons reçu votre message — Les Anciens de Callo",
    body: "Bonjour " + (d.prenom || "") + ",\n\n"
      + (d.type === "inscription"
        ? "Nous avons bien enregistré votre inscription à l'assemblée générale constitutive du vendredi 18 décembre 2026. Nous vous recontacterons avant cette date.\n\n"
        : "Nous avons bien reçu votre message et vous répondrons rapidement.\n\n")
      + "À bientôt,\nLes Anciens de Callo\n21 avenue Étienne Gascon, 35600 Redon",
    name: "Les Anciens de Callo"
  });
}

// ------------------------------ FEUILLE -----------------------------

// Renvoie le classeur Google (créé et mémorisé au premier appel).
function classeur() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty("FEUILLE_ID");
  var f = null;
  if (id) {
    try { f = SpreadsheetApp.openById(id); } catch (err) { f = null; }
  }
  if (!f) {
    f = SpreadsheetApp.create(TITRE_FEUILLE);
    props.setProperty("FEUILLE_ID", f.getId());
  }
  return f;
}

// Retrouve un onglet par son nom, ou le crée. Les onglets sont toujours
// identifiés PAR LEUR NOM : la position des onglets n'a donc aucune importance
// (c'est ce qui garantissait le bon fonctionnement du KPI).
function onglet(nom, entetes) {
  var f = classeur();
  var s = f.getSheetByName(nom);
  if (!s) s = f.insertSheet(nom);
  if (s.getLastRow() === 0) {
    s.appendRow(entetes);
    s.setFrozenRows(1);
  }
  return s;
}

// Onglet des inscriptions. Reprend l'onglet historique s'il existe déjà,
// afin de ne perdre aucune donnée déjà collectée.
function feuille() {
  var f = classeur();
  var s = f.getSheetByName(ONGLET_INSCRIPTIONS);
  if (!s) {
    var cands = f.getSheets();
    for (var i = 0; i < cands.length; i++) {
      var nomCand = cands[i].getName();
      // Ne JAMAIS prendre l'onglet calculé pour l'onglet des inscriptions.
      if (nomCand === ONGLET_CONTACTS || nomCand === ONGLET_KPI) continue;
      if (String(cands[i].getRange(1, 1).getValue()) === "Date") { s = cands[i]; break; }
    }
    if (!s) {
      for (var j = 0; j < cands.length; j++) {
        var n = cands[j].getName();
        if (n !== ONGLET_KPI && n !== ONGLET_MESSAGES && n !== ONGLET_VISITES
            && n !== ONGLET_CONTACTS
            && cands[j].getLastRow() === 0) { s = cands[j]; break; }
      }
    }
    if (!s) s = f.insertSheet(ONGLET_INSCRIPTIONS);
    s.setName(ONGLET_INSCRIPTIONS);
  }
  if (s.getLastRow() === 0) {
    s.appendRow(["Date", "Type", "École", "Présence AG", "Nom", "Prénom", "E-mail",
      "Téléphone", "Adresse", "Code postal", "Ville", "Promotion", "Filière",
      "Précision", "Fonction", "Entreprise", "Lieu", "Actualités", "Origine"]);
    s.setFrozenRows(1);
  }
  return s;
}

function enregistrerInscription(d) {
  feuille().appendRow([
    new Date(), d.type || "inscription", d.ecole || "", d.ag || "", d.nom || "", d.prenom || "",
    d.email || "", d.tel || "", d.adresse || "", d.cp || "", d.ville || "",
    d.promo || "", d.filiere || "", d.precision || "", d.fonction || "", d.entreprise || "",
    d.lieu || "", d.optin || "Non", d.source || ""
  ]);
  // Copie de confort dans l'onglet consolidé. L'inscription est DÉJÀ écrite
  // ci-dessus : si cette copie échoue, aucune donnée n'est perdue.
  try {
    ajouterContact({
      date: new Date(), source: "Inscription AG", ecole: d.ecole || "",
      nom: d.nom || "", prenom: d.prenom || "", email: d.email || "", tel: d.tel || "",
      annee: anneePromo(d.promo), brut: d.promo || "", ag: d.ag || "",
      txt: [d.fonction, d.entreprise].filter(String).join(" — "),
      ville: d.ville || "",
      filiere: (d.filiere || "") + (d.precision ? " " + d.precision : "")
    });
  } catch (errContacts) { /* on ne bloque jamais l'enregistrement */ }
}

// Onglet des messages de contact (tout ce qui n'est pas une inscription).
function enregistrerMessage(d) {
  onglet(ONGLET_MESSAGES, ["Date", "Site", "Nom", "Prénom", "E-mail", "Téléphone",
    "Promotion", "Message", "Actualités", "Origine"]).appendRow([
    new Date(), d.site || "", d.nom || "", d.prenom || "", d.email || "", d.tel || "",
    d.promo || "", d.message || "", d.optin || "Non", d.source || ""
  ]);
  try {
    ajouterContact({
      date: new Date(), source: "Message site", ecole: d.site || "",
      nom: d.nom || "", prenom: d.prenom || "", email: d.email || "", tel: d.tel || "",
      annee: anneePromo(d.promo) || anneePromo(d.message),
      brut: d.promo || "", ag: "", txt: d.message || "",
      ville: "", filiere: ""
    });
  } catch (errContacts2) { /* on ne bloque jamais l'enregistrement */ }
}

// ====================================================================
//  ONGLET « CONTACTS » — vue unique, recalculée
// ====================================================================
//
//  Rôle : réunir dans UN seul onglet les inscriptions (adhésion + présence
//  AG) et les messages reçus par le site, avec l'année de promo normalisée.
//
//  Règles de sécurité des données (à ne pas assouplir) :
//   - « Inscriptions » et « Messages » restent la SEULE source de vérité.
//     Ce code ne les écrit jamais, ne les efface jamais, ne les renomme
//     jamais : il ne fait que les lire.
//   - L'onglet CONTACTS est une copie calculate : il peut être reconstruit
//     à tout moment sans rien perdre, puisque rien n'y est unique.
//   - Aucune suppression d'onglet. On efface uniquement le contenu de
//     l'onglet CONTACTS lui-même, après avoir lu toutes les sources.
//   - Un échec ici ne bloque jamais un formulaire (appels sous try/catch).

var ENTETES_CONTACTS = ["Date", "Source", "École / section", "Nom", "Prénom",
  "E-mail", "Téléphone", "Année promo", "Promo déclarée", "Présence AG",
  "Fonction / message", "Ville", "Filière"];

// Année de promo à partir d'un texte libre : « 1996 : BEP, 1998 : Bac STI »
// donne 1996, « Bac général 2022 » donne 2022, « » reste vide.
function anneePromo(v) {
  var m = String(v || "").match(/(19[5-9][0-9]|20[0-2][0-9])/);
  return m ? m[1] : "";
}

function feuilleContacts() {
  var f = classeur();
  var s = f.getSheetByName(ONGLET_CONTACTS);
  if (!s) s = f.insertSheet(ONGLET_CONTACTS);
  return s;
}

// Horodatage d'une cellule, quelle que soit sa forme : vraie date, texte
// (« 2026-11-04 ») ou nombre. 0 si illisible, pour ne jamais fausser le tri.
function tsContact(v) {
  if (v instanceof Date || Object.prototype.toString.call(v) === "[object Date]") {
    return new Date(v).getTime();
  }
  if (typeof v === "number") return v;
  if (typeof v === "string") {
    var t = Date.parse(v.replace(/(\d{2})\/(\d{2})\/(\d{4})/, "$3-$2-$1"));
    return isNaN(t) ? 0 : t;
  }
  return 0;
}

// Lecture des deux onglets sources, sans aucune écriture.
function lignesContacts() {
  var f = classeur();
  var out = [];

  var si = f.getSheetByName(ONGLET_INSCRIPTIONS);
  if (si && si.getLastRow() > 1) {
    // Date, Type, École, Présence AG, Nom, Prénom, E-mail, Téléphone, Adresse,
    // CP, Ville, Promotion, Filière, Précision, Fonction, Entreprise, Lieu,
    // Actualités, Origine
    si.getRange(2, 1, si.getLastRow() - 1, 19).getValues().forEach(function (r) {
      if (!r[4] && !r[6]) return;             // ligne vide : ignorée
      out.push([
        r[0], "Inscription AG", r[2], r[4], r[5], r[6], r[7],
        anneePromo(r[11]), r[11], r[3],
        [r[14], r[15]].filter(String).join(" — "), r[10],
        (r[12] || "") + (r[13] ? " " + r[13] : "")
      ]);
    });
  }

  var sm = f.getSheetByName(ONGLET_MESSAGES);
  if (sm && sm.getLastRow() > 1) {
    // Date, Site, Nom, Prénom, E-mail, Téléphone, Promotion, Message,
    // Actualités, Origine — pas de présence AG dans ce formulaire.
    sm.getRange(2, 1, sm.getLastRow() - 1, 10).getValues().forEach(function (r) {
      if (!r[2] && !r[4]) return;
      out.push([
        r[0], "Message site", r[1], r[2], r[3], r[4], r[5],
        anneePromo(r[6]) || anneePromo(r[7]), r[6], "",
        r[7], "", ""
      ]);
    });
  }

  out.sort(function (a, b) {
    return tsContact(b[0]) - tsContact(a[0]);
  });
  return out;
}

// Reconstruit l'onglet CONTACTS. Idempotent, relançable à tout moment.
// Ne touche à aucun autre onglet.
function construireContacts() {
  var lignes = lignesContacts();          // TOUT est lu avant d'écrire quoi que ce soit
  var s = feuilleContacts();

  var vals = [ENTETES_CONTACTS].concat(lignes);
  s.getRange(1, 1, s.getMaxRows(), s.getMaxColumns()).clearContent();
  s.getRange(1, 1, vals.length, ENTETES_CONTACTS.length).setValues(vals);

  s.getRange(1, 1, 1, ENTETES_CONTACTS.length)
    .setFontWeight("bold").setBackground("#E8EDD0").setVerticalAlignment("middle");
  s.getRange(1, 1, vals.length, ENTETES_CONTACTS.length).setVerticalAlignment("top");
  s.setFrozenRows(1);
  if (vals.length > 1) {
    s.getRange(2, 1, vals.length - 1, 1).setNumberFormat("dd/MM/yyyy HH:mm");
  }
  s.setColumnWidth(1, 125);
  s.setColumnWidth(2, 120);
  s.setColumnWidth(3, 130);
  s.setColumnWidth(8, 85);
  s.setColumnWidth(9, 165);
  s.setColumnWidth(10, 95);
  s.setColumnWidth(11, 320);
  try {
    if (!s.getFilter()) s.getRange(1, 1, vals.length, ENTETES_CONTACTS.length).createFilter();
  } catch (eFiltre) { /* filtre déjà posé ou plage protégée : sans conséquence */ }
  try {
    if (!s.getRange("A1").getNote()) {
      s.getRange("A1").setNote(
        "Onglet recalculé automatiquement à partir de « Inscriptions » et « Messages ».\n"
        + "Ne rien saisir ici : toute modification serait écrasée au prochain calcul.\n"
        + "Pour le reconstruire : menu « Anciens de Callo » → Reconstruire l'onglet CONTACTS.");
    }
  } catch (eNote) { /* sans conséquence */ }

  var nbInsc = 0, nbMsg = 0;
  lignes.forEach(function (l) { if (l[1] === "Inscription AG") nbInsc++; else nbMsg++; });
  return { lignes: lignes.length, insc: nbInsc, msg: nbMsg };
}

// Ajout d'une seule ligne (utilisé à chaque formulaire reçu) : beaucoup plus
// léger qu'une reconstruction complète, qui reste disponible au menu.
function ajouterContact(c) {
  var s = feuilleContacts();
  if (s.getLastRow() === 0) {
    s.appendRow(ENTETES_CONTACTS);
    s.getRange(1, 1, 1, ENTETES_CONTACTS.length)
      .setFontWeight("bold").setBackground("#E8EDD0");
    s.setFrozenRows(1);
  }
  s.appendRow([c.date, c.source, c.ecole, c.nom, c.prenom, c.email, c.tel,
    c.annee, c.brut, c.ag, c.txt, c.ville, c.filiere]);
}

// ------------------------------ MENU --------------------------------

function onOpen() {
  try {
    SpreadsheetApp.getUi().createMenu("Anciens de Callo")
      .addItem("Reconstruire l'onglet CONTACTS", "menuReconstruireContacts")
      .addItem("Vérifier les compteurs", "menuVerifierContacts")
      .addToUi();
  } catch (e) { /* contexte sans interface (déclencheur) : on ignore */ }
}

function menuReconstruireContacts() {
  var r = construireContacts();
  SpreadsheetApp.getUi().alert(
    "Onglet CONTACTS reconstruit : " + r.lignes + " lignes.\n"
    + "dont inscriptions : " + r.insc + " — messages : " + r.msg + "\n\n"
    + "Aucune donnée n'a été supprimée des onglets Inscriptions et Messages.");
}

// Contrôle de cohérence : compare les lignes des onglets sources à celles de
// l'onglet CONTACTS. Aucune donnée personnelle n'est affichée, que des comptes.
function menuVerifierContacts() {
  var f = classeur();
  var si = f.getSheetByName(ONGLET_INSCRIPTIONS);
  var sm = f.getSheetByName(ONGLET_MESSAGES);
  var sc = f.getSheetByName(ONGLET_CONTACTS);
  var nIns = si ? Math.max(si.getLastRow() - 1, 0) : 0;
  var nMsg = sm ? Math.max(sm.getLastRow() - 1, 0) : 0;
  var nCon = sc ? Math.max(sc.getLastRow() - 1, 0) : 0;
  SpreadsheetApp.getUi().alert(
    "Inscriptions : " + nIns + "\nMessages : " + nMsg + "\n"
    + "Total attendu : " + (nIns + nMsg) + "\nLignes dans CONTACTS : " + nCon + "\n\n"
    + (nIns + nMsg === nCon
      ? "Cohérent : rien ne manque."
      : "Écart détecté. Lancer « Reconstruire l'onglet CONTACTS » pour réaligner.\n"
        + "(Les lignes de recette interne sont comptées des deux côtés.)"));
}

// ------------------------------- OUTILS -----------------------------

function reponse(objet) {
  return ContentService
    .createTextOutput(JSON.stringify(objet))
    .setMimeType(ContentService.MimeType.JSON);
}

// À lancer une fois depuis l'éditeur (menu « Exécuter ») pour vérifier
// l'envoi : le courriel doit arriver aux deux destinataires ci-dessus.
function testEnvoi() {
  MailApp.sendEmail({
    to: DESTINATAIRES.join(","),
    subject: "Test — formulaires du site des Anciens de Callo",
    body: "Ce courriel de test confirme que le script peut envoyer les formulaires du site.\n\n"
      + "Destinataires : " + DESTINATAIRES.join(", ") + "\nQuota restant : "
      + MailApp.getRemainingDailyQuota() + " courriels aujourd'hui."
  });
}

// ====================================================================
//  KPI DE PROVENANCE DES VISITEURS
// ====================================================================
//
//  Principe : à chaque page vue, le site appelle /exec?action=visite&…
//  Une ligne est ajoutée dans l'onglet « Visites ». Les inscriptions sont
//  enregistrées dans « Inscriptions » avec leur « Origine ».
//  construireKpi() réunit les deux dans l'onglet « KPI ».
//  Aucun cookie, aucune donnée personnelle n'est stockée pour la mesure.

function feuilleVisites() {
  var s = onglet(ONGLET_VISITES, ["Date", "Page", "Origine", "Site référent", "Support", "Visiteur"]);
  // Onglet créé avant l'ajout du suivi par visiteur : on complète l'en-tête.
  if (!s.getRange(1, 6).getValue()) {
    s.getRange(1, 6).setValue("Visiteur").setFontWeight("bold");
  }
  return s;
}

function enregistrerVisite(p) {
  feuilleVisites().appendRow([
    new Date(),
    String(p.page || "").slice(0, 120),
    String(p.ref || p.origine || "direct").slice(0, 60),
    String(p.referer || "").slice(0, 160),
    String(p.ua || "").slice(0, 60),
    String(p.vid || "").slice(0, 40)
  ]);
}

// Une origine est-elle exploitable dans le KPI ?
// Renvoie null pour les lignes à ignorer : navigation interne (ancien
// marquage « site:… ») et essais techniques.
function origineExploitable(v) {
  var o = String(v === null || v === undefined ? "" : v).trim();
  if (!o) return "direct";
  if (/^(site|site:anciensdecallo\.github\.io)$/i.test(o)) return null;
  if (/^(test|tests|test-installation|test-damien|verification|v[ée]rification|dev|demo|localhost|curl)/i.test(o)) return null;
  return o;
}

// Compte les lignes d'un onglet par origine (colonne indiquée).
function compterParOrigine(s, col) {
  var res = {};
  if (!s || s.getLastRow() < 2) return res;
  s.getRange(2, col, s.getLastRow() - 1, 1).getValues().forEach(function (r) {
    var o = origineExploitable(r[0]);
    if (!o) return;
    res[o] = (res[o] || 0) + 1;
  });
  return res;
}

// Réunit pages vues, visiteurs uniques, inscriptions et messages par origine
// dans l'onglet « KPI ». Renvoie le tableau construit (aussi ?action=kpi).
function construireKpi() {
  var f = classeur();
  var pages = {}, uniques = {};

  var sv = f.getSheetByName(ONGLET_VISITES);
  if (sv && sv.getLastRow() > 1) {
    var n = sv.getLastRow() - 1;
    var vals = sv.getRange(2, 1, n, 6).getValues();
    vals.forEach(function (r, i) {
      var o = origineExploitable(r[2]);
      if (!o) return;
      pages[o] = (pages[o] || 0) + 1;
      // Lignes antérieures au suivi par visiteur : chacune compte pour un.
      var vid = String(r[5] || "").trim() || ("ancien-" + i);
      if (!uniques[o]) uniques[o] = {};
      uniques[o][vid] = 1;
    });
  }

  // Colonne « Origine » : 19e pour les inscriptions, 10e pour les messages.
  var insc = compterParOrigine(feuille(), 19);
  var msgs = compterParOrigine(f.getSheetByName(ONGLET_MESSAGES), 10);

  var origines = {};
  [pages, insc, msgs, uniques].forEach(function (m) {
    Object.keys(m).forEach(function (k) { origines[k] = 1; });
  });

  var lignes = Object.keys(origines).map(function (o) {
    var v = pages[o] || 0;
    var u = uniques[o] ? Object.keys(uniques[o]).length : 0;
    var i = insc[o] || 0;
    var m = msgs[o] || 0;
    var taux = u ? (Math.round(i / u * 1000) / 10) + " %" : "—";
    return [o, v, u, i, m, taux];
  }).sort(function (a, b) { return b[2] - a[2] || b[1] - a[1] || (a[0] < b[0] ? -1 : 1); });

  // Ligne de totaux.
  var tv = 0, tu = 0, ti = 0, tm = 0;
  lignes.forEach(function (l) { tv += l[1]; tu += l[2]; ti += l[3]; tm += l[4]; });
  lignes.push(["TOTAL", tv, tu, ti, tm, tu ? (Math.round(ti / tu * 1000) / 10) + " %" : "—"]);

  var s = f.getSheetByName(ONGLET_KPI);
  if (s) f.deleteSheet(s);
  s = f.insertSheet(ONGLET_KPI, 0);
  s.appendRow(["Origine / campagne", "Pages vues", "Visiteurs uniques",
    "Inscriptions", "Messages", "Conversion (inscriptions / visiteurs)"]);
  lignes.forEach(function (l) { s.appendRow(l); });
  s.getRange(1, 1, 1, 6).setFontWeight("bold").setBackground("#E8EDD0");
  s.getRange(s.getLastRow(), 1, 1, 6).setFontWeight("bold");
  s.setFrozenRows(1);
  s.autoResizeColumns(1, 6);
  return lignes;
}


// ====================== MUR DE PHOTOS : TRAITEMENT ========================
// Range un dépôt dans :
//   <Drive>/Mur-Photos-18-12-26/<ANNÉE>/<NOM Prénom>/
//        ANNÉE - NOM Prénom - Classe - Titre.ext
//        fiche ANNÉE - NOM Prénom - Classe - Titre.ext.txt
// Le nom du fichier est construit à partir des champs saisis : c'est ce que
// Google Forms ne savait pas faire.

function traiterPhoto(d) {
  var nom = String(d.nom || "").trim();
  var prenom = String(d.prenom || "").trim();
  var titre = String(d.titre || "").trim();
  var classe = String(d.classe || "").trim();
  var ref = String(d.ref || "").trim();
  var donnees = String(d.fichier_donnees || "");

  if (!nom || !prenom || !donnees) return reponse({ ok: false, erreur: "champs manquants" });

  var octets;
  try { octets = Utilities.base64Decode(donnees); }
  catch (err) { return reponse({ ok: false, erreur: "fichier illisible" }); }
  if (!octets.length) return reponse({ ok: false, erreur: "fichier vide" });
  if (octets.length > TAILLE_MAX_PHOTO) return reponse({ ok: false, erreur: "fichier trop lourd" });

  var annee = anneeMur(d.annee);
  var ext = /^\.[a-z0-9]{2,5}$/i.test(String(d.fichier_ext || ""))
    ? String(d.fichier_ext).toLowerCase() : ".jpg";
  var mime = String(d.fichier_mime || "image/jpeg");
  var personne = nomDossierMur(nom, prenom);

  var dossierAnnee = sousDossierMur(racineMur(), annee);
  var dossierPers = sousDossierMur(dossierAnnee, personne);
  var nomFichier = nomUniqueMur(dossierPers, nomFichierMur(annee, personne, classe, titre, ext));

  var fichier = dossierPers.createFile(Utilities.newBlob(octets, mime, nomFichier));
  try {
    dossierPers.createFile("fiche " + nomFichier + ".txt",
      texteFicheMur(d, annee, nomFichier, octets.length));
  } catch (err) { /* la photo est enregistrée : la fiche n'est qu'un confort */ }

  try { enregistrerPhotoMur(d, ref, annee, nomFichier, octets.length, fichier.getUrl()); }
  catch (err) { /* un journal en échec ne doit jamais annuler le dépôt */ }

  try { partagerMur(racineMur()); } catch (err) {}
  try { accuserPhoto(d, nomFichier); } catch (err) {}
  try { prevenirPhoto(d, annee, nomFichier, fichier.getUrl(), octets.length); } catch (err) {}

  return reponse({ ok: true, ref: ref, nom: nomFichier, annee: annee,
                   dossier: annee + "/" + personne });
}

/**
 * Test d'installation, à lancer UNE fois depuis l'éditeur après avoir collé ce
 * script : vérifie l'accès au Drive, crée le dossier racine s'il manque, et
 * applique les partages. C'est ce qui déclenche la demande d'autorisation.
 */
function testerMur() {
  var d = racineMur();
  partagerMur(d);
  Logger.log("Dossier racine : " + d.getName());
  Logger.log("Adresse        : " + d.getUrl());
  Logger.log("Partagé avec   : " + PARTAGES_MUR.join(", "));
  Logger.log("Tout est prêt : le dépôt de photos peut fonctionner.");
}

// ------------------------------- DOSSIERS ---------------------------------
function racineMur() {
  var it = DriveApp.getFoldersByName(RACINE_MUR);
  return it.hasNext() ? it.next() : DriveApp.createFolder(RACINE_MUR);
}

function sousDossierMur(parent, nom) {
  var it = parent.getFoldersByName(nom);
  return it.hasNext() ? it.next() : parent.createFolder(nom);
}

// Le dossier racine est partagé avec le comité, une fois pour toutes.
function partagerMur(dossier) {
  for (var i = 0; i < PARTAGES_MUR.length; i++) {
    var adresse = String(PARTAGES_MUR[i] || "").trim();
    if (!adresse || adresse.indexOf("@") < 0) continue;
    try { dossier.addEditor(adresse); } catch (err) { /* déjà partagé */ }
  }
}

// ---------------------------- NOMS DE FICHIERS ----------------------------
// Mêmes règles que la page du site (mur-photos.html), sinon l'aperçu mentirait.

function sansAccentsMur(s) {
  return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function propreMur(s, max) {
  var t = sansAccentsMur(s)
    .replace(/[\\/:*?"<>|#%{}~&]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (max && t.length > max) t = t.substring(0, max).trim();
  return t;
}

function nomDossierMur(nom, prenom) {
  var n = propreMur(nom, 40).toUpperCase();
  var p = propreMur(prenom, 30).toLowerCase().replace(/(^|[\s-])([a-z])/g,
    function (_, sep, c) { return sep + c.toUpperCase(); });
  return (n + " " + p).trim() || "SANS NOM";
}

// "Bac 1996", "1996 :BEP électrotechnique", "de 1997 à 1999" -> "1996" ;
// "96" -> "1996" ; illisible -> "Annee a preciser" (jamais devinée).
function anneeMur(txt) {
  var m = String(txt || "").match(/(19[5-9]\d|20[0-2]\d)/);
  if (m) return m[1];
  var d = String(txt || "").match(/\b(\d{2})\b/);
  if (d) {
    var n = parseInt(d[1], 10);
    if (n >= 50 && n <= 99) return "19" + d[1];
    if (n <= 26) return "20" + ("0" + d[1]).slice(-2);
  }
  return "Annee a preciser";
}

function nomFichierMur(annee, personne, classe, titre, ext) {
  var morceaux = [annee, personne, propreMur(classe, 30), propreMur(titre, 60)];
  var sortie = [];
  for (var i = 0; i < morceaux.length; i++) if (morceaux[i]) sortie.push(morceaux[i]);
  return sortie.join(" - ") + (ext || ".jpg");
}

// Deux dépôts du même titre : "(2)", "(3)"… jamais d'écrasement.
function nomUniqueMur(dossier, nom) {
  var m = nom.match(/(\.[a-z0-9]{2,5})$/i);
  var ext = m ? m[0] : "";
  var base = ext ? nom.substring(0, nom.length - ext.length) : nom;
  var essai = nom, n = 2;
  while (dossier.getFilesByName(essai).hasNext() && n < 50) {
    essai = base + " (" + n + ")" + ext;
    n++;
  }
  return essai;
}

function texteFicheMur(d, annee, nomFichier, taille) {
  return [
    "MUR DE PHOTOS — AG du 18 décembre 2026",
    "",
    "Fichier    : " + nomFichier,
    "Nom        : " + String(d.nom || ""),
    "Prénom     : " + String(d.prenom || ""),
    "Année      : " + String(d.annee || "") + "   (rangée dans : " + annee + ")",
    "Classe     : " + String(d.classe || "(non précisée)"),
    "Âge        : " + (String(d.age || "").match(/^\d{1,3}$/) ? String(d.age) + " ans" : "(non précisé)"),
    "Titre      : " + String(d.titre || ""),
    "E-mail     : " + String(d.email || "(non fourni)"),
    "Référence  : " + String(d.ref || ""),
    "Origine    : " + String(d.source || ""),
    "Taille     : " + Math.round(taille / 1024) + " Ko",
    "Reçu le    : " + Utilities.formatDate(new Date(), "Europe/Paris", "dd/MM/yyyy HH:mm"),
    "",
    "Commentaire libre :",
    String(d.commentaire || "(vide)"),
    ""
  ].join("\n");
}

// ------------------------------- JOURNAL ----------------------------------
function enregistrerPhotoMur(d, ref, annee, nomFichier, taille, lien) {
  var s = onglet(ONGLET_PHOTOS, ENTETES_PHOTOS);
  var age = parseInt(String(d.age || ""), 10);
  s.appendRow([
    String(d.nom || ""),                    // 1  Nom
    String(d.prenom || ""),                 // 2  Prénom
    String(d.email || ""),                  // 3  E-mail
    String(d.classe || ""),                 // 4  Filière / classe
    annee,                                  // 5  Année
    isNaN(age) ? "" : age,                  // 6  Âge
    String(d.commentaire || ""),            // 7  Commentaire
    lien,                                   // 8  Lien du document
    nomFichier,                             // 9  Fichier
    Math.round(taille / 1024) + " Ko",      // 10 Taille
    new Date(),                             // 11 Date
    ref                                     // 12 Réf
  ]);
  trierPhotos(s);
}

// Trie l'onglet de dépôt : classe, puis âge, puis nom, puis prénom.
// Un tri à chaque dépôt garde la feuille lisible sans intervention.
function trierPhotos(s) {
  var l = s.getLastRow();
  if (l < 3) return;
  try {
    s.getRange(2, 1, l - 1, s.getLastColumn()).sort([
      { column: 4, ascending: true },   // Filière / classe
      { column: 6, ascending: true },   // Âge
      { column: 1, ascending: true },   // Nom
      { column: 2, ascending: true }    // Prénom
    ]);
  } catch (err) { /* un tri raté ne doit pas annuler un dépôt */ }
}

function photoRefExiste(ref) {
  if (!ref) return false;
  var s = onglet(ONGLET_PHOTOS, ENTETES_PHOTOS);
  var l = s.getLastRow();
  if (l < 2) return false;
  // La colonne « Réf » est cherchée par son nom, jamais par sa position :
  // l'ordre des colonnes de cet onglet a déjà changé une fois.
  var col = ENTETES_PHOTOS.indexOf("Réf") + 1;
  if (col < 1) return false;
  var vals = s.getRange(2, col, l - 1, 1).getValues();
  for (var i = 0; i < vals.length; i++) if (String(vals[i][0]) === ref) return true;
  return false;
}

// ------------------------------ COURRIELS ---------------------------------
function accuserPhoto(d, nomFichier) {
  var email = String(d.email || "").trim();
  if (!email || email.indexOf("@") < 1) return;
  MailApp.sendEmail({
    to: email,
    subject: "Votre photo est arrivée — mur des anciens de Callo",
    body: [
      "Bonjour " + String(d.prenom || "") + ",",
      "",
      "Votre photo est bien arrivée. Elle est enregistrée sous :",
      "  " + nomFichier,
      "",
      "Elle sera imprimée et affichée sur le mur des anciens le soir du vendredi",
      "18 décembre 2026, au lycée Marcel Callo.",
      "",
      "Vous pouvez demander sa suppression à tout moment en répondant à ce message.",
      "",
      "Les Anciens de Callo — Lycée Marcel Callo & Pôle Sup Callo, Redon"
    ].join("\n")
  });
}

function prevenirPhoto(d, annee, nomFichier, lien, taille) {
  MailApp.sendEmail({
    to: DESTINATAIRES.join(","),
    subject: "Photo déposée — " + String(d.nom || "") + " " + String(d.prenom || "")
             + " (" + annee + ") — " + nomFichier,
    body: [
      "Nouveau dépôt sur le mur de photos.",
      "",
      "Fichier   : " + nomFichier,
      "Rangé dans: " + RACINE_MUR + "/" + annee + "/" + nomDossierMur(d.nom, d.prenom),
      "Taille    : " + Math.round(taille / 1024) + " Ko",
      "Titre     : " + String(d.titre || ""),
      "Classe    : " + String(d.classe || ""),
      "E-mail    : " + String(d.email || "(non fourni)"),
      "",
      "Commentaire :",
      String(d.commentaire || "(vide)"),
      "",
      "Ouvrir le fichier : " + lien
    ].join("\n")
  });
}
