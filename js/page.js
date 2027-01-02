// The page of one game. It opens on top of the games room and has its own link, like #dead-lift
import GAMES, { DISCORD } from './games.js';
const $ = id => document.getElementById(id), P = $('page'), B = document.body, el = (t, a = {}, ...k) => { const e = document.createElement(t); for (const n in a) n in e && n !== 'list' ? e[n] = a[n] : e.setAttribute(n, a[n]); e.append(...k); return e; };
const file = f => new URL('../' + f, import.meta.url).href, rest = () => [...document.querySelectorAll('body>header,body>main')];
let open = null, back = null;
function draw(i, sound) {
  const g = GAMES[i], n = [...GAMES.slice(i + 1), ...GAMES.slice(0, i)].find(q => q.page), [bg, ink, hot] = g.look; P.style.cssText = `--bg:${bg};--fg:${ink};--hot:${hot}`; P.classList.toggle('up', !!g.up); P.classList.toggle('wait', !g.trailer); P.classList.toggle('dk', parseInt(hot.slice(1, 3), 16) * .3 + parseInt(hot.slice(3, 5), 16) * .59 + parseInt(hot.slice(5), 16) * .11 > 140);
  const v = g.trailer ? el('video', { controls: true, playsInline: true, loop: true, preload: 'metadata', poster: file(`media/${g.id}.jpg`), src: file(g.trailer) }) : el('img', { className: 'soon', src: file(`media/${g.id}.jpg`), alt: 'Coming soon', width: 1280, height: 720 }); if (g.trailer) { v.setAttribute('playsinline', ''); v.setAttribute('aria-label', g.name + ', trailer'); }
  const acts = el('div', { className: 'acts' }); if (g.play) acts.append(el('a', { className: 'go', href: g.play, target: '_blank', rel: 'noopener', textContent: 'Play it free' })); if (g.store) acts.append(el('a', { className: 'go', href: g.store, target: '_blank', rel: 'noopener', textContent: 'Get it on Google Play' }));
  acts.append(el('a', { className: g.play || g.store ? 'go w' : 'go', href: g.discord || DISCORD, target: '_blank', rel: 'noopener', textContent: g.play || g.store ? 'Join the Discord' : 'Follow it on Discord' }));
  P.replaceChildren(
    el('div', { className: 'top' }, el('a', { href: '#games', className: 'home', textContent: 'Back to the games room' }), el('b', { textContent: 'Sleepy Banana Studio' })),
    el('div', { className: 'hero' }, el('div', { className: 'say' }, el('h1', { tabIndex: -1, textContent: g.name }), el('p', { textContent: g.text }), acts, el('p', { className: 'st', textContent: g.status })), el('div', { className: 'film' }, v)),
    el('ol', { className: 'how' }, ...g.how.map(t => el('li', { textContent: t }))),
    el('div', { className: 'pics', tabIndex: 0, role: 'group', ariaLabel: 'Pictures' }, ...g.pics.map((t, k) => el('figure', {}, el('img', { src: file(`media/shots/${g.id}-${k + 1}.webp`), alt: t, loading: 'lazy', width: g.up ? 470 : 960, height: g.up ? 1018 : 540 }), el('figcaption', { textContent: t })))),
    n ? el('a', { className: 'next', href: '#' + n.id, style: `background:${n.look[0]};color:${n.look[1]}` }, el('span', { textContent: 'Next game' }), el('strong', { textContent: n.name })) : el('a', { className: 'next', href: '#games', style: `background:${bg};color:${ink}` }, el('span', { textContent: 'More games are on the way' }), el('strong', { textContent: 'The games room' })));
  P.scrollTop = 0; if (sound && g.trailer) v.play().catch(() => { }); P.querySelector('h1').focus({ preventScroll: true }); }
function route(e) { const i = GAMES.findIndex(g => g.page && '#' + g.id === location.hash); if (i < 0) { if (open === null) return; open = null; P.hidden = true; P.replaceChildren(); B.classList.remove('paged'); rest().forEach(x => { x.inert = false; }); document.dispatchEvent(new CustomEvent('gamepage')); (back?.isConnected ? back : null)?.focus({ preventScroll: true }); back = null; return; }
  if (open === i) return; if (open === null) back = document.activeElement; open = i; P.hidden = false; B.classList.add('paged'); rest().forEach(x => { x.inert = true; }); draw(i, !!e); document.dispatchEvent(new CustomEvent('gamepage', { detail: i })); }
addEventListener('hashchange', route); addEventListener('popstate', route);
document.addEventListener('click', e => { const a = e.target.closest('a[href^="#"]'); if (!a) return; const id = a.hash.slice(1), i = GAMES.findIndex(g => g.page && g.id === id); if (i < 0 && !P.contains(a)) return; e.preventDefault(); e.stopImmediatePropagation(); if (location.hash !== a.hash) history.pushState(null, '', a.hash); route(e); }, true);
addEventListener('keydown', e => { if (open === null || e.metaKey || e.ctrlKey || e.altKey) return; if (e.key === 'Escape') { history.pushState(null, '', '#games'); route(e); } if (e.target.tagName !== 'VIDEO') e.stopImmediatePropagation(); }, true);
export const show = id => { history.pushState(null, '', '#' + id); route(true); }; export const isOpen = () => open !== null;
route();
