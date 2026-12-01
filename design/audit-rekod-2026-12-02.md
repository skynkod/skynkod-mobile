# Audit de Rekod — 2 décembre 2026

Trois relectures en parallèle (la logique qui construit le programme, l'écran, l'expérience), plus un parcours de Rekod dans l'aperçu. J'ai vérifié moi-même les points les plus graves. Rien n'a encore été corrigé.

## 🔴 Important : la sécurité de la peau

1. **Un programme « Peau apaisée + Peau hydratée » reçoit du rétinol et des acides après la 4e semaine.** Ces deux objectifs ne devraient jamais recevoir d'actifs forts. La règle « pas d'actifs forts » ne s'applique que si l'objectif est seulement « hydratée ». Dès qu'on prolonge ou qu'on passe en entretien, le rétinol arrive.
2. **Un produit choisi soi-même n'est jamais revérifié.** Exemple : elle remplace sa crème par une crème au rétinol, puis indique qu'elle est enceinte. Le produit reste, sans alerte. Il peut aussi doubler le rétinol des soirs rétinol.
3. **Le gommage lèvres tombe toujours le mercredi**, même quand le mercredi est un soir rétinol, et même pour une peau sensible.
4. **Un exfoliant peut contenir un rétinoïde caché** (par exemple un sérum « AHA + rétinol »). Il ajoute alors du rétinol les soirs d'acides.

## 🟠 Des bugs qui abîment le programme ou les données

5. **Le quiz oublie ton expérience des actifs.** Si tu as dit « Oui, régulièrement » à l'inscription mais pas encore répondu à la question sur la sensibilité, Rekod démarre quand même au niveau débutant.
6. **Une erreur de connexion peut vider la routine.** Si la lecture du catalogue échoue, Rekod croit qu'il n'y a aucun produit et enregistre une routine vide à la place de la bonne.
7. **« Revenir à ma routine d'avant Rekod » peut effacer la routine.** C'est le cas si la routine d'avant n'a pas pu être lue au démarrage, ou après un double appui sur « Commencer mon Rekod ».
8. **« Peau sensible » ne s'éteint jamais**, même si tu retires la rosacée de ton profil. Il n'y aura donc plus jamais d'exfoliation.
9. **« Tu as fait ta routine 100 % des jours »** s'affiche quand le calcul a échoué. Ça cache aussi le conseil de prolonger.
10. **Les boutons « Je suis prête / Pas maintenant / + − rétinol » ne disent rien en cas d'erreur.** Hors connexion, ils ont l'air de ne rien faire.
11. **Sur l'accueil, la carte Rekod affiche « Clear skin · Calm skin » en anglais.** Je l'ai vu dans l'aperçu.

## 🟡 Ce qui se voit à l'écran

12. **Le titre « REKOD · PREMIUM » en haut reste fixe et le texte passe dessous** quand on fait défiler (vu dans l'aperçu).
13. **« Tout va bien · Dekod »** dans le bilan de la semaine : le mot « Dekod » collé à la réponse est déroutant. Il veut dire « c'est ce que suggère ton Dekod ».
14. **« Rougeurs : Aucun → Aucun »** : l'accord est faux en français. Il faudrait « Aucune », ou un mot neutre comme « Absent ».
15. **Dans le bilan, « Tout va bien · la semaine prochaine, un peu plus »** s'affiche même en entretien, où le programme n'augmente plus.
16. **L'onglet Matin/Soir ne change pas avec l'heure** : ouvert le matin, il reste sur « Matin » le soir.
17. **Dans le quiz, « Rarement » paraît déjà choisi** avant que tu répondes.
18. **« Utiliser mon propre produit »** peut ne pas s'ouvrir sur iPhone : une fenêtre s'ouvre pendant qu'une autre se ferme. C'est à tester sur le téléphone.

## 🔵 Des décisions à prendre (expérience et promesses)

19. **Le paywall en plein programme.** Un Rekod de 12 semaines commencé maintenant se termine après le 17 février. À cette date, le programme se fige sans prévenir. Que veux-tu : prévenir dès le début, ou laisser finir les programmes déjà commencés ?
20. **Il n'y a pas de pause.** « Quitter » est la seule option, et elle efface tout : programme, jour 0, progrès. Ajouter « Mettre en pause » (vacances, maladie) ? Et proposer « revenir à ma routine d'avant » quand on quitte ?
21. **Une promesse de résultats.** La semaine 12 annonce « Taches visiblement estompées » et « Peau plus nette, moins de boutons ». C'est contraire à ta règle « pas de promesse ». Je propose de reformuler en « Ce que tu peux espérer ».
22. **Les badges « Prouvé »** s'affichent avant la relecture par un dermatologue, que tu avais demandée.
23. **Les conseils patch test se contredisent.** Rekod dit « pli du coude, 7 jours », le reste de l'app dit « mâchoire, 3 à 5 jours ».
24. **Des noms mélangés** : Rekod, « programme », « plan », « plan de 7 jours » (qui est aussi le nom du plan SOS).
25. **Il manque des situations du quotidien** :
    - « J'ai sauté des soirs » : le rythme augmente quand même.
    - « Mon produit est fini » : rien n'est prévu.
26. **Trop de choses à l'écran** : jusqu'à 11 blocs sur la page principale, une fiche d'étape très chargée, et 6 choix à la fin du programme.
27. **Pendant la période gratuite, deux messages se contredisent** : « Inclus dans ton Premium » et « Premium offert jusqu'au 17 fév. ».

## Ce qui va bien

- **Grossesse** : rétinoïdes et acide salicylique exclus.
- Le **peroxyde de benzoyle** n'est utilisé que les soirs de réparation.
- Une **peau sensible** n'a jamais deux soirs forts de suite.
- **Le français est complet**, sans aucun texte oublié.
- **Les textes restent neutres** : rien de genré.
- **Un profil qui ne se charge pas** bloque Rekod au lieu de construire n'importe quoi.

## Ordre proposé

1. Les points 1 à 4 (sécurité de la peau) et 5 à 8 (données) : je peux les corriger tout de suite.
2. Les points 9 à 18 (affichage).
3. Les points 19 à 27 : ils demandent ta décision.

## Tes décisions (points 19 à 27)

- **19. Paywall** : un programme commencé avant le 17 février va jusqu'au bout gratuitement.
- **20. Pause** : ajouter « Mettre en pause » (vacances, maladie). En quittant, proposer « Revenir à ma routine d'avant Rekod ».
- **21. Résultats** : pas de promesse ni d'« espoir », on parle du plan (« Semaine 12 : ton bilan »). À la fin du programme, un quiz demande à la personne ses résultats.
- **22. Badges « Prouvé »** : cachés jusqu'à la relecture par un dermatologue.
- **23. Patch test** : partout « sur la mâchoire, 3 à 5 jours ».
- **24. Noms** : « Rekod » pour le nom, « programme » dans les phrases. « Plan » est réservé au plan SOS de 7 jours.
- **25. Soirs sautés** : plus de la moitié des soirs sautés, le rythme n'augmente pas, avec une phrase douce qui explique pourquoi. **Produit fini** : un bouton « Mon produit est fini » dans la fiche de l'étape. Il propose de racheter le même produit ou un autre aussi sûr, et l'ajoute à « À acheter ».
- **26. Trop chargé** : je propose une version plus légère de chaque écran, tu valides avant que je construise. Rien n'est supprimé sans ton accord.
- **27. Premium** : jusqu'au 17 février, seulement « Premium offert jusqu'au 17 fév. ».
