# Build My CRM

Prototype d'un CRM à construire soi-même, par blocs, pour suivre une recherche de stage, d'alternance ou d'emploi.

- `index.html` : tout le site, sans bibliothèque externe.
- `relais/worker.js` : relais Cloudflare Workers pour la rédaction par l'IA. Il se copie dans Cloudflare, il n'est pas exécuté par GitHub.
- `firestore.rules` : règles d'accès de la base. Chaque compte n'ouvre que son propre CRM.

Sans compte, les données saisies restent dans le navigateur. Avec un compte, le CRM est aussi copié dans Firebase. La recherche d'entreprises utilise l'annuaire officiel (data.gouv.fr).
