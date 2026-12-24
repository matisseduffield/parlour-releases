// The party games on the TV: every game on the shelf but the quiz. They are drawn on the
// quiz's own question screen (#s-q in host.html) with the pieces host.js hands over, so a
// round has the same clock, names and points as a question has.
//
// A result is built up to, not put up at once: anything in it with a data-at comes at that
// many ms after the result does, and the room says when the last of it lands (`reveal.wait`),
// which is when the phones say how it went.
(function (root) {
  const { CATS, PLAYS, INPUT, esc, thousands, plural } = P;
  const ABCD = ['a', 'b', 'c', 'd'];
  // A laugh, for each that one of Tall Tales' answers got.
  const HA = '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="9.5" fill="#F0B12B"/><path d="M5 8.2Q6.2 6.4 7.6 8.2M12.4 8.2Q13.8 6.4 15 8.2" fill="none" stroke="#2B160C" stroke-width="1.6" stroke-linecap="round"/><path d="M4.6 10.8h10.8a5.4 5.2 0 0 1-10.8 0z" fill="#2B160C"/></svg>';
  const ANON = '<span class="face none"></span>';
  // What the games that go through things one at a time call them.
  const THING = { liners: 'Match-up', sketchy: 'Drawing', dial: 'Clue', fire: 'Story' };

  root.PartyTV = function (H) {
    const { $, fill, show, face, named, here } = H;
    let shown = '';        // the screen last drawn, so a view that only says who is in doesn't start it again
    let beatAt = 0;        // when the result on screen came up, on the room's clock
    let beats = [];        // what is still to come of it

    const race = root.RaceTV ? RaceTV(H) : { is: () => false };

    const by = (v, pid) => pid ? v.players.find(p => p.pid === pid) : root.CrowdTV?.voter(v);   // (0: the audience)
    const people = (v, pids) => pids.map(pid => by(v, pid)).filter(Boolean);
    const nameOf = (v, pid) => by(v, pid)?.name || 'Someone';
    // (Pants on Fire and Never Have I Ever are in secrets-tv.js.)
    const own = root.SecretsTV.make({ by, face, nameOf }), secret = v => SecretsTV.has(v.play);
    const list = words => words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;

    // What the top line says beside the game and the round.
    // (A prompt somebody here wrote says whose it is.)
    const topic = v => race.is(v) ? race.topic(v) : v.turn?.from != null ? `From ${nameOf(v, v.turn.from)}` : v.turn?.asks ? `All about ${nameOf(v, v.turn.teller)}` : secret(v) ? own.topic(v) : v.play === 'tall' ? CATS[v.cat] || '' : v.play === 'odd' ? v.shown.text : v.play === 'minds' ? 'Match the room'
      : v.turn?.artist != null ? `${nameOf(v, v.turn.artist)}’s drawing` : v.turn?.giver != null ? `${nameOf(v, v.turn.giver)}’s clue` : '';
    const count = v => {
      if (race.is(v)) return race.count(v);
      const t = v.turn, round = v.total > 1 ? `${v.i + 1} of ${v.total}` : '';
      return [PLAYS[v.play].name, t?.of > 1 && round ? `Round ${v.i + 1}` : round, t?.of > 1 ? `${THING[v.play]} ${t.at + 1} of ${t.of}` : ''].filter(Boolean).join(' · ');
    };

    // The line in the question's place; `out` once the result has landed.
    function headline(v, out) {
      if (race.is(v)) return race.headline(v, out);
      const { play, phase, turn: t, reveal: r } = v;
      if (secret(v)) return own.headline(v, out);
      if (r?.void === 'empty') return play === 'sketchy' ? 'Nobody drew a thing' : play === 'dial' ? 'Nobody gave a clue' : 'Nobody wrote a thing';
      if (r?.void === 'quiet') return `${nameOf(v, t?.teller)} ran out of time`;
      if (r?.void) return 'The odd one out has left. No points this time.';
      if (play === 'liners') return phase === 'write' ? 'Write the funniest answer you can' : t.prompt;
      if (play === 'sketchy') return phase === 'draw' ? 'Draw what your phone tells you' : phase === 'write' ? 'What could this be called?' : 'Which is the real title?';
      if (play === 'dial') return phase === 'write' ? 'Name something that sits at your spot' : `“${t.clue}”`;
      if (play !== 'odd') return v.shown.text;
      const name = pid => nameOf(v, pid);
      if (phase === 'deal') return 'Check your phone. One of you has no word.';
      if (phase === 'clue') return t.laps > 1 && t.n >= t.order.length / t.laps ? `${name(t.speaker)}, one more clue` : `${name(t.speaker)}, one clue out loud`;
      if (phase === 'vote') return 'Who has no word?';
      if (phase === 'guess') return `You caught ${name(t.odd)}. Can they name the word?`;
      if (!out) return !r.caught ? 'And the odd one out is…' : r.guess ? `${name(r.odd)} says “${r.guess}”…` : `${name(r.odd)} had no guess`;
      // (As many pointed at somebody else: said, or nobody can see why.)
      const n = pid => Object.values(r.votes || {}).filter(x => x === pid).length, on = n(r.odd);
      const tie = on > 0 && t.order.some(p => p !== r.odd && n(p) === on) && !t.order.some(p => n(p) > on);
      return !r.caught ? `${tie ? 'It’s a tie, so ' : ''}${name(r.odd)} got away with it` : r.guess === r.word ? `${name(r.odd)} was caught, and named the word` : `${name(r.odd)} was caught`;
    }

    // ---------- the middle of the screen ----------
    const hint = (play, text) => `<div class="guess">${Art.cut(play)}<p>${text}</p></div>`;

    // The answers of Tall Tales, and the titles of Sketchy, in the same places for the vote and
    // for the result. There the lies nobody fell for go out at once, then each that took
    // somebody in, on its own: who fell for it, then whose it was. The truth is last.
    function options(v) {
      const all = v.turn.options, r = v.reveal;
      const cls = `options tales n${Math.ceil(all.length / 2)}${r?.beats.length && (r.wait - 1200) / r.beats.length < 1800 ? ' hasty' : ''}`;
      return `<ol class="${cls}${r ? ' names' : ''}">${all.map((o, i) => {
        const opt = `opt opt-${ABCD[i % 4]}`;
        if (!r) return `<li class="${opt}"><span class="text">${esc(o)}</span></li>`;
        const truth = i === r.key, liars = people(v, r.by[i]), fell = people(v, r.pickers[i]), turn = r.beats.indexOf(i);
        const at = truth ? r.wait : turn < 0 ? 500 : 1200 + turn * (r.wait - 1200) / r.beats.length;
        const laughs = r.likes?.[i] ? `<i class="ha" aria-label="${plural(r.likes[i], 'laugh')}">${HA}${r.likes[i]}</i>` : '';
        const from = truth ? (v.play === 'tall' ? 'The truth' : 'The real one') : liars.length ? `${esc(list(liars.map(p => p.name)))}<i class="kind">’s ${v.play === 'tall' ? 'lie' : 'title'}</i>` : '';
        return `<li class="${opt}${fell.length ? ' picked' : ''}" data-at="${Math.round(at)}" data-cls="${truth ? 'right' : turn < 0 ? 'dim none' : 'dim'}"${turn < 0 && !truth ? '' : ' data-note'}><span class="text">${esc(o)}${from ? ` <i class="gap">\u2002</i><small>${from}${laughs}</small>` : ''}</span>${fell.length ? `<span class="pickers">${fell.map(named).join('')}<b class="cnt num">${fell.length}</b></span>` : ''}</li>`;
      }).join('')}</ol>`;
    }

    // Great Minds: the answers that matched in a row each, most first, and coming in from the
    // smallest; the rest under them.
    function minds(v) {
      const groups = v.reveal.groups.map(g => ({ ...g, who: people(v, g.by) })).filter(g => g.who.length);
      const met = groups.filter(g => g.by.length > 1), alone = groups.filter(g => g.by.length === 1);
      if (!groups.length) return '<p class="nobody">Nobody answered</p>';
      const at = i => Math.max(500, v.reveal.wait - 600 * i);
      return `<div class="minds fitted">${met.length ? `<ol class="${met.length > 4 ? 'two' : ''}">${met.map((g, i) => `<li class="opt-${ABCD[i % 4]}" data-at="${at(i)}" data-note><b>${esc(g.text)}</b><span class="pickers">${g.who.map(named).join('')}</span><span class="worth num">+${thousands(200 * g.by.length * (v.double ? 2 : 1))}</span></li>`).join('')}</ol>` : `<p class="nobody">${alone.length > 1 ? 'No two alike' : 'Only one answer'}</p>`}
        ${alone.length ? `<ul class="alone">${alone.map(g => `<li><b>${esc(g.text)}</b>${named(g.who[0])}</li>`).join('')}</ul>` : ''}</div>`;
    }

    // Everyone in the round in a row: in Odd One Out those who speak, in the order they do.
    function seats(v) {
      const t = v.turn, r = v.reveal, all = people(v, t.order ? [...new Set(t.order)] : t.who);
      const lap = t.order ? t.order.length / t.laps : 0;
      const votes = r && !r.void ? Object.entries(r.votes || {}).map(([pid, on]) => [Number(pid), on]) : [];
      const most = Math.max(0, ...all.map(p => votes.filter(([, on]) => on === p.pid).length));
      const land = k => v.play === 'point' ? 700 + 220 * k : 200 + k * Math.min(150, 1800 / votes.length);
      return `<ul class="seats ${all.length > 8 ? `rows2 across${Math.ceil(all.length / 2)}` : ''}">${all.map((p, k) => {
        const mine = votes.map(([pid, on], n) => ({ q: by(v, pid), on, at: Math.round(land(n)) })).filter(x => x.on === p.pid && x.q);
        const cls = [`p${p.colour}`, here(p) ? '' : 'away',
          v.phase === 'clue' && p.pid === t.speaker ? 'up' : '',
          v.phase === 'clue' && k < t.n % lap ? 'done' : '',
          (v.phase === 'deal' || v.phase === 'vote') && p.answered ? 'in' : ''].filter(Boolean).join(' ');
        const then = r && p.pid === r.odd ? ` data-at="${r.caught ? 0 : r.wait}" data-cls="odd"` : v.play === 'point' && r && most > 1 && mine.length === most ? ` data-at="${r.wait}" data-cls="up"` : '';
        const tally = !votes.length ? '' : all.length > 8 ? `<span class="votes num">${mine.map(({ at }, n) => `<i data-at="${at}" data-note>${n + 1}</i>`).join('')}</span>`
          : `<span class="votes">${mine.map(({ q, at }) => `<i class="p${q.colour}" data-at="${at}" data-note>${face(q) || ANON}</i>`).join('') || '&nbsp;'}</span>`;
        return `<li class="${cls}"${then}>${face(p) || ANON}<b>${esc(p.name)}</b>${tally}</li>`;
      }).join('')}</ul>`;
    }
    const words = (v, cls = '') => `<ul class="words ${cls}">${v.turn.words.map((w, i) => `<li class="opt-${ABCD[(i + (i > 3 ? 2 : 0)) % 4]}">${esc(w)}</li>`).join('')}</ul>`;

    // One-Liners: the lines side by side, and then the votes for each, and whose it was.
    function quips(v) {
      const t = v.turn, r = v.reveal, cast = r ? r.pickers.reduce((n, p) => n + p.length, 0) : 0;
      const best = r ? Math.max(...r.pickers.map(p => p.length)) : 0;
      let n = 0;
      return `<ol class="quips fitted n${t.options.length}">${t.options.map((o, i) => {
        const cls = `quip opt-${ABCD[i % 4]}`;
        if (!r) return `<li class="${cls}"><q>${esc(o)}</q></li>`;
        const won = t.options.length > 1 && best > 0 && r.pickers[i].length === best;
        const tag = t.options.length < 2 ? (r.by[i].length > 1 ? 'Snap! The same line' : 'Nobody to beat') : i === r.swept ? 'Clean sweep' : '';
        return `<li class="${cls}" data-at="${r.wait}" data-cls="${won || t.options.length < 2 ? 'best' : cast ? 'lost' : ''}"><q>${esc(o)}</q>
          <span class="for">${people(v, r.pickers[i]).map(p => `<i class="p${p.colour}" data-at="${Math.round(400 + (n++) * Math.min(260, 1600 / cast))}" data-note>${face(p) || ANON}</i>`).join('')}</span>
          <span class="wrote">${people(v, r.by[i]).map(named).join(' ')}${t.options.length > 1 && cast ? `<b class="num">${t.options.length > 4 ? r.pickers[i].length : t.together ? plural(r.pickers[i].length, 'vote') : `${Math.round(100 * r.pickers[i].length / cast)}%`}</b>` : ''}${tag ? `<em>${tag}</em>` : ''}</span></li>`;
      }).join('')}</ol>`;
    }

    // Sketchy: the drawing on its paper, and beside it what it might be called.
    const easel = v => `<div class="easel"><div class="paper">${Bits.sketch(v.turn.art)}</div><div class="side${v.turn.options?.length > 6 ? ' many' : ''}">${v.phase === 'write' ? `<p class="ask-line">Give it a title that sounds real.</p>` : options(v)}</div></div>`;

    // On the Dial: the dial, what its two ends are, and at the result everyone's needle.
    function dial(v) {
      const t = v.turn, r = v.reveal;
      const guesses = r ? Object.entries(r.votes).map(([pid, at]) => ({ p: by(v, Number(pid)), at })).filter(g => g.p).sort((a, b) => a.at - b.at) : [];
      return `<div class="meter"><b class="end">${esc(t.lo)}</b><div class="gauge"${r ? ` data-at="${r.wait}"` : ''}>${Bits.dial({ spot: r ? r.spot : null, cls: 'tv' }).replace('<circle class="hub"', `${guesses.map(g => Bits.needle(g.at, `p${g.p.colour}`)).join('')}<circle class="hub"`)}<ul class="aims">${guesses.map((g, k) => `<li class="p${g.p.colour}" data-v="${g.at}" data-at="${400 + Math.round(k * Math.min(200, 1600 / guesses.length))}" data-note>${face(g.p) || ANON}</li>`).join('')}</ul></div><b class="end">${esc(t.hi)}</b></div>`;
    }
    // Each face at the end of its needle; ones that would cover each other step in and out.
    const RINGS = [556, 666, 350, 240];
    function aim() {
      // What the two ends are: no word of theirs is broken or runs into the dial.
      const meter = $('q-body').querySelector('.meter');
      if (meter) {
        meter.classList.add('fitting');
        for (let e = 1; e > .5; e -= .05) {
          meter.style.setProperty('--e', e.toFixed(2));
          if ([...meter.querySelectorAll('.end')].every(x => x.scrollWidth <= x.clientWidth + 1)) break;
        }
        meter.classList.remove('fitting');
      }
      const last = [];
      for (const li of $('q-body').querySelectorAll('.aims li')) {
        const at = Number(li.dataset.v);
        let ring = RINGS.findIndex((r, k) => last[k] == null || at - last[k] >= 3500 / r);
        if (ring < 0) ring = last.indexOf(Math.min(...last));
        last[ring] = at;
        const [x, y] = Bits.spotAt(at, RINGS[ring]);
        li.style.left = `${(x + 210) / 14.2}%`;
        li.style.top = `${(y + 230) / 8}%`;
      }
    }

    function middle(v) {
      if (race.is(v)) return race.middle(v);
      const { phase, play, reveal: r } = v;
      if (secret(v)) return own.middle(v) || hint(play, 'On to the next one.');
      if (r?.void === 'empty' || r?.void === 'quiet') return hint(play, 'On to the next one.');
      if (play === 'tall') return phase === 'write' ? hint(play, v.turn?.asks ? `${esc(nameOf(v, v.turn.teller))} tells the truth. Everyone else makes it up.` : 'Make up an answer on your phone') : options(v);
      if (play === 'minds') return phase === 'write' ? hint(play, 'Type what you think everyone else will say') : minds(v);
      if (play === 'liners') return phase === 'write' ? hint(play, 'Then the room votes for the best one.') : quips(v);
      if (play === 'sketchy') return phase === 'draw' ? hint(play, 'Everyone has something different. No letters, no numbers.') : easel(v);
      if (play === 'dial') return phase === 'write' ? hint(play, 'Only you can see it.<br>No numbers.') : dial(v);
      if (play === 'point') return `<div class="secret fitted">${seats(v)}</div>`;
      if (phase === 'guess') return words(v);
      if (phase === 'reveal' && !r.void) return `<div class="secret fitted"><p class="the-word" data-at="${r.wait}"><small>The word was</small><b>${esc(r.word)}</b></p>${seats(v)}</div>`;
      return `<div class="secret fitted">${seats(v)}${r ? '' : words(v, 'mini')}</div>`;
    }

    // ---------- under it: who is in, or what everyone made ----------
    function names(v, fresh) {
      const foot = $('q-answered'), t = v.turn;
      if (race.is(v)) { fill(foot, ''); return race.update(v, fresh); }
      // (The seats say who is in for themselves.)
      // Those who only listen have none: they are down here, with how many are in.
      const seated = v.play === 'odd' && t.order && (v.phase === 'deal' || v.phase === 'vote') && t.who.length > new Set(t.order).size ? t.order : null;
      if ((v.play === 'odd' && !seated) || v.play === 'point' || (v.play === 'fire' && v.phase !== 'vote')) return fill(foot, '');
      // Whose drawing or clue it is has nothing to send, nor has anyone who came in too late
      // to be dealt something. The two sides of a duel don't either,
      // and who they are is not to be told yet: only how many votes there are.
      const order = v.players.filter(p => p.pid !== t.artist && p.pid !== t.giver && p.pid !== t.actor && (p.pid !== t.teller || (t.asks && v.phase === 'write')) && (!t.who || t.who.includes(p.pid))).sort((a, b) => a.pid - b.pid);
      const listed = seated ? order.filter(p => !seated.includes(p.pid)) : order;
      const hush = v.play === 'liners' && v.phase === 'vote', n = order.filter(p => p.answered).length;
      fill(foot, `<span class="tally num"></span><span class="who">${hush ? '' : listed.map(p => `<span class="dot p${p.colour}">${face(p)}${esc(p.name)}</span>`).join('')}</span>`);
      const dots = foot.lastElementChild.children;
      if (!hush) listed.forEach((p, k) => { dots[k].classList.toggle('in', !!p.answered); dots[k].classList.toggle('away', !here(p)); });
      foot.firstElementChild.textContent = hush ? `${plural(n, 'vote')} in` : `${n} of ${order.length} in`;
      if (fresh || foot._fit !== order.length) { foot._fit = order.length; H.fitWho(); }
    }
    function gains(v) {
      if (race.is(v)) return '';
      const order = v.players.filter(p => p.gain > 0).sort((a, b) => b.gain - a.gain || a.pid - b.pid);
      // (Great Minds has its points beside its answers.)
      const none = v.play === 'minds' || v.reveal.void ? '' : 'No points this time';
      return `<span class="gains${order.length > 4 ? ' many' : ''}">${order.length && v.play !== 'minds' ? order.map(p => `<span class="gain">${P.who(p)}<span class="num">+${thousands(p.gain)}</span></span>`).join('') : none ? `<span class="gain">${none}</span>` : ''}</span>`;
    }

    // ---------- a whole screen ----------
    // `then(late)` at `ms` into the result, or now if that has gone by, `late` ms ago.
    function later(ms, then) {
      const gone = P.now() - beatAt;
      if (gone >= ms) then(gone - ms); else beats.push(setTimeout(() => then(0), ms - gone));
    }
    function say(head) {
      if ($('q-text').textContent !== head) $('q-text').textContent = head;
      $('q-text').classList.toggle('long', head.length > 80);
    }
    // (Set here: the page's policy drops a style attribute. The stylesheet's own delays are
    // counted from .9 s after --since, as the quiz's result is.)
    function bring(el, late) {
      if (el.classList.contains('out')) return;
      el.style.setProperty('--since', `${-900 - Math.round(late)}ms`);
      el.classList.add('out', ...(el.dataset.cls || '').split(' ').filter(Boolean));
      if (!late && 'note' in el.dataset) H.sound()?.beat?.();
    }

    function draw(v) {
      show('s-q');
      const key = `${v.game || 0}:${v.step}`;
      const fresh = key !== shown;
      shown = key;
      for (const t of beats) clearTimeout(t);
      beats = [];
      const input = INPUT.includes(v.phase), held = v.paused != null, foot = $('q-answered');
      fill($('q-where'), `<span class="lab num">${esc(count(v))}</span><b>${esc(topic(v))}</b>${v.double ? '<em>Double points</em>' : ''}`);
      $('s-q').className = `screen ask party t-${v.play} ph-${v.phase}${held ? ' held' : ''}${race.is(v) ? ' racing' : ''}`;
      document.body.classList.add('at-party');
      if (input) {
        say(headline(v));
        P.countdown($('q-timer'), held ? null : $('q-secs'), v.until, v.limit, v.paused, secs => { H.flip(secs); H.beat(secs); H.sound()?.clock(secs); if (secret(v)) own.tick($('q-body'), v); });
        if (held) $('q-secs').textContent = 'Paused';
        H.flip(Math.ceil((held ? v.paused : Math.max(0, v.until - P.now())) / 1000));
        const drawn = fill($('q-body'), middle(v));
        $('q-fact').hidden = true;
        delete foot.dataset.at;
        names(v, fresh);
        if (drawn) fit(v);
        if (secret(v)) own.tick($('q-body'), v);
        // The drawing draws itself again.
        if (drawn && v.play === 'sketchy' && v.phase === 'write') Bits.replay($('q-body').querySelector('.sketch'), 6000, Math.max(0, P.now() - (v.at || 0) - 400));
        return;
      }
      cancelAnimationFrame($('q-timer')._raf);
      $('q-timer').firstElementChild.style.transform = 'scaleX(0)';
      $('q-secs').textContent = held ? 'Paused' : '';
      // Everything in a result is timed from when it came up, so a redraw carries on.
      if (fresh) beatAt = Math.min(P.now(), v.at || P.now());
      const drawn = fill($('q-body'), middle(v)), fact = v.reveal.fact || '', wait = v.reveal.wait || 0;
      $('q-fact').hidden = !fact;
      $('q-fact').textContent = fact;
      $('q-fact').classList.toggle('long', fact.length > 82);
      $('q-fact').classList.toggle('longer', fact.length > 90);
      const scored = fill(foot, gains(v));
      say(headline(v, P.now() - beatAt >= wait));
      if (race.is(v)) race.update(v, fresh);
      if (drawn) fit(v); else if (scored) H.fitGains();
      if (fresh) for (const el of [$('q-fact'), foot]) el.classList.remove('out');
      foot.dataset.at = $('q-fact').dataset.at = wait;
      for (const el of [...$('q-body').querySelectorAll('[data-at]'), $('q-fact'), foot]) later(Number(el.dataset.at), late => { bring(el, late); if (secret(v)) own.landed($('q-body')); });
      later(wait, () => say(headline(v, true)));
    }

    // The paper and the dial are as tall as their row is, and as wide as that makes them. The
    // width is worked out here: the browsers in older TVs give a column nothing for a width
    // that comes from aspect-ratio, and what stands beside it goes underneath.
    function shape() {
      for (const [sel, wide] of [['.paper', 1], ['.gauge', 1.775]]) {
        const el = $('q-body').querySelector(sel);
        if (!el) continue;
        el.style.width = '';
        if (!H.flowing.matches && el.offsetHeight) el.style.width = `${el.offsetHeight * wide}px`;
      }
    }

    // Set as large as the screen has room for: answers in pills as the quiz's are, the rest
    // by one number (--k) that everything in them is sized by.
    function fit(v) {
      shape();
      if (race.is(v)) return race.fit(v);
      if (v.phase === 'reveal') H.fitGains(); else if (v.play !== 'odd' && v.play !== 'point') H.fitWho();
      if ($('q-body').querySelector('.options')) return H.fitOptions();
      if (v.play === 'dial') aim();
      const body = $('q-body'), el = body.querySelector('.fitted');
      if (!el) return;
      el.style.removeProperty('--k');
      // A long name is set smaller by itself: the rest keep their size.
      const names = () => {
        const all = [...el.querySelectorAll('.seats b')];
        for (const b of all) b.style.removeProperty('--n');
        const fits = all.map(b => (b.clientWidth - 1) / b.scrollWidth);
        all.forEach((b, i) => { if (fits[i] < .99) b.style.setProperty('--n', Math.max(.4, fits[i]).toFixed(3)); });
      };
      names();
      if (H.flowing.matches) return;
      // (A card's own scrollHeight leaves out what has only run into its padding.)
      const spills = x => x.lastElementChild.getBoundingClientRect().bottom > x.getBoundingClientRect().bottom - parseFloat(getComputedStyle(x).paddingBottom) + 1;
      const wide = () => [...el.querySelectorAll('li, li > b, li > q')].filter(x => !x.closest('.seats')).some(x => x.scrollWidth > x.clientWidth + 1);
      const tall = () => body.scrollHeight > body.clientHeight + 1 || [...el.querySelectorAll('.quip')].some(spills);
      for (let k = 1; k > .45 && (tall() || wide()); k -= .05) el.style.setProperty('--k', (k - .05).toFixed(2));
      names();
    }

    return { draw, fit, ink: race.ink };
  };
})(window);
