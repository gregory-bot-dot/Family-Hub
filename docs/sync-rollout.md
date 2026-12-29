# Synchronisation — validation avant production

Utiliser un environnement de test Firebase distinct et des données fictives. Ne pas pointer une préversion vers la base familiale sans accord explicite.

- [ ] Deux sessions du même compte autorisé : ajouter deux tâches simultanément, vérifier les deux après rechargement.
- [ ] Modifier des champs indépendants, supprimer une tâche pendant un ajout distant.
- [ ] Couper le réseau après chargement, modifier une tâche, fermer puis rouvrir après reconnexion ; vérifier la reprise et l’absence de doublons.
- [ ] Vérifier les modifications pendant une transaction et la déconnexion pendant une sauvegarde.
- [ ] Restaurer une sauvegarde fictive ; vérifier le résultat distant, y compris les suppressions.
- [ ] Vérifier la connexion Google, l’indicateur de synchronisation et le récapitulatif push.

Limites : le démarrage entièrement hors ligne n’est pas garanti ; le stockage Safari peut être effacé ; les conflits sur un même champ suivent la dernière transaction ; les tests unitaires ne remplacent pas les tests Firebase réels. Le compte autorisé reste unique.

Ne fusionner qu’après validation. En cas de régression après déploiement, revenir au commit de production précédent après avoir confirmé les écritures en attente ; ne pas restaurer automatiquement une ancienne base.
