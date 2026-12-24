// The host: a voice that says which game it is, moves things along and calls the winner.
// Its lines are recorded (scripts/voice), one small file each, fetched as they are wanted.
// sound.js hands it every screen as it arrives; it decides whether that is worth a word, and
// mostly keeps quiet. With no file, or nobody wanting it, everything else goes on as it was.
(function (root) {
  const KEY = 'parlour.voice', V = 1, KEEP = 14;
  let wanted = true;
  try { const v = localStorage.getItem(KEY); wanted = v == null ? true : JSON.parse(v) !== false; } catch {}
  const got = new Map();          // name to its sound, the newest last
  const last = {};                // which of several ways of saying a thing came last
  let now = null;                 // what is being said, or about to be
  const heard = [];               // the last few things said, for checking
  let greeted = '', scene = 0, mark = '';

  async function load(name, ctx) {
    if (got.has(name)) return got.get(name);
    const p = fetch(`voice/${name}.mp3?v=${V}`).then(r => r.ok ? r.arrayBuffer() : Promise.reject()).then(b => ctx.decodeAudioData(b)).catch(() => null);
    got.set(name, p);
    if (got.size > KEEP) got.delete(got.keys().next().value);
    return p;
  }
  // One way of several to say it, not the one from last time.
  function one(kind, n) {
    let k = 1 + Math.floor(Math.random() * n);
    if (n > 1 && k === last[kind]) k = 1 + k % n;
    last[kind] = k;
    return `${kind}-${k}`;
  }
  // Says these, one after another, `delay` seconds from now, unless the room has moved on.
  async function say(names, R, ctx, delay = 0, stale = 6) {
    const mine = scene, from = ctx.currentTime + delay;
    const all = await Promise.all(names.map(n => load(n, ctx)));
    if (mine !== scene || !wanted || ctx.state !== 'running' || ctx.currentTime > from + stale) return;
    let at = Math.max(from, ctx.currentTime, now ? now.until + 0.2 : 0);
    for (const [k, sound] of all.entries()) {
      if (!sound) continue;
      now = R.speak(sound, at - ctx.currentTime);
      heard.push(names[k]);
      if (heard.length > 40) heard.shift();
      at = now.until + 0.3;
    }
  }
  function quiet(ctx) {
    scene += 1;
    if (now && now.until > ctx.currentTime + 0.15) now.stop();
    now = null;
  }
  const often = p => Math.random() < p;

  function arrive(v, before, R, ctx) {
    const { phase, play, night } = v, first = ['lobby', 'end', 'between'].includes(before?.phase);
    // (A game's name carries on over the start of its first round.)
    if (!(before?.phase === 'intro' && !['reveal', 'end', 'board', 'between'].includes(phase))) quiet(ctx);
    if (phase === 'intro' && first) return say([...(night && !night.n && !night.swap ? [one('night', 2)] : v.teams && !(v.round > 1) && !night ? ['teams-1'] : []), play], R, ctx, 0.9);
    if (phase === 'intro' && night && night.swap !== before.night?.swap) return say([one('swap', 2), play], R, ctx, 0.9);
    if (phase === 'intro' && v.double) return say([one('double', 2)], R, ctx, 0.9);
    if (phase === 'write') {
      if (v.turn?.asks) return say(['about-1'], R, ctx, 0.6);
      if (v.turn?.from != null) return say(['own-1'], R, ctx, 0.6);
      if (v.i && often(0.35)) return say([play === 'tall' ? one('tall', 2) : one('write', 3)], R, ctx, 0.8);
      return;
    }
    if (phase === 'draw') return say([one('draw', 2)], R, ctx, 0.8);
    if (phase === 'clue' && !v.turn?.n && !v.i) return say(['clue-1'], R, ctx, 0.5);
    // (The first time somebody is up in Charades, Doodle Dash or Don't Say It, and now and then after.)
    if (phase === 'race') return v.turn?.actor != null && (v.turn.at || v.i ? often(0.25) : true) ? say(['up-1'], R, ctx, 0.5) : 0;
    if (phase === 'vote' && play !== 'point' && play !== 'never') {
      if (play === 'odd') return say(['odd-1'], R, ctx, 0.4);
      if (v.turn?.at ? often(0.2) : often(0.7)) return say([play === 'tall' && often(0.6) ? 'truth-1' : one('vote', 3)], R, ctx, 0.4);
      return;
    }
    if (phase === 'reveal') {
      const r = v.reveal || {}, n = v.players.length, won = v.players.filter(p => p.gain > 0).length, late = (r.wait || 900) / 1000 + 0.9;
      if (r.void || n < 2) return;
      if (play === 'odd') return say([r.caught ? 'caught-1' : 'away-1'], R, ctx, late - 0.7);
      if (play === 'fire') return say([r.truth ? 'true-1' : 'lie-1'], R, ctx, Math.max(0, late - 0.9));
      if (r.got && r.got.length > 1 && r.got.length >= n - (r.actor != null ? 1 : 0)) return often(0.6) ? say(['got-1'], R, ctx, late) : 0;
      if (!won) return often(0.75) ? say([one('none', 3)], R, ctx, late) : 0;
      if (['quiz', 'tall', 'minds'].includes(play) && won === n) return often(0.6) ? say([one('all', 2)], R, ctx, late) : 0;
      if (play === 'quiz' && n > 4 && won < n / 4 && often(0.5)) return say(['few-1'], R, ctx, late);
      return;
    }
    if (phase === 'board') {
      const top = [...v.players].sort((a, b) => b.score - a.score);
      const near = top[1] && top[0].score && top[1].score / top[0].score > 0.93;
      return often(0.7) ? say([near ? 'board-3' : one('board', 2)], R, ctx, 0.5) : 0;
    }
    if (phase === 'between') return say([night.n + 2 === night.of ? 'last-1' : one('next', 2)], R, ctx, 2.2);
    if (phase === 'end') return finale(v, R, ctx);
  }
  // The winner is called just before the TV shows them (P.finale has when).
  function finale(v, R, ctx) {
    if (v.players.length < 2 || v.players.every(p => !p.score)) return;
    const firsts = P.firsts(v), f = P.finale(v.players.length, firsts), win = (f.winnerAt - (P.now() - v.at)) / 1000;
    // (Two players, or two teams, and the winner is up three seconds in: still time to say so.)
    if (win < 2) return;
    // (One is lined up only once the one before it is: whichever loaded first would otherwise be
    // said first, and the winner called after the goodbye.)
    const call = firsts > 1 ? 'tie-1' : one('winner', 2), mine = scene, left = () => (f.winnerAt - (P.now() - v.at)) / 1000;
    load(call, ctx);
    Promise.resolve(win > 6 && say([one('final', 2)], R, ctx, 0.4))
      .then(() => load(call, ctx))
      .then(b => b && mine === scene && say([call], R, ctx, Math.max(0, left() - b.duration - 0.15), 1))
      .then(() => { if (mine === scene) say([one('bye', 2)], R, ctx, Math.max(0, left() + 5.5), 2); });
  }

  const safe = f => (...a) => { try { return f(...a); } catch {} };
  let button = null;
  const label = () => { if (button) { button.textContent = wanted ? 'Host on' : 'Host off'; } };
  root.Voice = {
    setup(el) {
      button = el;
      label();
      el?.addEventListener('click', safe(() => {
        wanted = !wanted;
        try { localStorage.setItem(KEY, JSON.stringify(wanted)); } catch {}
        if (!wanted && now) { now.stop(); now = null; }
        label();
      }));
    },
    // Every screen, as sound.js is shown it (`R` the band, on `ctx`).
    scene: safe((v, before, arrived, R, ctx) => {
      if (!v) return quiet(ctx);
      if (v.paused != null && now) { quiet(ctx); return; }
      if (!wanted) return;
      // The first one into a new room is said hello to.
      if (v.phase === 'lobby') {
        if (arrived) quiet(ctx);
        const fresh = v.players.length && !v.players.some(p => p.score) && !(v.round > 1);
        if (fresh && greeted !== v.code) { greeted = v.code; say([one('hello', 3)], R, ctx, 0.7); }
        return;
      }
      if (arrived && before) arrive(v, before, R, ctx);
    }),
    // The seconds left on something to answer.
    clock: safe((v, secs, R, ctx) => {
      if (!wanted || secs !== 11 || ['question', 'pick', 'tell'].includes(v.phase)) return;
      const key = `${v.game}:${v.i}:${v.phase}:${v.turn?.at}`;
      if (key === mark || !often(0.4)) return;
      mark = key;
      say([one('ten', 2)], R, ctx, 0.6, 1);
    }),
    // For checking.
    state: () => ({ wanted, kept: got.size, heard: [...heard] }),
  };
})(window);
