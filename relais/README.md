# Relais IA

Petit programme Cloudflare Workers entre le site et l'IA de Cloudflare.

- Réservé aux comptes de Build My CRM dont l'adresse est confirmée.
- 5 textes par jour et par personne (`PAR_JOUR` dans `worker.js`).
- `wrangler.json` décrit ce que Cloudflare crée : l'accès à l'IA et la base du compteur. `database_id` est une valeur provisoire, remplacée au déploiement.

[![Déployer sur Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/mathildechoisi-web/build-my-crm/tree/main/relais)

L'adresse obtenue (`https://….workers.dev`) va ensuite dans la constante `RELAIS` de `index.html`.
