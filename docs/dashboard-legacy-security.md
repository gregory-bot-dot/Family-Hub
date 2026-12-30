# Dashboard Legacy — contrat technique

État : conception, non déployé. La page de test iOS 12 reste indépendante.

## Accès
- Association initiée par l'iPad avec secret aléatoire de 256 bits et code court temporaire (5 minutes), approuvée par un administrateur Firebase vérifié côté Worker.
- Stockage transactionnel des associations, limitation des tentatives, consommation unique, expiration et révocation. Ne pas utiliser KV seul pour les garanties atomiques.
- Session opaque limitée, secret stocké sous forme de hash côté serveur. Aucun jeton Firebase administrateur transmis au navigateur Legacy.
- Lecture et écriture autorisées initialement pour tâches, agenda et courses ; budget, documents et administration interdits. Autres modules à intégrer séparément.
- Accès Firebase côté serveur via identité dédiée et règles restrictives, à configurer avant activation. Aucun secret dans GitHub.

## Synchronisation
Le client actuel utilise userRef.set(data) dans save(), ce qui peut écraser les changements concurrents. Migrer les sauvegardes courantes vers des transactions fusionnant les changements par identifiant stable, avec détection de conflits sur les mêmes champs. Conserver les données non modifiées et les suppressions explicites. Les opérations du dashboard doivent être ciblées, validées et idempotentes. Tester la concurrence entre deux clients avant activation.

## Validation
Tester code expiré, réutilisation, brute force, révocation, accès interdit aux champs sensibles, ajout de tâche et rendez-vous, concurrence, régression de connexion Google et notifications, Safari iOS 12. Ne pas activer les routes de production avant configuration et validation.
