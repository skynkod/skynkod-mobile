# Audit de l'algorithme Rekod — 2 décembre 2026

Cet audit ne cherche pas les bugs. Il regarde **comment Rekod réfléchit** : comment il choisit un programme pour chaque personne, et s'il choisit le meilleur. J'ai lu toute la logique et simulé plusieurs profils semaine par semaine. Rien n'a été changé dans l'app.

---

## 1. Comment Rekod choisit un programme aujourd'hui

1. **Les objectifs.** Jusqu'à 3. Ils sont pré-cochés d'après les préoccupations de l'inscription. Le Dekod ajoute seulement une petite étiquette « Depuis ton Dekod ».
2. **4 questions** : est-ce que ta peau réagit souvent (oui / non) ? Es-tu habituée aux actifs (jamais / un peu / oui) ? Plus de rétinol ou plus d'exfoliation (seulement pour « oui, régulièrement ») ? Tes produits ou des nouveaux ?
3. **Le niveau de départ** vient de la réponse sur les actifs : débutant, intermédiaire ou habitué.
4. **Le nombre de soirs** (exfoliation, rétinol, réparation, repos) vient d'un tableau à 4 niveaux. Ensuite, une vingtaine de règles de sécurité l'ajustent, l'une après l'autre : peau sensible, rosacée, grossesse, réaction, pause, entretien…
5. **L'ordre d'arrivée des actifs** : un nouvel actif toutes les 2 semaines, toujours dans le même ordre. D'abord le traitement du soir, puis le peroxyde de benzoyle, puis la vitamine C, puis l'exfoliation.
6. **Les jours de la semaine** : un calcul cherche la semaine la plus espacée possible, sans deux soirs forts collés.
7. **Les produits** : pour chaque étape, le produit 100 % sûr pour sa peau qui a la meilleure note. Ses produits passent en premier.
8. **La suite** : chaque semaine, « Tout va bien » fait monter d'un cran, au plus toutes les 2 semaines. « Un peu » garde le même rythme, avec un soir de repos en plus. « Beaucoup » fait redescendre, avec une semaine de repos.

## 2. Ce qui est déjà très solide

- **La sécurité est excellente.** Elle est calculée, jamais devinée par une IA : grossesse, rosacée, eczéma, traitements, isotrétinoïne, peau foncée, réactions. Chaque cas a sa règle et ses tests.
- **Les plafonds sont sages** : 4 soirs forts au maximum, 3 pour une peau sensible, jamais d'acide collé au rétinol.
- **La montée est progressive** : un actif à la fois, 2 semaines d'écart.
- **Le même profil donne toujours le même programme.** C'est indispensable pour la relecture par une dermatologue.

---

## 3. Ce qui empêche l'algorithme d'être vraiment performant

### A. Les objectifs ne changent presque pas le programme

J'ai simulé « Pores », « Anti-âge » et « Éclat », pour une personne qui connaît un peu les actifs. **Les 3 donnent exactement la même semaine** : 2 soirs de rétinol, puis 1 soir d'exfoliation à la semaine 3, puis 3 soirs de rétinol à la semaine 5.

Pourtant, chaque objectif a son actif principal :
- **Anti-âge** : le rétinoïde.
- **Pores et points noirs** : l'acide salicylique (BHA).
- **Éclat** : l'exfoliation douce et la vitamine C.
- **Taches** : la vitamine C, l'acide azélaïque ou tranexamique, et la crème solaire.
- **Boutons rouges** : le peroxyde de benzoyle et un rétinoïde.

Aujourd'hui, l'objectif choisit seulement **quel produit** va dans chaque étape. Il ne choisit pas **combien de soirs** chaque actif reçoit.

### B. « Le premier objectif mène ton programme » n'est pas vrai

L'écran le dit, mais le code met les 3 objectifs au même niveau. Il prend tous les actifs voulus, mélangés, et la durée du plus long. L'ordre de ses choix ne change rien.

### C. La question « plus de rétinol ou plus d'exfoliation » peut aller contre l'objectif

Prenons une personne habituée aux actifs, qui choisit **Anti-âge** puis « Plus d'exfoliation ». Elle finit avec **1 seul soir de rétinol par semaine**, de la semaine 3 à la semaine 12. C'est trop peu pour l'anti-âge.

### D. L'ordre d'arrivée des actifs est le même pour tout le monde

- **Pores** : son actif principal, le BHA, n'arrive qu'à la semaine 3, après le rétinol.
- **Boutons rouges, débutante** : le BHA n'arrive qu'à la semaine 5.
- **Éclat** (6 semaines) : l'exfoliation, son actif principal, arrive à la semaine 3. Il reste donc 4 semaines pour voir l'effet.

L'actif principal de son objectif devrait arriver en premier.

### E. La phase « peau apaisée » prend sur le temps des autres objectifs

Avec **Peau apaisée + Anti-âge**, les 4 premières semaines sont sans rétinol, ce qui est juste. Le rétinol ne commence donc qu'à la semaine 5. Comme le programme dure toujours 12 semaines, il ne reste que **8 semaines de rétinol**, alors qu'on annonce « un premier changement vers la semaine 12 ». C'est la même chose pour les peaux foncées et les peaux réactives, qui commencent par 4 semaines d'acide azélaïque.

### F. Trois réponses très larges décident de tout

- **« Ta peau réagit ? »** : oui ou non. Pourtant, ce seul choix change une dizaine de règles.
- **« Habituée aux actifs ? »** : une seule réponse pour le rétinol et les acides. Quelqu'un peut connaître le rétinol depuis des années et n'avoir jamais utilisé d'acide.
- L'app sait déjà si elle a un rétinol ou un acide dans **Mes produits**, mais Rekod ne s'en sert pas pour deviner son expérience.

### G. Rekod ne mesure pas à quel point le problème est marqué

Des boutons légers et des boutons nombreux donnent le même programme, avec la même durée. Le Dekod du jour 0 a pourtant des notes par zone, mais Rekod ne s'en sert que comme petite étiquette.

### H. La progression ne regarde pas les résultats

Pour monter d'un cran, il faut seulement « Tout va bien » et 2 semaines passées. Le Dekod de la semaine ne fait que surligner une réponse. Il n'y a **aucun point à mi-parcours**. Par exemple, une personne régulière qui ne voit rien bouger à la semaine 6 n'a aucun ajustement avant la fin.

### I. Le choix des produits peut être plus intelligent

- **Plusieurs objectifs** : un sérum qui couvre 2 de ses objectifs, par exemple niacinamide + vitamine C, n'est pas préféré à un sérum qui n'en couvre qu'un.
- **La texture compte trop** : une texture adaptée gagne toujours, même face à un produit beaucoup mieux noté pour sa peau. Les deux restent 100 % sûrs.
- **À égalité, le produit le plus ancien du catalogue gagne toujours.** Avec le temps, ce sont toujours les mêmes marques qui sortent.
- **La dose de l'actif** est seulement vérifiée : il doit être dans les 8 premiers ingrédients. Un produit plus dosé n'est pas préféré.

### J. La logique est difficile à relire et à faire grandir

Le nombre de soirs passe par une vingtaine de règles **empilées dans un ordre précis**. Certaines s'annulent entre elles. Ça marche, et c'est testé, mais :
- c'est difficile à relire pour une dermatologue ;
- chaque nouvelle règle risque d'en déranger une autre ;
- c'est ce qui crée les cas bizarres des points C et E.

### K. Des informations utiles ne servent pas encore

- **La météo de peau** : un jour à UV très fort, ou un air très sec, pourrait remplacer un soir d'acide par un soir de réparation.
- **Les réactions notées dans son journal** : elles bloquent un produit, mais elles ne ralentissent pas le rythme.

---

## 4. Ce que je propose : un algorithme en 4 étages

Le même travail, rangé en 4 étages simples. Chacun est un petit tableau qu'une dermatologue peut relire.

1. **Ce qui est interdit pour elle** : la sécurité, comme aujourd'hui, mais calculée une seule fois. Par exemple : pas d'acide, 3 soirs forts au maximum, pas de rétinol pendant la grossesse.
2. **Ce dont ses objectifs ont besoin** : chaque objectif donne des points à son actif principal. Le 1er objectif compte le plus, par exemple 60 %, puis 25 % pour le 2e et 15 % pour le 3e. On obtient ainsi **son mélange idéal** : par exemple, 3 soirs de rétinol et 1 soir d'acide pour l'anti-âge, ou 2 soirs de BHA et 2 soirs de rétinol pour les pores.
3. **Où elle en est** : son niveau du moment. Il vient de son expérience, **actif par actif**, de ses produits, de ses bilans et de son Dekod. Son actif principal arrive en premier.
4. **Sa semaine** : on place les soirs comme aujourd'hui, sans deux soirs forts collés.

**Résultat** : à sécurité égale, deux personnes aux objectifs différents ont des programmes vraiment différents. Avant de remplacer l'ancien calcul, je comparerais l'ancien et le nouveau sur des milliers de profils inventés. Aucune règle de sécurité ne pourrait bouger sans que les tests le voient.

---

## 5. Tes décisions

Comme pour l'audit précédent, on peut les prendre une par une.

| # | Question | Ma proposition |
|---|---|---|
| 1 | L'objectif décide du nombre de soirs de chaque actif (point A) ? | Oui |
| 2 | Le 1er objectif compte le plus (point B) ? | Oui, 60 / 25 / 15 |
| 3 | La question « plus de rétinol / plus d'exfoliation » (point C) | La garder, mais jamais moins de 2 soirs de rétinol pour l'anti-âge |
| 4 | L'actif principal de l'objectif arrive en premier (point D) ? | Oui |
| 5 | La phase « peau apaisée » ou acide azélaïque s'ajoute à la durée, au lieu de la raccourcir (point E) ? | Oui (exemple : Apaisée + Anti-âge = 16 semaines) |
| 6 | L'expérience demandée actif par actif, et devinée depuis Mes produits (point F) ? | Oui, sans question en plus quand ses produits répondent déjà |
| 7 | Le Dekod du jour 0 règle l'intensité (point G) ? | Oui, sans aucune promesse de résultat |
| 8 | Un bilan à mi-parcours, intégré au bilan de la semaine (point H) ? | Oui, une seule carte, rien en plus à l'écran |
| 9 | Un meilleur choix de produits (point I) ? | Oui : couverture des objectifs, dose, texture en bonus, et une égalité qui ne favorise plus les anciens produits |
| 10 | Réécrire le calcul en 4 étages (point J) ? | Oui, invisible pour l'utilisatrice, vérifié sur des milliers de profils |
| 11 | La météo et le journal ajustent la semaine (point K) ? | Plus tard, après les points 1 à 10 |

Chaque changement sera aussi écrit dans le livre des règles (`docs/routines/livre-des-regles.md`), pour la relecture par la dermatologue.
