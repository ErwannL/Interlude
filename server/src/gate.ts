/**
 * Écran « Interlude s'ouvre depuis Orqea » servi par le serveur à toute requête sans session (carte 270 : aucun
 * contenu public). Page autonome : CSS et script en ligne (autorisés par empreinte SHA-256 dans la CSP), aucun fichier
 * du build du front, aucun nom de jeu. Les pages légales (même source que le front : src/ui/legal.ts) restent lisibles.
 */
import { createHash } from 'node:crypto';
import { type Lang, detectLang, isLang, tIn } from '../../src/i18n/index.js';
import { legalPages, legalSummary, legalTitle, type LegalPage } from '../../src/ui/legal.js';

export const ROBOTS_TXT = 'User-agent: *\nDisallow: /\n';
export const ROBOTS_TAG = 'noindex, nofollow';

/**
 * Langue de la page : `?lang=fr|en` si présent (bascule FR/EN de la page), sinon l'en-tête `Accept-Language` du navigateur
 * (anglais s'il commence par « en »), sinon le français. Aucun cookie : la langue n'est pas mémorisée côté serveur.
 */
export function pickLang(query: string | null, acceptLanguage: string | undefined): Lang {
  if (isLang(query)) return query;
  return detectLang(acceptLanguage?.split(',')[0]);
}

/** Lien de bascule de langue, conservé d'une page à l'autre par `?lang=`. */
const withLang = (path: string, lang: Lang): string => (lang === 'fr' ? path : `${path}?lang=${lang}`);

/** Mêmes jetons que src/theme.css (direction « Entracte » : toujours sombre, comme le front par défaut ; paires vérifiées AA). */
const STYLE = `
:root{--bg:#0e0c14;--card:#17131f;--raise:#211b2c;--fg:#f3ead9;--muted:#b9afc2;--border:#7c7089;--accent:#e0b46a;--accent-fg:#17110a;--rule:rgb(224 180 106/.45);--hair:rgb(243 234 217/.1);--glint:rgb(255 244 224/.07);--pool-a:rgb(224 180 106/.1);--pool-b:rgb(110 58 98/.22);--grain:.07;--vig:.5;--shadow:0 1px 0 rgb(0 0 0/.5),0 10px 24px -8px rgb(0 0 0/.65),0 2px 6px rgb(0 0 0/.4);--display:'Iowan Old Style','Palatino Linotype',Palatino,Georgia,serif;color-scheme:dark;font-family:system-ui,-apple-system,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif}
*{box-sizing:border-box}
html{background:var(--bg)}
body{margin:0;background:transparent;color:var(--fg);line-height:1.55;font-size:1.0625rem}
body::before,body::after{content:'';position:fixed;inset:0;z-index:-1;pointer-events:none}
body::before{background:radial-gradient(ellipse 60% 42% at 50% -6%,var(--pool-a),transparent 72%),radial-gradient(ellipse 46% 40% at 104% 96%,var(--pool-b),transparent 70%),linear-gradient(90deg,rgb(0 0 0/var(--vig)),transparent 14%,transparent 86%,rgb(0 0 0/var(--vig)))}
body::after{opacity:var(--grain);background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 .5 0 0 0 0 .5 0 0 0 0 .5 0 0 0 1.4 -.2'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")}
main{max-width:40rem;margin:0 auto;padding:1rem 1rem 1.5rem;outline:none}
main::before{content:'';position:fixed;inset:0;z-index:40;pointer-events:none;background:radial-gradient(ellipse 90% 70% at 50% 0%,var(--raise),var(--bg) 80%);animation:voile .55s ease-out both}
@keyframes voile{from{opacity:1}to{opacity:0}}
main>*{animation:lever .5s cubic-bezier(.2,.7,.2,1) both}
@keyframes lever{from{transform:translateY(.6rem)}to{transform:none}}
h1,h2{font-family:var(--display);font-weight:560;line-height:1.15}
h1{font-size:clamp(1.8rem,7vw,2.5rem);margin:.5rem 0 1rem}
h1::after{content:'';display:block;width:3.5rem;height:3px;margin-top:.75rem;background:var(--accent);border-radius:2px}
h2{font-size:1.15rem;margin-top:1.5rem}
p{margin:0 0 .75rem}
a{color:var(--accent);text-underline-offset:.2em}
.hero{display:flex;align-items:center;gap:1rem;padding:1.25rem 0 1rem;border-bottom:4px double var(--rule);margin-bottom:1rem}
.logo{width:4rem;height:4rem;flex:none;filter:drop-shadow(0 4px 10px rgb(0 0 0/.45))}
.name{margin:0;font-family:var(--display);font-style:italic;font-weight:500;font-size:clamp(2.2rem,9vw,3.25rem);line-height:1.1;letter-spacing:-.02em}
.kicker{margin:0 0 .25rem;color:var(--muted);font-size:.78rem;font-variant-caps:all-small-caps;letter-spacing:.16em;font-weight:600;text-transform:lowercase}
.btn{display:inline-block;font:inherit;font-weight:600;text-decoration:none;color:var(--accent-fg);background:var(--accent);border:1px solid var(--accent);border-radius:.4rem;padding:.75rem 1.25rem;min-height:2.75rem;box-shadow:inset 0 1px 0 rgb(255 255 255/.35),inset 0 -2px 0 rgb(0 0 0/.18),var(--shadow);transition:filter .18s ease}
.btn:hover{filter:brightness(1.07)}
:focus-visible{outline:3px solid var(--accent);outline-offset:3px;border-radius:2px}
footer{margin-top:1.5rem;padding-top:.75rem;border-top:1px solid var(--rule)}
footer ul{list-style:none;padding:0;margin:0;display:flex;flex-wrap:wrap;gap:.5rem 1rem}
footer a{display:inline-block;padding:.5rem 0;color:var(--muted);font-size:.82rem;font-variant-caps:all-small-caps;letter-spacing:.14em;text-transform:lowercase}
footer a:hover{color:var(--accent)}
.muted{color:var(--muted)}
.legal h1{margin-top:.5rem}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}
`.trim();

/** Logo Interlude (arche de scène, rideaux, deux barres de pause) : image data: (autorisée par img-src), ni <svg> en ligne ni attribut `style`. */
const LOGO_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect x="1.5" y="1.5" width="61" height="61" rx="12" fill="#211b2c" stroke="#e0b46a" stroke-width="2"/><path d="M13 52V31C13 18 21 11 32 11s19 7 19 20v21" fill="none" stroke="#e0b46a" stroke-width="2.4" stroke-linecap="round"/><path d="M15 31C15 19 22 13 32 13c-4 6-6 14-6 25-3 5-7 8-11 9zM49 31c0-12-7-18-17-18 4 6 6 14 6 25 3 5 7 8 11 9z" fill="#e0b46a" fill-opacity=".22"/><rect x="26.5" y="30" width="4" height="13" rx="2" fill="#e0b46a"/><rect x="33.5" y="30" width="4" height="13" rx="2" fill="#e0b46a"/></svg>';
const LOGO = `<img class="logo" alt="" width="64" height="64" src="data:image/svg+xml,${encodeURIComponent(LOGO_SVG)}">`;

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
if(!/^[A-Za-z0-9._~+\\/=-]{1,8192}$/.test(t)){fail(out.getAttribute('data-invalid'));return;}
fetch('/api/session',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-Interlude':'1'},body:JSON.stringify({orqeaToken:t})}).then(function(r){
if(r.ok){location.reload();}
else if(r.status===401){fail(out.getAttribute('data-refused'));}
else{fail(out.getAttribute('data-down'));}
},function(){fail(out.getAttribute('data-down'));});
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

function legalLinks(lang: Lang): string {
  const items = legalPages.map((p) => `<li><a href="${withLang(`/${p.slug}`, lang)}">${escapeHtml(legalTitle(p, lang))}</a></li>`).join('');
  return `<footer><nav aria-label="${escapeHtml(tIn(lang, 'footer.legal'))}"><ul>${items}</ul></nav></footer>`;
}

/** Lien vers l'autre langue (même page). */
function langLink(path: string, lang: Lang): string {
  const other: Lang = lang === 'fr' ? 'en' : 'fr';
  return `<p class="muted"><a href="${path}?lang=${other}" hreflang="${other}" lang="${other}" aria-label="${escapeHtml(tIn(lang, 'lang.switchLabel'))}">${escapeHtml(tIn(lang, 'lang.switch'))}</a></p>`;
}

function document(title: string, body: string, withScript: boolean, lang: Lang): string {
  return `<!doctype html>
<html lang="${lang}">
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
export function renderGate(orqeaAppUrl: string | null, lang: Lang = 'fr'): string {
  const title = tIn(lang, 'gate.title');
  const cta = orqeaAppUrl ? `<p><a class="btn" href="${escapeHtml(orqeaAppUrl)}" rel="noopener noreferrer">${escapeHtml(tIn(lang, 'gate.open'))}</a></p>` : '';
  const messages = (['invalid', 'refused', 'down'] as const)
    .map((k) => `data-${k}="${escapeHtml(tIn(lang, `gate.err.${k}`))}"`)
    .join(' ');
  return document(
    title,
    `<div class="hero">${LOGO}<div><p class="kicker">${escapeHtml(tIn(lang, 'home.kicker'))}</p><p class="name">Interlude</p></div></div><h1>${escapeHtml(title)}</h1><p>${escapeHtml(tIn(lang, 'gate.message'))}</p>${cta}<p id="msg" role="status" class="muted" ${messages}></p>${langLink('/', lang)}${legalLinks(lang)}`,
    true,
    lang,
  );
}

export function findLegalByPath(rawPath: string): LegalPage | undefined {
  return legalPages.find((p) => rawPath === `/${p.slug}`);
}

/** Page légale : le texte reste en français ; en anglais, un résumé le précède et le texte français porte `lang="fr"`. */
export function renderLegal(page: LegalPage, lang: Lang = 'fr'): string {
  const sections = page.sections.map((s) => `<h2>${escapeHtml(s.heading)}</h2><p>${escapeHtml(s.text)}</p>`).join('');
  const title = legalTitle(page, lang);
  const summary = legalSummary(page, lang);
  const intro = summary === null ? '' : `<p class="legal-summary"><strong>${escapeHtml(tIn(lang, 'legal.frenchOnly'))}</strong> ${escapeHtml(summary)}</p>`;
  const body = summary === null ? sections : `<div lang="fr">${sections}</div>`;
  return document(
    `${title} · Interlude`,
    `<p><a href="${withLang('/', lang)}">← Interlude</a></p>${langLink(`/${page.slug}`, lang)}<article class="legal"><p class="kicker">${escapeHtml(tIn(lang, 'legal.kicker'))}</p><h1>${escapeHtml(title)}</h1>${intro}${body}</article>${legalLinks(lang)}`,
    false,
    lang,
  );
}
