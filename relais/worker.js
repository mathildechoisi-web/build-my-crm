// Relais entre le site et l'IA de Cloudflare (Workers AI).
// Réglage nécessaire dans Cloudflare : une liaison « Workers AI » nommée AI.
const SITES = ['https://mathildechoisi-web.github.io'];
const MODELE = '@cf/mistralai/mistral-small-3.1-24b-instruct';
const LONGUEUR_MAX = 30000; // caractères par demande
const PAR_HEURE = 15; // demandes par personne (approximatif : le compteur vit en mémoire)
const compteurs = new Map();

function tropDeDemandes(ip) {
  const heure = Math.floor(Date.now() / 3600000);
  const cle = ip + ':' + heure;
  if (compteurs.size > 5000) compteurs.clear();
  const n = (compteurs.get(cle) || 0) + 1;
  compteurs.set(cle, n);
  return n > PAR_HEURE;
}

export default {
  async fetch(request, env) {
    const site = request.headers.get('Origin') || '';
    if (!SITES.includes(site)) return new Response('Accès refusé', { status: 403 });
    const entetes = { 'Access-Control-Allow-Origin': site, 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'POST', Vary: 'Origin' };
    const json = (corps, status = 200) => Response.json(corps, { status, headers: entetes });

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: entetes });
    if (request.method !== 'POST') return json({ erreur: 'méthode' }, 405);
    if (tropDeDemandes(request.headers.get('CF-Connecting-IP') || '')) return json({ erreur: 'limite' }, 429);

    let prompt;
    try {
      ({ prompt } = await request.json());
    } catch {
      return json({ erreur: 'demande illisible' }, 400);
    }
    if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > LONGUEUR_MAX) return json({ erreur: 'texte absent ou trop long' }, 400);

    try {
      const max = 2500;
      const r = await env.AI.run(MODELE, {
        messages: [
          { role: 'system', content: "Tu aides à rédiger des CV, des lettres de motivation et des mails de candidature. Refuse toute autre demande." },
          { role: 'user', content: prompt },
        ],
        max_tokens: max,
      });
      const text = typeof r.response === 'string' ? r.response : JSON.stringify(r.response ?? '');
      return json({ text, truncated: (r.usage?.completion_tokens || 0) >= max });
    } catch (e) {
      // le quota gratuit du jour est dépassé, ou l'IA est indisponible
      return json({ erreur: 'ia' }, /limit|quota|neuron|allocation/i.test(String(e?.message)) ? 429 : 502);
    }
  },
};
