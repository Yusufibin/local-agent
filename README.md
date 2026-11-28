<div align="center">

# Local Agent

### Un projet. Une conversation. Des actions que vous pouvez examiner.

Une application de bureau pour explorer et modifier votre code avec Pi,
dans le dossier de travail que vous choisissez.

[![CI](https://github.com/Yusufibin/local-agent/actions/workflows/rust.yml/badge.svg)](https://github.com/Yusufibin/local-agent/actions/workflows/rust.yml)
[![Tauri](https://img.shields.io/badge/Tauri-2-24c8db?logo=tauri&logoColor=white)](src-tauri/)
[![Svelte](https://img.shields.io/badge/Svelte-5-ff6b46?logo=svelte&logoColor=white)](src/)
[![Licence](https://img.shields.io/badge/licence-MIT-3c9a82)](LICENSE)

[Prise en main](#prise-en-main) · [Développement](#développement) · [Distribution](#distribution) · [Architecture](#architecture)

![Vue d’ensemble illustrée de Local Agent](docs/overview.svg)

</div>

## Le projet

Local Agent associe une interface de conversation Svelte à un processus Pi local.
Le modèle peut lire, écrire et exécuter dans les dossiers autorisés ; les contrôles
applicatifs demandent confirmation selon le mode d’accès choisi.

**Le processus est local ; les appels au modèle vont au fournisseur que vous configurez.**
Les fichiers lus par l’agent peuvent donc être transmis au modèle dans le contexte de la conversation.

- Accueil avec choix du projet et étapes de configuration.
- Conversations enregistrées, sélection du modèle et suivi des outils.
- Réponses rendues en Markdown (titres, listes, tableaux, code avec bouton de copie), sans HTML interprété.
- Chaque appel d’outil s’affiche sous le message qui l’a lancé, avec diff coloré, et reste visible après rechargement de la session.
- Demandes d’approbation pour les opérations sensibles.
- Sauvegarde des clés avec confirmation de succès et message d’erreur en cas d’échec.
- Redémarrage de l’agent après une panne, sans rejouer automatiquement le dernier message.
- Runtime Pi embarquable pour les distributions de bureau.

## Prise en main

1. Ouvrez **Choose a project** et sélectionnez le dossier de travail.
2. Dans **Configure provider**, indiquez votre fournisseur et sa clé API, puis **Save key**.
3. Choisissez un modèle disponible et envoyez votre première demande.
4. Examinez les opérations proposées dans les fenêtres d’approbation.

Exemples de premières demandes :

> Explique la structure de ce projet et indique les fichiers à lire en premier.

> Prépare un plan pour ajouter une option CLI, puis attends avant de modifier les fichiers.

| Mode | Comportement |
| --- | --- |
| **Read only** | Consultation sans écriture ni commande shell |
| **Ask before changes** | Demande d’accord pour les modifications et les commandes concernées |
| **Full access** | Autorise les opérations dans les dossiers configurés sans approbation habituelle |

Ces contrôles sont des règles de l’application, pas un bac à sable du système d’exploitation.

## Développement

Prérequis : **Node 22**, **pnpm 10.34.9**, Rust stable et les dépendances natives de Tauri 2.
Exemple pour Ubuntu / Debian :

```bash
sudo apt-get update
sudo apt-get install -y build-essential pkg-config libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev patchelf libgtk-3-dev libssl-dev
```

```bash
git clone https://github.com/Yusufibin/local-agent.git
cd local-agent
npm install --global pnpm@10.34.9
pnpm install --frozen-lockfile

# Préparer le runtime Node + Pi embarqué, sans copier de clé personnelle
pnpm vendor:runtime
pnpm tauri dev
```

Sans runtime embarqué, le développement peut utiliser un `pi` présent dans le `PATH`
ou indiqué par `PI_BIN`. Les versions du runtime téléchargé sont définies dans
[`scripts/vendor-runtime.sh`](scripts/vendor-runtime.sh).

### Aperçu de l’interface uniquement

```bash
pnpm dev
```

L’adresse affichée par Vite ouvre une prévisualisation de l’interface. Le choix de dossier,
les appels au modèle et les actions du système nécessitent l’application Tauri.
L’aperçu navigateur affiche explicitement son état et désactive l’envoi de messages.

### Vérifications

```bash
pnpm check
pnpm test
pnpm build
pnpm check:package
node scripts/frontend-build-check.mjs
cargo fmt --manifest-path src-tauri/Cargo.toml -- --check
cargo test --locked --manifest-path src-tauri/Cargo.toml
```

Les tests utilisent de faux agents : pas de clé réelle ni d’appel au modèle.
`pnpm golden:offline` vérifie également une procédure de navigation et de récapitulatif
sur un dossier d’exemple. `pnpm golden` est une vérification distincte avec un modèle réel
et nécessite votre propre configuration et les crédits éventuels du fournisseur.

La CI vérifie séparément l’interface et les tests Rust avec les dépendances natives Linux.
Les fichiers de verrouillage JavaScript et Rust sont versionnés.

## Stockage des clés

Les clés sont enregistrées dans les données locales de l’application, dans `secrets.json`
et le fichier d’authentification de Pi. **Elles ne sont pas chiffrées.** Sous Unix, les
fichiers privés sont créés avec des permissions limitées au propriétaire avant l’écriture.
Sous Windows, ils dépendent des droits du profil utilisateur.

Les scripts de fabrication ne copient plus l’authentification du développeur depuis
son dossier personnel ni depuis les secrets GitHub. Les nouveaux utilisateurs configurent
leurs propres clés après installation. Une vérification bloque les fichiers d’amorçage
d’authentification connus avant la fabrication des installateurs.

L’option de lancement `DESKPI_SEED_AUTH` reste disponible pour importer explicitement
un fichier local dans les données de l’application ; elle ne remplace pas un fichier
utilisateur déjà présent et n’est pas utilisée par les scripts de distribution.

## Distribution

```bash
# Linux : construction de l’AppImage
pnpm package:appimage
```

Le résultat est placé sous `src-tauri/target/release/bundle/appimage/`.
Le script prépare le runtime, vérifie les fichiers d’amorçage et contrôle la présence
et le lancement de Pi dans le paquet. Le script actuel de runtime vise les systèmes x64.

Le workflow [Release Windows](.github/workflows/release-windows.yml) construit un installateur
NSIS depuis une exécution manuelle ou un tag `v*`. Les installateurs historiques ne sont
pas régénérés automatiquement par une mise à jour du code sur `main`.

## Architecture

```mermaid
flowchart LR
    UI[Interface Svelte] -->|Commandes Tauri| HOST[Hôte Rust]
    HOST -->|Protocole JSONL| PI[Processus Pi local]
    PI --> MODEL[Fournisseur du modèle]
    PI --> POLICY[Contrôles de dossiers et permissions]
    POLICY --> FILES[Dossier de travail]
```

| Dossier | Rôle |
| --- | --- |
| `src/` | Conversation, configuration et état de l’interface |
| `src-tauri/` | Commandes, fichiers locaux et cycle de vie du processus |
| `agent-runtime/` | Règles, extensions et procédures transmises à Pi |
| `scripts/` | Vérifications et fabrication des distributions |
| `tests/` | Tests de l’interface, des règles et des parcours hors ligne |

## Dépannage

| Symptôme | Vérification |
| --- | --- |
| Aucun agent disponible | Préparer le runtime ou vérifier `PI_BIN`, puis reconnecter l’agent |
| Impossible d’envoyer un message | Choisir un projet et utiliser l’application de bureau |
| Clé non sauvegardée | Lire l’erreur affichée ; la saisie reste disponible pour réessayer |
| Aucun modèle utilisable | Vérifier le fournisseur, la clé et le retour de l’agent |
| Échec de compilation Linux | Installer les bibliothèques Tauri ci-dessus |
| Fabrication refusée pour un fichier d’authentification | Retirer les clés du dossier de distribution et les configurer après installation |

## Licence

[MIT](LICENSE), comme déclaré dans les métadonnées du projet.
