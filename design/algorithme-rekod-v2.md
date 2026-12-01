# Le nouvel algorithme Rekod (v2) — construit le 2 décembre 2026

Ce document décrit le nouvel algorithme de Rekod. Lita l'a validé, il est construit. Les règles détaillées pour la dermatologue sont dans le livre des règles, sections 4 bis et 4 ter.

**En une phrase** : Rekod regarde toute la journée d'un coup (le matin, les soirs forts et les soirs doux) et place chaque actif là où il aide le plus d'objectifs à la fois. Chaque objectif est vraiment traité, pas seulement le premier.

J'ai écrit un prototype et je l'ai testé sur **3 885 programmes** (`design/algo-rekod-prototype/`). Ces programmes couvrent toutes les combinaisons de 1, 2 ou 3 objectifs, avec 5 profils (normal, sensible, boutons rouges, grossesse, peau réactive) et 3 niveaux d'expérience. Le calcul prend moins de 2 millisecondes par programme, donc il tourne sans problème sur le téléphone.

---

## 1. L'idée : une jauge par objectif

- **Chaque objectif a une jauge** à remplir.
- **Chaque actif remplit plusieurs jauges à la fois.** Le rétinol remplit très bien Anti-âge et Boutons, et bien Taches, Pores et Éclat. La niacinamide remplit un peu Pores, Taches, Rougeurs et Boutons.
- **Une jauge déjà pleine se remplit de moins en moins.** Ajouter un 4e soir de rétinol à une jauge Anti-âge déjà pleine rapporte peu. Rekod cherche donc à remplir **les jauges encore vides** : c'est ce qui fait que le matin complète le soir.
- **Un actif bien prouvé remplit beaucoup plus qu'un actif peu prouvé.** Le rétinol pour l'anti-âge compte bien plus que les peptides.
- **Chaque actif a un coût en irritation.** Ce coût compte plus pour une peau sensible. À efficacité égale, Rekod choisit le plus doux.
- **L'ordre des objectifs compte**, mais sans écraser les autres : poids 1 pour le 1er, 0,75 pour le 2e, 0,55 pour le 3e. Un bonus est donné à **chaque** objectif dont la jauge atteint « vraiment traité ». Rekod préfère donc traiter correctement les 3 objectifs plutôt que de tout donner au premier.

Rekod essaie toutes les journées possibles (des milliers) et garde la meilleure. Le même profil donne toujours la même routine.

## 2. Les cases de la journée

| Moment | Case | Ce qu'on peut y mettre |
|---|---|---|
| Matin, chaque jour | Sérum | vitamine C, niacinamide, **acide azélaïque (nouveau)**, arbutine, acide hyaluronique, centella, peptides |
| Matin | Nettoyant | seulement pour une peau grasse ou à tendance acnéique ; pour toutes les autres, une brume d'eau thermale (règle B4) |
| Soirs Traitement | 2 à 4 soirs | rétinoïde (rétinol ou rétinal), acide azélaïque, traitement doux (seulement 18-24 ans) |
| Soirs Exfoliation | 1 ou 2 soirs | BHA, AHA ou PHA |
| Soirs doux | Réparation | niacinamide, acide tranexamique, céramides, acide hyaluronique, peptides |
| Soirs doux | Boutons rouges | peroxyde de benzoyle sur la zone |
| Matin, toujours | SPF | compte dans les jauges Anti-âge et Taches |

**Nouveau : l'acide azélaïque le matin.** C'est une façon classique de l'utiliser. Il libère les soirs pour le rétinol : une personne avec Boutons + Taches a l'acide azélaïque le matin et le rétinol le soir. Un actif n'est jamais utilisé deux fois dans la même journée.

## 3. Le tableau des preuves (à faire relire par la dermatologue)

Note de 0 à 3 : 3 = très bien prouvé, 2 = bien prouvé, 1 = un peu, vide = rien.

| Actif | Boutons | Anti-âge | Taches | Éclat | Pores | Apaisée | Hydratée | Irritation |
|---|---|---|---|---|---|---|---|---|
| Rétinoïde | 3 | 3 | 2 | 2 | 2 | | | forte |
| Acide azélaïque | 2 | | 3 | 1 | 1 | 2 | | faible |
| BHA (salicylique) | 2 | | 1 | 1 | 3 | | | moyenne |
| AHA (glycolique, lactique, mandélique) | 1 | 1 | 2 | 3 | 1 | | | moyenne |
| PHA | | | 1 | 2 | | | 1 | faible |
| Peroxyde de benzoyle (boutons rouges) | 3 | | | | | | | moyenne |
| Vitamine C | | 2 | 2 | 3 | | | | faible |
| Niacinamide | 1 | 1 | 2 | 1 | 2 | 2 | | très faible |
| Acide tranexamique | | | 3 | | | | | très faible |
| Arbutine | | | 2 | | | | | très faible |
| Céramides | | | | | | 3 | 3 | aucune |
| Acide hyaluronique | | | | | | | 3 | aucune |
| Centella | | | | | | 2 | 1 | aucune |
| Peptides | | 1 | | | | | | aucune |
| SPF (toujours là) | | 2 | 3 | | | | | — |

Ces notes viennent du livre des règles (A1–A4, T3, T6, F1–F2, C1–C2, P1–P5). Si la dermatologue change une note, tout l'algorithme suit automatiquement, sans rien réécrire.

## 4. Ce que ça donne (sorties du prototype, peau habituée)

| Objectifs | Matin | Soirs forts | Soirs doux | Ordre d'arrivée |
|---|---|---|---|---|
| Anti-âge | vitamine C | rétinol ×3 | niacinamide | rétinol → vitamine C |
| Pores | niacinamide | BHA ×2 | niacinamide | BHA |
| Éclat | vitamine C | AHA ×2 | niacinamide | vitamine C → AHA |
| Taches | niacinamide | acide azélaïque ×3 | acide tranexamique | azélaïque |
| Boutons rouges | acide azélaïque | rétinol ×3 | niacinamide + peroxyde | peroxyde → rétinol → azélaïque |
| **Anti-âge + Pores** | niacinamide | rétinol ×3 · BHA ×1 | niacinamide | rétinol → BHA |
| **Pores + Anti-âge** | niacinamide | rétinol ×3 · BHA ×1 | niacinamide | **BHA** → rétinol |
| Anti-âge + Taches | vitamine C | rétinol ×3 | acide tranexamique | rétinol → vitamine C |
| Boutons rouges + Taches | acide azélaïque | rétinol ×3 | acide tranexamique + peroxyde | rétinol → azélaïque → peroxyde |
| Taches + Éclat + Anti-âge | vitamine C | rétinol ×2 · AHA ×2 | acide tranexamique | vitamine C → rétinol → AHA |
| Boutons + Pores + Taches | acide azélaïque | rétinol ×2 · BHA ×2 | niacinamide | rétinol → BHA → azélaïque |
| Anti-âge + Pores, peau sensible | niacinamide | rétinol ×3, jamais deux soirs collés | niacinamide | rétinol |
| Taches + Anti-âge, grossesse | vitamine C | acide azélaïque ×2 · AHA ×1 | niacinamide | azélaïque → vitamine C → AHA |

**Ton exemple, Anti-âge + Pores** : le rétinol fait le travail des deux le soir. Le BHA arrive en plus pour les pores, et la niacinamide, le matin et les soirs doux, complète les pores. Les deux jauges sont pleines.

**Ce que change l'ordre des objectifs** : la routine finale est souvent la même, parce qu'elle couvre déjà bien les deux. Ce qui change, c'est **quel actif arrive en premier** : l'actif le mieux prouvé pour son 1er objectif, dès la semaine 1. Ensuite, chaque nouvel actif est celui qui remplit le plus les jauges encore vides, toujours un toutes les 2 semaines.

## 5. Ce qui ne change pas

- **Toutes les règles de sécurité** restent les mêmes : grossesse, rosacée, eczéma, dermatite périorale, isotrétinoïne, traitements, peau foncée, phase « peau apaisée », pause, semaine de repos, entretien. Elles décident de ce qui est **permis**, avant que Rekod cherche la meilleure journée.
- **Les plafonds** : 4 soirs forts au maximum (3 pour une peau sensible), 2 soirs d'acide au maximum (1 pour une peau sensible), et 3 actifs forts au maximum (2 pour une peau sensible). L'acide azélaïque du matin compte comme un actif fort.
- **La montée par paliers** avec les bilans de la semaine, l'échelle du rétinol, le placement des soirs dans la semaine, et les produits 100 % sûrs pour sa peau.

## 6. Les limites, dites honnêtement

- **Grossesse** : sans rétinol, les jauges Boutons, Anti-âge et Pores restent souvent à moitié pleines. C'est le prix de la sécurité. On le dit honnêtement, sans promesse.
- **Peau sensible + Pores** : pas de BHA (règle actuelle). Les pores sont traités par la niacinamide et le rétinol, un peu moins fort.
- **Au début** (semaines 1 à 4), les jauges sont forcément moins pleines : c'est la montée progressive.

## 7. Ce qui va avec (les décisions 3 à 11 de l'audit, intégrées)

Je te propose de tout confirmer d'un coup :

1. **La question « Plus de rétinol / Plus d'exfoliation »** : on la supprime. Ce sont les objectifs qui décident, et le quiz a une question en moins.
2. **L'ordre d'arrivée des actifs** : décidé par l'algorithme (point 4 ci-dessus), plus le même pour tout le monde.
3. **La phase « peau apaisée » ou acide azélaïque d'abord** : elle s'ajoute à la durée. Exemple : Apaisée + Anti-âge = 4 + 12 = 16 semaines.
4. **Expérience actif par actif** : séparée pour le rétinol et pour les acides. Rekod la devine depuis **Mes produits** : un rétinol dans ses produits = habituée au rétinol. La question n'est posée que si ses produits ne répondent pas.
5. **Le Dekod du jour 0** : quand une zone est très marquée, sa jauge doit être un peu plus remplie, toujours sous les plafonds. Aucune promesse de résultat.
6. **Bilan à mi-parcours** : intégré au bilan de la semaine, à la moitié du programme. Si rien ne bouge alors qu'elle est régulière, Rekod propose l'actif suivant qui remplit le plus la jauge en retard, ou une dermatologue. Une seule carte, rien en plus à l'écran.
7. **Les produits** : un produit qui contient deux actifs choisis (par exemple niacinamide + vitamine C) passe devant un produit qui n'en a qu'un. Un produit plus dosé passe devant. La texture devient un bonus, plus une règle absolue. À égalité, le plus doux gagne, plus le plus ancien du catalogue.
8. **La construction en étages** : sécurité → jauges → paliers → semaine. L'utilisatrice ne voit rien de ce changement.
9. **La météo et le journal** : plus tard.

## 8. Comment on le construit sans risque

1. On construit le nouveau calcul à côté de l'ancien.
2. **On compare les deux sur des milliers de profils.** Une règle de sécurité ne peut pas bouger sans qu'un test le voie.
3. On met à jour le livre des règles pour la dermatologue.
4. Les programmes déjà en cours ne changent pas d'un coup. Ils passent au nouveau calcul à leur prochain bilan de la semaine, avec une phrase douce : « Ton programme a été affiné pour mieux couvrir tes objectifs. »

---

## 9. Chaque problématique a son soin (ajouté par Lita le 2 décembre)

Rekod lit **toutes** les problématiques connues de l'app : les photos cochées, les préoccupations, les types d'acné, les diagnostics et les traitements. Pour chacune, il y a trois sortes de soin :

1. **Une jauge** : une problématique qui n'est pas un objectif compte quand même un peu. Par exemple, une peau grasse remplit un peu la jauge Pores, même si l'objectif choisi est Anti-âge.
2. **Un produit que Skynkod peut choisir** (jamais un médicament). Par exemple, pour l'acné fongique ou la dermatite séborrhéique : un soin lavant au **soufre** ou au **zinc pyrithione**, 3 soirs doux par semaine, laissé 2 à 3 minutes puis rincé.
3. **Un médicament** : jamais choisi par Skynkod. Il apparaît dans la routine du soir comme **« À demander à ton médecin : Kétoconazole »**, sans produit, sans case à cocher, avec la phrase « Skynkod n'est pas médecin ». Quand son médecin le lui prescrit et qu'elle l'ajoute à ses traitements, cette étape disparaît et devient « Ton traitement ».

Les conseils qui relèvent d'un médecin (un laser pour les marques rouges, le retrait des grains de milium…) sont écrits sur l'étape qui leur correspond.

Le tableau complet, problématique par problématique, est dans le livre des règles, section 4 ter.

## 10. Le cas par cas, déjà en place

La routine dépend déjà, pour chaque personne :
- du type de peau : pas de nettoyant le matin sauf pour une peau grasse ou à tendance acnéique, et une texture de crème adaptée ;
- de la sensibilité, des maladies de peau et des traitements ;
- de la grossesse, de l'âge, de la teinte de peau et de la ménopause ;
- des allergies, des priorités pour les yeux, les lèvres et le cou, et de ses propres produits.

La v2 ajoute à tout ça : les jauges, l'expérience actif par actif, le Dekod du jour 0, le bilan de mi-parcours et le soin de chaque problématique.
