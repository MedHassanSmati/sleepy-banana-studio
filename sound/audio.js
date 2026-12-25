/** Game sound for the web. No imports.
 *  const A = createAudio({ pack });            pack comes from bake.py
 *  A.play('coin');  A.step('pop');  A.music('shop');  A.intensity(.5);  A.sting('win');  A.say('Hello there!');  A.mute(true);
 *  A.space('cave') gives effects and voices the echo of a place. Files are mono: a short filter makes wide sounds wide again, `light: true` switches both off.
 *  Starts by itself on the first touch, stops when the page is hidden, remembers mute and volumes. */
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), PENTA = [0, 2, 4, 7, 9];

export function createAudio({ pack, ctx = null, store = 'game-sound', ignoreSilentSwitch = false, light = false, levels = {} } = {}) {
  const sounds = {}, songs = {}, groups = {}, buf = new Map(), bus = {}, live = new Map(), last = {}, bags = {}, climb = {}, given = !!ctx, off = [];
  let set = { mute: false, music: 1, sfx: 1, amb: 1, voice: 1, ui: 1, ...levels }, song = null, want = null, heat = .5, ear = null, paused = false, token = 0, moving = new Set(), dec = null, early = null, loops = [], place_ = 'dry';
  try { Object.assign(set, JSON.parse(localStorage.getItem(store) || '{}')); } catch { /* private window: settings last until reload */ }
  const save = () => { try { localStorage.setItem(store, JSON.stringify(set)); } catch { /* same */ } };

  // ---------- loading. Effects are decoded early, music only when its mood is asked for
  const bytes = u => { const s = atob(u.slice(u.indexOf(',') + 1)), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b.buffer; };
  const decode = name => { if (!buf.has(name)) buf.set(name, (async () => { const s = sounds[name], d = ctx || (dec ||= new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, 44100)); const b = await d.decodeAudioData(bytes(s.u)); s.b = b; if (s.loop) mend(b, s); s.t0 = s.loop ? 0 : start(b); return b; })().catch(e => { buf.delete(name); console.warn('sound ' + name + ' did not decode', e); return null; })); return buf.get(name); };
  const mend = (b, s) => { const w = Math.round(.008 * b.sampleRate), p = Math.round(s.pad * b.sampleRate), e = Math.round((s.pad + s.sec) * b.sampleRate); for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let i = 0; i < w; i++) d[e - w + i] += (d[p - w + i] - d[e - w + i]) * i / w; } };   // the last 8 ms melt into what comes before the start, so the join is exact
  const start = b => { const d = b.getChannelData(0); let p = 0; for (let i = 0; i < d.length; i++) p = Math.max(p, Math.abs(d[i])); for (let i = 0; i < d.length; i++) if (Math.abs(d[i]) > p * .01) return Math.max(0, i / b.sampleRate - .002); return 0; };   // jump over the silence an MP3 encoder adds, or every tap comes late
  const A = { add(p) { Object.assign(sounds, p.sounds); Object.assign(songs, p.music || {}); for (const [n, s] of Object.entries(p.sounds)) if (s.group) { (groups[s.group] ||= []).push(n); groups[s.group].sort((a, b) => sounds[a].i - sounds[b].i); } return A; },
    load: name => decode(name), loaded: name => !!sounds[name]?.b,   // added for this site
    ready: () => Promise.all(Object.keys(sounds).filter(n => sounds[n].group && !sounds[n].loop).map(decode)),

    // ---------- switching on
    unlock() { if (!ctx) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return; try { if (navigator.audioSession) navigator.audioSession.type = ignoreSilentSwitch ? 'playback' : 'ambient'; } catch { /* old iOS */ } ctx = new C({ latencyHint: 'interactive' }); wire(); ctx.addEventListener('statechange', () => { if (ctx?.state !== 'running') return; for (const q of loops.splice(0)) A.play(q.name, q.o); if (!early) return; const e = early; early = null; if (performance.now() - e.t < 700) A.play(e.name, e.o); });   // the tap that switches sound on is heard too
      const s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, 22050); s.connect(ctx.destination); s.start(); if (want) { const w = want; want = null; A.music(w); } } if (ctx.state !== 'running' && !paused && !document.hidden) ctx.resume?.().catch(() => {}); },
    get ctx() { return ctx; }, get muted() { return set.mute; }, get settings() { return { ...set }; }, get song() { return song; }, get names() { return Object.keys(groups); }, info: n => sounds[n] || sounds[groups[n]?.[0]],
    mute(on = !set.mute) { set.mute = !!on; save(); if (ctx) ramp(bus.master.gain, on ? 0 : 1, .03); return set.mute; },
    volume(name, v) { set[name] = clamp(v); save(); if (ctx) ramp(bus[name].gain, set[name] ** 2, .05); },
    pause() { paused = true; ctx?.suspend(); }, resume() { paused = false; A.unlock(); },

    // ---------- effects
    /** opts: vol, rate, pan, at (object or point in the world), delay, bus, keep (do not move into the key of the music) */
    play(name, o = {}) {
      if (!ctx || (ctx.state !== 'running' && !given)) { decode(o.name || (groups[name] || [name])[0]); const L0 = sounds[(groups[name] || [name])[0]]; if (L0?.loop) { if (!loops.some(q => q.name === name)) loops.push({ name, o }); } else early = { name, o, t: performance.now() }; return null; } const g = groups[name] || (sounds[name] ? [name] : null); if (!g) { console.warn('no sound called ' + name); return null; }
      const now = ctx.currentTime + (o.delay || 0), n = o.name || pickOne(name), s = sounds[n]; if (!o.delay && now - (last[name] ?? -9) < .035) return null; last[name] = now;   // the same sound twice in one frame is only louder
      if (!s.b) { decode(n).then(b => { if (b && ctx.currentTime - now < .15) go(); }); return null; } return go();
      function go() {
        const src = ctx.createBufferSource(), v = ctx.createGain(), p = ctx.createStereoPanner?.(), lp = o.at ? ctx.createBiquadFilter() : null, t = Math.max(ctx.currentTime, now); src.buffer = s.b; const tune = s.note != null && !o.keep ? 2 ** (shift(s.note) / 12) : s.loop || o.semis != null ? 1 : 1 + (Math.random() - .5) * .04; src.playbackRate.value = (o.rate || 1) * tune * 2 ** ((o.semis || 0) / 12);
        const f = s.family, out = bus[o.bus || (f === 'ui' ? 'ui' : f === 'voice' ? 'voice' : f === 'nature' ? 'amb' : 'sfx')]; let q = src.connect(v); if (lp) q = q.connect(lp); if (s.wide && !o.at) widen(q, out, s.wide); if (p) q = q.connect(p); q.connect(out);
        const h = { src, name, at: o.at, stop(fade = .05) { moving.delete(h); try { v.gain.cancelScheduledValues(ctx.currentTime); v.gain.setTargetAtTime(0, ctx.currentTime, fade / 3); src.stop(ctx.currentTime + fade * 2); } catch { /* already over */ } }, vol(x) { o.vol = x; place(h, .05); }, place(k) { const w = o.at ? where(o.at) : { v: 1, pan: o.pan || 0 }, g = (o.vol ?? 1) * w.v; if (k) ramp(v.gain, g, k); else v.gain.value = g; if (p) k ? ramp(p.pan, w.pan, k) : p.pan.value = w.pan; if (lp) lp.frequency.value = 18000 / (1 + w.far * 5); } }; h.place(0);
        if (s.loop) { src.loop = true; src.loopStart = s.pad; src.loopEnd = s.pad + s.sec; v.gain.value = 0; h.place(.3); src.start(t, s.pad); if (o.at) moving.add(h); } else src.start(t, s.t0);
        const L = live.get(name) || []; L.push(h); live.set(name, L); if (L.length > (o.max || 5)) L.shift().stop(.03); src.onended = () => { const i = L.indexOf(h); if (i >= 0) L.splice(i, 1); moving.delete(h); }; h.time = t; return h;
      }
    },
    /** Each call within `hold` seconds goes one note up the scale of the music. The last two notes repeat at the top. */
    step(name, { hold = 1.4, ...o } = {}) { if (!ctx) return null; const c = climb[name] ||= { n: -1, t: -9 }, now = ctx.currentTime; c.n = now - c.t > hold ? 0 : c.n + 1; c.t = now; const g = groups[name], baked = g && sounds[g[0]].ladder, top = baked ? g.length - 1 : 7, i = c.n > top ? top - (c.n - top) % 2 : c.n; const h = baked ? A.play(name, { ...o, name: g[i] }) : A.play(name, { ...o, semis: PENTA[i % 5] + 12 * Math.floor(i / 5), name: g?.[0] }); return h && Object.assign(h, { step: i }); },
    /** Babble. The same word always sounds the same. pitch 1.3 = small creature, .75 = big one. Returns seconds. */
    say(text, { pitch = 1, speed = 1, vol = 1, at, onSyllable } = {}) {
      if (!ctx || !groups.say) return 0; A.hush(); const words = text.toLowerCase().match(/[a-z\u00c0-\uffff0-9]+|[.,!?]/g) || [], ask = /\?\s*$/.test(text), n = groups.say.length; let t = 0; const plan = [];
      for (const w of words) { if (/[.,!?]/.test(w)) { t += .16; continue; } for (let i = 0; i < Math.max(1, Math.round(w.length / 2.4)); i++) { const c = w.charCodeAt(i * 2 % w.length) * 7 + w.charCodeAt((i * 2 + 1) % w.length); plan.push([t, c % n, c]); t += .098; } t += .045; }
      plan.forEach(([q, i, c], k) => { const rise = ask && k > plan.length - 3 ? 1.12 + .1 * (k - plan.length + 2) : 1 - .06 * k / plan.length; A.play('say', { name: groups.say[i], rate: pitch * rise * (1 + (c % 5 - 2) * .025), delay: .02 + q / speed, vol, at, max: 60 }); }); if (onSyllable) plan.forEach(([q], k) => talk.push(setTimeout(() => onSyllable(k, plan.length), q / speed * 1000))); return t / speed;
    },
    /** the echo of a place: 'dry' 'room' 'open' 'cave' 'hall'. Music and buttons stay as they are */
    space(name = 'dry', amount) { place_ = name; if (!ctx || light) return; const P = SPACES[name]; if (!P) return ramp(bus.echo.gain, 0, .1); if (bus.verb?.kind !== name) { bus.verb?.disconnect(); const c = ctx.createConvolver(); c.normalize = false; c.kind = name; c.buffer = tail(...P); bus.echo.disconnect(); bus.echo.connect(c).connect(bus.master); bus.verb = c; } ramp(bus.echo.gain, amount ?? P[3], .1); },
    playing: name => live.get(name)?.length || 0,
    hush() { talk.splice(0).forEach(clearTimeout); [...live.get('say') || []].forEach(h => h.stop(.03)); },
    stop(name, fade = .3) { const i = loops.findIndex(q => q.name === name); if (i >= 0) loops.splice(i, 1); [...live.get(name) || []].forEach(h => h.stop(fade)); },

    // ---------- music
    /** Starts a mood, or changes to it on the next bar line. null fades the music out. Resolves to the start time. */
    async music(mood, { fade = .35, at = 'bar' } = {}) {
      if (!ctx) { want = mood; return 0; } const my = ++token; if (mood === null) { song?.end(ctx.currentTime, 1.2); song = null; return 0; } if (song?.mood === mood) return song.t0; const m = songs[mood]; if (!m) { console.warn('no music called ' + mood); return 0; }
      const L = m.order.filter(l => sounds[`${mood}_${l}`]), B = await Promise.all(L.map(l => decode(`${mood}_${l}`))); if (my !== token || B.includes(null)) return 0;
      const now = ctx.currentTime + .06, old = song, t0 = !old || at === 'now' ? now : A.nextTime(at); const layers = {}; L.forEach((l, i) => { const s = ctx.createBufferSource(), g = ctx.createGain(), d = sounds[`${mood}_${l}`]; s.buffer = B[i]; s.loop = true; s.loopStart = d.pad; s.loopEnd = d.pad + d.sec; g.gain.value = level(i, L.length); s.connect(g).connect(bus.music); if (d.wide) widen(g, bus.music, d.wide); s.start(t0, d.pad); layers[l] = { s, g, i }; });
      song = { mood, t0, ...m, bar: m.sec / m.bars, layers, end(t, f) { for (const q of Object.values(layers)) { q.g.gain.setTargetAtTime(0, t, f / 3); q.s.stop(t + f * 2); q.s.onended = () => { if (song?.mood !== mood) for (const l of L) { buf.delete(`${mood}_${l}`); delete sounds[`${mood}_${l}`].b; } }; } } }; old?.end(t0, fade); return t0;   // the old mood leaves memory
    },
    /** 0 calm (first layer only) to 1 (all layers). Layers come and go on the beat. */
    intensity(v) { heat = clamp(v); if (!song) return; const t = Math.max(A.nextTime('beat'), song.t0), n = Object.keys(song.layers).length; for (const q of Object.values(song.layers)) { q.g.gain.cancelScheduledValues(ctx.currentTime); q.g.gain.setTargetAtTime(level(q.i, n), t, .12); } },
    /** context time of the next 'beat' or 'bar' */
    nextTime(what = 'bar') { const now = ctx.currentTime + .05; if (!song || song.t0 > now) return Math.max(now, song?.t0 || 0); const u = what === 'beat' ? song.bar / song.beats : song.bar; return song.t0 + Math.ceil((now - song.t0) / u) * u; },
    /** For pictures that move with the music: { beat, bar, phase 0..1, pos in beats } or null */
    beat() { if (!song || !ctx) return null; const p = (ctx.currentTime - (ctx.outputLatency || 0) - song.t0) / (song.bar / song.beats); return p < 0 ? null : { pos: p % (song.bars * song.beats), beat: Math.floor(p) % song.beats, bar: Math.floor(p / song.beats) % song.bars, phase: p % 1 }; },
    /** music and ambience step back so something else is heard */
    duck(depth = .3, hold = .8, back = .7) { if (!ctx) return; const g = bus.duck.gain, t = ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(depth, t, .03); g.setTargetAtTime(1, t + hold, back / 3); },
    /** A short tune over the music: waits for the beat, moves to its key, ducks the rest */
    sting(name = 'win') { if (!ctx) return null; const t = song ? A.nextTime('beat') : ctx.currentTime, s = A.info(name); const g = bus.duck.gain; g.cancelScheduledValues(ctx.currentTime); g.setTargetAtTime(.16, Math.max(0, t - .05), .03); g.setTargetAtTime(1, t + s.sec * .8, .35); return A.play(name, { delay: Math.max(0, t - ctx.currentTime) }); },

    // ---------- place in the world
    /** camera = a three.js camera, or { x, y, z, rx, rz } with rx, rz pointing right */
    listen(cam) { const e = cam.matrixWorld?.elements; ear = e ? { x: e[12], y: e[13], z: e[14], rx: e[0], ry: e[1], rz: e[2] } : { y: 0, ry: 0, ...cam }; for (const h of moving) h.place(.05); },
    near: 9, far: 45,
    /** loudness of n bands from low to high, 0..1, for pictures */
    bands(n = 16) { if (!ctx) return null; if (!bus.look) { bus.look = ctx.createAnalyser(); bus.look.fftSize = 2048; bus.look.smoothingTimeConstant = .7; bus.master.connect(bus.look); } const d = bus.data ||= new Uint8Array(1024); bus.look.getByteFrequencyData(d); return Array.from({ length: n }, (_, i) => { const a = Math.floor(3 * 170 ** (i / n)), b = Math.max(a + 1, Math.floor(3 * 170 ** ((i + 1) / n))); let m = 0; for (let k = a; k < b; k++) m = Math.max(m, d[k]); return m / 255; }); },
    /** how much of a layer is heard now, 0..1 */
    heard: l => song?.layers[l]?.g.gain.value ?? 0,
    report() { const f = {}; let kb = 0, mb = 0; for (const s of Object.values(sounds)) { const k = s.mood ? 'music ' + s.mood : s.family, b = s.u.length * .75 / 1000; f[k] = (f[k] || 0) + b; kb += b; if (s.b) mb += s.b.length * s.b.numberOfChannels * 4 / 1e6; } return { kb: Math.round(kb), memoryMB: +mb.toFixed(1), families: Object.fromEntries(Object.entries(f).map(([k, v]) => [k, Math.round(v)])) }; },
    dispose() { token++; A.hush(); off.forEach(f => f()); if (!given) ctx?.close?.(); ctx = null; song = null; } };

  const talk = [], place = (h, k) => h.place(k), ramp = (p, v, k) => { const t = ctx.currentTime; p.cancelScheduledValues(t); p.setTargetAtTime(v, t, k); };
  const level = (i, n) => { if (!i) return 1; const k = clamp(heat * (n - 1) - i + 1); return k * k * (3 - 2 * k); }, minor = () => song && !song.scale.includes(4), shift = note => song ? ((song.root + (minor() ? 3 : 0) - note + 6) % 12 + 12) % 12 - 6 : 0;
  const pickOne = name => { const g = groups[name]; if (!g) return name; if (g.length < 2 || sounds[g[0]].ladder) return g[0]; let b = bags[name]; if (!b?.length) { b = bags[name] = [...g].sort(() => Math.random() - .5); if (b[b.length - 1] === bags[name + '!']) b.reverse(); } return bags[name + '!'] = b.pop(); };   // every variant once before one comes back
  const where = o => { const p = o.position || o.pos || o; if (!ear) return { v: 1, pan: 0, far: 0 }; const x = p.x - ear.x, y = (p.y || 0) - ear.y, z = p.z - ear.z, d = Math.hypot(x, y, z) || 1, k = clamp((d - A.near) / (A.far - A.near)); return { v: (1 - k) ** 2, pan: clamp((x * ear.rx + y * ear.ry + z * ear.rz) / d, -1, 1) * .8, far: k }; };
  // width: the same sound through 30 ms of soft noise, added left and taken away right. In mono the two cancel, so nothing is lost on a phone
  const SPACES = { room: [.45, 5000, .008, .22], open: [1.1, 3200, .06, .1], cave: [2.2, 2600, .035, .34], hall: [1.6, 5200, .028, .24] }, rand = seed => () => (seed = seed * 16807 % 2147483647) / 1073741823.5 - 1;
  const unit = d => { let e = 0; for (const x of d) e += x * x; e = 1 / Math.sqrt(e); for (let i = 0; i < d.length; i++) d[i] *= e; return d; }, high = (d, k) => { let l = 0; for (let i = 0; i < d.length; i++) { l += (d[i] - l) * k; d[i] -= l; } return d; }, low = (d, k) => { let l = 0; for (let i = 0; i < d.length; i++) d[i] = l += (d[i] - l) * k; return d; };
  const tail = (secs, tone, gap) => { const R = ctx.sampleRate, n = Math.round((secs * 1.1 + gap) * R), b = ctx.createBuffer(2, n, R); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c), r = rand(77 + c); for (let i = Math.round(gap * R); i < n; i++) { const t = i / R - gap; d[i] = r() * Math.exp(-6.9 * t / secs) * Math.min(1, t / .006 + .15); } let l = 0; for (let i = 0; i < n; i++) { const k = 1 - Math.exp(-6.283 * tone * (1 - .6 * i / n) / R); d[i] = l += (d[i] - l) * k; } unit(high(d, .03)); } return b; };   // darker and darker, as in a real place
  const widen = (from, to, w) => { if (light) return; if (!to.wide) { const R = ctx.sampleRate, n = Math.round(.03 * R), b = ctx.createBuffer(2, n, R), d = new Float32Array(n), r = rand(5); for (let i = 0; i < n; i++) d[i] = r() * Math.sin(Math.PI * Math.sqrt(i / n)) ** 2; unit(high(low(d, .75), .035)); b.copyToChannel(d, 0); b.copyToChannel(d.map(x => -x), 1); const c = to.wide = ctx.createConvolver(); c.normalize = false; c.buffer = b; c.connect(to); } const g = ctx.createGain(); g.gain.value = w; from.connect(g).connect(to.wide); };
  const wire = () => { const g = (to, v) => { const q = ctx.createGain(); q.gain.value = v; q.connect(to); return q; }, lim = ctx.createDynamicsCompressor(); lim.threshold.value = -4; lim.knee.value = 3; lim.ratio.value = 20; lim.attack.value = .002; lim.release.value = .12; lim.connect(g(ctx.destination, .816));   // the browser adds 1.77 dB of its own after this limiter (measured in Chrome), take it out again
    bus.master = g(lim, set.mute ? 0 : 1); bus.duck = g(bus.master, 1); bus.music = g(bus.duck, set.music ** 2); bus.amb = g(bus.duck, set.amb ** 2); for (const n of ['sfx', 'voice', 'ui']) bus[n] = g(bus.master, set[n] ** 2); bus.echo = ctx.createGain(); bus.echo.gain.value = 0; bus.sfx.connect(bus.echo); bus.voice.connect(bus.echo); if (place_ !== 'dry') A.space(place_); };
  if (given) wire(); else { const on = (t, e, f) => { t.addEventListener(e, f, { passive: true, capture: true }); off.push(() => t.removeEventListener(e, f, { capture: true })); }; for (const e of ['pointerup', 'touchend', 'click', 'keydown']) on(window, e, A.unlock); on(document, 'visibilitychange', () => { if (document.hidden) ctx?.suspend(); else A.unlock(); }); on(window, 'pagehide', () => ctx?.suspend()); }   // the listeners stay: iOS can stop the sound at any time, the next touch brings it back
  if (pack) A.add(pack); return A;
}
