# Build My CRM

Prototype d'un CRM à construire soi-même, par blocs, pour suivre une recherche de stage, d'alternance ou d'emploi.

- `index.html` : tout le site, sans bibliothèque externe.
- `relais/` : relais Cloudflare Workers pour la rédaction par l'IA. Il tourne chez Cloudflare, pas sur GitHub.
- `firestore.rules` : règles d'accès de la base. Chaque compte n'ouvre que son propre CRM.

On construit son CRM librement, puis un compte gratuit est demandé pour l'ouvrir. Le CRM est enregistré dans le navigateur et copié dans Firebase. La recherche d'entreprises utilise l'annuaire officiel (data.gouv.fr).
