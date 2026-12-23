/*
Site musical construit avec Strudel (https://strudel.cc).
Copyright (C) 2026. Licence GNU AGPL-3.0-or-later, voir le fichier LICENSE.
*/
(() => {
  const S = window.strudel, M = window.MORCEAU;
  const $ = (id) => document.getElementById(id);
  const TOUCH = matchMedia('(pointer: coarse)').matches;
  const IPHONE = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  const small = matchMedia('(max-width: 700px), (pointer: coarse) and (max-height: 500px)');
  const PISTES = M.blocs.map((b) => b.piste).filter(Boolean);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  let repl, ctx, gate, volume;
  let ready = false, playing = false, everPlayed = false;

  // ================================================================ état du jeu
  const blank = () => ({
    v: Object.fromEntries(Object.keys(M.valeurs).map((k) => [k, 0])),
    g: {},                    // grilles dessinées à la main : valeur -> { bars, steps, cells }
    mods: {},                 // outils ajoutés : piste -> [{ id, v }]
    out: Object.fromEntries(PISTES.map((p) => [p, true])), // pistes absentes : tout, au départ
    off: Object.fromEntries(M.ajouts.filter((a) => a.element).map((a) => [a.id, true])), // éléments de batterie absents
    mute: {},
    sl: Object.fromEntries(Object.entries(M.curseurs).map(([k, c]) => [k, c.depart])),
    // les parties du morceau ; le contenu de la partie choisie (cur) est ci-dessus, celui des autres dans body
    // au départ, une partie sans nom : c'est à toi de la créer
    parts: [{ kind: '', bars: 8, move: '', cut: false, debut: '', vers: '', body: null }],
    cur: 0,
    cle: 0, gamme: 0,         // tonalité : note de base et gamme
  });
  let state = blank();
  let hidden = new Set();     // pistes pas encore arrivées pendant "build"
  const history = [];
  const copy = (s) => structuredClone(s);
  const remember = () => { history.push(copy(state)); if (history.length > 100) history.shift(); };

  // ================================================================ curseurs
  // Strudel ne lit un curseur qu'au départ de chaque note. Pour que le filtre
  // s'entende aussi sur une note tenue, on suit les filtres qu'il règle.
  const sliders = Object.fromEntries(Object.keys(M.curseurs).map((k) => [k, { value: state.sl[k], recent: [] }]));
  const filters = new Set();
  const f32 = Math.fround;
  let evaluating = null;      // version du code en cours de lecture

  window.sliderWithID = (id) => {
    const sl = sliders[evaluating.sliderAt.get(+id.slice('slider_'.length))] ?? { value: 1, recent: [] };
    note(sl);
    return S.ref(() => sl.value);
  };
  function note(sl) {
    const now = performance.now();
    sl.recent = sl.recent.filter((r) => now - r.at < 1500);
    sl.recent.push({ v: f32(sl.value), at: now });
  }
  function followFilters() {
    const create = ctx.createBiquadFilter.bind(ctx);
    const native = Object.getOwnPropertyDescriptor(AudioParam.prototype, 'value');
    const sl = sliders.filtre;
    ctx.createBiquadFilter = () => {
      const node = create();
      const entry = { param: node.frequency, bound: false };
      filters.add(entry);
      Object.defineProperty(node.frequency, 'value', {
        configurable: true,
        get() { return native.get.call(this); },
        set(v) {
          const f = f32(v);
          entry.bound = f === f32(sl.value) || sl.recent.some((r) => r.v === f);
          this.cancelScheduledValues(0);
          native.set.call(this, entry.bound ? sl.value : v);
        },
      });
      return node;
    };
  }
  const format = (name, v) => (M.curseurs[name].pas === 1 ? String(Math.round(v)) : String(+v.toFixed(2)));

  // change un curseur tout de suite : son, code et dessin
  function setSlider(name, raw, keep = true) {
    const conf = M.curseurs[name], sl = sliders[name];
    const v = +format(name, Math.min(conf.max, Math.max(conf.min, raw)));
    if (keep) state.sl[name] = v;
    if (v !== sl.value) {
      sl.value = v;
      note(sl);
      if (name === 'filtre') for (const f of filters) if (f.bound) f.param.setTargetAtTime(v, ctx.currentTime, 0.012);
      if (name === 'tempo') {
        if (anchor) anchor = { cycle: position(ctx.currentTime), t: ctx.currentTime, cps: v / 240 };
        repl.setCps(v / 240);
      }
    }
    if (name === 'filtre') $('pfilter').value = toKnob(conf, v);
    const tok = tokens['~' + name];
    if (!tok) return;
    tok.input.value = toKnob(conf, v);
    tok.input.setAttribute('aria-valuetext', format(name, v));
    const part = tok.parts[0];
    if (part && tok.text !== format(name, v)) {
      tok.text = format(name, v);
      part.full = tok.text;
      if (!typing?.parts.includes(part)) part.node.data = tok.text;
    }
  }
  const toKnob = (c, v) => (c.log ? Math.log(v / c.min) / Math.log(c.max / c.min) : (v - c.min) / (c.max - c.min));
  const fromKnob = (c, x) => (c.log ? c.min * (c.max / c.min) ** x : c.min + (c.max - c.min) * x);

  // mouvement automatique du filtre (touche F, build)
  let glide = null;
  function glideFilter(to, seconds) {
    clearInterval(glide);
    const conf = M.curseurs.filtre, from = toKnob(conf, sliders.filtre.value), end = toKnob(conf, to), t0 = performance.now();
    glide = setInterval(() => {
      const k = Math.min(1, (performance.now() - t0) / 1000 / seconds);
      setSlider('filtre', fromKnob(conf, from + (end - from) * k), false);
      if (k === 1) { clearInterval(glide); glide = null; }
    }, 20);
  }

  // ================================================================ le code
  // Une "version" = un texte de code exact, son motif, et la place des notes dedans.
  function buildVersion({ mute = state.mute } = {}) {
    const absent = new Set([...hidden, ...PISTES.filter((p) => state.out[p])]);
    const ver = { code: '', at: new Map(), texts: {}, sliderAt: new Map(), mute: { ...mute }, tracks: {}, hidden: absent, els: null };
    for (const bloc of M.blocs) {
      if (absent.has(bloc.piste) || (bloc.fx && (hidden.size || absent.size === PISTES.length || !hasFx(part())))) continue;
      if (ver.code) ver.code += '\n';
      for (const line of bloc.lignes) {
        if (split(line).some((p) => state.off[p.id] || (p.kind === '&' && !fxText(p.name, mute)))) continue;
        const mods = split(line).find((p) => p.kind === '+');
        if (mods && !state.mods[mods.name]?.length) { ver.at.set(mods.id, ver.code.length); ver.texts[mods.id] = ''; continue; }
        for (const p of split(line)) {
          const text = p.id ? textOf(p, mute) : p.text;
          if (p.id) {
            ver.texts[p.id] = text;
            ver.at.set(p.id, ver.code.length);
            if (p.kind === '~') ver.sliderAt.set(ver.code.length, p.name);
          }
          ver.code += text;
        }
        ver.code += '\n';
      }
    }
    ver.empty = absent.size === PISTES.length;
    if (ver.empty) ver.code += '\nsilence\n';
    return ver;
  }
  // découpe une ligne en texte simple, valeurs {…} et motifs "…"
  const cache = new Map();
  let fixed = 0;
  function split(line) {
    if (!cache.has(line)) {
      cache.set(line, line.split(/(\{[~@+=&]?\w+\}|"[^"]*")/).filter(Boolean).map((s) => {
        const m = s.match(/^\{([~@+=&]?)(\w+)\}$/);
        if (m) return { id: m[1] + m[2] + (m[1] === '=' ? fixed++ : ''), kind: m[1], name: m[2] };
        if (s[0] === '"') return { id: 'fixe' + fixed++, kind: '"', text: s };
        return { text: s };
      }));
    }
    return cache.get(line);
  }
  function textOf(p, mute) {
    if (p.kind === '~') return format(p.name, sliders[p.name].value);
    if (p.kind === '@') return (mute[p.name] ? '_' : '') + p.name;
    if (p.kind === '"') return p.text;
    if (p.kind === '+') return state.mods[p.name].map(modText).join('');
    if (p.kind === '=') return keyText(p.name);
    if (p.kind === '&') return fxText(p.name, mute);
    return valueText(p.name);
  }

  // les transitions d'une partie : souffle et roulement montent vers la fin, l'impact marque l'arrivée
  const hasFx = (p) => !!(p.debut || p.vers);
  function fxText(name, mute = {}) {
    const p = part(), n = barsOf(p);
    if (name === 'nom') return (mute.fx ? '_' : '') + 'fx';
    if (name === 'impact') return p.debut && `s("${n > 1 ? `<impact ~!${n - 1}>` : 'impact'}").gain(.9)`;
    if (p.vers !== name && p.vers !== 'tout') return '';
    const free = p.cut ? n - 1 : n, long = n >= 8 ? 4 : n >= 4 ? 2 : 1, start = free - long; // durée de la montée, en mesures
    const when = [start && `0!${start}`, `1!${long}`, n - free && `0!${n - free}`].filter(Boolean).join(' ');
    const end = `${start % long ? `.late(${start % long})` : ''}.mask("<${when}>")`;
    if (name === 'souffle') return `s("white*16").hpf(saw.rangex(300, 9000).slow(${long})).gain(saw.range(.03, .4).slow(${long})).release(.05)${end}`;
    return `s("${{ 1: '[cp*4 cp*8]', 2: '<cp*8 cp*16>', 4: '<cp*4 cp*8 cp*16 cp*32>' }[long]}").n(1).gain(saw.range(.12, .6).slow(${long}))${end}`;
  }
  const keyText = (name) => {
    const base = M.bases[state.cle];
    return name === 'hauteur' ? String(base.hauteur) : `"${base[name]}:${M.gammes[state.gamme].code}"`;
  };
  const valueText = (id) => (state.g[id] ? gridText(id, state.g[id]) : M.valeurs[id][state.v[id]][0]);
  const modText = ({ id, v }) => M.outils[id].code.replace('#', M.outils[id].v?.[v] ?? '');

  // ---------------------------------------------------------------- lecture
  // Les versions s'enchaînent sur une frise : chacune prend la main au début d'une mesure.
  let timeline = [];          // [{ from, ver }]
  let later = [];             // affichages à faire à une mesure donnée : [{ at, run }]
  let dropBar = null;         // mesure de silence du drop en cours
  let chain = Promise.resolve();

  const entryAt = (cycle) => {
    for (let i = timeline.length - 1; i > 0; i--) if (timeline[i].from <= cycle) return timeline[i];
    return timeline[0];
  };
  let mix;
  function makeMix() {
    mix = new S.Pattern((st) => st.span.spanCycles.flatMap((span) => {
      const entry = entryAt(Math.floor(span.begin.valueOf())), { ver } = entry;
      return (entry.pat ??= ver.pattern.late(entry.origin)).query(st.setSpan(span)).map((h) => {
        h.context = { ...h.context, ver };
        return h;
      });
    }));
  }
  async function evaluate(ver) {
    evaluating = ver;
    const ok = await repl.evaluate(ver.code, false);
    if (!ok || !ver.pattern) return false;
    ver.locations = repl.state.miniLocations;
    return true;
  }
  const nextBar = () => (playing ? Math.floor(repl.scheduler.lastEnd + 1e-6) + 1 : 0);

  function place(ver, from, start = origin) {
    timeline = timeline.filter((e) => e.from < from);
    timeline.push({ from, ver, origin: start });
    const heard = playing ? Math.floor(position()) - 3 : 0;
    while (timeline.length > 1 && timeline[1].from <= heard) timeline.shift();
    later = later.filter((l) => l.at < from);
    for (const c of Object.values(cards)) for (const k of c.cache.keys()) if (k >= from) c.cache.delete(k);
  }
  // applique l'état actuel : le code s'écrit maintenant, le son change à la mesure suivante
  function commit() {
    chain = chain.then(async () => {
      const ver = buildVersion(), mine = state.cur;
      const ok = await evaluate(ver);
      if (state.cur !== mine) return void commit(); // la partie a changé entre-temps
      if (!ok) { // on garde le dernier son qui marchait
        const last = history.pop();
        if (last) state = last;
        return;
      }
      let from = nextBar();
      if (dropBar !== null && from <= dropBar) from = dropBar + 1;
      if (jump || !playing) {
        if (jump) { stopMove(); jump = false; }
        startPart(from);
        place(ver, from);
        if (playing) later.push({ at: from, run: startMove });
      } else if (seg.hold && from >= seg.end) return show(ver); // la suite est déjà lancée : ce sera pour la prochaine fois
      else {
        place(ver, from);
        if (from <= seg.end) seg.ready = seg.hold = false;
      }
      show(ver, playing);
    }).catch((e) => console.warn(e));
    return chain;
  }

  // ================================================================ parties du morceau
  const BODY = ['v', 'g', 'mods', 'out', 'off', 'mute'];
  let origin = 0;             // mesure où la partie en cours a commencé
  let seg = { from: 0, end: 8, ready: false, hold: false }; // passage en cours de cette partie
  let jump = false;           // on vient de choisir une autre partie
  let chaining = false;       // les parties s'enchaînent
  const part = () => state.parts[state.cur];
  const fresh = () => !part().kind; // aucune partie créée pour l'instant
  const bodyOf = (i) => (i === state.cur ? Object.fromEntries(BODY.map((k) => [k, state[k]])) : state.parts[i].body);
  const kindOf = (p) => M.parties.find((k) => k.id === p.kind);
  function partName(i) {
    const same = state.parts.filter((p) => p.kind === state.parts[i].kind);
    return kindOf(state.parts[i]).nom + (same.length > 1 ? ' ' + (same.indexOf(state.parts[i]) + 1) : '');
  }
  const barsOf = (p) => Math.max(p.bars, p.cut ? 2 : 1);
  function load(i) {
    part().body = copy(bodyOf(state.cur));
    state.cur = i;
    Object.assign(state, copy(part().body));
    part().body = null;
  }
  function startPart(from) {
    origin = from;
    seg = { from, end: from + barsOf(part()), ready: false, hold: false };
  }
  // version du code d'une autre partie, sans quitter celle qui joue
  function versionOf(i, opts) {
    const keep = state;
    state = { ...state, ...bodyOf(i), cur: i };
    try { return buildVersion(opts); } finally { state = keep; }
  }
  const silent = Object.fromEntries([...PISTES, 'fx'].map((p) => [p, true]));

  // prépare la fin du passage : la suite, la coupure ou l'arrêt
  function prepare() {
    const mine = seg;
    seg.ready = true;
    chain = chain.then(async () => {
      if (seg !== mine || !mine.ready || !playing) return;
      if (nextBar() > mine.end) mine.end = nextBar();
      const target = chaining ? (state.cur + 1) % state.parts.length : state.cur;
      const last = chaining && rec && target === 0;
      const { cut } = part(), end = mine.end;
      // un drop a pu décaler la fin : les transitions se recalent sur le nouveau départ
      const slip = target === state.cur && hasFx(part()) && (end - origin) % barsOf(part()) !== 0;
      const off = cut || last ? versionOf(state.cur, { mute: silent }) : null;
      const next = !last && (cut || slip || target !== state.cur) ? versionOf(target) : null;
      if ((off && !(await evaluate(off))) || (next && !(await evaluate(next)))) return;
      if (seg !== mine || !mine.ready || !playing) return;
      if (cut && nextBar() < end) { place(off, end - 1); timeline.at(-1).cut = true; }
      if (last) { // la prise s'arrête seule, une fois l'écho retombé
        mine.hold = true;
        place(off, end);
        later.push({ at: end + 1, run: stop });
        return;
      }
      if (target !== state.cur) { mine.hold = true; place(next, end, end); } else if (next) place(next, end, slip ? end : origin);
      later.push({ at: end, run: () => {
        stopMove();
        if (target !== state.cur) { load(target); startPart(end); show(next); }
        else {
          if (slip) origin = end;
          seg = { from: end, end: end + barsOf(part()), ready: false, hold: false };
        }
        startMove();
        drawSong();
      } });
    }).catch((e) => console.warn(e));
  }
  // la suite a changé (ordre, durée…) : on oublie ce qui était préparé
  function replan() {
    if (!playing) return;
    chain = chain.then(() => {
      if (jump) return;
      const now = nextBar(), n = barsOf(part());
      const end = seg.from + n * Math.max(1, Math.ceil((now - seg.from) / n));
      if (now <= seg.end) {
        timeline = timeline.filter((e, i) => i === 0 || (e.cut && e.from >= now ? false : e.from < seg.end || (dropBar !== null && e.from <= dropBar + 1)));
        if (timeline.at(-1).cut) commit(); // on était dans le silence : le son revient
        later = later.filter((l) => l.at < seg.end || (dropBar !== null && l.at <= dropBar + 1));
        for (const c of Object.values(cards)) c.cache.clear();
      }
      seg = { from: seg.from, end, ready: false, hold: false };
      drawSong();
    });
  }
  // mouvement du filtre pendant la partie
  let moving = false;
  function startMove() {
    const { move } = part();
    if (!move || building || held !== null) return;
    const { min, max } = M.curseurs.filtre, target = state.sl.filtre, time = ((seg.end - seg.from) * 240) / sliders.tempo.value;
    moving = true;
    if (move === 'ouvre') { setSlider('filtre', min, false); glideFilter(target < 1500 ? Math.min(max, 3000) : target, time); }
    else glideFilter(min, time);
  }
  function stopMove() {
    if (!moving) return;
    moving = false;
    if (held !== null) return;
    clearInterval(glide); glide = null;
    setSlider('filtre', state.sl.filtre);
  }

  // choisit une partie : elle prend la main à la mesure suivante et tourne en boucle
  function goTo(i, keep = false) {
    if (!ready || !everPlayed) return;
    endBuild();
    if (!keep) chaining = false;
    if (i !== state.cur) { load(i); jump = true; commit(); } else replan();
    drawSong();
  }
  // on ne modifie pas une partie qui va s'en aller : elle tourne en boucle le temps d'y travailler
  function stay() {
    if (!chaining) return;
    chaining = false;
    replan();
    drawSong();
    say(`${partName(state.cur)} en boucle`);
  }
  function toggleChain() {
    if (!ready || !everPlayed) return;
    if (state.parts.length < 2) { if (panel !== 'ajout') openPart('ajout'); return undefined; }
    done('chain');
    endBuild();
    chaining = !chaining;
    if (playing) replan(); else if (chaining) play();
    drawSong();
  }
  const owns = (b, a) => (a.element ? !b.out.drums && !b.off[a.id] : !b.out[a.id]);
  const weight = (b) => M.ajouts.filter((a) => (a.element ? !b.out.drums && !b.off[a.id] : !b.out[a.id])).length;
  function addPart(kind) {
    const k = M.parties.find((x) => x.id === kind);
    $('notice').hidden = true;
    if (fresh()) { // la première partie : elle garde les sons déjà posés
      setPart({ kind, bars: k.mesures, move: k.filtre ?? '', cut: !!k.coupure, debut: k.debut ?? '', vers: k.vers ?? '' });
      return closePart();
    }
    remember();
    endBuild();
    const all = state.parts.map((_, i) => bodyOf(i));
    const source = all.reduce((a, b) => (weight(b) > weight(a) ? b : a), all[state.cur]);
    let body = copy(source);
    body.mute = {};
    for (const a of M.ajouts) {
      const was = a.element ? !body.out.drums && !body.off[a.id] : !body.out[a.id];
      const on = (was && (!k.garde || k.garde.includes(family(a.id))) && !k.sans?.includes(family(a.id))) || (k.plus?.includes(a.id) && all.some((b) => owns(b, a)));
      if (on && !was) { // il revient d'une autre partie, avec ses notes
        const from = all.find((b) => owns(b, a));
        for (const id of M.choix[a.id].slice(1)) { body.v[id] = from.v[id]; if (from.g[id]) body.g[id] = copy(from.g[id]); else delete body.g[id]; }
      }
      a.on = !!on;
    }
    // tout serait retiré : on garde les sons tels quels plutôt que du vide
    if (kind !== 'libre' && !M.ajouts.some((a) => a.on)) for (const a of M.ajouts) a.on = owns(source, a);
    for (const a of M.ajouts) {
      if (a.element) { if (a.on) delete body.off[a.id]; else body.off[a.id] = true; }
      else if (a.on) delete body.out[a.id]; else body.out[a.id] = true;
    }
    if (M.ajouts.some((a) => a.element && a.on)) delete body.out.drums; else body.out.drums = true;
    if (kind === 'libre') Object.assign(body, { g: {}, mods: {} });
    const at = state.cur + 1;
    state.parts.splice(at, 0, { kind, bars: k.mesures, move: k.filtre ?? '', cut: !!k.coupure, debut: k.debut ?? '', vers: k.vers ?? '', body });
    closePart();
    goTo(at);
    done('part');
  }
  function copyPart() {
    remember();
    state.parts.splice(state.cur + 1, 0, { ...part(), body: copy(bodyOf(state.cur)) });
    goTo(state.cur + 1);
  }
  function removePart() {
    if (state.parts.length < 2) return;
    remember();
    endBuild();
    const gone = state.cur;
    load(gone ? gone - 1 : 1);
    state.parts.splice(gone, 1);
    if (!gone) state.cur = 0;
    if (state.parts.length < 2) chaining = false;
    jump = true;
    commit();
    closePart();
  }
  function movePart(by) {
    const to = state.cur + by;
    if (to < 0 || to >= state.parts.length) return;
    remember();
    state.parts.splice(to, 0, ...state.parts.splice(state.cur, 1));
    state.cur = to;
    replan();
    drawSong();
  }
  function setPart(props) {
    remember();
    const had = hasFx(part());
    Object.assign(part(), props);
    stopMove();
    replan();
    if (had || hasFx(part())) { // leur code dépend de la durée de la partie
      if ('bars' in props && playing) chain = chain.then(() => { if (!jump) origin = seg.from; });
      commit();
    }
    drawSong();
  }

  // ---------------------------------------------------------------- à l'écran
  let panel = null;           // null, 'ajout', 'partie', 'style' ou 'mix'
  let sliding = false;        // un curseur du panneau est tenu : on ne le redessine pas
  for (const end of ['pointerup', 'pointercancel']) addEventListener(end, () => { sliding = false; });
  function openPart(which) { if (phone && open) closeTrack(); panel = panel === which ? null : which; drawSong(); if (phone) sizeCards(); }
  function closePart() { panel = null; drawSong(); if (phone) sizeCards(); }
  let count = '';
  function drawCount() {
    const now = playing && anchor ? Math.min(seg.end - seg.from, Math.max(1, Math.floor(position() - seg.from) + 1)) : 0;
    const text = now ? `${now}/${seg.end - seg.from}` : `${barsOf(part())}`;
    const box = $('strip').querySelector('.count');
    if (box && (text !== count || !box.textContent)) box.textContent = count = text;
  }
  function drawSong() {
    const focus = $('song').contains(document.activeElement) && document.activeElement.dataset.k;
    const chip = (label, act, on, k, extra) => {
      const b = tap(label, act);
      if (on !== null) b.setAttribute('aria-pressed', !!on);
      b.dataset.k = k;
      return Object.assign(b, extra);
    };
    const old = $('strip').querySelector('.scroll'), left = old?.scrollLeft ?? 0;
    const scroll = el('div', { className: 'scroll' });
    if (!fresh()) state.parts.forEach((p, i) => {
      const on = i === state.cur;
      scroll.append(chip(on ? [partName(i) + ' ', el('span', { className: 'count' })] : partName(i), () => { closePart(); goTo(i); }, on, 'p' + i));
      if (on) scroll.append(chip('options', () => { stay(); openPart('partie'); }, panel === 'partie', 'regler', { className: 'tune' }));
    });
    const label = fresh() ? '+ crée ta première partie' : state.parts.length > 1 ? '+' : '+ partie';
    scroll.append(chip(label, () => openPart('ajout'), panel === 'ajout', 'plus', { id: 'add-part', className: fresh() ? 'first' : '', ariaLabel: fresh() ? null : 'ajouter une partie' }));
    $('strip').replaceChildren(scroll, ...(state.parts.length < 2 ? [] : [chip('enchaîne', toggleChain, chaining, 'chain', { id: 'chain' })]));
    count = '';
    drawCount();
    scroll.scrollLeft = left;
    const cur = scroll.querySelector('[aria-pressed=true]');
    if (cur && !focus) scroll.scrollLeft = Math.max(0, cur.offsetLeft - scroll.offsetLeft - 40);
    document.body.classList.toggle('parting', !!panel);
    $('part').hidden = !panel;
    if (panel === 'ajout') {
      $('part').replaceChildren(el('div', { className: 'head' }, el('b', { textContent: fresh() ? 'par quoi tu commences ?' : 'la suite' }), tap('fermer', closePart)),
        el('div', { className: 'kinds' }, ...M.parties.map((k) => Object.assign(tap(k.nom, () => addPart(k.id)), { title: k.aide }))));
    } else if (panel === 'style') {
      $('part').replaceChildren(el('div', { className: 'head' }, el('b', { textContent: 'style' }), tap('fermer', closePart)),
        el('div', { className: 'kinds' }, ...M.styles.map((st) => chip(st.nom, () => applyStyle(st.id), lastStyle === st.id, 'style-' + st.id))));
    } else if (panel === 'choix') {
      if (!present(sound)) return closePart();
      if (!sliding) $('part').replaceChildren(el('div', { className: 'head' }, el('b', { textContent: M.choix[sound.id][0] }), el('div', { className: 'pair' },
        tap('retirer', () => { removeSound(sound); closePart(); }), tap('manuel', () => drawSound(sound)), tap('c’est bon', closePart, 'ok'))), ...choiceParts(sound));
    } else if (panel === 'mix') {
      if (!sliding) $('part').replaceChildren(...mixParts(chip));
    } else if (panel === 'partie') {
      const p = part(), row = (label, ...kids) => el('div', { className: 'row' }, el('b', { textContent: label }), ...kids);
      const pick1 = (key, opts) => opts.map(([v, label]) => chip(label, () => { setPart({ [key]: v }); if (v && (key === 'debut' || key === 'vers')) previewFx(v); }, p[key] === v, key + v));
      const side = (label, act, off) => Object.assign(tap(label, act), { disabled: off });
      $('part').replaceChildren(el('div', { className: 'head' }, el('b', { textContent: partName(state.cur) }), tap('fermer', closePart)),
        row('durée', ...pick1('bars', [1, 2, 4, 8, 16, 32].map((n) => [n, String(n)])), el('span', { textContent: `mesures, ${Math.round((barsOf(p) * 240) / sliders.tempo.value)} s` })),
        row('au début', ...pick1('debut', [['', 'rien'], ['impact', 'impact']])),
        row('vers la fin', ...pick1('vers', [['', 'rien'], ['souffle', 'souffle'], ['roulement', 'roulement'], ['tout', 'les deux']])),
        row('le son', ...pick1('move', [['', 'reste'], ['ouvre', 's’ouvre'], ['ferme', 'se ferme']])),
        row('à la fin', ...pick1('cut', [[false, 'continue'], [true, 'silence']])),
        row('place', side('← avant', () => movePart(-1), state.cur === 0), side('après →', () => movePart(1), state.cur === state.parts.length - 1)),
        row('nom', ...pick1('kind', M.parties.map((k) => [k.id, k.nom]))),
        row('partie', tap('copie', copyPart), side('supprime', removePart, state.parts.length < 2)));
    }
    if (focus) $('song').querySelector(`[data-k="${focus}"]`)?.focus();
    coach();
  }

  // ---------------------------------------------------------------- choisir un son
  let sound = null;           // le son qu'on est en train de choisir
  const present = (a) => (a.element ? !state.out.drums && !state.off[a.id] : !state.out[a.id]);
  function chooseSound(a) {
    if (phone) return openTrack(trackFor(a), a);
    stay();
    sound = a;
    panel = 'choix';
    drawSong();
  }
  // un son ajouté arrive vide : c'est à la personne de dessiner
  const notesId = (a) => M.choix[a.id][2];
  const isBlank = (g) => !!g && g.cells.every((row) => row.every((c) => !c.length));
  function emptySound(a) {
    state.g[notesId(a)] = { bars: 1, steps: 16, cells: [Array.from({ length: 16 }, () => [])] };
    if (a.id === 'arp') state.v.vitesse = M.valeurs.vitesse.findIndex(([, nom]) => nom === 'posée'); // on entend ce qu'on dessine
    if (a.comme) { // un autre son que l'original, pour bien les distinguer
      const id = M.choix[a.id][1], n = M.valeurs[id].length;
      state.v[id] = (state.v[M.choix[a.comme][1]] + a.rang) % n;
    }
    if (!a.element || state.out.drums) delete state.mods[trackFor(a)];
  }
  // un style ou une surprise remplit les sons restés vides
  function fillBlanks(b) {
    for (const a of M.ajouts) if (isBlank(b.g[notesId(a)]) || !(a.element ? !b.out.drums && !b.off[a.id] : !b.out[a.id])) delete b.g[notesId(a)];
  }
  // ouvre la grille d'un son
  function drawSound(a) {
    const piste = trackFor(a);
    if (phone) return openTrack(piste, a);
    if (panel) closePart();
    sound = a;
    if (open !== piste) openEditor(piste); else refreshEditor();
    chain = chain.then(() => { if (open === piste) { sizeCards(); blocks[piste].scrollIntoView({ block: 'nearest' }); } });
  }
  // un geste sur un son : absent, on l'ajoute et on le dessine
  function touchSound(a, again) {
    const was = isOn(a);
    if (was && again) return drawSound(a);
    const added = !present(a) && state.off[a.id] !== 'pause';
    toggleSound(a, added);
    drawPad();
    if (added && present(a)) drawSound(a); else if (was && panel === 'choix' && sound === a) closePart();
  }
  function removeSound(a) {
    if (!a.element) return removeTrack(a.id);
    change(() => {
      state.off[a.id] = true;
      delete state.g[a.id];
      if (M.ajouts.every((x) => !x.element || state.off[x.id])) state.out.drums = true;
    });
  }
  function pickValue(id, i) {
    change(() => { done('change'); delete state.g[id]; state.v[id] = i; });
    if (M.choix[sound.id][1] === id) preview(sound);
    if (!playing) play();
    if (phone) drawTrack(); else drawSong();
  }
  // fait entendre le son tout de suite, sans attendre la mesure suivante
  function preview(a) {
    if (!playing || !gate) return;
    const text = valueText(M.choix[a.id][1]).replace(/"/g, ''), base = M.bases[state.cle], vol = sliders['v_' + a.id].value;
    const drum = { kick: 'bd', clap: 'cp', charley: 'hh', shaker: 'sh' }[a.id];
    const notes = drum ? [{ s: drum, n: +text, gain: 0.9 }]
      : a.id === 'chops' ? [{ s: text, note: base.hauteur, begin: 0, end: 0.25, gain: 0.8 }]
        : text.split(',').map((s) => ({ s, note: base.hauteur + (family(a.id) === 'bassline' ? -3 : 33), gain: 0.7, cutoff: Math.max(1200, sliders.filtre.value), release: 0.1 }));
    for (const n of notes) Promise.resolve(S.superdough({ ...n, postgain: vol }, ctx.currentTime + 0.03, 0.25)).catch((e) => console.warn(e));
  }
  function previewFx(kind) {
    if (!playing) return;
    const hit = (value, at) => Promise.resolve(S.superdough({ ...value, postgain: sliders.v_fx.value }, ctx.currentTime + 0.03 + at, 0.09)).catch((e) => console.warn(e));
    if (kind === 'impact') return hit({ s: 'impact', gain: 0.9 }, 0);
    for (let i = 0; i < 16; i++) {
      if (kind !== 'roulement') hit({ s: 'white', gain: 0.03 + i * 0.024, hcutoff: 300 * 30 ** (i / 16), release: 0.05 }, i * 0.09);
      if (kind !== 'souffle') hit({ s: 'cp', n: 1, gain: 0.12 + i * 0.03 }, i * 0.09);
    }
  }
  // les choix d'un son, tous visibles
  function choiceParts(a) {
    const [, first, second, ...others] = M.choix[a.id];
    const list = (id, title) => [el('h3', { textContent: title }), el('div', { className: 'options' }, ...M.valeurs[id].map(([, nom], i) => {
      const b = tap(nom, () => pickValue(id, i));
      b.setAttribute('aria-pressed', !state.g[id] && state.v[id] === i);
      return b;
    }), ...(state.g[id] && !isBlank(state.g[id]) ? [Object.assign(tap('dessiné par toi', () => {}), { ariaPressed: 'true' })] : []))];
    return [
      ...list(first, 'son'),
      el('h3', { textContent: 'réglages' }),
      el('div', { className: 'values' }, ...others.map((id) => {
        const opts = M.valeurs[id], next = (by) => { nextValue(id, by); if (!phone) drawSong(); };
        const back = tap('‹', () => next(-1));
        back.setAttribute('aria-label', 'revient au précédent');
        return el('div', { className: 'pair' }, tap([el('b', { textContent: M.noms[id] }), el('span', { textContent: opts[state.v[id]][1] }), el('i', { textContent: `${state.v[id] + 1}/${opts.length}` })], () => next(1)), back);
      }), knob('v_' + a.id, 'volume')),
      ...list(second, a.element || a.id === 'chops' ? 'rythmes tout prêts' : 'notes toutes prêtes'),
    ];
  }

  // un curseur avec son nom, utilisable partout
  function knob(name, label) {
    const c = M.curseurs[name], input = el('input', { type: 'range', min: 0, max: 1, step: 'any' });
    input.value = toKnob(c, sliders[name].value);
    input.setAttribute('aria-label', label);
    input.addEventListener('pointerdown', () => { sliding = true; });
    input.addEventListener('input', () => {
      if (performance.now() - lastMove > 500) remember();
      lastMove = performance.now();
      setSlider(name, fromKnob(c, +input.value));
    });
    return el('div', { className: 'knob' }, el('b', { textContent: label }), input);
  }
  function mixParts(chip) {
    const row = (label, ...kids) => el('div', { className: 'row' }, el('b', { textContent: label }), ...kids);
    const set = (key, i) => change(() => { state[key] = i; });
    const here = M.ajouts.filter((a) => state.parts.some((_, i) => { const b = bodyOf(i); return a.element ? !b.out.drums && !b.off[a.id] : !b.out[a.id]; }));
    return [
      el('div', { className: 'head' }, el('b', { textContent: 'mix' }), tap('fermer', closePart)),
      ...(here.length ? here.map((a) => knob('v_' + a.id, a.nom)) : [el('span', { textContent: 'ajoute d’abord un son' })]),
      ...(state.parts.some(hasFx) ? [knob('v_fx', 'transitions')] : []),
      el('hr'),
      knob('tempo', 'tempo'), knob('espace', 'réverb'), knob('crasse', 'saturation'),
      row('humeur', ...M.gammes.map((g, i) => chip(g.nom, () => { set('gamme', i); drawSong(); }, state.gamme === i, 'gamme' + i))),
      row('note', ...M.bases.map((b, i) => chip(b.nom, () => { set('cle', i); drawSong(); }, state.cle === i, 'cle' + i))),
      ...(phone ? [el('a', { href: $('source').href, target: '_blank', rel: 'noopener', textContent: 'code source' })] : []),
    ];
  }

  // ================================================================ gestes
  function change(fn) {
    if (!ready || !everPlayed) return;
    remember();
    fn();
    commit();
  }
  const nextValue = (id, by = 1) => change(() => { done('change'); delete state.off[id]; delete state.g[id]; state.v[id] = (state.v[id] + by + M.valeurs[id].length) % M.valeurs[id].length; });
  function toggleTrack(name, empty) {
    if (hidden.has(name)) return;
    if (state.out[name]) return change(() => { if (empty) emptySound(empty); delete state.out[name]; delete state.mute[name]; });
    change(() => { state.mute[name] = !state.mute[name]; });
  }
  // ajoute ou retire un son
  const isOn = ({ id, element }) => (element ? !state.out.drums && !state.off[id] && !state.mute.drums : !state.out[id] && !state.mute[id]);
  function toggleSound(a, empty = false) {
    if (building) endBuild();
    if (!a.element) return toggleTrack(a.id, empty && a);
    change(() => {
      if (empty) emptySound(a);
      if (isOn(a)) {
        state.off[a.id] = 'pause'; // il reviendra tel quel
        if (M.ajouts.every((x) => !x.element || state.off[x.id])) state.out.drums = true;
      } else {
        delete state.off[a.id]; delete state.out.drums; delete state.mute.drums;
      }
    });
  }
  const copies = () => Object.fromEntries(M.ajouts.filter((a) => a.comme).map((a) => [a.id, true]));
  const nothing = () => PISTES.every((p) => state.out[p]);

  function shuffle() {
    change(() => {
      if (fresh()) part().kind = 'trame';
      if (nothing()) { state.out = { ...copies(), arp: true, chops: true, lead: true }; state.off = { clap: true, shaker: true }; }
      fillBlanks(state);
      // on ne touche pas aux mélodies dessinées à la main
      const idle = new Set(M.ajouts.filter((a) => a.comme && !present(a)).flatMap((a) => M.choix[a.id].slice(1)));
      const ids = Object.keys(M.valeurs).filter((id) => !state.g[id] && !idle.has(id)).sort(() => Math.random() - 0.5);
      for (const id of ids.slice(0, 5 + Math.floor(Math.random() * 4))) {
        const n = M.valeurs[id].length;
        state.v[id] = (state.v[id] + 1 + Math.floor(Math.random() * (n - 1))) % n;
      }
      // et un outil de plus ou de moins quelque part
      const piste = pick(PISTES.filter((p) => !state.out[p])), mods = state.mods[piste] ?? [];
      if (mods.length > 1) state.mods[piste] = mods.filter((_, i) => i !== Math.floor(Math.random() * mods.length));
      else {
        const id = pick(toolsOf(piste).filter((t) => !mods.some((m) => m.id === t)));
        state.mods[piste] = [...mods, { id, v: Math.floor(Math.random() * (M.outils[id].v?.length ?? 1)) }];
      }
    });
  }
  // un style : sons, notes et réglages d'un coup ; deux fois le même style ne donne pas la même chose
  let lastStyle = null;
  function applyStyle(id) {
    const st = M.styles.find((x) => x.id === id), one = (x) => (Array.isArray(x) ? pick(x) : x);
    lastStyle = id;
    endBuild();
    change(() => {
      if (fresh()) part().kind = 'trame';
      const v = Object.fromEntries(Object.entries(st.v).map(([k, x]) => [k, one(x)])), mods = {};
      for (const [piste, list] of Object.entries(st.outils)) { const m = pick(list); if (m) mods[piste] = [{ id: m[0], v: m[1] }]; }
      const alone = state.parts.length === 1;
      state.parts.forEach((_, i) => { // les notes dessinées à la main restent
        const b = bodyOf(i);
        Object.assign(b.v, v);
        const old = i === state.cur ? state : state.parts[i].body;
        old.mods = copy(mods);
        fillBlanks(old);
      });
      if (alone) {
        const on = (a) => st.sons.includes(a.id);
        state.off = Object.fromEntries(M.ajouts.filter((a) => a.element && !on(a)).map((a) => [a.id, true]));
        state.out = Object.fromEntries(PISTES.filter((p) => (p === 'drums' ? !M.ajouts.some((a) => a.element && on(a)) : !st.sons.includes(p))).map((p) => [p, true]));
        state.mute = {};
      }
      state.gamme = one(st.gamme);
      state.cle = Math.floor(Math.random() * M.bases.length);
      stopMove();
      const [a, b] = st.tempo;
      setSlider('tempo', a + Math.random() * (b - a));
      for (const k of ['filtre', 'espace', 'crasse']) setSlider(k, st[k]);
    });
    drawSong();
  }
  function undo() {
    if (!ready || !history.length) return;
    endBuild();
    clearInterval(glide); glide = null; held = null;
    const was = state.cur, count = state.parts.length;
    state = history.pop();
    for (const k of Object.keys(state.sl)) setSlider(k, state.sl[k]);
    if (state.parts.length < 2) chaining = false;
    if (was !== state.cur || count !== state.parts.length) jump = true; else replan();
    commit();
    drawSong();
  }
  function drop() {
    if (!playing || dropBar !== null || nothing()) return;
    done('drop');
    endBuild();
    remember();
    state.mute = {};
    chain = chain.then(async () => {
      const off = buildVersion({ mute: silent });
      const full = buildVersion();
      if (!(await evaluate(off)) || !(await evaluate(full)) || !playing) return;
      dropBar = nextBar();
      place(off, dropBar);
      place(full, dropBar + 1);
      if (seg.end < dropBar + 2) seg.end = dropBar + 2;
      seg.ready = seg.hold = false;
      show(off);
      const back = dropBar + 1;
      later.push({ at: dropBar, run: () => show(entryAt(back).ver) });
    }).catch((e) => console.warn(e));
  }
  let held = null;            // valeur du filtre avant l'appui sur F
  function filterDown() {
    if (!playing || held !== null) return;
    held = state.sl.filtre;
    glideFilter(M.curseurs.filtre.min, 0.35);
  }
  function filterUp() {
    if (held === null) return;
    const target = held;
    held = null;
    glideFilter(target, Math.min(1.2, 240 / sliders.tempo.value * 0.75));
  }

  // le morceau se construit seul, une piste toutes les 4 mesures
  let building = null;
  async function build() {
    if (!ready) return;
    endBuild();
    chaining = false;
    replan();
    remember();
    state.mute = {};
    if (!playing) { hidden = new Set(); await play(); }
    const run = (building = {});
    const target = state.sl.filtre;
    clearInterval(glide); glide = null;
    setSlider('filtre', M.curseurs.filtre.min, false);
    if (fresh()) { part().kind = 'trame'; drawSong(); }
    fillBlanks(state);
    if (nothing()) { state.out = copies(); state.off = {}; } // rien encore : un exemple complet
    const order = M.construction.filter((p) => !state.out[p]);
    if (phone) setPage(order[0]);
    hidden = new Set(order.slice(1));
    await commit();
    glideFilter(target, (240 / sliders.tempo.value) * 4 * order.length);
    let at = timeline.at(-1).from;
    for (const piste of order.slice(1)) {
      at += 4;
      // on écrit une mesure avant : le son arrive pile sur la mesure
      while (building === run && playing && position() < at - 0.9) await wait(25);
      if (building !== run || !playing) return;
      hidden.delete(piste);
      await commit();
    }
    if (building === run) building = null;
  }
  function endBuild() {
    if (!building) return;
    building = null;
    clearInterval(glide); glide = null;
    setSlider('filtre', state.sl.filtre);
    hidden = new Set();
  }

  // ================================================================ son
  function buildMaster() {
    const desk = S.getSuperdoughAudioController();
    for (const orbit of [1, 2, 3, 4, 5, 6]) desk.getOrbit(orbit, [0, 1]);
    const out = desk.output.destinationGain;
    out.disconnect();
    const limiter = new DynamicsCompressorNode(ctx, { threshold: -6, knee: 3, ratio: 20, attack: 0.002, release: 0.12 });
    volume = new GainNode(ctx, { gain: loudness($('volume').value) });
    // plafond de sécurité : la sortie ne peut jamais dépasser 0,95
    const curve = Float32Array.from({ length: 4097 }, (_, i) => {
      const x = i / 2048 - 1, a = Math.abs(x);
      return Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.25 * Math.tanh((a - 0.7) / 0.25));
    });
    const ceiling = new WaveShaperNode(ctx, { curve });
    gate = new GainNode(ctx, { gain: 0 });
    const trim = new GainNode(ctx, { gain: 0.42 }); // de la marge avant le limiteur
    out.connect(trim).connect(limiter).connect(volume).connect(ceiling).connect(gate).connect(ctx.destination);
  }
  const loudness = (x) => 1.4 * x * x;

  // si un fichier son manque, un petit synthé prend sa place sous le même nom
  function replaceSound(name) {
    const drum = { bd: [0.3, 55], cp: [0.15, 0], hh: [0.04, 0], oh: [0.2, 0], sh: [0.05, 0] }[name];
    const [len, freq] = drum ?? [0.15, 220];
    const buf = ctx.createBuffer(1, Math.ceil(len * ctx.sampleRate), ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      const t = i / ctx.sampleRate, w = freq ? Math.sign(Math.sin(2 * Math.PI * freq * t)) * 0.5 : Math.random() * 1.2 - 0.6;
      d[i] = w * Math.exp((-5 * t) / len);
    }
    S.registerSound(name, (t, value, onended) => {
      const src = new AudioBufferSourceNode(ctx, { buffer: buf }), node = new GainNode(ctx, { gain: 1 });
      src.connect(node);
      src.onended = () => { src.disconnect(); node.disconnect(); onended(); };
      src.start(t);
      return { node, stop: (at) => src.stop(at) };
    }, { type: 'synth' });
  }
  async function loadSounds() {
    await S.samples(Object.fromEntries(Object.entries(M.sons).map(([n, files]) => [n, files.map((f) => `${f}.wav`)])), 'sons/');
    let done = 0;
    const failed = [];
    const all = Object.entries(M.sons).flatMap(([name, files]) => files.map((f) => [name, f])), total = all.length;
    const progress = () => { $('idle-text').textContent = `chargement des sons [${'#'.repeat(Math.round((done / total) * 10)).padEnd(10, '.')}] `; };
    progress();
    await Promise.all(all.map(async ([name, file]) => {
      const load = S.loadBuffer(`sons/${file}.wav`, ctx, name);
      try { if (!(await Promise.race([load, wait(12000)]))) throw new Error('lent'); }
      catch { failed.push(file); replaceSound(name); }
      done++;
      progress();
    }));
    if (failed.length) {
      $('notice').textContent = `son introuvable, remplacé par un synthé : ${failed.join(', ')}`;
      $('notice').hidden = false;
    }
  }

  // ---------------------------------------------------------------- horloge
  let events = [];            // notes programmées
  let anchor = null;          // lien exact entre temps audio et position musicale
  function onSchedule(hap, t, cps) {
    anchor = { cycle: hap.whole.begin.valueOf(), t, cps };
    const dur = hap.duration.valueOf() / cps;
    events.push({ t, end: t + Math.max(dur * 0.55, dur - 0.045, 0.03), ver: hap.context.ver, starts: (hap.context.locations ?? []).map((l) => l.start) });
    return S.webaudioOutput(hap, t, cps);
  }
  // l'instant réellement entendu, une fois retiré le retard de la carte son
  const heardTime = () => ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0);
  const position = (t = heardTime()) => (anchor ? anchor.cycle + (t - anchor.t) * anchor.cps : 0);

  // ================================================================ écran
  const tokens = {};          // id -> { el, text, parts, subs }
  const blocks = {};          // piste -> élément
  const cards = {};           // piste -> punchcard
  let shownHidden = new Set();

  function buildScreen() {
    const stage = $('stage');
    for (const bloc of M.blocs) {
      const div = document.createElement('section');
      for (const ligne of bloc.lignes) {
        const line = Object.assign(document.createElement('div'), { className: 'line' });
        for (const p of split(ligne)) {
          if (!p.id) { line.append(plainPart(p.text)); continue; }
          const el = document.createElement('span');
          const tok = (tokens[p.id] = { el, text: null, parts: [], subs: new Map(), line });
          if (p.kind === '~') { tok.input = makeSlider(p.name); line.append(tok.input); }
          if (p.kind === '+') { line.classList.add('mods'); line.hidden = true; }
          if (p.kind === '' || p.kind === '@') makeClickable(el, p);
          line.append(el);
          if (p.kind === '=') { el.className = 'value'; el.addEventListener('click', () => { if (panel !== 'mix') openPart('mix'); }); }
          if (M.ajouts.some((a) => a.element && a.id === p.id)) optional[p.id] = line;
          if (p.kind === '&' && p.name !== 'nom') optional[p.id] = line;
        }
        div.append(line);
      }
      if (bloc.fx) fxBlock = div; else if (!bloc.piste) div.append(Object.assign(document.createElement('div'), { className: 'line silence' }, { textContent: 'silence' }));
      stage.append(div);
      if (bloc.piste) {
        blocks[bloc.piste] = div;
        div.dataset.piste = bloc.piste;
        const canvas = Object.assign(document.createElement('canvas'), { className: 'punchcard' });
        canvas.setAttribute('aria-hidden', 'true');
        div.append(canvas);
        canvas.addEventListener('click', () => openEditor(bloc.piste));
        canvas.addEventListener('pointerenter', () => hintAt(canvas, 'ouvre la grille : ajoute et retire des notes'));
        canvas.addEventListener('pointerleave', () => { $('hint').hidden = true; });
        cards[bloc.piste] = { canvas, name: bloc.piste, cache: new Map(), lo: null, hi: null };
      }
    }
  }
  let used = {};
  let fxBlock;
  const optional = {};        // lignes de batterie qui vont et viennent
  const fixedParts = [];
  function plainPart(text) {
    const node = document.createTextNode(text);
    fixedParts.push({ node, full: text });
    return node;
  }
  function makeClickable(el, p) {
    el.className = 'value';
    el.tabIndex = 0;
    el.setAttribute('role', 'button');
    const act = () => {
      if (p.kind === '@') toggleTrack(p.name); else nextValue(p.name);
      if (!TOUCH) return hint(el, p);
      if (p.kind === '@') flash(el, state.mute[p.name] ? 'coupée' : 'remise');
      else flash(el, M.valeurs[p.name][state.v[p.name]][1]);
    };
    el.addEventListener('click', act);
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter') act(); });
    for (const on of ['pointerenter', 'focus']) el.addEventListener(on, () => hint(el, p));
    for (const off of ['pointerleave', 'blur']) el.addEventListener(off, () => { $('hint').hidden = true; });
  }
  function hint(el, p) {
    let text;
    if (p.kind === '@') text = state.mute[p.name] ? 'remettre' : 'couper';
    else if (p.kind === '~') text = M.curseurs[p.name].aide;
    else { const opts = M.valeurs[p.name]; text = opts[(state.v[p.name] + 1) % opts.length][1]; }
    hintAt(el, text);
  }
  // au doigt, pas de survol : l'aide s'affiche un instant après le geste
  let fading;
  function flash(el, text) {
    hintAt(el, text, true);
    clearTimeout(fading);
    fading = setTimeout(() => { $('hint').hidden = true; }, 1400);
  }
  function hintAt(el, text, force = false) {
    if (TOUCH && !force) return;
    const box = $('hint'), r = el.getClientRects()[0];
    if (!r) return;
    box.textContent = text;
    box.hidden = false;
    box.style.left = Math.max(8, Math.min(r.left, innerWidth - box.offsetWidth - 8)) + 'px';
    box.style.top = (r.bottom + box.offsetHeight + 6 > innerHeight ? r.top - box.offsetHeight - 6 : r.bottom + 6) + 'px';
  }
  function makeSlider(name) {
    const conf = M.curseurs[name], input = document.createElement('input');
    Object.assign(input, { type: 'range', min: 0, max: 1, step: 'any' });
    input.setAttribute('aria-label', conf.nom);
    let last = 0;
    input.addEventListener('input', () => {
      if (performance.now() - last > 500) remember();
      last = performance.now();
      if (name === 'filtre') { clearInterval(glide); glide = null; held = null; done('filter'); }
      setSlider(name, fromKnob(conf, +input.value));
      activate(tokens['~' + name].line);
    });
    input.addEventListener('pointerenter', () => hint(input, { kind: '~', name }));
    input.addEventListener('pointerleave', () => { $('hint').hidden = true; });
    return input;
  }
  function activate(line) {
    document.querySelector('.line.active')?.classList.remove('active');
    line.classList.add('active');
  }

  // met l'écran à jour : seul ce qui a changé est réécrit
  function show(ver, animate = true) {
    finishTyping();
    ver.els = new Map();
    const fresh = [];
    let line = null;
    const arriving = PISTES.filter((p) => shownHidden.has(p) && !ver.hidden.has(p));
    const lines = Object.entries(optional).filter(([id, el]) => { const was = el.hidden; el.hidden = !ver.at.has(id); return was && !el.hidden; }).map(([, el]) => el);
    $('stage').querySelector('.silence').hidden = !ver.empty;
    document.body.classList.toggle('empty', ver.empty);
    for (const p of PISTES) blocks[p].hidden = ver.hidden.has(p);
    fxBlock.hidden = !ver.at.has('&nom');
    shownHidden = new Set(ver.hidden);
    for (const [id, start] of ver.at) {
      const tok = tokens[id], text = ver.texts[id];
      if (tok.text !== text || !tok.parts.length) {
        const locs = ver.locations.filter(([a, b]) => a >= start && b <= start + text.length).map(([a, b]) => [a - start, b - start]);
        if (id[0] === '+') fillMods(tok, id.slice(1), text, locs); else fill(tok, text, locs);
        fresh.push(...tok.parts);
        line = tok.line;
      }
      for (const [rel, el] of tok.subs) ver.els.set(start + rel, el);
    }
    for (const p of PISTES) blocks[p].classList.toggle('muted', !!ver.mute[p]);
    if (arriving.length) {
      if (phone) setPage(arriving.at(-1));
      sizeCards();
      line = blocks[arriving[0]].firstChild;
      if (animate) startTyping(partsIn(arriving.map((p) => blocks[p])));
    } else if (animate && (fresh.length || lines.length)) startTyping([...partsIn(lines), ...fresh.filter((f) => !lines.some((l) => l.contains(f.node)))]);
    if (lines.length) line = lines[0];
    if (line && animate) activate(line);
    drawPad();
    refreshEditor();
    coach();
  }
  // les outils d'une piste : chacun est cliquable pour changer sa valeur
  function fillMods(tok, piste, text, locs) {
    Object.assign(tok, { text, parts: [], subs: new Map() });
    tok.el.replaceChildren();
    tok.line.hidden = !text;
    let from = 0;
    (text ? state.mods[piste] ?? [] : []).forEach((mod) => {
      const str = modText(mod), to = from + str.length, tool = M.outils[mod.id];
      if (text.slice(from, to) !== str) return;
      const el = Object.assign(document.createElement('span'), { className: 'value' });
      const piece = { el };
      fill(piece, str, locs.filter(([a]) => a >= from && a < to).map(([a, b]) => [a - from, b - from]));
      for (const [rel, box] of piece.subs) tok.subs.set(from + rel, box);
      tok.parts.push(...piece.parts);
      el.addEventListener('click', () => (tool.v ? change(() => {
        state.mods[piste] = state.mods[piste].map((m) => (m.id === mod.id ? { ...m, v: (m.v + 1) % tool.v.length } : m));
      }) : toggleTool(piste, mod.id)));
      el.addEventListener('pointerenter', () => hintAt(el, tool.v ? `${tool.nom} : autre réglage` : `enlève « ${tool.nom} »`));
      el.addEventListener('pointerleave', () => { $('hint').hidden = true; });
      tok.el.append(el);
      from = to;
    });
  }
  function fill(tok, text, locs) {
    tok.text = text;
    tok.el.replaceChildren();
    tok.parts = [];
    tok.subs = new Map();
    const add = (str, parent) => {
      if (!str) return;
      const node = document.createTextNode(str);
      parent.append(node);
      tok.parts.push({ node, full: str });
    };
    let pos = 0;
    for (const [a, b] of locs.sort((x, y) => x[0] - y[0])) {
      add(text.slice(pos, a), tok.el);
      const box = Object.assign(document.createElement('span'), { className: 'note' });
      tok.el.append(box);
      add(text.slice(a, b), box);
      tok.subs.set(a, box);
      pos = b;
    }
    add(text.slice(pos), tok.el);
  }
  // tous les morceaux de texte de certains blocs, dans l'ordre de lecture
  function partsIn(roots) {
    const byNode = new Map([...fixedParts, ...Object.values(tokens).flatMap((t) => t.parts)].map((p) => [p.node, p]));
    return roots.flatMap((root) => {
      const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), out = [];
      while (walk.nextNode()) if (byNode.has(walk.currentNode)) out.push(byNode.get(walk.currentNode));
      return out;
    });
  }

  // ================================================================ la grille
  let open = null, bar = 0;   // piste ouverte, mesure affichée
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const toolsOf = (piste) => Object.keys(M.outils).filter((id) => !M.outils[id].pistes || M.outils[id].pistes.includes(piste));
  const NOTES = ['do', 'do♯', 'ré', 'mi♭', 'mi', 'fa', 'fa♯', 'sol', 'la♭', 'la', 'si♭', 'si'];
  const rowsOf = (piste) => {
    const conf = M.grilles[piste], names = M.gammes[state.gamme].pas.map((n) => NOTES[(M.bases[state.cle].demi + n) % 12]);
    if (conf.lignes) return conf.lignes.map(([tok, val, nom]) => ({ tok, val, nom }));
    return conf.degres.map((d) => ({ tok: conf.valeur, val: d, nom: conf.noms?.(d) ?? names[((d % 7) + 7) % 7] }));
  };
  const trackOf = (id) => Object.keys(M.grilles).find((p) => rowsOf(p).some((r) => r.tok === id));

  // basse et mélodie : une case = une note courte ; '_' prolonge la note d'avant
  // (les notes toutes prêtes en ont besoin), une case vide = silence
  const lone = (row) => { // un '_' sans note avant lui ne veut rien dire
    row.forEach((c, i) => { if (c[0] === '_' && !row[i - 1]?.length) row[i] = []; });
    return row;
  };
  const spans = (row) => row.flatMap((c, at) => {
    if (!c.length || c[0] === '_') return [];
    let end = at + 1;
    while (row[end]?.[0] === '_') end++;
    return [{ at, end, val: c[0] }];
  });
  function fromSpans(list, steps) {
    const row = Array.from({ length: steps }, () => []);
    for (const { at, end, val } of list) for (let i = at; i < Math.min(end, steps); i++) row[i] = [i === at ? val : '_'];
    return row;
  }
  // anciens morceaux : une note durait jusqu'à la suivante, '~' l'arrêtait
  const fromHeld = (row) => {
    let on = false;
    return row.map((c) => {
      if (c.length) on = c[0] !== '~';
      return c.length ? (on ? c : []) : on ? ['_'] : [];
    });
  };

  // lit une valeur du code et en fait une grille
  const parsed = new Map();
  function gridOf(id) {
    if (state.g[id]) return state.g[id];
    const text = valueText(id);
    if (!parsed.has(text)) {
      const conf = M.grilles[trackOf(id)];
      const quoted = text[0] === '"';
      const pat = quoted ? S.mini(text.slice(1, -1)) : new Function('irand', `return ${text}`)(S.irand);
      const cycles = Array.from({ length: 8 }, (_, c) => pat.queryArc(c, c + 1).filter((h) => h.hasOnset())
        .map((h) => ({ at: h.whole.begin.sub(c).valueOf(), end: h.whole.end.sub(c).valueOf(), val: h.value })));
      const sig = cycles.map((c) => JSON.stringify(c));
      const bars = !quoted ? 2 : [1, 2, 3, 4].find((p) => sig.every((s, c) => s === sig[c % p])) ?? 4;
      const fits = (n) => cycles.every((c) => c.every((e) => Math.abs(e.at * n - Math.round(e.at * n)) < 1e-6));
      const steps = conf.lignes ? (!fits(16) && fits(32) ? 32 : 16) : [...(conf.tenue ? [16] : conf.pas), 24, 32].find(fits) ?? 16;
      const cells = Array.from({ length: bars }, () => Array.from({ length: steps }, () => []));
      for (let b = 0; b < bars; b++) {
        if (conf.tenue) cells[b] = fromSpans(cycles[b].map((e) => { const at = Math.min(steps - 1, Math.round(e.at * steps)); return { at, end: Math.max(at + 1, Math.round(e.end * steps)), val: e.val }; }), steps);
        else for (const e of cycles[b]) {
          const cell = cells[b][Math.min(steps - 1, Math.round(e.at * steps))];
          if (!cell.includes(e.val)) cell.push(e.val);
        }
      }
      parsed.set(text, { bars, steps, cells });
    }
    return parsed.get(text);
  }
  // écrit une grille en code Strudel, le plus court possible
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  function gridText(id, { steps, cells }) {
    const hold = M.grilles[trackOf(id)].tenue;
    const write = (row) => {
      const at = row.map((c, i) => (c.length ? i : -1)).filter((i) => i >= 0);
      if (!at.length) return '~';
      if (hold) {
        const long = (v, n) => (n > 1 ? `${v}@${n}` : `${v}`);
        const out = [], notes = spans(row);
        let pos = 0;
        for (const { at: from, end, val } of [...notes, { at: steps }]) {
          if (from > pos) out.push(long('~', from - pos));
          if (end) out.push(long(val, end - from));
          pos = end;
        }
        return out.join(' ');
      }
      const g = at.reduce(gcd, steps);
      return row.filter((_, i) => i % g === 0).map((c) => (c.length > 1 ? `[${c.join(',')}]` : c[0] ?? '~')).join(' ');
    };
    const bars = cells.map(write);
    return bars.every((b) => b === bars[0]) ? `"${bars[0]}"` : `"<${bars.map((b) => `[${b}]`).join(' ')}>"`;
  }
  const resize = (g, bars, steps, tenue) => ({
    bars, steps,
    cells: Array.from({ length: bars }, (_, b) => {
      if (tenue) { // on garde la durée des notes
        const to = (x) => (x * steps) / g.steps;
        return fromSpans(spans(g.cells[b % g.bars]).map((n) => ({ at: Math.floor(to(n.at)), end: Math.max(Math.floor(to(n.at)) + 1, Math.round(to(n.end))), val: n.val })), steps);
      }
      const row = Array.from({ length: steps }, () => []);
      g.cells[b % g.bars].forEach((c, i) => { for (const v of c) { const to = row[Math.floor((i * steps) / g.steps)]; if (!to.includes(v)) to.push(v); } });
      return row;
    }),
  });
  // ce que montre la grille ouverte
  function view() {
    const ids = [...new Set(rowsOf(open).map((r) => r.tok))], grids = ids.map((id) => { const g = gridOf(id); return state.off[id] ? { bars: 1, steps: 16, cells: [Array.from({ length: 16 }, () => [])] } : g; });
    const bars = Math.max(...grids.map((g) => g.bars)), steps = Math.max(...grids.map((g) => g.steps));
    return { ids, bars, steps, grids: Object.fromEntries(ids.map((id, i) => [id, resize(grids[i], bars, steps, M.grilles[open].tenue)])) };
  }
  // modifie la grille ouverte ; seules les valeurs touchées sont réécrites
  function edit(fn, record = true) {
    const v = view(), before = JSON.stringify(v.grids), conf = M.grilles[open];
    if (record) remember();
    fn(v, conf);
    const old = JSON.parse(before);
    for (const id of v.ids) {
      const g = v.grids[id];
      if (conf.tenue || conf.seule) for (const row of g.cells) for (let i = 0; i < row.length; i++) row[i] = row[i].slice(-1);
      if (conf.tenue) g.cells.forEach(lone);
      if (JSON.stringify(g) !== JSON.stringify(old[id])) { state.g[id] = g; delete state.off[id]; done('change'); }
    }
  }
  function openEditor(piste) {
    if (open !== piste) stay();
    if (!everPlayed || !piste || (open !== piste && (state.out[piste] || hidden.has(piste)))) return;
    if (open) blocks[open].querySelector('.editor')?.remove();
    open = open === piste ? null : piste;
    bar = 0;
    for (const p of PISTES) blocks[p].classList.toggle('open', p === open);
    document.body.classList.toggle('editing', !!open);
    $('hint').hidden = true;
    if (open) blocks[open].append(Object.assign(document.createElement('div'), { className: 'editor' }));
    refreshEditor();
    sizeCards();
    if (open) blocks[open].scrollIntoView({ block: 'nearest' });
  }
  function nextEditor() {
    const here = PISTES.filter((p) => !state.out[p]), i = open ? here.indexOf(open) + 1 : 0;
    if (here.length) openEditor(i < here.length ? here[i] : open);
  }
  const button = (label, act, { on = false, help } = {}) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', textContent: label });
    b.setAttribute('aria-pressed', on);
    b.addEventListener('click', () => { if (TOUCH && help) flash(b, help); else $('hint').hidden = true; act(); b.blur(); });
    if (help) {
      b.addEventListener('pointerenter', () => hintAt(b, help));
      b.addEventListener('pointerleave', () => { $('hint').hidden = true; });
    }
    return b;
  };
  function toggleTool(piste, id) {
    change(() => {
      done('change');
      const mods = state.mods[piste] ?? [];
      state.mods[piste] = mods.some((m) => m.id === id) ? mods.filter((m) => m.id !== id) : [...mods, { id, v: 0 }];
    });
  }
  function removeTrack(piste) {
    change(() => {
      state.out[piste] = true;
      for (const a of M.ajouts) if (trackFor(a) === piste) delete state.g[notesId(a)];
      if (piste === 'drums') for (const a of M.ajouts) if (a.element) state.off[a.id] = true;
    });
  }
  let painting = null;
  const editorBox = () => (phone ? $('track') : open && blocks[open].querySelector('.editor'));
  function refreshEditor() {
    if (phone) return drawTrack();
    const box = editorBox();
    if (!box || painting) return;
    if (state.out[open] || hidden.has(open)) return openEditor(open);
    box.replaceChildren(...editorParts());
  }
  function editorParts(simple = false) {
    const piste = open, conf = M.grilles[piste], rows = rowsOf(piste), v = view();
    bar = Math.min(bar, v.bars - 1);
    const go = (fn) => () => { edit(fn); commit(); };
    const line = (title, ...items) => {
      const d = Object.assign(document.createElement('div'), { className: 'tools' });
      d.append(Object.assign(document.createElement('b'), { textContent: title }), ...items);
      return d;
    };
    const eachRow = (fn) => (g) => { for (const id of g.ids) g.grids[id].cells[bar] = fn(g.grids[id].cells[bar], id); };
    const vals = rows.map((r) => r.val);
    const shift = (d) => go(eachRow((row) => row.map((c) => c.map((x) => (x === '_' ? x : vals[(vals.indexOf(x) - d + vals.length) % vals.length])))));
    const items = [
      ...Array.from({ length: v.bars }, (_, i) => button(String(i + 1), () => { bar = i; refreshEditor(); }, { on: i === bar, help: `montre la mesure ${i + 1}` })),
    ];
    if (v.bars < 4) items.push(button('+', () => { edit((g) => { for (const id of g.ids) { g.grids[id].cells.push(structuredClone(g.grids[id].cells[bar])); g.grids[id].bars++; } }); bar = v.bars; commit(); }, { help: 'ajoute une mesure, copie de celle-ci' }));
    if (v.bars > 1) items.push(button('−', go((g) => { for (const id of g.ids) { g.grids[id].cells.splice(bar, 1); g.grids[id].bars--; } }), { help: 'retire cette mesure' }));
    const top = [line('mesure', ...items)];
    if (!simple && conf.pas.length > 1) top.push(line('pas', ...conf.pas.map((n) => button(String(n), go((g) => { for (const id of g.ids) g.grids[id] = resize(g.grids[id], g.bars, n, conf.tenue); }), { on: n === v.steps, help: 'nombre de cases par mesure' }))));
    const move = simple ? [] : [
      button('←', go(eachRow((r) => [...r.slice(1), r[0]])), { help: 'décale vers la gauche' }),
      button('→', go(eachRow((r) => [r.at(-1), ...r.slice(0, -1)])), { help: 'décale vers la droite' }),
    ];
    if (!conf.lignes) move.push(button(simple ? 'monte' : '↑', shift(1), { help: 'plus aigu' }), button(simple ? 'descend' : '↓', shift(-1), { help: 'plus grave' }));
    if (!simple) move.push(button('miroir', go(eachRow((r) => (conf.tenue ? fromSpans(spans(r).map((n) => ({ ...n, at: r.length - n.end, end: r.length - n.at })), r.length) : [...r].reverse()))), { help: 'retourne la mesure' }));
    move.push(
      button(simple ? 'invente' : 'hasard', go(eachRow((r, id) => {
        const own = rows.filter((x) => x.tok === id).map((x) => x.val), density = conf.tenue ? 0.45 : conf.lignes ? 0.3 : 0.6;
        const out = r.map((_, i) => (Math.random() < density || (i === 0 && conf.tenue) ? [pick(own)] : []));
        return out.some((c) => c.length) ? out : r;
      })), { help: 'invente une mesure' }),
      button(simple ? 'efface' : 'vide', go(eachRow((r) => r.map(() => []))), { help: 'efface la mesure' }),
    );
    top.push(line(simple ? '' : 'bouge', ...move));
    if (simple) return [...top, makeGrid()];
    top.push(line('piste', button('assisté', () => { if (!sound || trackFor(sound) !== piste || !present(sound)) sound = M.ajouts.find((x) => trackFor(x) === piste && present(x)); chooseSound(sound); }), button('retirer', () => removeTrack(piste), { help: 'enlève cette piste' })));
    top.push(line('', button('fermer', () => openEditor(piste))));
    const head = Object.assign(document.createElement('div'), { className: 'row' });
    head.append(...top);

    function makeGrid() {
    const grid = Object.assign(document.createElement('div'), { className: 'grid' });
    grid.style.setProperty('--n', v.steps);
    for (const r of rows) {
      grid.append(Object.assign(document.createElement('span'), { className: 'name' + (piste === 'drums' && sound?.id === r.tok ? ' mine' : ''), textContent: r.nom }));
      const look = looks(v.grids[r.tok].cells[bar], r.val);
      look.forEach((name, i) => {
        const cell = document.createElement('i');
        cell.className = name + (i % (v.steps % 3 ? 4 : 3) === 0 ? ' beat' : '');
        cell.dataset.row = rows.indexOf(r);
        cell.dataset.step = i;
        grid.append(cell);
      });
    }
    grid.addEventListener('pointerdown', (e) => {
      const cell = e.target.closest('i');
      if (!cell) return;
      e.preventDefault();
      if (e.target.hasPointerCapture?.(e.pointerId)) e.target.releasePointerCapture(e.pointerId);
      remember();
      if (conf.tenue) return grab(cell, e.clientX);
      painting = { add: !cell.classList.contains('full'), seen: new Set() };
      paint(cell);
    });
    return grid;
    }
    const tools = line('outils', ...toolsOf(piste).map((id) => button(M.outils[id].nom, () => toggleTool(piste, id), { on: !!state.mods[piste]?.some((m) => m.id === id), help: M.outils[id].aide })));
    return [head, makeGrid(), tools];
  }
  // l'allure des cases d'une ligne : la note, puis sa durée
  function looks(cells, val) {
    let held = null;
    return cells.map((c) => {
      if (c[0] !== '_') held = c[0];
      return c.includes(val) ? 'full' : c[0] === '_' && held === val ? 'hold' : '';
    });
  }
  // basse et mélodie : toucher pose ou enlève une note ; glisser change sa durée, jusqu'à la note suivante
  function grab(cell, x) {
    const row = rowsOf(open)[cell.dataset.row], step = +cell.dataset.step, was = cell.classList.contains('full') ? 'full' : cell.classList.contains('hold') ? 'hold' : '';
    painting = { add: was !== 'full', seen: new Set() };
    if (!was) paint(cell);
    const cells = structuredClone(view().grids[row.tok].cells[bar]);
    let at = step;
    while (cells[at][0] === '_') at--;
    Object.assign(painting, { stretch: true, cell, was, x, step, at, tok: row.tok, cells, moved: false, boxes: [...cell.parentNode.querySelectorAll(`i[data-row="${cell.dataset.row}"]`)].map((c) => c.getBoundingClientRect()) });
  }
  function stretch(x) {
    const p = painting, col = Math.max(p.at, p.boxes.findLastIndex((b) => b.left <= x));
    if (!p.moved && (col === p.step || Math.abs(x - p.x) < p.boxes[0].width * 0.6)) return; // un doigt qui tremble n'est pas un geste
    p.moved = true;
    if (p.col === col) return;
    p.col = col;
    edit((v) => {
      const cells = structuredClone(p.cells);
      for (let i = p.at + 1; i < cells.length && (!cells[i].length || cells[i][0] === '_'); i++) cells[i] = i <= col ? ['_'] : [];
      v.grids[p.tok].cells[bar] = cells;
    }, false);
    repaint(p.cell.parentNode, p.tok);
  }
  function repaint(grid, tok) {
    const cells = view().grids[tok].cells[bar];
    rowsOf(open).forEach((r, k) => {
      const look = looks(cells, r.val);
      grid.querySelectorAll(`i[data-row="${k}"]`).forEach((c, i) => { c.classList.toggle('full', look[i] === 'full'); c.classList.toggle('hold', look[i] === 'hold'); });
    });
  }
  function hear({ val }) {
    if (!playing || !gate) return;
    const a = M.ajouts.find((x) => (open === 'drums' ? val === { kick: 'bd', clap: 'cp', charley: 'hh', shaker: 'sh' }[x.id] || (val === 'oh' && x.id === 'charley') : x.id === open));
    const text = valueText(M.choix[a.id][1]).replace(/"/g, ''), base = M.bases[state.cle], pas = M.gammes[state.gamme].pas;
    const note = base.hauteur + (family(open) === 'bassline' ? -3 : 33) + 12 * Math.floor(val / 7) + pas[((val % 7) + 7) % 7];
    const all = open === 'drums' ? [{ s: val, n: +text, gain: 0.8 }]
      : open === 'chops' ? [{ s: text, note: base.hauteur, begin: val / 8, end: (val + 1) / 8, gain: 0.7 }]
        : text.split(',').map((s) => ({ s, note, gain: 0.5, cutoff: Math.max(1200, sliders.filtre.value), release: 0.08 }));
    for (const n of all) Promise.resolve(S.superdough({ ...n, postgain: sliders['v_' + a.id].value }, ctx.currentTime + 0.02, 0.16)).catch((e) => console.warn(e));
  }
  function paint(cell) {
    if (!painting || !cell || painting.seen.has(cell)) return;
    painting.seen.add(cell);
    const { add } = painting, row = rowsOf(open)[cell.dataset.row], step = +cell.dataset.step, conf = M.grilles[open];
    edit((v) => {
      const cells = v.grids[row.tok].cells[bar], c = cells[step];
      if (add) cells[step] = conf.tenue || conf.seule ? [row.val] : [...new Set([...c, row.val])];
      else cells[step] = c.filter((x) => x !== row.val);
      if (conf.tenue) for (let i = step + 1; cells[i]?.[0] === '_'; i++) cells[i] = [];
    }, false);
    if (add) hear(row);
    if (conf.tenue) return repaint(cell.parentNode, row.tok);
    if (add && conf.seule) for (const o of cell.parentNode.querySelectorAll(`i.full[data-step="${step}"]`)) o.classList.remove('full');
    cell.classList.toggle('full', add);
  }
  addEventListener('pointermove', (e) => { if (painting?.stretch) stretch(e.clientX); else if (painting) paint(document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.grid i')); });
  for (const end of ['pointerup', 'pointercancel']) addEventListener(end, () => {
    if (!painting) return;
    const { stretch, moved, was, cell } = painting;
    if (stretch && !moved && was && end === 'pointerup') paint(cell); // juste touchée
    painting = null;
    if (moved) done('stretch');
    commit();
    coach();
  });

  // colonne en train de jouer
  let nowStep = -1;
  function lightGrid(at) {
    const pos = at - origin;
    const grid = open && editorBox()?.querySelector('.grid');
    if (!grid || pos < 0) return;
    let speed = 1;
    if (open === 'arp') speed = +S.mini(valueText('vitesse').slice(1, -1)).queryArc(Math.floor(pos), Math.floor(pos) + 1)[0]?.value || 1;
    const v = view(), p = pos * speed, playing = Math.floor(p) % v.bars, step = playing === bar ? Math.floor((p % 1) * v.steps) : -1;
    if (step === nowStep && grid.dataset.lit === String(step)) return;
    nowStep = step;
    grid.dataset.lit = step;
    for (const c of grid.querySelectorAll('i.now')) c.classList.remove('now');
    for (const c of grid.querySelectorAll(`i[data-step="${step}"]`)) c.classList.add('now');
  }

  // ---------------------------------------------------------------- frappe automatique
  let typing = null;
  const caret = Object.assign(document.createElement('span'), { className: 'cursor' });
  function startTyping(all) {
    const parts = all.filter((p) => p.node.parentElement?.offsetParent);
    if (!parts.length) return;
    const total = parts.reduce((n, p) => n + p.full.length, 0);
    const job = (typing = { parts });
    const length = Math.min(900, 120 + total * 14), t0 = performance.now();
    parts.forEach((p) => (p.node.data = ''));
    const step = () => {
      if (typing !== job) return;
      const total = parts.reduce((n, p) => n + p.full.length, 0);
      let left = Math.ceil(Math.min(1, (performance.now() - t0) / length) * total);
      const done = left >= total;
      let at = null;
      for (const p of parts) {
        if (left <= 0) break;
        const n = Math.min(left, p.full.length);
        if (p.node.data.length !== n) p.node.data = p.full.slice(0, n);
        left -= n;
        at = p.node;
      }
      at?.after(caret);
      if (done) finishTyping(); else setTimeout(step, 16);
    };
    step();
  }
  function finishTyping() {
    if (!typing) return;
    for (const p of typing.parts) if (p.node.data !== p.full) p.node.data = p.full;
    typing = null;
  }

  // ---------------------------------------------------------------- punchcard
  let CYCLES = 4;
  const NOW = 0.3; // mesures visibles, place de la ligne « maintenant »

  function sizeCards() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    for (const c of Object.values(cards)) {
      const r = c.canvas.getBoundingClientRect();
      if (!r.width) continue;
      c.w = r.width; c.h = r.height;
      c.canvas.width = Math.round(c.w * dpr);
      c.canvas.height = Math.round(c.h * dpr);
      c.g = c.canvas.getContext('2d');
      c.g.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }
  const lanes = {
    drums: (v) => M.batterie[v.s] ?? 0,
    chops: (v) => Math.round((v.begin ?? 0) * 8),
  };
  function notesOf(card, cycle) {
    if (!card.cache.has(cycle)) {
      const { ver, origin: start } = entryAt(cycle), { name } = card;
      const pat = ver.tracks[name] ?? ver.tracks['_' + name];
      const seen = new Map();
      for (const h of pat ? pat.late(start).queryArc(cycle, cycle + 1) : []) {
        if (!h.hasOnset()) continue;
        const lane = lanes[name] ? lanes[name](h.value) : S.valueToMidi(h.value, 36);
        if (card.only != null && lane !== card.only) continue;
        const begin = h.whole.begin.valueOf(), end = begin + (h.whole.end.valueOf() - begin);
        seen.set(`${begin}/${lane}`, { begin, end, lane });
      }
      card.cache.set(cycle, { off: !!ver.mute[name], notes: [...seen.values()] });
      if (card.cache.size > 24) card.cache.delete(card.cache.keys().next().value);
    }
    return card.cache.get(cycle);
  }
  function drawCard(card, pos) {
    const { g, w, h } = card;
    if (!g || !w) return;
    const from = pos - NOW * CYCLES, to = from + CYCLES;
    const bars = [];
    for (let c = Math.max(0, Math.floor(from) - 1); c < to; c++) bars.push(notesOf(card, c));
    let lo = 0, hi = card.name === 'drums' ? 3 : 7;
    if (card.only != null) lo = hi = card.only;
    else if (!lanes[card.name]) {
      lo = Infinity; hi = -Infinity;
      for (const b of bars) for (const n of b.notes) { lo = Math.min(lo, n.lane); hi = Math.max(hi, n.lane); }
      if (lo > hi) { lo = card.lo ?? 0; hi = card.hi ?? 1; }
      // l'échelle glisse en douceur quand les notes changent
      lo = card.lo = card.lo === null ? lo : card.lo + (lo - card.lo) * 0.12;
      hi = card.hi = card.hi === null ? hi : card.hi + (hi - card.hi) * 0.12;
    }
    g.clearRect(0, 0, w, h);
    const longest = card.name === 'drums' ? 1 / 20 : 99; // la batterie : de petits pavés réguliers
    const row = h / (hi - lo + 1), bar = Math.max(3, Math.min(row * 0.72, 9));
    g.fillStyle = g.strokeStyle = '#fff';
    g.lineWidth = 1;
    for (const b of bars) {
      g.globalAlpha = b.off ? 0.3 : 1;
      for (const n of b.notes) {
        const x = ((n.begin - from) / CYCLES) * w;
        const width = Math.max(3, (Math.min(n.end - n.begin, longest) / CYCLES) * w - 2);
        if (x > w || x + width < 0) continue;
        const y = Math.min(h - bar, Math.max(0, (hi - n.lane + 0.5) * row - bar / 2));
        if (n.begin <= pos) g.strokeRect(x + 0.5, y + 0.5, width - 1, bar - 1);
        else g.fillRect(x, y, width, bar);
      }
    }
    g.globalAlpha = 1;
    g.fillRect(Math.round(NOW * w), 0, 1, h);
  }

  // ================================================================ téléphone
  // le code est un décor en haut ; dessous, une seule chose à la fois
  let phone = false, page = 'drums', tab = 'sons', allTools = false;
  const rows = {};            // son -> { row, card }
  const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  const tap = (label, act, className = '') => { const b = el('button', { type: 'button', className }, ...[label].flat()); b.addEventListener('click', act); return b; };
  const trackFor = (a) => (a.element ? 'drums' : a.id);
  // « basse 2 » est une copie de « basse » : elle suit les mêmes règles, et n'est proposée qu'une fois la précédente posée
  const family = (id) => M.ajouts.find((a) => a.id === id)?.comme ?? id;
  const offered = (a) => !a.comme || present(a) || present(M.ajouts.find((x) => x.id === a.apres));

  function buildPad() {
    for (const a of M.ajouts) {
      const canvas = el('canvas');
      canvas.setAttribute('aria-hidden', 'true');
      const main = tap([el('span', { className: 'name' }), canvas], () => { page = trackFor(a); touchSound(a); }, 'sound');
      const more = tap('modifier', () => drawSound(a), 'more');
      const row = el('div', { className: 'son' }, main, more);
      $('home').append(row);
      const card = (cards['son-' + a.id] = { canvas, name: trackFor(a), only: a.element ? M.batterie[{ kick: 'bd', clap: 'cp', charley: 'hh', shaker: 'sh' }[a.id]] : null, mini: true, cache: new Map(), lo: null, hi: null });
      rows[a.id] = { a, row, main, more, card };
      const chip = tap(a.nom, () => touchSound(a, true));
      rows[a.id].chip = chip;
      $('chips').append(chip);
    }
    const input = $('pfilter');
    input.addEventListener('input', () => moveFilter(+input.value));
  }
  let lastMove = 0;
  function moveFilter(x) {
    if (performance.now() - lastMove > 500) remember();
    lastMove = performance.now();
    clearInterval(glide); glide = null; held = null;
    setSlider('filtre', fromKnob(M.curseurs.filtre, x));
    done('filter');
  }
  function drawPad() {
    let moved = false;
    for (const { a, main, more, row, chip } of Object.values(rows)) {
      const on = isOn(a), away = !offered(a);
      moved ||= row.hidden !== away;
      row.hidden = chip.hidden = away;
      row.classList.toggle('on', on);
      main.firstChild.textContent = (on ? '' : '+ ') + a.nom;
      main.setAttribute('aria-pressed', on);
      more.hidden = !on;
      chip.textContent = (on ? '' : '+ ') + a.nom;
      chip.setAttribute('aria-pressed', on);
    }
    for (const p of PISTES) blocks[p].classList.toggle('page', p === page);
    if (phone && state.out[page]) { const p = PISTES.find((x) => !state.out[x]); if (p) setPage(p); }
    if (moved && phone && everPlayed) sizeCards();
  }
  function setPage(name) {
    page = name;
    for (const p of PISTES) blocks[p].classList.toggle('page', p === name);
    if (phone) finishTyping();
  }
  function openTrack(piste, a) {
    sound = a ?? M.ajouts.find((x) => trackFor(x) === piste && isOn(x)) ?? M.ajouts.find((x) => trackFor(x) === piste);
    open = piste; bar = 0; tab = 'notes'; allTools = false;
    if (panel) closePart();
    setPage(piste);
    stay();
    $('home').hidden = true;
    $('track').hidden = false;
    done('open');
    drawTrack();
    coach();
  }
  function closeTrack() {
    open = null;
    $('track').hidden = true;
    $('track').classList.remove('notes'); // sinon la barre et les gros boutons restent cachés
    $('home').hidden = false;
    sizeCards();
    drawPad();
    coach();
  }
  function drawTrack() {
    if (!phone || !open || painting) return;
    const piste = open;
    if (state.out[piste] || hidden.has(piste) || !present(sound)) return closeTrack();
    if (sliding && tab === 'sons') return;
    const head = el('div', { className: 'head' }, tap('c’est bon', closeTrack, 'ok'), el('b', { textContent: sound.nom }));
    if (piste === 'mix') {
      $('track').classList.remove('notes');
      return $('track').replaceChildren(head, ...[['tempo', 'lent', 'rapide'], ['espace', 'sec', 'lointain'], ['crasse', 'propre', 'sale']].map(([k, a, b]) => {
        const c = M.curseurs[k], input = el('input', { type: 'range', min: 0, max: 1, step: 'any' });
        input.value = toKnob(c, sliders[k].value);
        input.setAttribute('aria-label', c.nom);
        input.addEventListener('input', () => { if (performance.now() - lastMove > 500) remember(); lastMove = performance.now(); setSlider(k, fromKnob(c, +input.value)); });
        return el('div', { className: 'setting' }, el('b', { textContent: c.nom }), el('div', {}, el('span', { textContent: a }), input, el('span', { textContent: b })));
      }), el('a', { href: $('source').href, target: '_blank', rel: 'noopener', textContent: 'code source' }));
    }
    head.append(tap('retirer', () => { removeSound(sound); closeTrack(); }));
    const tabs = el('div', { className: 'subtabs' }, ...[['notes', 'manuel'], ['sons', 'assisté'], ['effets', 'effets']].map(([id, label]) => {
      const b = tap(label, () => { tab = id; drawTrack(); coach(); });
      b.setAttribute('aria-pressed', tab === id);
      return b;
    }));
    $('track').classList.toggle('notes', tab === 'notes');
    let body;
    if (tab === 'notes') body = editorParts(true);
    else if (tab === 'effets') {
      const first = ['longue', 'delay', 'echo', 'harmonie', 'octave', 'module', 'trem', 'vowel', 'laser', 'ply', 'crush', 'swing', 'iter'];
      const ids = toolsOf(piste).sort((a, b) => (first.indexOf(a) + 99) % 99 - (first.indexOf(b) + 99) % 99), some = allTools ? ids : ids.filter((id, i) => i < 8 || state.mods[piste]?.some((m) => m.id === id));
      body = [el('div', { className: 'effects' }, ...some.map((id) => {
        const o = M.outils[id], b = tap(o.nom, () => toggleTool(piste, id));
        b.setAttribute('aria-pressed', !!state.mods[piste]?.some((m) => m.id === id));
        return b;
      })), ...(allTools ? [] : [tap('plus d’effets', () => { allTools = true; drawTrack(); }, 'all')])];
    } else {
      body = choiceParts(sound);
    }
    const old = $('track').querySelector('.body'), top = old?.dataset.tab === tab ? old.scrollTop : 0;
    const box = el('div', { className: 'body editor' }, ...body);
    box.dataset.tab = tab;
    $('track').replaceChildren(head, tabs, box);
    box.scrollTop = top;
  }
  function layout() {
    const was = phone;
    if (was !== small.matches && open) { if (was) closeTrack(); else openEditor(open); }
    phone = small.matches;
    if (phone && panel === 'choix') closePart();
    CYCLES = phone ? 2 : 4;
    document.body.classList.toggle('phone', phone);
    $('pad').hidden = !phone || !everPlayed;
    $('keys').hidden = phone || !everPlayed;
    (phone ? $('pad') : $('keys')).prepend($('song'));
    if (everPlayed) sizeCards();
    coach();
  }
  small.addEventListener('change', layout);

  // ---------------------------------------------------------------- petit guide
  // une phrase à la fois ; chaque geste réussi amène la suivante
  const steps = [
    { ok: () => !fresh(), text: () => 'crée ta première partie', aim: () => [] },
    { ok: () => M.ajouts.some(isOn), text: () => 'ajoute un son, ou un style', aim: () => ['kick'] },
    { ok: () => M.ajouts.filter(isOn).length > 1, text: () => 'ajoute un autre son', aim: () => ['bassline', 'charley'] },
    { ok: () => used.filter, text: () => (phone ? 'glisse la barre bleue' : 'glisse la barre « filtre »'), aim: () => ['filter'] },
    { ok: () => used.change, text: () => (!phone ? 'clique sur un mot du code' : 'touche « modifier »'), aim: () => (phone && !open ? ['more'] : []) },
    { ok: () => used.drop, text: () => 'touche « drop »', aim: () => ['drop'] },
    { ok: () => state.parts.length > 1, text: () => 'ajoute une partie', aim: () => (panel ? [] : ['add-part']) },
    { ok: () => used.chain, text: () => 'touche « enchaîne »', aim: () => ['chain'] },
    { ok: () => used.rec, text: () => 'enregistre', aim: () => ['rec'] },
  ];
  let step = 0, coachOff = false;
  function done(what) { if (!used[what]) { used[what] = true; coach(); } }
  // les boutons arrivent quand ils servent : d'abord une partie, puis des sons, puis le reste
  function reveal() {
    const { classList } = document.body, was = classList.contains('start');
    classList.toggle('start', fresh());
    classList.toggle('quiet', state.parts.every((_, i) => !weight(bodyOf(i))));
    if (was && !fresh() && everPlayed) sizeCards();
  }
  function coach() {
    reveal();
    for (const e of document.querySelectorAll('.aim')) e.classList.remove('aim');
    const box = $('coach');
    if (!everPlayed || coachOff) { box.hidden = true; return; }
    while (step < steps.length && steps[step].ok()) step++;
    box.hidden = false;
    if (step === steps.length) {
      $('coach-text').textContent = 'à toi de jouer !';
      coachOff = true;
      setTimeout(() => { box.hidden = true; if (phone) sizeCards(); }, 5000);
      return;
    }
    if (open && !panel && (!phone || tab === 'notes') && open !== 'mix' && view().ids.every((id) => state.off[id] || isBlank(state.g[id]))) {
      $('coach-text').textContent = 'touche les cases';
      return;
    }
    if (open && !panel && (!phone || tab === 'notes') && M.grilles[open]?.tenue && !used.stretch) {
      $('coach-text').textContent = 'glisse une note : elle s’allonge';
      return;
    }
    if (panel || (phone && open)) { // en plein choix : rien à expliquer
      box.hidden = true;
      return;
    }
    $('coach-text').textContent = steps[step].text();
    for (const t of steps[step].aim()) {
      if (t === 'rec') document.querySelectorAll('[data-key=s]').forEach((b) => b.classList.add('aim'));
      else if (t === 'filter') $('filter-row').classList.add('aim');
      else if (t === 'add-part' || t === 'chain') $(t)?.classList.add('aim');
      else if (t === 'drop') document.querySelectorAll('[data-key=d]').forEach((b) => b.classList.add('aim'));
      else if (t === 'more') Object.values(rows).find((r) => isOn(r.a))?.more.classList.add('aim');
      else if (!isOn(rows[t].a)) { rows[t].main.classList.add('aim'); rows[t].chip.classList.add('aim'); break; }
    }
  }
  $('coach-close').addEventListener('click', () => { coachOff = true; coach(); if (phone) sizeCards(); });
  $('pplay').addEventListener('click', () => toggle());

  // appel, écran verrouillé… : le son reprend au prochain contact
  addEventListener('pointerdown', () => { if (playing && ctx.state !== 'running') ctx.resume(); });

  let lit = new Set();
  function light(on) {
    for (const el of lit) if (!on.has(el)) el.classList.remove('on');
    for (const el of on) if (!lit.has(el)) el.classList.add('on');
    lit = on;
  }
  function frame() {
    if (!playing) return;
    const now = heardTime(), pos = position(now), on = new Set();
    events = events.filter((e) => e.end > now);
    for (const e of events) {
      if (e.t > now) continue;
      for (const s of e.starts) { const el = e.ver?.els?.get(s); if (el) on.add(el); }
    }
    light(on);
    if (anchor) lightGrid(pos);
    if (anchor) for (const c of Object.values(cards)) if ((phone ? c.mini && !$('home').hidden : !c.mini && !shownHidden.has(c.name))) drawCard(c, pos);
    requestAnimationFrame(frame);
  }
  // indépendant de l'affichage : marche même si l'onglet est en arrière-plan
  setInterval(() => {
    if (!playing || !anchor) return;
    const pos = position();
    if (dropBar !== null && pos >= dropBar + 1) dropBar = null;
    if (!seg.ready && !jump && dropBar === null && pos >= seg.end - (part().cut ? 1.9 : 0.9)) prepare();
    drawCount();
    if (!later.length) return;
    const due = later.filter((l) => l.at <= pos);
    later = later.filter((l) => l.at > pos);
    due.forEach((l) => l.run());
  }, 20);

  // ================================================================ jouer / arrêter
  async function play() {
    if (!ready || playing) return;
    playing = true;
    const resumed = ctx.resume(); // dans le geste même : exigé par iPhone
    document.body.classList.remove('waiting');
    $('idle').hidden = true;
    $('stage').hidden = false;
    $('pad').hidden = !phone;
    $('keys').hidden = phone;
    $('play-label').textContent = $('pplay').textContent = 'arrête';
    sizeCards();
    if (!everPlayed) startTyping(partsIn([$('stage')]));
    if (!everPlayed && IPHONE) {
      $('notice').textContent = 'pas de son ? vérifie le mode silencieux';
      $('notice').hidden = false;
      setTimeout(() => { $('notice').hidden = true; }, 8000);
    }
    everPlayed = true;
    drawPad();
    coach();
    await resumed;
    if (!playing) return;
    events = [];
    anchor = null;
    gate.gain.cancelScheduledValues(0);
    gate.gain.setTargetAtTime(1, ctx.currentTime, 0.005);
    if (chaining && state.cur) { load(0); commit(); }
    await chain;
    if (!playing || repl.scheduler.started) return;
    jump = false;
    startPart(0);
    timeline = [{ ...timeline.at(-1), from: 0, origin: 0, pat: null }];
    await repl.scheduler.start();
    startMove();
    drawSong();
    requestAnimationFrame(frame);
  }
  function stop() {
    if (!playing) return;
    if (rec) endRecord();
    filterUp();
    endBuild();
    playing = false;
    gate.gain.cancelScheduledValues(0);
    gate.gain.setTargetAtTime(0, ctx.currentTime, 0.015);
    repl.stop();
    events = [];
    light(new Set());
    // on repartira du début avec la dernière version
    stopMove();
    jump = false;
    later = [];
    dropBar = null;
    for (const c of Object.values(cards)) c.cache.clear();
    commit();
    drawSong();
    $('play-label').textContent = $('pplay').textContent = 'joue';
  }
  const toggle = () => (playing ? stop() : play());

  // ================================================================ enregistrement
  // on capte exactement ce qui sort, puis on en fait un fichier WAV, sans rien envoyer
  const LONGEST = 300; // secondes
  let rec = null, recorderReady = null, takeUrl = null, takeFile = null;
  const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const recLabel = (text, on) => { for (const b of document.querySelectorAll('.rec')) { b.textContent = text; b.classList.toggle('on', on); } };
  let noticeTimer;
  function say(text) {
    $('notice').textContent = text;
    $('notice').hidden = false;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => { $('notice').hidden = true; }, 5000);
  }
  async function record() {
    if (rec) return playing ? stop() : endRecord();
    if (state.parts.every((_, i) => !weight(bodyOf(i)))) return say('ajoute d’abord un son');
    if (chaining) { // tout le morceau, du début à la fin
      stop();
      say('du début à la fin');
    }
    const mine = (rec = { chunks: [], frames: 0 });
    done('rec');
    recLabel('stop 0:00', true);
    try {
      recorderReady ??= ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([`registerProcessor('prise', class extends AudioWorkletProcessor {
        constructor() { super(); this.b = new Float32Array(8192); this.n = 0; this.port.onmessage = () => { this.port.postMessage(this.b.slice(0, this.n)); this.port.postMessage(null); this.done = true; }; }
        process([i]) {
          if (this.done) return false;
          const l = i[0], r = i[1] || l;
          for (let k = 0; k < 128; k++) { this.b[this.n++] = l ? l[k] : 0; this.b[this.n++] = r ? r[k] : 0; }
          if (this.n === this.b.length) { this.port.postMessage(this.b); this.b = new Float32Array(8192); this.n = 0; }
          return true;
        } })`], { type: 'text/javascript' })));
      await recorderReady;
      if (rec !== mine) return;
      mine.node = new AudioWorkletNode(ctx, 'prise', { numberOfOutputs: 0 });
      mine.node.port.onmessage = ({ data }) => {
        if (!data) return mine.finish();
        mine.chunks.push(data);
        mine.frames += data.length / 2;
        if (rec !== mine) return;
        const s = mine.frames / ctx.sampleRate;
        recLabel(`stop ${clock(s)}`, true);
        if (s >= LONGEST) { say('5 minutes maximum'); stop(); }
      };
      gate.connect(mine.node);
      if (!playing) await play();
    } catch (e) {
      console.error(e);
      recorderReady = null;
      rec = null;
      recLabel('enregistre', false);
      say('enregistrement impossible ici');
    }
  }
  async function endRecord() {
    const mine = rec;
    rec = null;
    recLabel('enregistre', false);
    if (!mine?.node) return;
    await new Promise((r) => setTimeout(r, 150)); // laisse le son s'éteindre proprement
    const finished = new Promise((r) => { mine.finish = r; setTimeout(r, 1000); });
    mine.node.port.postMessage(0);
    await finished;
    gate.disconnect(mine.node);
    const blob = toWav(mine);
    if (!blob) return say('aucun son enregistré');
    const d = new Date(), two = (n) => String(n).padStart(2, '0');
    const name = `ma-prod-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}-${two(d.getHours())}h${two(d.getMinutes())}.wav`;
    if (takeUrl) URL.revokeObjectURL(takeUrl);
    takeUrl = URL.createObjectURL(blob);
    takeFile = new File([blob], name, { type: 'audio/wav' });
    $('take-audio').src = takeUrl;
    Object.assign($('take-save'), { href: takeUrl, download: name });
    offerCode(name);
    $('take-info').textContent = `${clock((blob.size - 44) / 4 / ctx.sampleRate)} · ${Math.max(1, Math.round(blob.size / 1e6))} Mo · WAV`;
    $('take-share').hidden = !(TOUCH && navigator.canShare?.({ files: [takeFile] }));
    $('take').showModal();
  }
  // WAV stéréo 16 bits : silence du début coupé, volume remis au maximum sans saturer
  function toWav({ chunks }) {
    let peak = 0, first = -1, at = 0;
    for (const c of chunks) {
      for (let i = 0; i < c.length; i++) {
        const a = Math.abs(c[i]);
        if (a > peak) peak = a;
        if (first < 0 && a > 1e-4) first = (at + i) & ~1;
      }
      at += c.length;
    }
    if (peak < 1e-3) return null;
    const n = at - first, gain = 0.95 / peak, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf), rate = ctx.sampleRate;
    const word = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    word(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); word(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); word(36, 'data'); v.setUint32(40, n * 2, true);
    const pcm = new Int16Array(buf, 44);
    let o = -first;
    for (const c of chunks) for (let i = 0; i < c.length; i++, o++) if (o >= 0) pcm[o] = c[i] * gain * Math.min(1, o / 400) * 32767;
    return new Blob([buf], { type: 'audio/wav' });
  }
  // tout le morceau en un seul texte, à coller dans Strudel (strudel.cc)
  function songCode() {
    const { min, max } = M.curseurs.filtre, open = state.sl.filtre;
    const used = new Set(), blocks = [], order = [];
    let head = '';
    state.parts.forEach((p, i) => {
      const [top, ...tracks] = versionOf(i).code.trimEnd().split('\n\n');
      head = top.replace(/(let filtre = slider\()[^,]*/, `$1${format('filtre', open)}`);
      const on = tracks.map((t) => t.match(/^(\w+): ([\s\S]*)$/)).filter((m) => m && m[1][0] !== '_');
      const title = p.kind ? partName(i) : 'boucle', n = barsOf(p);
      let name = title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\W+/g, '_');
      while (used.has(name)) name += '_';
      used.add(name);
      order.push(`  [${n}, ${name}],`);
      let body = on.length ? `stack(\n${on.map((m) => `  // ${M.noms[m[1]]}\n  ${m[2].trimEnd().replace(/\n/g, '\n  ')},\n`).join('')})` : 'silence';
      if (p.move) {
        const [wave, top2] = p.move === 'ouvre' ? ['saw', open < 1500 ? Math.min(max, 3000) : open] : ['isaw', open];
        body = `((filtre) => ${body})(${wave}.rangex(${min}, ${format('filtre', Math.max(top2, min + 1))}).slow(${n}))`;
      }
      if (p.cut) body += `.mask("<1!${n - 1} 0>")`; // silence sur la dernière mesure
      blocks.push(`// ${title}, ${n} mesure${n > 1 ? 's' : ''}\nconst ${name} = ${body}`);
    });
    const sounds = Object.entries(M.sons).map(([n, files]) => `${n}: [${files.map((f) => `'${f}.wav'`).join(', ')}]`).join(', ');
    return `// Mon morceau. Pour le rejouer : colle tout ce texte sur https://strudel.cc puis appuie sur « play ».

// les sons
samples({ ${sounds} }, '${new URL('sons/', location.href.split(/[?#]/)[0])}')

// le tempo et les réglages
${head}

${blocks.join('\n\n')}

// l'ordre du morceau : [nombre de mesures, partie]
arrange(
${order.join('\n')}
)
`;
  }
  let codeUrl = null;
  function offerCode(name) {
    if (codeUrl) URL.revokeObjectURL(codeUrl);
    codeUrl = URL.createObjectURL(new Blob([songCode()], { type: 'text/plain;charset=utf-8' }));
    Object.assign($('take-code'), { href: codeUrl, download: name.replace('.wav', '-code.txt') });
  }
  const audio = $('take-audio');
  $('take-play').addEventListener('click', () => { if (audio.paused) audio.play(); else { audio.pause(); audio.currentTime = 0; } });
  for (const e of ['play', 'pause', 'ended']) audio.addEventListener(e, () => { $('take-play').textContent = audio.paused ? 'écoute' : 'arrête'; });
  $('take-share').addEventListener('click', () => navigator.share({ files: [takeFile] }).catch(() => {})); // annulé : rien à faire
  $('take-close').addEventListener('click', () => $('take').close());
  $('take').addEventListener('close', () => { audio.pause(); audio.currentTime = 0; });

  // ================================================================ sauvegarde et partage
  // un morceau = un petit texte de réglages. Il reste sur l'appareil, ou s'écrit dans le lien
  // (après le #, que le navigateur n'envoie à aucun serveur).
  const SHELF = 'live-morceau:';
  let songId = null, savedText = '', shelfBroken = false;
  const only = (o, ok) => Object.keys(o ?? {}).filter((k) => o[k] && ok(k));

  function pack() {
    return {
      f: 1, h: 1, sl: { ...state.sl }, cle: state.cle, gamme: state.gamme,
      p: state.parts.map((p, i) => {
        const b = bodyOf(i);
        return {
          k: p.kind, n: p.bars, m: p.move, c: p.cut ? 1 : 0, d: p.debut, z: p.vers,
          v: Object.fromEntries(Object.entries(b.v).filter(([, x]) => x)),
          g: Object.fromEntries(Object.entries(b.g).map(([id, g]) => [id, [g.steps, ...g.cells.map((row) => row.map((c) => c.join(',')).join('.'))]])),
          o: Object.fromEntries(Object.entries(b.mods).filter(([, l]) => l.length).map(([piste, l]) => [piste, l.map((x) => [x.id, x.v])])),
          t: PISTES.filter((x) => !b.out[x]), e: M.ajouts.filter((a) => a.element && !b.off[a.id]).map((a) => a.id), x: only(b.mute, (k) => PISTES.includes(k)),
        };
      }),
    };
  }
  // un lien peut venir de n'importe qui, et son contenu devient du code :
  // on ne garde que des choix connus du site, jamais de texte libre
  function unpack(d) {
    const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
    const int = (x, lo, hi, or) => (Number.isInteger(x) && x >= lo && x <= hi ? x : or);
    const obj = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});
    const list = (x) => (Array.isArray(x) ? x : []);
    if (obj(d).f !== 1 || !list(d.p).length) throw new Error('lien illisible');
    const s = blank();
    for (const [k, c] of Object.entries(M.curseurs)) if (typeof obj(d.sl)[k] === 'number' && has(d.sl, k)) s.sl[k] = +format(k, Math.min(c.max, Math.max(c.min, d.sl[k])));
    s.cle = int(d.cle, 0, M.bases.length - 1, 0);
    s.gamme = int(d.gamme, 0, M.gammes.length - 1, 0);
    const cells = (id, text, steps) => {
      const piste = trackOf(id), conf = M.grilles[piste], names = rowsOf(piste).filter((r) => r.tok === id).map((r) => r.val);
      const row = String(text).split('.').slice(0, steps).map((c) => {
        const vals = c.split(',').filter(Boolean).map((x) => (/^-?\d{1,2}$/.test(x) ? +x : x)).filter((x) => names.includes(x) || (conf.tenue && (x === '~' || x === '_')) || (!conf.lignes && Number.isInteger(x) && Math.abs(x) <= 14 && (!conf.seule || (x >= 0 && x < 8))));
        return [...new Set(vals)].slice(0, conf.tenue || conf.seule ? 1 : 12);
      });
      while (row.length < steps) row.push([]);
      if (!conf.tenue) return row;
      return d.h === 1 ? lone(row.map((c) => (c[0] === '~' ? [] : c))) : fromHeld(row);
    };
    s.parts = d.p.slice(0, 64).map((raw) => {
      const p = obj(raw), b = blank(), body = { v: b.v, g: {}, mods: {}, out: {}, off: {}, mute: {} };
      for (const id of Object.keys(M.valeurs)) if (has(obj(p.v), id)) body.v[id] = int(p.v[id], 0, M.valeurs[id].length - 1, 0);
      for (const [id, g] of Object.entries(obj(p.g))) {
        if (!has(M.valeurs, id) || !trackOf(id) || !Array.isArray(g)) continue;
        const steps = [4, 6, 8, 12, 16, 24, 32].includes(g[0]) ? g[0] : 16, rows = g.slice(1, 5).map((r) => cells(id, r, steps));
        if (rows.length) body.g[id] = { bars: rows.length, steps, cells: rows };
      }
      for (const piste of PISTES) {
        const seen = new Set();
        const mods = list(obj(p.o)[piste]).filter((m) => Array.isArray(m) && typeof m[0] === 'string' && has(M.outils, m[0]) && toolsOf(piste).includes(m[0]) && !seen.has(m[0]) && seen.add(m[0]))
          .map(([id, v]) => ({ id, v: int(v, 0, (M.outils[id].v?.length ?? 1) - 1, 0) }));
        if (mods.length) body.mods[piste] = mods;
        if (!list(p.t).includes(piste)) body.out[piste] = true;
        if (list(p.x).includes(piste)) body.mute[piste] = true;
      }
      for (const a of M.ajouts) if (a.element && !list(p.e).includes(a.id)) body.off[a.id] = true;
      if (M.ajouts.every((a) => !a.element || body.off[a.id])) body.out.drums = true;
      return { kind: M.parties.some((k) => k.id === p.k) ? p.k : 'trame', bars: int(p.n, 1, 32, 8), move: ['ouvre', 'ferme'].includes(p.m) ? p.m : '', cut: p.c === 1, debut: p.d === 'impact' ? 'impact' : '', vers: ['souffle', 'roulement', 'tout'].includes(p.z) ? p.z : '', body };
    });
    Object.assign(s, s.parts[0].body);
    s.parts[0].body = null;
    return s;
  }

  // texte <-> lien court
  const through = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
  async function linkOf(song) {
    let bytes = new TextEncoder().encode(JSON.stringify(song)), sort = '0';
    try { bytes = await through(bytes, new CompressionStream('deflate-raw')); sort = '1'; } catch { /* vieux navigateur : lien plus long */ }
    let bin = '';
    for (const b of bytes) bin += String.fromCharCode(b);
    return `${location.href.split(/[?#]/)[0]}#m=${sort}${btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
  }
  async function songIn(hash) {
    const [, sort, data] = hash.match(/^#m=([01])([\w-]{1,60000})$/) ?? [];
    if (!data) throw new Error('lien illisible');
    let bytes = Uint8Array.from(atob(data.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
    if (sort === '1') { // on s'arrête si le contenu gonfle anormalement
      const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), out = [];
      let n = 0;
      for (;;) {
        const { done: end, value } = await reader.read();
        if (end) break;
        if ((n += value.length) > 1e6) { reader.cancel(); throw new Error('lien trop gros'); }
        out.push(value);
      }
      bytes = new Uint8Array(await new Blob(out).arrayBuffer());
    }
    return unpack(JSON.parse(new TextDecoder().decode(bytes)));
  }

  // les morceaux gardés sur cet appareil
  function shelf() {
    const all = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key.startsWith(SHELF)) continue;
        try { const { at, song } = JSON.parse(localStorage.getItem(key)); all.push({ id: key.slice(SHELF.length), at: +at || 0, state: unpack(song) }); } catch { /* abîmé : ignoré */ }
      }
    } catch { shelfBroken = true; }
    return all.sort((a, b) => b.at - a.at);
  }
  const empty = () => fresh() || state.parts.every((_, i) => !weight(bodyOf(i)));
  function autosave() {
    if (!everPlayed || empty()) return;
    const song = pack(), text = JSON.stringify(song);
    if (text === savedText) return;
    songId ??= Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    try { localStorage.setItem(SHELF + songId, JSON.stringify({ at: Date.now(), song })); } catch {
      if (!shelfBroken) say('sauvegarde impossible : copie le lien');
      shelfBroken = true;
      return;
    }
    savedText = text;
    // un morceau reçu et modifié devient le tien : l'adresse ne doit plus ramener l'original
    if (location.hash) window.history.replaceState(null, '', location.pathname + location.search);
  }
  setInterval(autosave, 1500);
  addEventListener('pagehide', autosave);
  document.addEventListener('visibilitychange', () => { if (document.hidden) autosave(); });
  addEventListener('hashchange', () => { if (location.hash.startsWith('#m=')) location.reload(); });

  // met un morceau en place, à l'arrêt
  function setSong(next, id) {
    if (open) { if (phone) closeTrack(); else openEditor(open); }
    if (rec) endRecord();
    if (playing) stop();
    clearInterval(glide); glide = null; held = null;
    state = next ?? blank();
    songId = id;
    history.length = 0;
    panel = null; lastStyle = null;
    if (!next) { step = 0; if (!used.rec) coachOff = false; }
    chaining = state.parts.length > 1;
    savedText = next ? JSON.stringify(pack()) : '';
    for (const k of Object.keys(state.sl)) { sliders[k].value = state.sl[k]; if (ready) setSlider(k, state.sl[k]); }
    if (!ready) return;
    commit();
    drawPad();
    drawSong();
  }
  const songName = (s) => {
    const names = s.parts.map((p) => M.parties.find((k) => k.id === p.kind)?.nom);
    return names.length > 5 ? `${names.slice(0, 4).join(', ')}… ${names.length} parties` : names.join(', ');
  };
  const when = (at) => new Date(at).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  let link = '';
  async function openSave() {
    if (!ready || !everPlayed) return;
    autosave();
    link = '';
    $('save-copy').textContent = 'copie le lien';
    $('save-link').hidden = true;
    const none = empty();
    $('save-copy').hidden = none;
    $('save-share').hidden = none || !(TOUCH && navigator.share);
    $('save-info').textContent = none ? 'encore vide'
      : shelfBroken ? 'sauvegarde impossible ici : copie le lien'
        : 'gardé sur cet appareil';
    drawShelf();
    $('save').showModal();
    if (!none) link = await linkOf(pack());
  }
  function drawShelf() {
    const all = shelf();
    $('library').replaceChildren(...(all.length ? [el('b', { textContent: 'mes morceaux' })] : []), ...all.map((s) => {
      const main = tap([songName(s.state), el('span', { textContent: `${when(s.at)} · ${s.state.sl.tempo} bpm` + (s.id === songId ? ' · ouvert' : '') })], () => {
        $('save').close();
        if (s.id === songId) return;
        autosave();
        setSong(s.state, s.id);
        play();
      });
      if (s.id === songId) main.setAttribute('aria-current', 'true');
      let sure = false;
      const del = tap('supprime', () => {
        if (!sure) { sure = true; del.textContent = 'sûr ?'; setTimeout(() => { sure = false; del.textContent = 'supprime'; }, 3000); return; }
        localStorage.removeItem(SHELF + s.id);
        drawShelf();
      });
      return el('div', {}, main, del);
    }));
  }
  $('save-copy').addEventListener('click', async () => {
    if (!link) return;
    try { await navigator.clipboard.writeText(link); $('save-copy').textContent = 'copié'; } catch {
      $('save-copy').textContent = 'copie-le ici';
      Object.assign($('save-link'), { value: link, hidden: false });
      $('save-link').select();
    }
  });
  $('save-share').addEventListener('click', () => link && navigator.share({ title: 'mon morceau', url: link }).catch(() => {}));
  $('save-close').addEventListener('click', () => $('save').close());
  function newSong() {
    autosave();
    if (location.hash) window.history.replaceState(null, '', location.pathname + location.search);
    setSong(null, null);
  }
  $('save-new').addEventListener('click', () => { $('save').close(); newSong(); play(); });
  $('idle-new').addEventListener('click', newSong); // le clic continue et lance la lecture

  // ================================================================ clavier et boutons
  const actions = { y: () => openPart('style'), m: () => openPart('mix'), l: openSave, t: toggleChain, s: record, d: drop, r: shuffle, z: undo, b: build, e: nextEditor, h: () => { $('keys').hidden = !$('keys').hidden; } };
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
    if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) toggle(); return; }
    if (e.repeat || !everPlayed) return;
    const digit = e.code.match(/^(?:Digit|Numpad)([1-8])$/); // marche aussi sur clavier français
    if (digit) return touchSound(M.ajouts.filter((a) => !a.comme)[digit[1] - 1]);
    const key = e.key.toLowerCase();
    if (key === 'f') filterDown(); else actions[key]?.();
  });
  addEventListener('keyup', (e) => {
    if (e.code === 'Space') e.preventDefault();
    if (e.key.toLowerCase() === 'f') filterUp();
  });
  addEventListener('blur', filterUp);
  document.addEventListener('click', () => { if (!everPlayed) play(); });
  $('play').addEventListener('click', toggle);
  for (const b of document.querySelectorAll('#keys [data-key], #pad [data-key]')) b.addEventListener('click', () => actions[b.dataset.key]());
  $('filter').addEventListener('pointerdown', filterDown);
  for (const up of ['pointerup', 'pointercancel']) addEventListener(up, filterUp);
  $('volume').addEventListener('input', () => volume?.gain.setTargetAtTime(loudness($('volume').value), ctx.currentTime, 0.015));
  addEventListener('resize', () => { if (everPlayed) sizeCards(); });

  // ================================================================ démarrage
  async function boot() {
    // Strudel 1.4.0 ferme le contexte audio qu'il crée lui-même : on lui fournit le nôtre
    // iPhone : demande à jouer même si le bouton silencieux est activé
    if (navigator.audioSession) try { navigator.audioSession.type = 'playback'; } catch { /* tant pis */ }
    // au téléphone, un peu plus de marge pour éviter les craquements
    ctx = new AudioContext({ latencyHint: TOUCH ? 'balanced' : 'interactive' });
    makeMix();
    repl = await window.initStrudel({
      audioContext: ctx,
      onSchedule,
      editPattern: (pattern) => { evaluating.pattern = pattern; return mix; },
      // Strudel réinstalle ".p" (le nom des pistes) à chaque lecture du code
      beforeEval: () => {
        const register = S.Pattern.prototype.p, ver = evaluating;
        S.Pattern.prototype.p = function (id) { ver.tracks[id] = this; return register.call(this, id); };
      },
    });
    followFilters();
    await Promise.all([S.initAudio(), loadSounds(), document.fonts.ready]);
    buildMaster();
    buildScreen();
    buildPad();
    // un lien reçu, sinon le dernier morceau gardé, sinon une page blanche
    let hello = null, broken = false;
    if (location.hash.startsWith('#m=')) {
      try { setSong(await songIn(location.hash), null); hello = 'écouter le morceau reçu'; } catch (e) { console.warn(e); broken = true; }
    }
    if (!hello) { const last = shelf()[0]; if (last) { setSong(last.state, last.id); coachOff = true; hello = 'reprendre ton morceau'; } }
    for (const k of Object.keys(state.sl)) { fill(tokens['~' + k], '', []); }
    await commit();
    if (!timeline.length) throw new Error('code');
    for (const k of Object.keys(state.sl)) setSlider(k, state.sl[k]);
    if (small.matches) $('volume').value = 0.8;
    volume.gain.value = loudness($('volume').value);
    drawSong();
    layout();
    ready = true;
    $('idle-text').textContent = TOUCH ? 'touche l’écran' : 'appuie sur espace';
    if (hello) {
      $('idle-sub').textContent = hello;
      $('idle-new').hidden = false;
    }
    if (broken) $('idle-sub').textContent = 'lien abîmé';
    $('idle-sub').hidden = false;
    document.body.classList.add('waiting');
  }
  boot().catch((err) => {
    console.warn(err);
    $('idle-text').textContent = 'le son n’a pas pu se charger, recharge la page';
  });

  // repères pour les vérifications automatiques
  window.__live = {
    get ctx() { return ctx; }, get gate() { return gate; }, get events() { return events; }, get pos() { return position(); },
    get state() { return state; }, get timeline() { return timeline; }, openEditor, gridOf, gridText, get page() { return page; }, openTrack, closeTrack, toggleSound, isOn, get code() { return timeline.at(-1).ver.code; }, get repl() { return repl; }, get hidden() { return hidden; }, commit, setSlider, get seg() { return seg; }, get chaining() { return chaining; }, get dbg() { return { jump, dropBar, playing, later: later.map((l) => l.at) }; }, goTo, addPart, applyStyle, pack, unpack, setSong, play, stop, linkOf, songIn, shelf, songCode, versionOf, sliders,
    // relit un texte de code avec le moteur du site, sans le jouer
    async read(code) {
      const ver = { code, tracks: {}, sliderAt: new Map([...code.matchAll(/(\w+)(?: = slider)?\((?=[\d.]+(?:,|\/))/g)].map((m) => [m.index + m[0].length, m[1] === 'setcpm' ? 'tempo' : m[1]])) };
      return (await evaluate(ver)) ? ver.pattern : null;
    }, filters, buildVersion,
  };
})();
