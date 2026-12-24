// Pants on Fire and Never Have I Ever on the TV, for party-tv.js, which asks here first for
// the words over the screen and what goes in the middle of it.
(function (root) {
  const { esc, plural } = P;
  const PLAYS = { fire: true, never: true };
  const ANON = '<span class="face none"></span>';
  const FLAME = '<svg viewBox="0 0 60 90" aria-hidden="true"><path class="f1" d="M30 2C34 20 56 34 56 60C56 78 44 88 30 88S4 78 4 60C4 46 14 38 18 24C22 30 24 34 25 38C31 28 32 14 30 2Z"/><path class="f2" d="M31 32C33 44 46 52 46 66C46 79 39 85 30 85S14 79 14 67C14 57 21 52 23 44C26 48 27 51 28 54C31 48 32 40 31 32Z"/><path class="f3" d="M31 56C32 63 38 67 38 74C38 81 35 84 30 84S22 81 22 75C22 69 27 66 28 61C30 63 30 60 31 56Z"/></svg>';
  const STAR = '<svg viewBox="-12 -12 24 24" aria-hidden="true"><path d="M0-9 2.6-3.4 8.7-2.8 4.1 1.3 5.5 7.4 0 4.2-5.5 7.4-4.1 1.3-8.7-2.8-2.6-3.4Z"/></svg>';
  const LIGHTS = 9;     // flames along the front of the stage: the time the story has left

  root.SecretsTV = {
    has: play => !!PLAYS[play],
    // `by` finds a player, `face` draws one.
    make({ by, face, nameOf }) {
      const people = (v, pids) => pids.map(pid => by(v, Number(pid))).filter(Boolean);

      function headline(v, out) {
        const { phase, turn: t, reveal: r } = v, name = nameOf(v, t?.actor);
        if (v.play === 'never') return phase === 'reveal' && !r.void ? v.shown.text : 'Never have I ever…';
        if (r?.void) return 'The storyteller has left';
        if (phase === 'pick') return `${name} is choosing a story`;
        if (phase === 'tell') return `${name} has the floor`;
        if (phase === 'vote') return `Do you believe ${name}?`;
        return !out ? `${name}’s story was…` : r.truth ? 'Every word of it was true' : `${name} made it all up`;
      }

      // The storyteller in the spotlight, with the footlights along the front of the stage.
      const lights = (n, cls = '') => `<div class="lights ${cls}">${Array.from({ length: LIGHTS }, (_, k) => `<i class="fl${k % 3}${k < n ? '' : ' cold'}">${FLAME}</i>`).join('')}</div>`;
      const lit = v => v.phase === 'tell' && v.limit ? Math.ceil((v.paused != null ? v.paused : Math.max(0, v.until - P.now())) / v.limit * LIGHTS) : LIGHTS;
      function stage(v, side) {
        const t = v.turn, p = by(v, t.actor);
        return `<div class="limelight"><div class="spot"><i class="beam"></i><div class="teller p${p?.colour}">${p && face(p) || ANON}</div>${lights(LIGHTS)}</div><div class="told">${side}</div></div>`;
      }
      const topic = v => `<p class="topic"><small>The story</small><b>${esc(v.turn.text)}</b></p>`;
      function fire(v) {
        const { phase, turn: t, reveal: r } = v;
        if (phase === 'pick') return stage(v, '<p class="big-line">True, or made&nbsp;up?<br><span>Listen closely.</span></p>');
        if (phase === 'tell') return stage(v, `${topic(v)}<p class="quizzed">Then ask questions</p>`);
        if (phase === 'vote') return stage(v, `${topic(v)}<div class="calls"><b class="call yes">True</b><b class="call no">Made up</b></div>`);
        if (r.void) return '';
        const all = Object.entries(r.votes), step = Math.min(260, 1600 / Math.max(1, all.length));
        let n = 0;
        const side = v0 => all.filter(([, x]) => x === v0).map(([pid]) => by(v, Number(pid))).filter(Boolean).map(p => `<i class="p${p.colour}" data-at="${Math.round(900 + step * n++)}" data-note>${face(p) || ANON}</i>`).join('');
        const p = by(v, t.actor), yes = side(0), no = side(1);
        const call = (cls, word, who, right, count = who.split('data-note').length - 1) => `<div class="jury ${cls}" data-at="${r.wait}" data-cls="${right ? 'right' : 'wrong'}"><b class="call">${word}</b><span class="said${count > 5 ? ' many' : ''}">${who}</span></div>`;
        return `<div class="limelight result ${r.truth ? 'honest' : 'liar'}" data-at="${r.wait}"><div class="spot"><i class="beam"></i><i class="halo"></i><div class="teller p${p?.colour}">${p && face(p) || ANON}</div><div class="blaze">${[0, 1, 2, 3, 4].map(k => `<i class="b${k}">${FLAME}</i>`).join('')}</div><strong class="stampd">${r.truth ? 'True' : 'Lie'}</strong></div>
          <div class="told">${topic(v)}${call('yes', 'True', yes, r.truth)}${call('no', 'Made up', no, !r.truth)}</div></div>`;
      }

      // Never Have I Ever: a coin for everybody who answered, turning over one at a time
      // until there are as many as have. (Which is whose, nobody knows: they are only counted.)
      function never(v) {
        const r = v.reveal, said = v.shown.text.replace(/^Never have I ever /, '');
        if (!r) return `<div class="own-up">${Art.cut('never')}<p>…${esc(said)}</p></div>`;
        const step = Math.min(480, 3600 / Math.max(1, r.have));
        const at = k => Math.round(1000 + step * k);
        const near = Object.entries(r.guesses).map(([pid, n]) => ({ p: by(v, Number(pid)), n, d: Math.abs(n - r.have) })).filter(g => g.p).sort((a, b) => a.d - b.d || a.n - b.n);
        const best = near[0]?.d ?? 0;
        return `<div class="confess fitted ${r.of > 10 ? 'many' : ''}"><div class="tot"><b class="num" data-count>0</b><span>of ${r.of} have</span></div>
          <ul class="coins">${Array.from({ length: r.of }, (_, k) => `<li${k < r.have ? ` data-at="${at(k + 1)}" data-note` : ''}><i>${STAR}</i></li>`).join('')}</ul>
          <ul class="reckon${near.length > 8 ? ' lots' : ''}">${near.map(({ p, n, d }, k) => `<li class="p${p.colour}${d === 0 ? ' spot-on' : ''}" data-at="${r.wait + k * 60}"${d === best && d < 2 ? ' data-mood="glad"' : ''}>${face(p) || ANON}<b>${esc(p.name)}</b><span class="num">${n}</span></li>`).join('')}</ul></div>`;
      }
      return {
        headline, middle: v => v.play === 'fire' ? fire(v) : never(v),
        topic: v => v.play === 'fire' ? '' : v.phase === 'reveal' ? '' : 'Nobody will know it was you',
        // Each second of a story, a little less light; and each coin turned, one more on the count.
        tick(body, v) {
          const n = lit(v);
          body.querySelectorAll('.lights i').forEach((el, k) => el.classList.toggle('cold', k >= n));
        },
        landed(body) {
          const el = body.querySelector('[data-count]');
          if (el) el.textContent = body.querySelectorAll('.coins .out').length;
        },
      };
    },
  };
})(window);
