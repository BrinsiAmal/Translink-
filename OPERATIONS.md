# Exploitation : fiabilité, montée en charge, sécurité

## Architecture
```
Navigateurs → (HTTPS) Load balancer / reverse proxy → API Node (N instances, sans état) → PostgreSQL
                                                              └→ Stockage S3 (documents sensibles)
```
L'API ne garde **aucun état** en mémoire : session = cookie signé, données = PostgreSQL, fichiers = S3. On peut donc ajouter des instances derrière le load balancer sans rien changer au code.

## Montée en charge
| Besoin | Action |
|---|---|
| Plus de trafic | Lancer plusieurs instances de l'API (`docker compose up --scale api=3` ou orchestrateur). |
| Plusieurs instances | **`STORAGE=s3`** obligatoire (le disque local n'est pas partagé). |
| Limitation de débit | Les compteurs sont **par instance**. Au-delà d'une instance : store Redis pour `express-rate-limit` (`rate-limit-redis`). Le verrouillage de compte, lui, est en base et déjà partagé. |
| Base de données | Commencer par augmenter CPU/RAM ; ajouter des réplicas en lecture ensuite. `DB_POOL_MAX` × nb d'instances doit rester sous `max_connections` (ou utiliser PgBouncer). |
| Chat | Le sondage (3 s) convient jusqu'à quelques milliers d'utilisateurs simultanés ; au-delà, passer en WebSocket/SSE. |
| Recherche | Index déjà en place sur les offres actives ; prévoir une recherche dédiée si le catalogue devient très grand. |

## Fiabilité
- **Sondes** : `/healthz` (vivant) et `/readyz` (base joignable) pour le load balancer.
- **Arrêt propre** (SIGTERM) : les requêtes en cours se terminent, puis la base est fermée.
- **Migrations** versionnées (`server/migrations`), appliquées automatiquement au démarrage avec un verrou (pas de course entre instances). Ajouter un fichier `002_xxx.sql`, jamais modifier un ancien.
- **Intégrité** : clés étrangères, contraintes CHECK, index uniques en base (pas seulement dans le code).
- **Sauvegardes** (à mettre en place, non fournies) : base managée avec restauration à un instant donné, ou `pg_dump` quotidien chiffré, hors serveur. **Tester une restauration** avant la mise en production. Activer le versionnage du bucket S3.
- **Logs** JSON (pino) avec identifiant de requête ; cookies masqués. À envoyer vers un outil central (Loki, Datadog, CloudWatch…) avec alertes sur erreurs 5xx et `/readyz`.

## Sécurité : ce qui est en place
- Mots de passe hachés (bcrypt coût 12), 10 caractères minimum ; verrouillage 15 min après 5 échecs ; message d'erreur identique que le compte existe ou non.
- Session : cookie `HttpOnly`, `Secure` (production), `SameSite=Lax`, 7 jours ; **révocation** (déconnexion de tous les appareils, suspension d'un compte).
- CSRF : SameSite + contrôle de l'en-tête `Origin` sur toute écriture.
- En-têtes : CSP stricte, HSTS, `nosniff`, anti-clickjacking, pas de `X-Powered-By`.
- Entrées : validation serveur de tous les champs, requêtes SQL paramétrées, limite de taille JSON, identifiants UUID vérifiés.
- Documents d'identité : formats vérifiés par les premiers octets (JPEG/PNG/WebP seulement), **ré-encodés** (métadonnées/GPS supprimées), stockés hors web, chiffrés côté S3, lisibles uniquement par un admin, **chaque consultation journalisée** (`audit_log`).
- Erreurs : aucun détail interne renvoyé au client.
- CI : tests + `npm audit` (échec si vulnérabilité haute).
- Conteneur : utilisateur non-root, image minimale.

## Checklist avant la mise en ligne
- [ ] `JWT_SECRET` (32+ caractères aléatoires), `POSTGRES_PASSWORD`, `ADMIN_PASSWORD` forts, dans un gestionnaire de secrets (pas dans Git).
- [ ] HTTPS partout (certificat Let's Encrypt ou fournisseur) ; `TRUST_PROXY` = nombre de proxys réel ; `APP_ORIGINS` = votre domaine.
- [ ] `STORAGE=s3` avec bucket **privé**, chiffré, accès limité à l'API.
- [ ] Base non exposée sur Internet ; sauvegardes + restauration testée.
- [ ] Politique de confidentialité, conditions d'utilisation, déclaration à l'INPDP (loi 2004-63) pour les CIN/permis ; durée de conservation des documents définie.
- [ ] Alertes et supervision configurées.

## Pas encore couvert (prochaines étapes)
Confirmation d'email et « mot de passe oublié » (nécessitent un service d'envoi d'emails) · double authentification pour les admins · Redis pour la limitation de débit multi-instances · suppression automatique des documents après décision · pare-feu applicatif (WAF) / protection DDoS en amont (Cloudflare ou équivalent) · tests de charge · tests automatisés du front.
