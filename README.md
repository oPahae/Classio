# Classio V9

## Fonctionnalités

- V1 : Authentification et gestion des profils
- V2 : Formations et inscriptions
- V3 : Planning, presences et seances en ligne
- V4 : Messagerie et documents
- V5 : Suivi pedagogique : modules, quiz, devoirs, examens
- V6 : Avis et retours
- V7 : Finances et paiements PayPal
- V8 : Tests de niveau et certificats
- V9 : Espace parent

## Installation (base neuve)

Prérequis : Node.js 18.18 ou plus et MySQL.

1. Copier `.env.example` vers `.env.local`, puis renseigner la base, `JWT_SECRET`, `ADMIN_EMAIL` et `ADMIN_PASSWORD`.
2. `npm ci`
3. `npm run setup` (attention : efface la base indiquée dans `DB_NAME`)
4. `npm run dev`

Le schéma de base de données et le noyau serveur (`lib/`) sont partagés : ils contiennent déjà des éléments utilisés par les versions suivantes.
