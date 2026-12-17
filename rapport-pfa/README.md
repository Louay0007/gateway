# Rapport PFA — Zaino AI

Un seul fichier, autonome, qui compile tel quel.

| | |
|---|---|
| Fichier | `main.tex` (2 556 lignes) |
| Sortie | `main.pdf` — 60 pages |
| Compilateur Overleaf | **pdfLaTeX** |
| En ligne de commande | `tectonic main.tex` (testé, zéro erreur) |

## Sur Overleaf

1. *New Project ▸ Blank Project*, puis coller le contenu de `main.tex`.
   Ou *Upload Project* avec le fichier seul.
2. *Menu ▸ Settings ▸ Compiler* : choisir **pdfLaTeX**.
3. *Recompile* deux fois (la table des matières se remplit au second passage).

Aucune image, aucun fichier `.bib`, aucun `\input` : rien d'autre à téléverser.

## Dimensions retenues

| Paramètre | Valeur | Raison |
|---|---|---|
| Format | A4 portrait | Standard |
| Marges | haut/bas 2,5 cm · **gauche 3,0 cm** · droite 2,5 cm | 3 cm à gauche pour la reliure |
| Police | Latin Modern 12 pt | Équivalent Times, vectoriel |
| Interligne | 1,5 | Règle universitaire |
| En-tête / pied | 10 pt, filet 0,4 pt | Chapitre à gauche, page à droite |
| Couleur | aucune | Noir et blanc strict |
| Numérotation | romaine puis arabe | Liminaires en romain, corps en arabe |

## Ce qu'il reste à faire

Rechercher `A COMPLETER` dans le fichier : **43 occurrences**, toutes entre
crochets et faciles à trouver d'un `Ctrl+F`.

| Groupe | Ce qu'il faut fournir |
|---|---|
| Page de garde | Université, école, département, filière, spécialité, année, votre nom, les deux encadrants, les trois membres du jury |
| Remerciements et dédicace | Des noms et des faits précis, pas des formules |
| Bibliographie | Remplacer chaque `jj/mm/aaaa` par la date de consultation réelle |

## Les 13 emplacements réservés

Chaque cadre est légendé et **décrit ce qu'il faut y dessiner**.

### Figures (10)

| Réf. | Page | Contenu |
|---|---|---|
| `fig:gantt` | 7 | Gantt en 8 semaines, 7 lots |
| `fig:uc-global` | 11 | Cas d'utilisation, ≤ 12 cas |
| `fig:archi` | 15 | Architecture en 4 plans |
| `fig:mcd` | ~24 | MCD du paquet facturation |
| `fig:seq-inference` | ~25 | Séquence d'une inférence |
| `fig:seq-d17` | ~26 | Séquence du paiement D17 |
| `fig:extraction` | ~32 | Chaîne d'extraction |
| `fig:deploy` | ~36 | Pipeline de déploiement |
| `fig:latence` | ~41 | Latence par saut (échelle log) |

### Captures d'écran (3)

`shot:dashboard`, `shot:admin` — à recadrer et à anonymiser.

## Remplacer un cadre par une vraie figure

```latex
% Avant
\figplace{fig:archi}{Architecture logique}{Décrire ce qu'il faut dessiner}

% Après
\begin{figure}[htbp]
  \centering
  \includegraphics[width=0.95\linewidth]{figures/archi.pdf}
  \caption{Architecture logique du système en quatre plans}
  \label{fig:archi}
\end{figure}
```

Préférer TikZ (inline, aucune dépendance) ou un export **PDF/SVG** vectoriel.
Jamais une capture PNG d'un diagramme : elle devient illisible à l'impression.

## Vérifications automatiques passées

- 0 erreur de compilation
- 0 référence non résolue
- 0 tableau non cité dans le texte
- 0 débordement de ligne supérieur à 10 pt
- 0 page blanche ou quasi vide
- 0 doublon de label
