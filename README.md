# Classio V10 · CRM et marketing

## Passer de la V9 à la V10

1. Arrêter le serveur et conserver une copie de la base avant la mise à jour.
2. Extraire le projet dans un nouveau dossier. Copier le fichier `.env.local` de la V9 à côté de `package.json`. Conserver le nom de la base, les identifiants et JWT_SECRET.
3. Vérifier NEXT_PUBLIC_APP_URL avant de compiler. Utiliser l’adresse HTTPS publique réelle pour les liens envoyés à des personnes extérieures.
4. Lancer **Migrer-Classio.bat** sous Windows. Équivalent manuel dans le dossier du projet, avec Node.js et le serveur MySQL en fonctionnement.

```bash
npm ci
npm run migrate
npm test
npm run build
npm start
```

**Ne pas utiliser `npm run setup` pour une mise à jour. Cette commande efface la base.** Le script de migration ajoute les tables commerciales sans remplacer vos données. Il peut être relancé. Le seed est réservé à une base de démonstration.

## Essayer le parcours commercial

1. Depuis la page d’accueil, cliquer sur **Contacter un centre**. Choisir le centre, éventuellement une formation, puis préciser les besoins et laisser un moyen de contact. Le centre reçoit une notification. Une nouvelle demande avec la même adresse sur une fiche ouverte enrichit l’historique et conserve la première source.
2. La direction et la réception trouvent ces demandes dans **Prospects**. Utiliser **Nouveau prospect** pour un appel, une visite ou un message reçu directement sur les réseaux. Dans la fiche, **Modifier** permet d’indiquer le responsable, les besoins et l’étape. **Échange** conserve une trace des appels, emails, rencontres et notes.
3. **Proposer une formation** enregistre le programme choisi et son tarif. Cocher l’option d’envoi pour transmettre la proposition par email si SMTP est configuré. **Relancer** programme un rappel interne pour la direction et le responsable. L’heure est saisie dans le fuseau du navigateur. Après le contact, saisir un compte rendu dans **Marquer comme traitée**.
4. **Inscrire** nécessite un email et l’accord de la personne. Un nouveau compte requiert un mot de passe provisoire à communiquer de façon confidentielle. Un compte étudiant actif du même centre est réutilisé sans changer son mot de passe. Si le compte existe sans centre, l’étudiant choisit d’abord le centre dans son catalogue. Pour rattacher une demande déjà en cours, reprendre la même formation et laisser le groupe et le code vides.
5. Sans groupe, la nouvelle demande est en attente. Avec un groupe actif disposant de places, l’inscription est acceptée et la formation tarifée est facturée. Le seuil de quatre inscrits pour le démarrage du groupe reste en vigueur. La conversion mesure les fiches rattachées à une inscription acceptée au moins une fois, rapportées au nombre de prospects du canal. Un abandon ultérieur conserve la conversion historique.

## Campagnes et annonces

Dans **Direction → Marketing**, créer un brouillon, choisir les dates, le budget prévu en DH, le canal, le message et éventuellement une formation. **Lancer** demande confirmation. La campagne démarre immédiatement ou à la date choisie, heure de Casablanca. Le serveur vérifie les tâches chaque minute. Laisser `npm start` actif. **Arrêter** coupe le lien et les envois restant en file. Les publications et les messages déjà transmis restent en place.

- Pour Instagram, TikTok, Facebook, LinkedIn ou X, utiliser un lien distinct par canal. Copier la publication et son lien dans le réseau ou la régie publicitaire. Des raccourcis de partage existent pour Facebook, LinkedIn et X. Les demandes provenant du lien arrivent dans le CRM avec leur campagne. Les messages privés des réseaux restent à saisir manuellement. Classio ne dépense aucun budget publicitaire.
- La publication directe sur une page Facebook est facultative. Dans `.env.local`, fournir FB_GRAPH_VERSION, FB_PAGE_ID_1 et FB_PAGE_TOKEN_1 avec une version prise en charge et un jeton autorisé à publier sur la page. Remplacer 1 par l’identifiant du centre. Garder le jeton sur le serveur. Redémarrer et cocher l’option de publication dans la campagne Facebook. En cas d’échec, vérifier la page avant de publier à nouveau.
- Le compteur de visites est indicatif. Il regroupe les chargements par adresse IP vue par le serveur et par campagne sur 30 minutes. Un proxy peut regrouper plusieurs visiteurs. Les inscrits sont comptés à partir des fiches CRM rattachées.
- Pour l’email, configurer SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS et SMTP_FROM. Les prospects confirment leur abonnement via un lien par email. Les étudiants peuvent s’abonner ou se désabonner depuis **Parrainage**. Seuls les abonnés du centre correspondant à la cible reçoivent la campagne. Un lien de désinscription figure dans chaque message. Les envois sont individuels, par lots de 30 par passage et par campagne. Le compteur suit les envois acceptés par SMTP, sans preuve de lecture. Aucun SMS.

## Réductions et parrainage

- **Marketing → Codes et parrainage** permet de créer un code, limiter sa durée, sa formation et son nombre d’utilisations ou le suspendre. Chaque étudiant utilise un même code une seule fois. Une demande en attente réserve le code. Si elle est refusée ou annulée avant facturation, la réservation sans bonus est libérée.
- Dans le catalogue, saisir le code dans la demande puis cliquer sur **Vérifier le code** pour voir le total. Le centre peut aussi le saisir à la création de l’inscription. Les remises ne se cumulent pas. Un code moins avantageux que la promotion existante est refusé. La remise retenue figure sur la facture.
- Un étudiant avec une inscription acceptée ou terminée peut créer son code depuis **Parrainage**. Son filleul reçoit 10 % sur sa première inscription éligible dans le même centre. L’acceptation génère un bon personnel de 10 % à usage unique pour le parrain. Les codes de parrainage et les bons sont valables un an. Le bonus est attribué à l’acceptation, indépendamment du paiement.

## Fonctions héritées de la V9


## Connexion et récupération

- L’écran de connexion est commun à tous les profils. Quand deux comptes partagent la même adresse et le même mot de passe, choisir l’espace après validation des identifiants. Privilégier une adresse personnelle distincte pour chaque compte.
- Pour utiliser **Mot de passe oublié ?**, renseigner SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS et SMTP_FROM dans `.env.local`, puis redémarrer le serveur. Utiliser le port de votre fournisseur (465 pour TLS direct, 587 pour STARTTLS). Remplacer les emails fictifs en @classio.test par de vraies adresses pour les essais de réception.
- Le code à six chiffres expire après dix minutes et cinq essais incorrects. Une nouvelle demande remplace le code précédent. Si l’email est commun aux deux espaces, le message précise le code de chacun. Le changement de mot de passe invalide les anciens codes de cette adresse. Utiliser un nouveau code pour modifier le second compte.
- Les notifications reçues à l’écran ouvrent leur destination en cliquant sur **Ouvrir**. La croix ignore le raccourci. Les simples confirmations de sauvegarde et erreurs restent informatives.

## Devoirs et suivi des inscriptions

- Dans **Devoirs**, choisir une formation puis un groupe. **Nouveau devoir** reprend ces choix. En changeant de formation, il faut sélectionner un nouveau groupe.
- La migration rattache les anciens tests à une formation lorsque les groupes associés appartiennent à une seule formation. Pour les autres, ouvrir **Tests de niveau → Groupes**, choisir la formation et vérifier les niveaux. Les copies et les résultats restent disponibles.
- Dans **Inscriptions → Modifier**, la direction retrouve près du groupe les tests de l’étudiant, les résultats publiés, les corrections en attente et les groupes compatibles. La décision d’affectation appartient à la direction.
- À l’enregistrement d’une inscription passée à **Terminée**, choisir **Préparer le certificat** pour ouvrir le formulaire de la bonne inscription. La page est filtrée sur l’étudiant. **Afficher tout** enlève ce filtre. L’émission reste à confirmer après saisie et signature. Un transfert de groupe ne déclenche pas cette proposition.

## Espace parent

- Dans **Direction → Parents**, créer ou sélectionner la fiche et contrôler les liens avec les enfants. Dans **Accès parents**, vérifier la liste des enfants, renseigner un email de connexion unique et un mot de passe puis activer. Communiquer les accès au parent en privé. La réinitialisation des accès et la suspension ferment les sessions du compte lors de leur prochaine vérification. L’adresse de connexion peut différer de l’adresse de contact de la fiche.
- Sur **Connexion**, saisir directement les identifiants du parent. La barre latérale permet de changer de rubrique en gardant l’enfant sélectionné. Un compte regroupe les enfants associés dans le même centre. Le parent peut changer d’enfant et consulter ses présences, résultats publiés, devoirs et échéances des factures émises. Retirer le lien familial supprime l’accès aux données de cet enfant.
- Dans **Accès parents**, le directeur peut envoyer des messages individuels. Le parent les reçoit dans la rubrique Messages du compte familial. L’ouverture marque le message comme lu. Il s’agit d’une boîte de réception interne à sens unique. Les messages ne sont pas envoyés par SMS ou par email.
- Pour un essai sur une base de démonstration, activer la fiche parent1@classio.test. Elle est liée aux deux premiers élèves. Le mot de passe doit être défini par la direction.

## Tests de niveau

- Dans **Tests de niveau**, la direction ou un professeur choisit d’abord une formation, puis attribue un niveau aux groupes concernés et crée les questions. Prévoir un texte, un fichier audio MP3, OGG, M4A ou WebM, au moins une question à choix unique par partie et une consigne de rédaction. Le centre fournit ses propres contenus pédagogiques. Les limites d’envoi sont celles des documents (MAX_DOCUMENT_MB) et de MySQL.
- Associer les groupes de cette formation au niveau à proposer. Ce réglage peut être modifié après publication. Les niveaux des formations restent en texte libre. Les propositions sont limitées aux groupes actifs avec des places libres dont la date de fin n’est pas dépassée. L’inscription reste à valider séparément.
- Le candidat se connecte avec un compte étudiant, choisit son centre s’il n’en a pas encore puis passe le test en une fois. Il dispose d’une tentative par test. Un test fermé conserve ses résultats.
- Grammaire, vocabulaire, compréhension écrite et compréhension orale valent chacun 20 points. Chaque partie est arrondie à l’entier le plus proche. L’auteur du test ou la direction note la rédaction sur 20 et publie le résultat. Le niveau est indicatif. Ces seuils internes n’ont pas valeur de certification officielle.

| Total sur 100 | Niveau proposé |
|---|---|
| 0 à 19 | A1 |
| 20 à 34 | A2 |
| 35 à 49 | B1 |
| 50 à 64 | B2 |
| 65 à 79 | C1 |
| 80 à 100 | C2 |

## Certificats

- **Direction → Certificats** propose les inscriptions terminées hors transferts, avec un volume horaire positif pour l’émission. Vérifier la langue et le niveau. Le directeur signe dans le cadre à la souris ou au doigt. Un second signataire peut signer sur le même appareil. Ces signatures sont des images manuscrites.
- L’étudiant consulte le certificat dans **Certificats**. Pour enregistrer le document, choisir **Imprimer / PDF** puis l’enregistrement en PDF du navigateur. Désactiver les en-têtes et pieds de page du navigateur si nécessaire.
- L’émission fige les informations. Un seul certificat actif est autorisé par inscription. Pour corriger une erreur, révoquer le document puis émettre le nouveau. La révocation est définitive. L’ancien QR affiche « Certificat révoqué ».
- La vérification publique ne nécessite pas de compte. Toute personne disposant du lien ou du QR peut lire le nom, la formation, la langue, le niveau, la durée, le centre, la ville et la date. Les signatures restent privées. Préserver l’adresse publique du serveur après impression et contrôler les informations affichées lors du scan.

## Parcours V8

- **Professeur ou directeur → Modules**. Choisir une formation, créer un module et préciser sa position. Les ressources et quiz sont publiés pour tous les groupes de la formation. La direction peut préparer un programme avant la création du groupe. Un professeur intervient sur ses formations et peut modifier ses modules ou retirer ses propres activités. Le retrait masque le contenu et conserve les données.
- **Ressources**. Ajouter un PDF, un audio MP3, OGG ou M4A, ou une vidéo MP4 ou WebM. La limite par fichier reprend MAX_DOCUMENT_MB. Vérifier aussi max_allowed_packet de MySQL et les limites du serveur web. Les fichiers sont stockés en base. La lecture dépend des formats pris en charge par le navigateur.
- **Quiz**. Prévoir 1 à 40 questions à choix unique avec 2 à 6 propositions et une explication facultative. Les réponses sont vérifiées côté serveur. Le corrigé apparaît après validation. Les essais sont libres. Le meilleur score est conservé. Les examens de la V7 restent séparés des quiz d’entraînement.
- **Étudiant → Modules**. Ouvrir la ressource puis cliquer sur « Marquer comme terminé ». Un quiz compte dès sa première soumission, quel que soit son score. Chaque activité compte pour une unité. La progression globale porte sur toutes les activités visibles de la formation pour le groupe choisi. L’ajout de nouvelles activités peut donc faire baisser le pourcentage. Le professeur ouvre « Progression des étudiants » dans le module.
- **Devoirs**. L’étudiant peut déclarer un travail fait ou déposer une réponse écrite et/ou un fichier. Le dépôt marque automatiquement le devoir comme fait. Il peut remplacer sa copie avant correction. Les dépôts tardifs restent possibles. Le professeur du groupe déplie la liste des étudiants et clique sur « Corriger ». Il publie une appréciation et éventuellement une note sur 20. La correction apparaît dans Mes devoirs. Le professeur peut la modifier. Un devoir avec des copies ne peut plus être supprimé.
- **Présences**. L’étudiant clique sur « Mon QR de présence ». Le code se renouvelle chaque minute et expire après 90 secondes. Le professeur ou le directeur sélectionne la séance programmée, puis « Scanner un QR code ». Utiliser HTTPS ou localhost pour la caméra. Une image du QR peut aussi être importée. Le scan fonctionne à partir de 15 minutes avant la séance jusqu’à sa fin, selon l’heure de Casablanca. Le statut passe à « En retard » après la minute de début. Une présence existante se modifie manuellement. Vérifier l’identité de l’étudiant devant soi, car une image valide peut être partagée.
- **Superadmin → Comparatif des centres**. Consulter les totaux, comparer les centres ou passer aux formations et professeurs. Filtrer par mois et par centre. Le CA est net des remboursements. Le solde de trésorerie déduit les dépenses et les rémunérations effectivement réglées. Le bilan de la direction conserve le CA après parts prévues. Pour les inscriptions, les règlements, les quiz et les examens, le regroupement par professeur suit l’affectation actuelle. Pour les heures, les présences et les règlements des enseignants, il suit la séance. Les notes d’examen publiées sont pondérées. Les centres sans données restent visibles.

## Règles héritées de la V7

1. Dans **Direction → Professeurs → Modifier**, renseigner la part de chaque professeur de 0 à 100 %. Seul le directeur la fixe. Les anciens tarifs horaires ne sont pas convertis en pourcentages. Dans **Formations**, conserver le volume horaire et le tarif horaire par étudiant.
2. Vérifier **Groupes → Affecter**. Chaque nouveau groupe exige un seul professeur. Pour les anciens groupes à plusieurs enseignants, la migration archive les affectations et indique les groupes à réattribuer. Sélectionner le professeur qui reprendra les séances à venir. Les séances passées et les règlements enregistrés sont conservés.
3. Pour un nouveau groupe, attendre quatre étudiants distincts avec une inscription acceptée avant de planifier les séances, examens et devoirs. Un premier appel, un compte rendu, le lancement de la réunion ou une séance terminée valide le démarrage. Un abandon ultérieur ne bloque pas le groupe.
4. Les anciennes inscriptions restent non facturées. Émettre uniquement les factures nécessaires. La migration libère les salles affectées aux séances en ligne, y compris dans l’historique. Le champ reste visible pour les séances présentielles ou hybrides.

## Comment gérer un dossier

- **Prix**. Par exemple, 36 h à 50 DH/h donnent 1 800 DH. Une promotion de 10 % ramène le prix à 1 620 DH. Vider le champ de promotion pour l’arrêter. Les factures émises conservent leurs montants.
- **Inscription**. Une nouvelle acceptation génère la facture si le tarif est renseigné. La totalité arrive à échéance le jour même par défaut. La direction et la réception peuvent aussi émettre une facture dès la demande ou sur une ancienne inscription. L’acceptation reste une décision du centre. Un changement de groupe conserve la facture.
- **Tranches**. Dans Finances → Factures, rechercher l’étudiant, cliquer sur Modifier les échéances, ajouter les dates puis Répartir également ou préciser les montants. La somme de toutes les tranches doit égaler le net facturé, paiements antérieurs inclus. Les règlements couvrent les dates les plus anciennes en premier.
- **Encaisser**. Saisir le montant réellement reçu, le moyen de règlement et la référence éventuelle. L’étudiant voit son solde et ses documents dans Mes paiements. Pour télécharger une facture, un reçu ou un avoir, ouvrir le document, choisir Imprimer / PDF, puis Enregistrer au format PDF dans le navigateur.
- **Remise et remboursement**. Le directeur émet un avoir motivé pour réduire le net facturé. Si un trop-perçu apparaît, rembourser via le prestataire d’origine, puis enregistrer l’opération dans Classio. Un abandon conserve l’historique. Aucun remboursement automatique. Les pièces produites sont des modèles de gestion à faire valider par votre comptable avant usage officiel.
- **Retards**. La page Impayés montre uniquement les tranches dépassées. Le serveur vérifie les rappels au démarrage puis chaque heure, à J−3, J, J+1, +7, +14 et +30, heure de Casablanca. Ces dates supposent le serveur actif. Le directeur est averti en cas de retard. Pas de suspension automatique. Les emails nécessitent SMTP. Les comptes parent peuvent être activés par la direction en V9.
- **Rémunérations**. Une séance terminée avec présence déclarée du professeur ouvre droit à une part des encaissements du groupe, au prorata des heures assurées sur le volume de la formation. Dans **Finances → Professeurs**, confirmer uniquement les sommes déjà versées. Aucun transfert bancaire n’est effectué. Chaque premier règlement fige le pourcentage de sa séance. Les tranches suivantes peuvent générer un complément et un remboursement peut entraîner un trop-perçu.
- **Bilan**. Le CA réel correspond aux paiements reçus moins les remboursements. Le CA après parts déduit la part prévue sur toute la formation au pourcentage actuel du professeur affecté. Ce montant varie si le professeur ou son pourcentage change. Si une affectation ou un pourcentage manque, le calcul est provisoire. Pour 1 000 DH encaissés et une part de 30 %, il reste 700 DH avant les autres charges. À mi-parcours, si le professeur a assuré la moitié des heures, 150 DH sont acquis sur les 300 DH prévus. Les dépenses incluent déjà les règlements des professeurs.
- **Superadmin**. Enregistrer une offre et son prix par centre et par mois, puis confirmer l’encaissement. Le suivi SaaS est manuel, sans prélèvement récurrent.

## PayPal pour les étudiants

Les paiements au guichet sont utilisables sans PayPal. Pour tester PayPal, utiliser une **base de test séparée**. Les règlements Sandbox sont enregistrés dans le solde de cette base avec la mention TEST. Ne jamais activer le Sandbox sur une base de production.

1. Dans le tableau de bord PayPal Developer, créer une application REST Sandbox pour le compte marchand de test. Utiliser un compte acheteur Sandbox distinct pour l’essai.
2. Relever le numéro du centre dans Finances. Ajouter les variables suivantes à `.env.local` et remplacer les valeurs d’exemple. Le taux de 11 sert uniquement d’illustration. Il doit être choisi et actualisé par le centre.

```dotenv
PAYPAL_MODE=sandbox
PAYPAL_CENTER_ID=1
PAYPAL_CLIENT_ID=
PAYPAL_CLIENT_SECRET=
PAYPAL_MAD_PER_EUR=11
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

3. Recompiler et redémarrer. Les identifiants sont lus côté serveur. Pour un second centre, par exemple n° 8, utiliser PAYPAL_8_CLIENT_ID, PAYPAL_8_CLIENT_SECRET et PAYPAL_8_MAD_PER_EUR. Laisser ces champs vides en l’absence de compte marchand.
4. L’étudiant choisit une facture ouverte, vérifie la somme en DH et le montant en EUR puis valide chez PayPal. Le montant est arrondi au centime d’euro. Classio vérifie la commande et le montant côté serveur au retour. Un retour annulé ne vaut pas paiement. Si la capture reste en attente, utiliser Vérifier le paiement PayPal. Garder les mêmes identifiants jusqu’au traitement de toutes les commandes. En cas d’incertitude, contrôler le compte marchand avant de relancer un encaissement.
5. Les tests automatisés du parcours de commande utilisent un service simulé. Valider avec le compte Sandbox réel avant toute mise en production. Pour passer au réel, utiliser une base distincte sans tests, une URL publique HTTPS, les identifiants marchands Live et PAYPAL_MODE=live. Prévoir un rapprochement régulier avec PayPal. Les litiges, rétrofacturations, frais et remboursements externes ne sont pas synchronisés par webhook.

Documentation officielle PayPal · [Devises](https://developer.paypal.com/api/rest/reference/currency-codes/) · [Orders v2](https://developer.paypal.com/docs/api/orders/v2/)

## Dernières modifications de la V6

- Dans **Planning**, le professeur clique sur un groupe sous sa formation, puis sur **Tous mes groupes** pour revenir à la vue complète.
- Dans **Centres → Ajouter**, le superadmin peut créer un directeur, en choisir un ou reporter cette étape. Un directeur dépend d’un seul centre. Confirmer un transfert lui retire l’accès au centre précédent. Dans **Direction → Ajouter**, le centre est obligatoire.
- La fenêtre d’ajout d’un devoir recouvre tout l’écran, y compris sur mobile.

## Utiliser les nouveautés

1. **Salles → Modifier**. Sélectionner les jours d’ouverture et la plage horaire quotidienne. Les nouvelles salles ont une plage initiale de 8 h à 18 h, sept jours sur sept. Pour les salles migrées, la plage est étendue si des séances non annulées se trouvent en dehors de ces heures. Vérifier les horaires après migration.
2. **Tableau de bord → Utilisation des salles**. Sélectionner un mois ou Aujourd’hui. Sans filtre, ce bloc présente le mois en cours. Le taux divise les minutes réservées dans les plages ouvertes par les minutes disponibles de toutes les salles disponibles. Les chevauchements sont comptés une fois et les annulations sont exclues. Le calcul utilise les horaires actuels même pour les mois anciens. Il mesure les réservations, sans capteur de présence.
3. **Nouveaux inscrits**. Le premier passage en statut Acceptée est compté une fois par étudiant, toutes formations confondues. Pour les anciens dossiers acceptés, terminés ou abandonnés, la V5 ne conservait pas la date d’acceptation. La migration reprend alors la date d’inscription. Les nouveaux comptes utilisent la date de création du compte étudiant rattaché au centre.
4. **Planning**. Enregistrer une séance en conflit pour obtenir jusqu’à quatre suggestions sur 21 jours à partir de la date demandée, au plus tôt aujourd’hui et dans les dates du groupe. La durée est conservée. Une autre salle peut être proposée. Toutes les semaines de la série doivent convenir. Cliquer sur une proposition puis enregistrer pour confirmer après une nouvelle vérification.
5. **Devoirs**. Le professeur choisit la formation, le groupe, le titre, l’échéance et les consignes. La publication avertit le groupe et les emails dépendent du SMTP. Seul le professeur auteur encore affecté au groupe peut modifier ou supprimer son devoir. La direction et les professeurs du groupe suivent le travail déclaré par les étudiants actuellement inscrits. L’étudiant peut marquer comme fait et annuler ce choix. Le dépôt et la correction sont décrits en début de guide.
6. **Messages**. Ouvrir le menu « … » à côté du nom dans la liste pour archiver, consulter ses messages étoilés ou effacer son propre historique. Seuls les messages peuvent être étoilés. L’onglet **Favoris** rassemble vos messages étoilés, y compris dans les discussions archivées. Rechercher par texte, interlocuteur ou nom de fichier. Cliquer sur l’étoile jaune pour retirer un message de cette liste. Depuis la fiche d’un professeur ouverte dans le chat, le bouton de retour rouvre la discussion. Pour un message envoyé, « Supprimer pour tout le monde » affiche « Ce message a été supprimé » chez les deux personnes. Les messages déjà effacés avant la mise à jour ne peuvent pas être reconstitués. Les fichiers déjà téléchargés restent chez leurs destinataires.
7. **Bugs et avis**. Les comptes direction, réception, professeur et étudiant envoient un bug, une suggestion ou un avis. Seul le super administrateur peut consulter les signalements, voir leur auteur et changer le statut. Les parents restent des fiches sans compte.

## Nouveautés de la V5

- **Étudiant → Inscriptions → Abandonner**. Choisir une inscription acceptée, saisir éventuellement le motif puis confirmer. La place est libérée sans validation supplémentaire. Les notes publiées et les présences restent consultables. L’accès aux réunions et documents du groupe prend fin. Pour revenir, demander une nouvelle inscription.
- **Direction → Notifications**. Ouvrir « Abandon de formation » pour consulter la fiche et le motif. L’envoi par email dépend du SMTP. Le motif n’est pas inclus dans le message.
- **Planning → Ajouter**. Choisir la formation, puis un de ses groupes actifs, puis un professeur affecté. Changer la formation efface les choix dépendants. Les contrôles de disponibilité et de capacité restent actifs.
- **Professeur → Réunions**. Dans une réunion en direct, cliquer sur « Présences et compte rendu ». Enregistrer la feuille d’appel avant de passer aux détails individuels. Enregistrer séparément le compte rendu. Fermer la fenêtre pour revenir à la vidéo sans raccrocher.
- **Parents**. Choisir la parenté dans une liste. Les anciennes valeurs personnalisées restent lisibles.
- **Profil**. Les étudiants et professeurs ouvrent leur profil en cliquant sur leur nom en bas du menu. Le bouton de déconnexion reste distinct.
- **Affichage**. Les listes de recherche flottent au-dessus de la page. Les animations courtes respectent le réglage de réduction des mouvements. Les photos absentes ou illisibles sont remplacées par les initiales.

## Suivi pédagogique

1. Depuis **Professeur → Planning**, ouvrir une séance de son groupe ou passer par **Présences** et sélectionner une séance. Cliquer sur **Saisir le compte rendu**. La présence du professeur se déclare séparément de celle des étudiants. Le directeur peut aussi compléter le compte rendu. Les contenus et exercices enregistrés deviennent immédiatement lisibles par les étudiants ayant accès à cette séance. Évitez toute information individuelle dans ces deux champs.
2. Dans la feuille d'appel, choisir **Tout marquer présent**, corriger les exceptions et choisir une participation facultative sur 5. Cliquer sur **Enregistrer les présences**. Dans **Détails**, indiquer si utile une note d'expression orale sur 5, un niveau observé en texte libre et une observation. Une absence efface les évaluations pour cette séance.
3. Dans **Étudiant → Ma progression**, retrouver les données personnelles par mois et par groupe et ouvrir les entrées du cahier de cours. Les fiches des étudiants affichent aussi la progression à la direction et aux professeurs autorisés. Les moyennes sur 20 utilisent uniquement les résultats publiés, avec barèmes et coefficients. Les retards comptent comme présence. Les mois sans données et les notes non saisies ne sont pas remplacés par des zéros.
1. Dans **Direction → Inscriptions**, utiliser **Abandonnée** lorsqu'un étudiant quitte une formation après acceptation. Les annulations ne sont pas transformées en abandons. Dans **Tableau de bord**, choisir une période et ouvrir **Comment lire ces chiffres ?** pour les règles de calcul.
5. Une réinscription est comptée pour la même personne et la même formation après une inscription terminée. Le taux est calculé sur les inscriptions terminées de la période, selon leur date d'inscription, avec recherche des renouvellements ultérieurs. Les transferts effectués en V4 sont identifiés et exclus. En V3 un transfert pouvait apparaître comme une inscription terminée suivie d’une nouvelle inscription. Sans information supplémentaire, il peut encore être compté comme un renouvellement historique.
6. Les données V3 existantes alimentent les notes et la présence des élèves. Aucune présence de professeur, appréciation ou évaluation manquante n’est déduite automatiquement. Les exemples de comptes rendus du seed sont réservés aux nouveaux centres de démonstration.

## Installation de test sur une nouvelle base

Utiliser Node.js 22 LTS ou 24, npm et MySQL 8 ou MariaDB 11.8. Dans PowerShell, ouvrir le dossier qui contient package.json.

```powershell
npm ci
Copy-Item .env.example .env.local
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
notepad .env.local
```

Copier le résultat aléatoire dans JWT_SECRET. Renseigner DB_HOST, DB_PORT, DB_USER, DB_PASSWORD et DB_NAME avec les paramètres du serveur local. Le compte SQL d’installation doit pouvoir créer les tables, les vues et, si nécessaire, la base. Pour éviter une confusion avec la version précédente, choisir par exemple classio_v10 pour un essai séparé.

Définir ADMIN_EMAIL avec une adresse libre et ADMIN_PASSWORD avec un mot de passe unique de 8 à 72 caractères contenant lettres et chiffres. Ces deux variables servent à créer le premier super administrateur. Les retirer après l’installation. Aucun identifiant par défaut n’est fourni.

### Base neuve uniquement, dont le contenu peut être effacé

```powershell
npm run setup
npm run seed
npm run build
npm start
```

### Base du ZIP Classio V1

Arrêter le serveur V1. Tester sur une copie de la base existante. Utiliser le schéma du ZIP initial avec les fichiers en base. Renseigner DB_NAME avec le nom de la copie. Exécuter une seule fois la mise à niveau à la place de setup.

```powershell
npm run upgrade
npm run dev
```

Le script exécute database/upgrade.sql. Le schéma complet database/schema.sql est réservé aux installations neuves. Les commandes SQL de modification du schéma ne sont pas toutes transactionnelles. En cas d’interruption, vérifier l’état de la copie avant de poursuivre. Si seul le premier compte administrateur manque, corriger ses variables puis lancer npm run admin.

Les utilisateurs existants sont rattachés au « Centre initial ». Compléter sa fiche et créer son directeur. Les anciennes relations restent dans legacySubscriptions. La vue subscriptions expose les relations issues des inscriptions acceptées et des affectations. Les anciens fichiers sans groupe restent accessibles au professeur depuis Archives privées V1. Le professeur peut les télécharger et les déposer dans les groupes appropriés. Les conversations sont conservées et redeviennent accessibles lorsqu’un groupe est partagé. Recréer les réunions à venir avec leur séance.

## Parcours de vérification

- Dans une base sans données de démonstration, le super administrateur crée un centre puis un directeur. La direction crée les professeurs, formations, salles et groupes. Le niveau est un texte libre facultatif.
- Ouvrir la fiche du professeur pour ses disponibilités et pièces justificatives. Dans Groupes, ouvrir le groupe pour affecter ses professeurs et consulter son planning. Dans Parents, ouvrir une fiche pour gérer les enfants associés.
- Créer un compte sur /register sans demander de formation. Une fois connecté, ouvrir Formations, choisir le centre puis la formation et le créneau souhaité. La première demande rattache le compte au centre, même en attente. Les demandes suivantes restent dans ce centre.
- Dans Inscriptions, la direction ou la réception choisit le groupe et accepte la demande. Vérifier son effectif et ses horaires dans le récapitulatif. Ouvrir ensuite la fiche de l'étudiant.
- Créer une séance dans Planning. Le professeur peut ouvrir la séance ou passer par Présences, marquer tout le groupe présent, corriger les exceptions et enregistrer. Les connexions aux réunions sont un historique distinct de la feuille de présence.
- Créer un examen et ajouter des questions avec leur corrigé et un indice facultatif. Dans Résultats, saisir les notes et les publier. L'étudiant voit ses résultats publiés. La banque de questions est réservée à l'équipe pédagogique et administrative. La passation automatique en ligne et la correction automatique ne sont pas incluses.
- Dans Messages, répondre avec le bouton ou par glissement et vérifier la citation dans la conversation.

## Email et réseau

Les notifications internes fonctionnent sans SMTP. Renseigner SMTP_HOST, SMTP_PORT, SMTP_FROM, SMTP_USER et SMTP_PASS pour les emails, puis redémarrer. Utiliser le port 465 pour TLS direct ou 587 pour STARTTLS selon le fournisseur. Les mots de passe ne sont jamais envoyés par email. Le centre transmet les identifiants créés manuellement par un canal approprié.

Le serveur vérifie les rappels toutes les cinq minutes et les envoie dans l’heure précédant la séance, heure de Casablanca. Il doit rester actif. Les envois SMTP sont directs, sans file de reprise en cas d’échec.

## Vérifications et exploitation

```powershell
npm test
npm run build
npm start
```

Le mode production attend HTTPS. Pour un essai de production sur localhost en HTTP uniquement, régler COOKIE_SECURE=false. En hébergement, rétablir true, adapter HOST et NEXT_PUBLIC_APP_URL, et transmettre les connexions WebSocket au serveur Node. Pour les appels entre réseaux distincts, configurer TURN_SERVER, TURN_USERNAME et TURN_PASSWORD si nécessaire. Les pièces pédagogiques sont en base. Prévoir max_allowed_packet supérieur à la taille maximale des fichiers (64 Mo conseillé pour la configuration fournie).

Le MVP utilise un compte par email et par établissement, avec unicité globale de l’email. Les listes du centre sont chargées ensemble puis paginées dans le navigateur. Avant une utilisation à grande échelle, tester la charge avec des volumes représentatifs. Les données de consentement sont déclaratives. Faire valider les règles de conservation, les accès et les traitements avant d’introduire des dossiers réels.

## Données de démonstration

La commande de démonstration est facultative. Dans une base de développement V10 initialisée, lancer `npm run seed`. Le script ajoute le centre Classio Démo • Casablanca avec les groupes 1 à 6. Le mot de passe de démonstration est `123456789a` pour les comptes direction@classio.test, reception@classio.test, prof1@classio.test à prof6@classio.test et eleve1@classio.test à eleve48@classio.test. Le super administrateur existant conserve ses identifiants. Les comptes parents sont à activer par le directeur.

Le script ne vide aucune table et ne modifie pas les autres centres. Sur le centre demo@classio.test existant, le seed recrée les formations et comptes prof1 à prof6 manquants, complète les tarifs et pourcentages absents et renomme les anciens groupes A à F en groupes 1 à 6, en conservant leurs identifiants. Les tarifs positifs, mots de passe des comptes existants, séances et factures restent inchangés. En cas de conflit de nom, la transaction est annulée. Les séances sont datées par rapport au jour du premier lancement. Les rappels email des séances générées sont désactivés.

**Réserver ces identifiants aux tests locaux.** Pour essayer le nouveau seed sans toucher à la V4, utiliser une autre base vide, par exemple classio_v10_demo. Tarifs de démo par défaut pour 36 h : 50 à 75 DH/h par étudiant, 25 à 40 % pour les professeurs.
