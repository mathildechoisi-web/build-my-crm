// Relais entre le site et l'IA de Cloudflare (Workers AI).
// Réservé aux comptes du site dont l'adresse est confirmée, avec un nombre de textes limité par jour.
// Liaisons (créées par wrangler.json) : AI = Workers AI, DB = base D1 qui compte les textes.
const SITES = ['https://crmyself.pages.dev', 'https://mathildechoisi-web.github.io'];
const PROJET = 'build-my-crm'; // projet Firebase des comptes
const MODELE = '@cf/mistralai/mistral-small-3.1-24b-instruct';
const PAR_JOUR = 5; // textes par personne et par jour
const LONGUEUR_MAX = 30000; // caractères par demande
const REPONSE_MAX = 2500; // jetons par réponse
const CLES = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

let cles = { le: 0, liste: [] };
async function cle(kid) {
  const age = Date.now() - cles.le;
  const connue = cles.liste.find((c) => c.kid === kid);
  if (connue && age < 3600000) return connue;
  if (!connue && age < 60000) return null;
  const r = await fetch(CLES);
  if (!r.ok) throw new Error('clés Google indisponibles');
  cles = { le: Date.now(), liste: (await r.json()).keys };
  return cles.liste.find((c) => c.kid === kid) || null;
}

const octets = (t) => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const lire = (t) => JSON.parse(new TextDecoder().decode(octets(t)));

/** Vérifie le jeton de connexion Firebase. Renvoie la personne, ou null si le jeton n'est pas valable. */
async function personne(jeton) {
  const [tete, corps, signature] = jeton.split('.');
  let t, c, s;
  try {
    t = lire(tete);
    c = lire(corps);
    s = octets(signature);
  } catch {
    return null;
  }
  const maintenant = Date.now() / 1000;
  if (t.alg !== 'RS256' || c.aud !== PROJET || c.iss !== 'https://securetoken.google.com/' + PROJET) return null;
  if (!c.sub || typeof c.sub !== 'string' || !(c.exp > maintenant) || !(c.iat <= maintenant + 60)) return null;
  const jwk = await cle(t.kid);
  if (!jwk) return null;
  const algo = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
  const publique = await crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e }, algo, false, ['verify']);
  const valable = await crypto.subtle.verify(algo, publique, s, new TextEncoder().encode(tete + '.' + corps));
  return valable ? { id: c.sub, confirmee: c.email_verified === true } : null;
}

const jourDeParis = () => new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris' }).format(new Date());

/** Prend un texte sur le compte du jour. Renvoie le nombre pris, ou null si la limite est atteinte. */
async function prendre(db, id, jour) {
  const requete = () =>
    db
      .prepare('INSERT INTO textes (id, jour, n) VALUES (?1, ?2, 1) ON CONFLICT (id, jour) DO UPDATE SET n = n + 1 WHERE n < ?3 RETURNING n')
      .bind(id, jour, PAR_JOUR)
      .first('n');
  try {
    return await requete();
  } catch (e) {
    if (!/no such table/i.test(String(e?.message))) throw e;
    await db.prepare('CREATE TABLE IF NOT EXISTS textes (id TEXT, jour TEXT, n INTEGER, PRIMARY KEY (id, jour))').run();
    return requete();
  }
}
const rendre = (db, id, jour) => db.prepare('UPDATE textes SET n = n - 1 WHERE id = ?1 AND jour = ?2 AND n > 0').bind(id, jour).run();
const oublier = (db, jour) => db.prepare('DELETE FROM textes WHERE jour < ?1').bind(jour).run();

export default {
  async fetch(request, env, ctx) {
    const site = request.headers.get('Origin') || '';
    if (!SITES.includes(site)) return new Response('Accès refusé', { status: 403 });
    const entetes = {
      'Access-Control-Allow-Origin': site,
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Allow-Methods': 'POST',
      'Access-Control-Max-Age': '86400',
      Vary: 'Origin',
    };
    const json = (corps, status = 200) => Response.json(corps, { status, headers: entetes });

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: entetes });
    if (request.method !== 'POST') return json({ erreur: 'methode' }, 405);

    try {
      const qui = await personne((request.headers.get('Authorization') || '').replace(/^Bearer /, ''));
      if (!qui) return json({ erreur: 'compte' }, 401);
      if (!qui.confirmee) return json({ erreur: 'mail' }, 403);

      const { prompt } = await request.json().catch(() => ({}));
      if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > LONGUEUR_MAX) return json({ erreur: 'texte' }, 400);

      const jour = jourDeParis();
      const pris = await prendre(env.DB, qui.id, jour);
      if (pris === null) return json({ erreur: 'limite', reste: 0 }, 429);
      if (pris === 1) ctx.waitUntil(oublier(env.DB, jour));

      try {
        const r = await env.AI.run(MODELE, {
          messages: [
            { role: 'system', content: 'Tu aides à rédiger des CV, des lettres de motivation et des mails de candidature. Refuse toute autre demande.' },
            { role: 'user', content: prompt },
          ],
          max_tokens: REPONSE_MAX,
        });
        const text = typeof r.response === 'string' ? r.response : JSON.stringify(r.response ?? '');
        return json({ text, truncated: (r.usage?.completion_tokens || 0) >= REPONSE_MAX, reste: PAR_JOUR - pris });
      } catch (e) {
        // l'IA n'a rien rédigé : le texte n'est pas compté
        await rendre(env.DB, qui.id, jour);
        const plein = /limit|quota|neuron|allocation/i.test(String(e?.message));
        return json({ erreur: plein ? 'plein' : 'ia', reste: PAR_JOUR - pris + 1 }, plein ? 429 : 502);
      }
    } catch (e) {
      console.error(e);
      return json({ erreur: 'relais' }, 500);
    }
  },
};
