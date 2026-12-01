# Audit de sécurité de Skynkod — 2 décembre 2026

## Ce qui a été relu

- **L'app sur le téléphone** : tout le code.
- **Le serveur** : la fonction qui fait tourner Koda, Dekod, le catalogue et les e-mails.
- **La base de données en ligne** : ses règles d'accès, lues en direct, en lecture seule.
- **L'historique des deux projets**, à la recherche de clés secrètes.

Deux relectures ont tourné en parallèle. J'ai vérifié moi-même, dans le code ou dans la base, chaque point marqué 🔴 ou 🟠. **Rien n'a été modifié.**

---

## 🔴 À corriger en premier

**1. Koda peut être utilisé sans limite, et c'est Skynkod qui paie.**
- Koda compte les questions. Mais quand il cherche une information (sur internet, dans l'historique de peau), la suite de la réponse n'est pas comptée.
- Une personne qui connaît un peu l'informatique peut faire croire au serveur qu'elle est toujours « en pleine recherche ». Elle pose alors des questions sans fin, sans jamais toucher à son quota.
- Elle peut même se servir de Koda comme d'une IA gratuite pour n'importe quoi.
- **Risque :** une facture Claude qui explose.
- **Correction :** le serveur donne un ticket signé à chaque recherche et refuse toute suite sans ticket valide.

**2. Deux faux comptes peuvent publier une fausse liste d'ingrédients dans le catalogue.**
- Quand deux comptes envoient la même photo de liste d'ingrédients pour un code-barres, le produit est publié tout seul, pour tout le monde.
- Le serveur vérifie la marque, mais pas la liste elle-même.
- **Risque :** une liste truquée, par exemple sans le rétinol ou sans un allergène. Toutes les utilisatrices recevraient alors un avis faux : « sûr pendant la grossesse », « sans allergène ».
- **Correction :** plus de publication automatique. Toujours passer par ta validation, ou au minimum comparer la liste avec Open Beauty Facts.

**3. Une photo de progrès « supprimée » reste en ligne pendant un an.**
- Le bouton « Supprimer » efface la ligne dans la base, mais pas la photo stockée.
- Le lien de la photo reste valable 365 jours. Quelqu'un qui a eu ce lien peut voir le visage pendant un an.
- L'écran Photos est caché pour l'instant, mais le problème existe dans le code.
- **Correction :**
  - effacer vraiment le fichier ;
  - créer des liens qui ne durent qu'une heure.

## 🟠 Important avant la sortie sur l'App Store

**4. Les e-mails « ton compte va être supprimé » peuvent être détournés.**
- Chaque personne peut changer l'adresse e-mail de sa fiche, et le prénom est mis dans l'e-mail sans être filtré.
- Quelqu'un de malveillant peut mettre l'adresse d'une autre personne et un faux lien à la place du prénom.
- 30 jours plus tard, Skynkod envoie un e-mail piégé depuis noreply@skynkod.com. Ça abîme la réputation de ton adresse.
- **Correction :**
  - prendre l'adresse du compte de connexion, que la personne ne peut pas changer seule ;
  - filtrer le prénom.

**5. Le lien « mot de passe oublié » peut être détourné.**
- La connexion accepte encore les liens de développement (« exp:// »).
- Le lien de l'e-mail transporte la clé de connexion en clair. Une autre app qui se fait passer pour Skynkod pourrait l'attraper et prendre le compte.
- **Correction :**
  - retirer « exp:// » de la liste des adresses autorisées ;
  - passer à la méthode de connexion plus sûre (un code à usage unique échangé par l'app, appelée « PKCE »).

**6. Des données de santé restent sur le téléphone après la déconnexion.**
- Les réponses de l'inscription restent sur le téléphone en clair : grossesse, maladies, allergies, ménopause.
- Restent aussi des copies en mémoire et l'export « Mes données ».
- **Risque :** sur un téléphone partagé ou vendu, la personne suivante peut les retrouver.
- **Correction :** tout effacer à la déconnexion et à la suppression du compte, et ne plus garder ces réponses sur le téléphone.

**7. Le bouton d'équipe « Voir l'app en Premium » est enregistré sur le téléphone.**
- Après le 17 février, quelqu'un d'habile pourrait l'activer sur son téléphone et ouvrir les écrans Premium sans payer.
- Koda et Dekod restent protégés par le serveur.
- **Correction :** n'accepter ce bouton que pour un compte de l'équipe, vérifié par le serveur.

**8. « Koda cherche sur internet » échappe à la limite de 3 questions par semaine.**
- Après le 17 février, une personne gratuite pourrait faire 20 recherches par jour.
- **Correction :** la compter comme une question Koda.

## 🟡 À faire plus tard

9. **Le consentement santé n'est vérifié que par l'app.** Si l'app avait un bug, le serveur enverrait quand même des données de santé à l'IA. Ce sont les données de la personne elle-même, mais pour la loi (CNDP, RGPD), il vaut mieux que le serveur vérifie aussi.
10. **Des liens venant de Koda ou des propositions de produits sont ouverts sans vérifier** qu'ils commencent par « https ».
11. **Un ancien serveur (`index.js` dans skynkod-backend) a des routes de paiement sans contrôle.** Il ne semble plus utilisé : il faut vérifier qu'il n'est hébergé nulle part, puis le supprimer.
12. **Dekod lit la photo entière avant de compter le quota.** Une image énorme pourrait ralentir le serveur. Ça ne coûte rien, mais c'est à protéger.
13. **Les réglages de connexion peuvent être renforcés :**
    - aucune protection anti-robots à l'inscription ;
    - mot de passe de 8 caractères sans autre règle ;
    - pas de vérification des mots de passe déjà volés ailleurs (option payante chez Supabase) ;
    - la session est gardée dans le stockage simple du téléphone, pas dans le coffre-fort (Keychain).

---

## ✅ Ce qui est solide

- **Aucune clé secrète** dans le code de l'app ni dans l'historique des deux projets. Les clés de Claude, de Supabase et des e-mails ne sont que sur le serveur.
- **Toutes les tables de la base sont protégées** : chaque personne ne voit et ne change que ses propres données. Je l'ai vérifié en direct, table par table.
- **Le Premium ne peut pas être débloqué en trichant dans la base.** Une règle de la base bloque toute modification de la date Premium par l'app. Je l'ai vérifié en direct.
- **Le serveur vérifie l'identité à chaque demande.** Personne ne peut lire les données d'une autre personne en changeant un numéro.
- **Les photos et les contributions** sont dans des dossiers privés, chacun limité à son propriétaire.
- **Le selfie Dekod n'est jamais gardé**, seulement le résultat. Il faut un consentement daté.
- **Koda** demande son propre consentement, et tous les textes envoyés à l'IA sont limités en taille.
- **La suppression du compte efface tout sur le serveur** : données, photos et compte de connexion.
- **Retirer son consentement santé efface** les réponses de santé et les souvenirs de santé de Koda.
- **Les modes « démonstration »** ne marchent que sur l'ordinateur de développement, jamais dans l'app publiée.
- **Il n'y a pas d'outil de suivi extérieur** : les statistiques restent chez Skynkod, et chacun peut les refuser.

---

## Ordre proposé

1. **Tout de suite :** les points 1, 2 et 3.
2. **Avant TestFlight :** les points 4, 5 et 6.
3. **Avant le 17 février (paywall) :** les points 7 et 8.
4. **Plus tard :** les points 9 à 13.

---

## Corrections du 2 décembre (points 1 à 3)

- **1. Koda :** le serveur donne un ticket signé à chaque recherche. Il refuse toute suite sans ticket valide : ticket absent, trop vieux (plus de 10 minutes), venant d'une autre personne ou d'une autre question, ou étape inventée. Une question compte 6 étapes au maximum. Les tests du ticket passent. **À mettre en ligne** : le serveur, et l'app (qui renvoie le ticket).
- **2. Catalogue :** plus aucune publication automatique. Chaque liste d'ingrédients attend ta validation. **À mettre en ligne** avec le serveur.
- **3. Photos :** la photo est vraiment effacée, et les liens ne durent plus qu'une heure. Enregistré dans l'app (commit e4248c5).

## Corrections du 2 décembre (points 4 à 12)

- **4. E-mails :** l'avertissement part seulement vers l'adresse de connexion, que personne ne peut changer seul. Le prénom est filtré et coupé à 40 caractères. *(serveur, à mettre en ligne)*
- **5. Mot de passe oublié et Google :** méthode PKCE. Le lien ne contient qu'un code à usage unique, qui ne marche que sur le téléphone qui a demandé l'e-mail. *(app, enregistré)* **Reste à faire avant l'App Store :** retirer « exp:// » des adresses autorisées. On ne peut pas encore le faire : ton téléphone en a besoin pendant le développement.
- **6. Téléphone :** à la déconnexion et à la suppression du compte, tout ce qui est à elle est effacé du téléphone : réponses de santé, copies en mémoire, position, exports. Les réponses de l'inscription ne sont plus copiées en clair sur le téléphone. *(app, enregistré)*
- **7. Bouton Premium de l'équipe :** il ne marche que pour un compte de l'équipe, vérifié par le serveur. *(app, enregistré)*
- **8. Koda cherche sur internet :** compte maintenant comme une question Koda, avec la limite de la semaine. *(serveur, à mettre en ligne)*
- **9. Consentement santé :** le serveur retire lui-même les données de santé si la personne n'a pas donné son accord. *(serveur, à mettre en ligne)*
- **10. Liens :** seuls les liens « https » s'ouvrent, ceux de Koda et ceux des propositions de produits. *(serveur à mettre en ligne, et app enregistrée)*
- **12. Dekod :** le serveur lit la taille de la photo avant de l'ouvrir, et refuse d'ouvrir une image géante. *(serveur, à mettre en ligne)*
- **11 et 13 :** pas encore faits. Ils demandent ton accord : supprimer l'ancien serveur, et changer les réglages de connexion.

**Mis en ligne le 2 décembre, avec l'accord de Lita** (version 50 du serveur). Toutes les corrections du serveur sont actives : points 1, 2, 4, 8, 9, 10 et 12. Le serveur répond normalement.
