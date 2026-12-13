# reserv&serv

Démo de SaaS pour restaurants indépendants : un site vitrine public (« Le Bistrot des Halles ») et un espace restaurateur.
Vite + HTML/CSS/JavaScript vanilla, sans backend : les données vivent dans `localStorage`.

## Lancer le projet

```bash
npm install
npm run dev        # http://localhost:5173  (vitrine) et http://localhost:5173/restaurateur
npm test           # tests unitaires (node --test : réservations, occupation, plan, impression)
npm run build      # build de production dans dist/
npm run preview    # sert le build
```

## Parcours de démo

1. Sur la vitrine, réserver une table (les créneaux proposés dépendent des tables libres dans l'agenda).
2. Ouvrir `/restaurateur` : la réservation apparaît dans l'agenda (vue semaine / jour), en direct si les deux onglets sont ouverts.
3. Changer le statut (confirmée, arrivée, annulée) ou ajouter une réservation manuelle.
4. Basculer l'interrupteur **Essentiel / Pro** :
   - Essentiel : vitrine, réservations, agenda. Plan de salle en lecture seule ; commande, édition du plan, cuisine et addition grisées (« Disponible en Pro »).
   - Pro : clic sur une table, prise de commande, envoi en cuisine, édition du plan, impression de l'addition.
5. « Réinitialiser la démo » restaure les données de `src/data/seed.js`.

## Fonctions

- **Taux d'occupation** (agenda) : couverts réservés / capacité, en barres (par jour en vue semaine, par heure en vue jour) ou en heatmap jour × heure. Le graphique suit la vue (semaine / jour) et le filtre de service (midi / soir). Calcul : `src/stats/occupancy.js`.
- **Rappels de retard** : une réservation du jour encore « confirmée » 15 min après l'heure prévue affiche une alerte en haut de l'écran (« Appeler » ouvre `tel:`, « Il est arrivé » passe le statut à arrivée). Vérification chaque minute ; une alerte traitée ne revient pas.
- **Plan de salle** : « Modifier le plan » pour ajouter, supprimer, renuméroter une table ou changer sa capacité. On déplace une table en la faisant glisser, ou avec les flèches du clavier. Tables carrées jusqu'à 4 places, rectangulaires au-delà. Le plan est sauvegardé dans `localStorage`.
- **Recherche** : taper un numéro de table (ex. `5`) la met en surbrillance et l'ouvre. Si un numéro plus long peut encore correspondre (`1` → `12`), elle n'est mise en surbrillance qu'après la saisie complète ; Entrée l'ouvre directement.
- **Mode serveur** (onglet « Serveur », ouvert par défaut sur téléphone) : grille de gros boutons par table, puis onglets Entrée · Plat · Dessert · Boisson. Le bouton « + » ajoute le plat avec les options choisies (par défaut, le premier choix de chaque groupe). Un tap sur le nom déroule les options (cuisson, accompagnement, sans gluten…). Ajouter un plat demande 2 taps au maximum (onglet + « + »).
- **Addition** : « Imprimer l'addition » génère le ticket (articles, quantités, prix, TVA 10 % / 20 %, total) au format ESC/POS 42 colonnes, avec aperçu à l'écran et export `.bin` / `.txt`. Aucun paiement n'est traité.

### Impression sur un TPE / imprimante réseau

Tout passe par `printTicket(ticket)` (`src/printing/index.js`), qui délègue à un adaptateur :

| Adaptateur | Activation | Comportement |
|---|---|---|
| aperçu (défaut) | rien à configurer | aperçu + export ESC/POS, rien n'est envoyé |
| réseau | `VITE_PRINT_ADAPTER=network` | le navigateur poste les octets à `/api/print` (serveur Vite), qui les envoie en TCP sur `TPE_HOST:TPE_PORT` (9100 par défaut). Si `TPE_HOST` est vide : **mode simulation**. |

```bash
cp .env.example .env   # puis renseigner TPE_HOST pour un vrai TPE
npm run dev
```

Le relais `/api/print` n'existe qu'avec `npm run dev` / `npm run preview` : un navigateur ne peut pas ouvrir de socket TCP.

## Structure

```
index.html                 site vitrine
restaurateur/index.html    espace restaurateur
src/data/seed.js           données de démo (dates relatives au jour courant, menu avec options et TVA)
src/plans.js               fonctionnalités incluses par formule  <- modifier ici les règles Essentiel / Pro
src/booking.js             logique pure : créneaux, tables, statuts, retards, commandes
src/floorplan.js           logique pure : ajout / déplacement / suppression / recherche de tables
src/stats/occupancy.js     logique pure : taux d'occupation
src/printing/              ticket.js (détail + TVA), escpos.js (42 col. + octets), adapters.js, index.js (printTicket), server.js (relais TCP 9100)
src/store.js               lecture / écriture localStorage, formule choisie
src/ui.js                  helpers d'affichage + formulaire de réservation partagé
src/vitrine.js             page publique
src/restaurateur.js        agenda, occupation, alertes, plan, mode serveur, cuisine, addition
src/**/*.test.js           tests (node --test)
```

## Règles métier

- Créneaux de 30 min pendant les services ; une réservation occupe sa table 2 h.
- Une réservation reçoit la plus petite table libre assez grande ; un créneau est proposé seulement si une telle table existe.
- État d'une table à l'heure choisie : **en service** (réservation « arrivée »), **réservée** (« confirmée »), sinon **libre**.
- Supprimer une table, ou réduire sa capacité, replace ses réservations sur une autre table adaptée si possible.
- Le restaurant est fermé le lundi : un lundi, l'agenda du jour est vide et aucune alerte de retard n'apparaît.
