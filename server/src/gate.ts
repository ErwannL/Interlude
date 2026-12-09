/**
 * Écran « Interlude s'ouvre depuis Orqea » servi par le serveur à toute requête sans session (carte 270 : aucun
 * contenu public). Page autonome : CSS et script en ligne (autorisés par empreinte SHA-256 dans la CSP), aucun fichier
 * du build du front, aucun nom de jeu. Les pages légales (même source que le front : src/ui/legal.ts) restent lisibles.
 */
import { createHash } from 'node:crypto';
import { legalPages, type LegalPage } from '../../src/ui/legal.js';

export const ROBOTS_TXT = 'User-agent: *\nDisallow: /\n';
export const ROBOTS_TAG = 'noindex, nofollow';

const TITLE = 'Interlude s’ouvre depuis Orqea';
const SENTENCE =
  'Interlude se joue avec votre compte Orqea : ouvrez-le depuis votre espace Orqea, sans nouvelle connexion. Si votre session a expiré, rouvrez Interlude depuis Orqea.';

/** Mêmes jetons que src/theme.css (paires vérifiées AA). */
const STYLE = `
:root{--bg:#fbfaf7;--fg:#1c2430;--muted:#4a5565;--card:#efede6;--border:#7d8798;--accent:#3b4aa8;--accent-fg:#fff;color-scheme:light dark;font-family:system-ui,-apple-system,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif}
@media (prefers-color-scheme:dark){:root{--bg:#141a24;--fg:#eceff5;--muted:#b3bccb;--card:#1f2733;--border:#7d889c;--accent:#a9b4ff;--accent-fg:#141a24}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--fg);line-height:1.5}
main{max-width:36rem;margin:0 auto;padding:1rem;outline:none}
h1,h2{line-height:1.2}
h2{font-size:1.1rem;margin-top:1.5rem}
a{color:var(--accent)}
.name{margin:1.5rem 0 0;color:var(--muted);font-weight:600;letter-spacing:.04em}
.btn{display:inline-block;font:inherit;text-decoration:none;color:var(--accent-fg);background:var(--accent);border:2px solid var(--accent);border-radius:.75rem;padding:.75rem 1rem;min-height:2.75rem}
:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
footer{margin-top:1.5rem;padding-top:1rem;border-top:1px solid var(--border)}
footer ul{list-style:none;padding:0;margin:0;display:flex;flex-wrap:wrap;gap:.5rem 1rem}
footer a{display:inline-block;padding:.5rem 0}
.muted{color:var(--muted)}
`.trim();

/**
 * Échange le jeton `#orqea_token=` contre la session (POST /api/session), puis recharge : le serveur sert alors le front.
 * Le jeton est effacé de l'URL aussitôt, jamais journalisé ni stocké.
 */
const SCRIPT = `
(function(){
var L=__LEGAL__;
var parts=location.hash.replace(/^#/,'').split('&'),tok=null,keep=[];
for(var i=0;i<parts.length;i++){if(parts[i].indexOf('orqea_token=')===0)tok=parts[i].slice(12);else if(parts[i])keep.push(parts[i]);}
var rest=keep.length?'#'+keep.join('&'):'';
var l=/^#\\/([\\w-]+)$/.exec(location.hash);
if(tok===null){if(l&&L.indexOf(l[1])>=0)location.replace('/'+l[1]);return;}
var t='';try{t=decodeURIComponent(tok);}catch(e){}
history.replaceState(null,'',location.pathname+location.search+rest);
var out=document.getElementById('msg');
function fail(s){out.textContent=s;}
if(!/^[A-Za-z0-9._~+\\/=-]{1,8192}$/.test(t)){fail('Lien d’ouverture invalide : rouvrez Interlude depuis Orqea.');return;}
fetch('/api/session',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-Interlude':'1'},body:JSON.stringify({orqeaToken:t})}).then(function(r){
if(r.ok){location.reload();}
else if(r.status===401){fail('Session Orqea refusée : rouvrez Interlude depuis Orqea.');}
else{fail('Interlude est momentanément indisponible : réessayez dans un instant.');}
},function(){fail('Interlude est momentanément indisponible : réessayez dans un instant.');});
})();
`
  .trim()
  .replace('__LEGAL__', JSON.stringify(legalPages.map((p) => p.slug)));

const sha = (s: string): string => `'sha256-${createHash('sha256').update(s).digest('base64')}'`;

/** CSP des pages de cet écran : `default-src 'self'` plus les empreintes du CSS et du script en ligne. */
export function gateCsp(frameAncestors: string): string {
  return `default-src 'self'; script-src ${sha(SCRIPT)}; style-src ${sha(STYLE)}; img-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors ${frameAncestors}`;
}

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);
}

function legalLinks(): string {
  const items = legalPages.map((p) => `<li><a href="/${p.slug}">${escapeHtml(p.title)}</a></li>`).join('');
  return `<footer><nav aria-label="Informations légales"><ul>${items}</ul></nav></footer>`;
}

function document(title: string, body: string, withScript: boolean): string {
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="robots" content="${ROBOTS_TAG}">
<title>${escapeHtml(title)}</title>
<style>${STYLE}</style>
</head>
<body>
<main id="app">${body}</main>${withScript ? `\n<script>${SCRIPT}</script>` : ''}
</body>
</html>
`;
}

/** Écran sans session : nom, une phrase, bouton « Ouvrir Orqea » (si l'URL est configurée), liens légaux. */
export function renderGate(orqeaAppUrl: string | null): string {
  const cta = orqeaAppUrl ? `<p><a class="btn" href="${escapeHtml(orqeaAppUrl)}" rel="noopener noreferrer">Ouvrir Orqea</a></p>` : '';
  return document(
    TITLE,
    `<p class="name">Interlude</p><h1>${TITLE}</h1><p>${escapeHtml(SENTENCE)}</p>${cta}<p id="msg" role="status" class="muted"></p>${legalLinks()}`,
    true,
  );
}

export function findLegalByPath(rawPath: string): LegalPage | undefined {
  return legalPages.find((p) => rawPath === `/${p.slug}`);
}

export function renderLegal(page: LegalPage): string {
  const sections = page.sections.map((s) => `<h2>${escapeHtml(s.heading)}</h2><p>${escapeHtml(s.text)}</p>`).join('');
  return document(
    `${page.title} · Interlude`,
    `<p><a href="/">← Interlude</a></p><article class="legal"><h1>${escapeHtml(page.title)}</h1>${sections}</article>${legalLinks()}`,
    false,
  );
}
