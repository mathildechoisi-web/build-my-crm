# Build My CRM

Prototype d'un CRM à construire soi-même, par blocs, pour suivre une recherche de stage, d'alternance ou d'emploi.

- `index.html` : tout le site, sans bibliothèque externe.
- `relais/worker.js` : relais Cloudflare Workers pour la rédaction par l'IA. Il se copie dans Cloudflare, il n'est pas exécuté par GitHub.

Les données saisies restent dans le navigateur. La recherche d'entreprises utilise l'annuaire officiel (data.gouv.fr).
