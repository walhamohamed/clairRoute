# ClairRoute

Routeur multitâche pour MindShift 3.0. Un prompt en français ou en anglais produit une proposition de LLM, un score de benchmark et deux estimations par réponse, en Wh et en mL. Le prompt suffit. Le routeur filtre les configurations selon la qualité demandée, puis équilibre automatiquement énergie et eau estimées.

## 1. Essayer l’application

**Vidéo de démonstration :** [ClairRoute_demo.mp4](ClairRoute_demo.mp4) (24 s).

Décompresser l’archive complète et ouvrir **ClairRoute.html** dans Firefox, Chrome ou Edge. Cette page contient le catalogue, les prédictions du modèle entraîné et le moteur de décision. Elle fonctionne hors ligne. Cliquer sur « Site vitrine », puis sur « Application complexe ». Pour tester l’abstention, essayer « Génère une vidéo ».

### Ajuster la qualité en entreprise

Le curseur règle le minimum de benchmark sur 100. À chaque déplacement, la référence est le modèle recommandé au seuil conseillé pour la même tâche, le même niveau et le même nombre de tokens. Le message « Objectif de sobriété atteint » indique que le modèle atteint le score conseillé et que ses deux estimations sont inférieures ou égales à celles de cette référence. Si un indicateur augmente et que l’autre reste identique ou augmente aussi, le message signale la hausse. Des variations opposées sont présentées comme un compromis. Un score de modèle sous le niveau conseillé ou une configuration indisponible donne un message distinct. Le bouton de retour restaure le réglage automatique.

Ce repère relatif au catalogue sert au suivi interne. La certification ISO 14001 porte sur le système de management environnemental de l’organisation et requiert une évaluation indépendante. [Explication officielle de l’ISO](https://www.iso.org/fr/home/insights-news/resources/iso-14001-explained.html)

## 2. Lancer l’API sur son ordinateur

Avec Node.js 20 ou supérieur, ouvrir un terminal dans le dossier qui contient ce README.

```sh
node server.js
```

Ouvrir http://127.0.0.1:8787 dans le navigateur. Le serveur écoute uniquement sur la machine locale. Les deux modes utilisent exactement la même fonction de décision. Aucune clé API n’est nécessaire pour obtenir une recommandation.

```sh
curl -X POST http://127.0.0.1:8787/api/recommend -H "Content-Type: application/json" -d '{"prompt":"Crée une page web simple"}'
```

En PowerShell, utiliser par exemple :

```powershell
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8787/api/recommend -ContentType application/json -Body '{"prompt":"Programme un site vitrine"}'
```

Le champ obligatoire est `prompt`. Options : `task` (code, math, science, text, long, vision, tools), `level` (0 à 2), `threshold` (0 à 100), `water` (plafond facultatif en mL pour une politique explicite côté API) et `tokens` (300, 1000, 1500 ou 2000). Le champ `matches` contient jusqu’à cinq candidats triés ; `candidateCount` indique le nombre total admissible. Une liste vide est accompagnée d’une raison. L’interface affiche le premier résultat et jusqu’à trois alternatives.

## 3. Comprendre le traitement

1. **Détection.** Des règles locales détectent les mots associés à sept familles de tâches et les signaux de difficulté. La détection est explicite, sans appel LLM. Le CSV ne contient pas de couples prompt/classe pour entraîner ce composant. Les demandes ambiguës peuvent être corrigées avec le menu. La vision désigne ici la recommandation pour interpréter un visuel. Le formulaire accepte du texte ; les pièces jointes et la génération multimédia sont hors du prototype.
2. **Qualité.** La famille détermine le benchmark dans `web/router.js`. La difficulté propose un seuil et une longueur de sortie. Ces valeurs sont des hypothèses configurables. Un score absent rend la configuration inéligible pour cette tâche.
3. **Prédiction.** Un ExtraTrees multi-sortie utilise le modèle, sa taille, le matériel, l’hébergeur, la longueur de sortie et des caractéristiques de performance et d’infrastructure disponibles dans le catalogue. La cible est l’estimation combinée d’énergie et d’eau totale par requête. Les colonnes cibles, leurs variantes et les projections en milliards de requêtes sont exclues des entrées.
4. **Routage.** Les prédictions sont précalculées pour chaque configuration du dernier instantané, le 18 novembre 2026. Une configuration doit respecter la longueur et le score. Pour chaque ressource, on calcule la médiane des valeurs positives parmi les candidats ayant des estimations complètes. Le classement minimise Wh / médiane Wh + mL / médiane mL. Les deux ressources ont le même poids. Une ressource nulle pour tous contribue zéro. Quand un client API fournit explicitement un plafond, le serveur conserve le classement par énergie sous ce plafond. Les configurations de même modèle, identifiant API, hébergeur et longueur présentes plusieurs fois le même jour sont exclues de ce catalogue pour éviter un choix ambigu.
5. **Interprétation.** Les tokens représentent une hypothèse sur la longueur de la sortie. Le score indique une capacité sur un benchmark. La taille d’un site fini, la réussite de la tâche et la consommation physique réelle nécessitent une évaluation séparée. Les prédictions ne reflètent pas les coûts d’hébergement du site généré.

## 4. Reproduire le pipeline

Le fichier brut fourni par le hackathon est inclus sous forme gzip dans `data/`. Python 3.12 et les dépendances figées dans `requirements.txt` permettent de reproduire les sorties. Pour Colab, le notebook dans `ml/` reproduit l’entraînement en important `clean.csv.gz`, le fichier produit par `ml/clean.py`. Les commandes suivantes reproduisent le pipeline complet depuis le fichier brut.

```sh
python -m pip install -r requirements.txt
python ml/clean.py data/master_environmental_dataset.csv.gz data/clean.csv.gz
python ml/train.py data/clean.csv.gz --output artifacts
python ml/catalog.py data/clean.csv.gz
python ml/bundle.py
node tests/test_router.js
node tests/test_api.js
node tests/evaluate.js
```

Le nettoyage conserve 59 926 lignes et 108 colonnes. Seule la colonne entièrement vide Chatbot Arena est supprimée. Les valeurs manquantes de qualité restent vides, les pourcentages sont convertis sur 100 et les indices signés conservent leur échelle. Cinq lignes sans cibles exploitables sont écartées lors de l’entraînement. Les fichiers train.csv.gz, validation.csv.gz et test.csv.gz sont générés dans `artifacts/`. Les résultats de la régression sont écrits dans le terminal. La sortie du lancement de référence est conservée dans `results/prediction.txt`.

| Lot | Dates | Lignes |
|---|---|---:|
| Entraînement | 10/09/2025 au 20/07/2026 | 50 239 |
| Validation | 21/07/2026 au 18/09/2026 | 3 120 |
| Test | 19/09/2026 au 18/11/2026 | 6 562 |

La validation utilise le premier lot. Le modèle final est réajusté sur entraînement et validation, avant l’évaluation sur les 61 dates de test. La référence reprend la dernière valeur antérieure de la configuration connue, ou la médiane historique par longueur si elle est nouvelle.

| Erreur absolue moyenne, test | Énergie | Eau totale |
|---|---:|---:|
| ExtraTrees | 0,089 Wh | 0,408 mL |
| Dernière valeur historique | 0,070 Wh | 0,362 mL |

La référence historique obtient l’erreur la plus faible sur ce jeu. Le prototype expose la version entraînée pour démontrer le chemin de prédiction et son évaluation.

## 5. Vérifier la décision finale

`tests/scenarios.json` contient 14 exemples rédigés pour le projet, dont 12 routables et deux cas d’abstention. Ils constituent des tests fonctionnels illustratifs du détecteur. Ils ne mesurent pas sa capacité de généralisation à des prompts réels.

Le rejeu utilise les 12 demandes routables sur les 61 dates du test, avec le compromis automatique entre eau et énergie. Il compare le choix du routeur à GPT-5 (high) pour **la même date et la même longueur de sortie**. Les benchmarks du jour servent de critère de sélection ; l’impact du candidat choisi est ensuite lu dans les colonnes combinées du CSV. Les cibles environnementales du jour restent exclues de la décision.

| Indicateur du rejeu | Résultat |
|---|---:|
| Demandes simulées | 732 |
| Paires évaluables | 484 |
| Cas sans candidat de la longueur demandée | 248 |
| Énergie totale estimée, routeur / modèle fixe | 714,15 / 9 822,14 Wh |
| Eau totale estimée, routeur / modèle fixe | 1 440,85 / 45 357,25 mL |
| Paires atteignant le seuil de benchmark, routeur / modèle fixe | 484 / 484 |

Ces totaux portent uniquement sur les 484 cas comparables. La référence est un modèle à raisonnement élevé, choisi comme politique fixe. Les écarts dépendent de cette référence, des prompts construits, des seuils, de la longueur et de la date. Les 248 abstentions sont exclues des deux totaux. Aucune de ces valeurs ne mesure la réussite réelle d’un site ou d’une réponse produite. `results/routage.json` donne les résultats détaillés et `results/replay_input.json` les instantanés nécessaires au rejeu.

## 6. Génération optionnelle avec un fournisseur

Le mode hors ligne recommande et permet de copier le modèle choisi. Le serveur local peut aussi appeler un endpoint compatible avec le format Chat Completions. Configurer une correspondance exacte entre modèle, identifiant d’API et hébergeur du catalogue, et un déploiement effectivement accessible. Le champ `reasoningEffort` peut être défini si le fournisseur prend en charge le réglage. Adapter aussi `tokenParameter` à son format. L’estimation reste indicative lors d’un appel réel.

1. Copier `connectors.example.json` vers `connectors.local.json` et remplacer l’endpoint d’exemple et le nom du déploiement. Utiliser un service qu’on administre ou auquel on a accès.
2. Définir `CLAIRROUTE_CONFIG` avec le chemin du fichier local et la variable secrète indiquée dans `keyEnv`, puis redémarrer le serveur. La clé reste dans l’environnement serveur.
3. Lorsque le gagnant est connecté, le bouton d’envoi apparaît. L’envoi est déclenché par l’utilisateur et peut entraîner des frais fournisseur. Sans connecteur, la recommandation reste disponible ; l’API de génération renvoie HTTP 409.

Le chemin local et les erreurs d’absence de configuration ont été testés. Une réponse réelle dépend des clés, du fournisseur et de la disponibilité du déploiement.

## Organisation et licence

`web/` contient l’interface et le moteur de décision partagé, `ml/` le pipeline, `artifacts/` le modèle entraîné, `tests/` les vérifications, `results/` les métriques, et `presentation/` le support du pitch (`ClairRoute_pitch.pptx`). La vidéo de démonstration est `ClairRoute_demo.mp4`, à la racine du dépôt. Le jeu de données externe au code est le CSV fourni pour MindShift 3.0. Aucune autre source de données d’entraînement n’a été utilisée.

Le code du prototype est distribué sous licence Apache 2.0. Le dataset du hackathon garde les conditions de son fournisseur. Le fichier brut compressé `data/master_environmental_dataset.csv.gz` est versionné pour permettre la reproduction ; le fichier intermédiaire `data/clean.csv.gz` est ignoré par Git.

## Déclaration d’usage

- **Données utilisées :** uniquement `master_environmental_dataset.csv`, fourni par les organisateurs de MindShift 3.0.
- **Données externes :** aucune. Les 14 prompts de `tests/scenarios.json` ont été rédigés par l’équipe pour les tests fonctionnels.
- **Services externes :** aucun appel à un LLM ou à une API externe n’est nécessaire pour la recommandation. Le connecteur fournisseur de la section 6 est optionnel et désactivé par défaut.
