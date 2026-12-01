# Audit de sécurité de la landing page skynkod.com — 2 décembre 2026

## Ce qui a été vérifié

- Le code du site (`skynkod-website`) et sa publication sur Cloudflare.
- Le site en ligne : réglages de sécurité, fichiers accessibles.
- Le formulaire de liste d'attente.
- La page privée « Statistiques ».
- Le domaine : DNS, certificat, sous-domaines.

Rien n'a été modifié.

---

## 🟠 À corriger

**1. Le site ne force pas la connexion sécurisée (https).**
- `http://skynkod.com` s'ouvre sans cadenas, au lieu de renvoyer vers `https://`.
- Sur un Wi-Fi public, quelqu'un pourrait modifier la page au passage. Il pourrait par exemple voler le mot de passe tapé sur la page Statistiques.
- **Correction :** dans Cloudflare, activer **« Always Use HTTPS »**. C'est un interrupteur, à faire par toi (je te guide).

**2. Aucune protection du navigateur n'est activée.**
- Le site n'envoie aucune des consignes de sécurité habituelles aux navigateurs :
  - toujours https ;
  - interdiction d'afficher le site dans un cadre sur un autre site ;
  - liste des sources autorisées pour le code ;
  - etc.
- **Risque :** un faux site pourrait afficher ta page Statistiques à l'intérieur de la sienne pour piéger un clic. Une bibliothèque piratée pourrait aussi charger du code venu d'ailleurs.
- **Correction :** un petit fichier `_headers` ajouté au site, puis republier. Je le fais avec ton accord.

**3. Deux bibliothèques viennent de sites extérieurs sans vérification.**
- Il s'agit des icônes (`unpkg.com`) sur la landing, et de Supabase (`cdn.jsdelivr.net`) sur la page Statistiques.
- Si l'un de ces sites était piraté, le code modifié tournerait sur ta page. Sur la page Statistiques, il pourrait voler ta session.
- **Correction :** garder une copie de ces fichiers sur ton propre site, ou ajouter leur « empreinte » pour que le navigateur refuse toute version modifiée. Je le fais avec ton accord.

## 🟡 Plus tard

4. **Google Fonts** : chaque visite envoie l'adresse IP du visiteur à Google. En Europe, des tribunaux l'ont déjà reproché à des sites. **Correction :** héberger la police (DM Sans) sur ton site.
5. **Les vieilles connexions sont acceptées** (TLS 1.0, une ancienne version de la connexion sécurisée). **Correction :** dans Cloudflare, régler la « version minimale de TLS » sur 1.2. C'est un interrupteur, à faire par toi.
6. **DNSSEC n'est pas activé.** Il empêche qu'on détourne skynkod.com vers un faux serveur. **Correction :** un clic dans Cloudflare, puis copier un code chez GoDaddy. À faire par toi, je te guide.
7. **Pas d'enregistrement CAA.** Il dit quelles sociétés ont le droit de créer un certificat pour skynkod.com. Ce n'est pas urgent.
8. **Le formulaire de liste d'attente :**
   - il n'a pas de protection anti-robots, d'où le faux inscrit du 26 octobre ;
   - il dit « tu es déjà inscrite » quand une adresse est déjà dans la liste. N'importe qui pourrait donc vérifier si quelqu'un s'est inscrit.

   Les deux sont à traiter avec la protection anti-robots du lancement (Turnstile).
9. **La page Statistiques se connecte avec un simple mot de passe.** Plus tard : ajouter la double vérification pour les comptes de l'équipe.

---

## ✅ Ce qui est solide

- **Aucun fichier privé n'est en ligne** : brouillons, essais, code de publication, réglages, fichiers secrets. Seuls les fichiers prévus sont publiés.
- **La liste d'attente est bien protégée** : un visiteur peut seulement s'ajouter, jamais lire la liste. Les doublons sont bloqués, et l'e-mail est vérifié et limité en longueur.
- **La page Statistiques** est invisible pour Google. Les chiffres ne s'affichent qu'après connexion, et seulement pour un compte de l'équipe (vérifié par le serveur). Tout ce qu'elle affiche est filtré : rien ne peut y injecter de code.
- **Le certificat est valide** jusqu'au 17 janvier 2027 et se renouvelle tout seul chez Cloudflare.
- **Le domaine est verrouillé** chez GoDaddy (pas de transfert possible).
- **Les e-mails** ont SPF, DKIM et DMARC, et tes envois depuis contact@ passent les trois.
- **Les sous-domaines** `send` et `rsend` pointent bien vers Resend : il n'y a pas de sous-domaine abandonné qu'on pourrait récupérer.
- **Les statistiques de visites (Cloudflare Web Analytics)** sont sans cookies et sans données personnelles.

---

## Ordre proposé

1. **Toi, avec mon guide :**
   - « Always Use HTTPS » (point 1) ;
   - la version minimale TLS 1.2 (point 5) ;
   - DNSSEC (point 6).

   Ce sont trois interrupteurs dans Cloudflare.
2. **Moi, avec ton accord pour republier le site :**
   - les protections du navigateur (point 2) ;
   - les bibliothèques vérifiées (point 3) ;
   - la police hébergée sur ton site (point 4).
3. **Au lancement :** la protection anti-robots du formulaire (point 8).

---

## Fait le 2 décembre, avec Lita

- **1. Always Use HTTPS :** activé. `http://` renvoie maintenant vers `https://`. Vérifié.
- **5. TLS 1.2 minimum :** activé. TLS 1.0 et 1.1 sont refusés. Vérifié.
- **6. DNSSEC :** activé dans Cloudflare, et le code (DS 2371, algorithme 13, digest SHA-256) est ajouté chez GoDaddy. Le registre « .com » le publie, et Google comme Cloudflare valident la signature (drapeau « ad »). Le site et les e-mails répondent normalement.
- **Remarqué au passage :**
  - la double vérification n'est pas activée sur le compte GoDaddy ;
  - le prix de renouvellement affiché ($84,999/an) est à vérifier dans « Manage Subscription ».

## Protection contre les robots (2 décembre, avec Lita)

- **Cloudflare :** Bot Fight Mode est activé. Les robots d'entraînement d'IA sont bloqués (GPTBot reçoit un refus 403, vérifié). Bot Preference Sync est activé, et `robots.txt` interdit l'entraînement d'IA.
- **Turnstile (clé publique 0x4AAAAAAGbw3WYKXIxgJ7BW, hostnames skynkod.com et www) :**
  - **Landing page :** les deux formulaires de la liste d'attente envoient un jeton à `POST /waitlist` (serveur, version 51). Le serveur le vérifie avec `TURNSTILE_SECRET` et répond pareil, que l'e-mail soit nouveau ou déjà inscrit : c'est la correction du point 8.
  - **Base :** l'écriture directe dans `waitlist` est fermée (`waitlist-turnstile-2026-12-02.sql`, vérifié par un refus 401).
  - **Page Statistiques :** la connexion porte le jeton.
  - **App (Expo Go) :** l'inscription, la connexion, le mot de passe oublié et « renvoyer l'e-mail » passent par skynkod.com/captcha dans une petite fenêtre (`components/HumanCheck.js`).
  - **Supabase Auth :** la protection captcha Turnstile est activée par Lita. Une connexion sans jeton est refusée (vérifié).
- **Publication :** le site en ligne vient de `skynkod-website/dist/`, publié le 30 novembre par une autre session. Les 4 fichiers modifiés (index.html, assets/site.js, stats/index.html, captcha/index.html) ont été publiés avec `wrangler deploy`, rien d'autre. Ces fichiers ne sont pas enregistrés dans git, parce que le reste du dossier `dist/` contient le travail non enregistré de cette autre session.
