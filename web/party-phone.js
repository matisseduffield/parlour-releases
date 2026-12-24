// The party games on a phone: every game on the shelf but the quiz. Each returns the
// stage's HTML for what the room says now; play.js puts it there, sends what is typed or
// tapped, and keeps the line at the top (#q-where) up to date.
(function (root) {
  const { esc, plural } = P;
  const ABCD = ['a', 'b', 'c', 'd'];
  const SCENE = '<div class="scene" aria-hidden="true"></div>', ARC = '<div class="arc" aria-hidden="true"></div>';
  const WHERE = '<p class="q-where num" id="q-where"></p>';
  const by = (v, pid) => pid ? v.players.find(p => p.pid === pid) : { pid: 0, name: 'the audience', colour: 'crowd' };   // (0: a vote from crowd.js)
  const text = s => `<h1 class="q-text${s.length > 90 ? ' long' : ''}" id="q-text" tabindex="-1">${esc(s)}</h1>`;
  const locked = (what, sub) => `<div class="lockbox"><p class="stamp">Locked in</p>${what}</div><p class="sub">${sub}</p>`;
  const waiting = (head, sub = '') => `<p class="headline">${head}</p>${sub ? `<p class="sub">${sub}</p>` : ''}${SCENE}`;
  const named = p => p ? `${P.face?.(p) || ''}<span class="pname p${p.colour}">${esc(p.name)}</span>` : 'Someone';

  // Something to type, one line of it; and for whoever is stuck, one of the game's own.
  const entry = (most, label, hint, spare) => `<form class="say" id="say-form"><label class="field"><span>${label}</span><input id="say-in" maxlength="${most}" autocomplete="off" autocapitalize="sentences" enterkeyhint="send"></label>
    <p class="nope" id="nope" role="alert"></p><button class="btn primary lock" type="submit">${hint}</button></form>${spare ? '<button class="link stuck" type="button" data-spare>Stuck? Use one of ours for half the points</button>' : ''}${ARC}`;
  const options = (all, lie, attr = 'data-v', pick = -1) => `<div class="picks">${all.map((o, i) => `<button type="button" class="pickone opt-${ABCD[i % 4]}" ${attr}="${i}"${i === lie ? ' disabled' : ''}>${esc(o)}${i === lie ? '<small>Yours</small>' : i === pick ? '<small>Your pick</small>' : ''}</button>`).join('')}</div>`;
  const whos = (v, pids) => `<div class="whos${pids.length < 4 ? ' few' : pids.length < 5 ? ' four' : pids.length < 7 ? ' six' : ''}">${pids.map(p => by(v, p)).filter(Boolean).map(p => `<button type="button" class="who p${p.colour}" data-v="${p.pid}">${P.face?.(p) || '<span class="face none"></span>'}<span class="pname">${esc(p.name)}</span></button>`).join('')}</div>`;

  // Both kinds of card in Odd One Out are the same shape and colour: from across a table
  // nobody can tell the one with no word from the rest. Once it has been read it lies face
  // down, since the phone lies on the table; a tap turns it over and back (play.js).
  function card(t, down) {
    const front = t.blank
      ? '<span>Your word</span><b>No word</b><i>You’re the odd one out. Bluff.</i>'
      : `<span>Your word</span><b>${esc(t.word)}</b><i>Don’t say it. Don’t show it.</i>`;
    return down ? `<button type="button" class="word down" id="word" aria-pressed="false"><span class="back">Tap to see your word</span><span class="front">${front}</span></button>`
      : `<div class="word">${front}</div>`;
  }

  function odd(v, mine) {
    const t = v.turn, me = v.me.pid;
    if (t.out) return waiting('You’re in the next round', 'Watch this one on the TV.');
    if (v.phase === 'deal') return WHERE + card(t, mine != null) + (mine == null ? '<button class="btn primary lock" type="button" data-v="1">Got it</button>' : '<p class="sub">Waiting for the others</p>') + ARC;
    if (v.phase === 'clue') {
      const mineNow = t.speaker === me;
      // (In a big room some only listen, and are told so once.)
      const jury = !t.order.includes(me), next = t.order[t.n + 1] === me;
      return WHERE + card(t, true) + (mineNow
        ? `<p class="turn">Your turn. Say one clue out loud.</p>${mine == null ? '<button class="btn primary lock" type="button" data-v="1">Done</button>' : ''}`
        : `<p class="sub turn-of">${named(by(v, t.speaker))} is giving a clue${jury ? '.<br>You listen, then vote.' : next ? '.<br><strong>You’re next.</strong>' : ''}</p>`) + ARC;
    }
    if (v.phase === 'vote') {
      if (mine != null) return locked(`<p class="headline vote-for">${named(by(v, mine))}</p>`, 'Waiting for the others');
      return `${WHERE}${text('Who has no word?')}${whos(v, [...new Set(t.order)].filter(p => p !== me))}`;
    }
    // The last chance of whoever was caught.
    if (t.odd !== me) return waiting(`${esc(by(v, t.odd)?.name || 'Someone')} was the odd one out`, 'One guess at the word.');
    if (mine != null) return waiting('Eyes on the TV');
    return `${WHERE}${text('They got you. What was the word?')}<div class="picks">${t.words.map((w, i) => `<button type="button" class="pickone opt-${ABCD[(i + (i > 3 ? 2 : 0)) % 4]}" data-v="${i}">${esc(w)}</button>`).join('')}</div>`;
  }

  // Sketchy's paper, three colours and two widths to draw with, and the way to take a line back.
  const pad = title => `<p class="kicker">Draw this</p>${text(title)}<div class="pad" id="pad" role="img" aria-label="Your drawing">${Bits.sketch([])}</div>
    <div class="tools"><button type="button" class="crayon c0" data-crayon="0" aria-pressed="true" aria-label="Brown"></button><button type="button" class="crayon c1" data-crayon="1" aria-pressed="false" aria-label="Orange"></button><button type="button" class="crayon c2" data-crayon="2" aria-pressed="false" aria-label="Green"></button>
    <button type="button" class="tool" data-fat aria-pressed="false" aria-label="Thick line"><i></i></button><button type="button" class="tool undo" data-undo disabled>Undo</button><button class="btn primary" type="button" data-drawn disabled>Done</button></div>`;
  const ends = t => `<div class="ends"><b>${esc(t.lo)}</b><b>${esc(t.hi)}</b></div>`;

  function sketchy(v, mine, art) {
    const t = v.turn;
    if (v.phase === 'draw') {
      if (t.out) return waiting('You’re in for the titles', 'Everyone else is drawing.');
      if (mine != null) return locked(art?.length ? `<div class="pad small">${Bits.sketch(art)}</div>` : '', 'Waiting for the others');
      return pad(t.title);
    }
    if (t.sit) return waiting('That’s yours on the TV', 'Not a word.');
    if (mine != null) return locked(`<p class="headline said-it">${typeof mine === 'number' ? esc(t.options[mine]) : esc(mine === true ? 'One of ours' : mine)}</p>`, 'Waiting for the others');
    if (v.phase === 'write') return WHERE + text('What could this be called?') + entry(40, 'Make up a title', 'Send it', t.spare);
    return WHERE + text('Which is the real title?') + options(t.options, t.lie);
  }

  function liners(v, mine) {
    const t = v.turn;
    if (v.phase === 'write') {
      if (t.out) return waiting('You’re in for the votes', 'Everyone else is writing.');
      if (mine != null) return locked(`<p class="headline said-it">${esc(mine === true ? 'One of ours' : mine)}</p>`, 'Waiting for the others');
      return WHERE + text(t.prompt) + entry(45, 'Make them laugh', 'Send it', t.spare);
    }
    if (t.sit) return waiting('One of these is yours', 'No begging.');
    if (mine != null) return locked(`<p class="headline said-it">${esc(t.options[mine])}</p>`, 'Waiting for the others');
    return WHERE + text(t.prompt) + options(t.options, t.lie);
  }

  function dial(v, mine) {
    const t = v.turn;
    if (v.phase === 'write') {
      if (t.out) return waiting('You’re in for the guesses', 'Everyone else is thinking of a clue.');
      if (mine != null) return locked(`<p class="headline said-it">${esc(mine)}</p>`, 'Waiting for the others');
      return `${WHERE}${text('What sits right here?')}<div class="gauge">${Bits.dial({ spot: t.spot })}${ends(t)}</div>${entry(30, 'Your clue', 'Send it')}`;
    }
    if (t.sit) return waiting('Your clue is on the TV', 'Keep a straight face.');
    if (mine != null) return locked(`<div class="gauge">${Bits.dial({ hand: mine })}${ends(t)}</div>`, 'Waiting for the others');
    return `${WHERE}${text(`“${t.clue}”`)}<div class="gauge turns" id="gauge">${Bits.dial({ hand: 50 })}${ends(t)}<input type="range" id="turn" min="0" max="100" value="50" aria-label="From ${esc(t.lo)} to ${esc(t.hi)}"></div><button class="btn primary lock" type="button" id="set" disabled>Turn the dial</button>`;
  }

  // What this phone shows while the room is waiting for something. `mine` is what it has sent
  // (true, for a moment, when it asked for one of the game's own), `art` its own drawing.
  function ask(v, mine, art) {
    const t = v.turn;
    if (!t) return waiting('Watch the TV');
    if (SecretsPhone.has(v.play)) return SecretsPhone.ask(v, mine, { WHERE, ARC, waiting, locked, by, text });
    if (window.RacePhone?.is(v)) return RacePhone.ask(v);
    if (v.play === 'odd') return odd(v, mine);
    if (v.play === 'sketchy') return sketchy(v, mine, art);
    if (v.play === 'liners') return liners(v, mine);
    if (v.play === 'dial') return dial(v, mine);
    if (v.play === 'point') {
      if (t.out) return waiting('You’re in the next one');
      if (mine != null) return locked(`<p class="headline vote-for">${named(by(v, mine))}</p>`, 'Waiting for the others');
      return WHERE + text(v.shown.text) + whos(v, t.who);
    }
    // A question of their own, or about them: they know the answer, and sit the rest out.
    if (t.sit) return t.asks ? waiting('It’s all about you', 'Keep a straight face.') : waiting('Yours is up', 'Not a word.');
    if (v.phase === 'write') {
      if (mine != null) return locked(`<p class="headline said-it">${esc(mine === true ? 'One of ours' : mine)}</p>`, 'Waiting for the others');
      if (t.tell) return `<p class="double">Tell the truth</p>${text(v.shown.text)}${entry(40, 'Everyone else is making one up', 'Send it')}`;
      return WHERE + text(v.shown.text) + (v.play === 'tall' ? entry(40, t.asks ? `Make up an answer for ${esc(by(v, t.teller)?.name || 'them')}` : 'Make up an answer', 'Send it', t.spare) : entry(24, 'Match the room', 'Lock it in'));
    }
    if (mine != null) {
      if (t.liked != null) return locked(`<p class="headline said-it">${esc(t.options[mine])}</p>`, 'Waiting for the others');
      return `${WHERE}${text('Which made you laugh?')}${options(t.options, t.lie, 'data-like', mine)}`;
    }
    // Their own is there, and can't be picked.
    const lost = t.lost === 'truth' ? 'Yours was too close to the truth' : t.lost ? 'No room for yours this time' : '';
    return `${WHERE}${text('Which one is the truth?')}${lost ? `<p class="sub">${lost}</p>` : ''}${options(t.options, t.lie)}`;
  }

  // ---------- results ----------
  const list = names => names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  // The verdict, whether it is a good one, and a line or two under the points. Null for
  // somebody with no part in this one.
  function verdict(v, me) {
    if (window.RacePhone?.is(v)) return RacePhone.verdict(v, me);
    const r = v.reveal, pid = me.pid, t = v.turn;
    if (SecretsPhone.has(v.play)) return SecretsPhone.verdict(v, me, { by });
    if (r.void === 'empty') return null;
    if (r.void === 'quiet') return ['No points', false, t?.teller === pid ? 'You ran out of time.' : `${esc(by(v, t?.teller)?.name || 'They')} ran out of time.`];
    if (r.void) return ['No points', false, 'The odd one out has left.'];
    if (v.play === 'point') {
      const on = r.votes[pid], n = Object.values(r.votes).filter(x => x === on).length, me2 = Object.values(r.votes).filter(x => x === pid).length;
      const picked = me2 ? `<br>${plural(me2, 'finger')} pointed at you.` : '';
      if (on == null) return ['No answer', false, picked.slice(4)];
      const who = on === pid ? 'yourself' : esc(by(v, on)?.name || 'someone');
      return n > 1 ? [`${n} of you agree`, true, `You pointed at ${who}.${picked}`] : ['Just you', false, `Nobody else pointed at ${on === pid ? 'you' : who}.${on === pid ? '' : picked}`];
    }
    if (v.play === 'dial') {
      if (t.giver === pid) {
        const got = v.double ? (me.gain || 0) / 2 : me.gain || 0;
        return [got >= 700 ? 'Great clue' : got >= 350 ? 'Not a bad clue' : 'Tricky clue', got > 0, 'You get what they got, on average.'];
      }
      if (r.votes[pid] == null) return null;
      const d = Math.abs(r.votes[pid] - r.spot);
      return [d <= 3 ? 'Spot on' : d <= 8 ? 'So close' : d <= 20 ? 'Not far off' : 'Way off', (me.gain || 0) > 0, ''];
    }
    if (v.play === 'liners') {
      const mine = r.by.findIndex(b => b.includes(pid)), cast = r.pickers.reduce((n, p) => n + p.length, 0);
      if (mine < 0) return null;
      if (t.options.length < 2) return r.by[mine].length > 1 ? ['Snap', true, 'You both wrote the same line.'] : ['No contest', true, 'The other side never showed up.'];
      const n = r.pickers[mine].length, best = Math.max(...r.pickers.map(p => p.length));
      if (!cast) return ['No votes', false, ''];
      const tied = n === best && r.pickers.filter(p => p.length === best).length > 1;
      return [mine === r.swept ? 'Clean sweep' : tied ? 'It’s a tie' : n && n === best ? 'They loved it' : n ? 'Some laughs' : 'Tough crowd', n > 0, `${n} of ${plural(cast, 'vote')}`];
    }
    if (v.play === 'sketchy' && t.artist === pid) {
      const n = r.pickers[r.key].length;
      return [n ? 'They got it' : 'Nobody got it', n > 0, n ? `${plural(n, 'person', 'people')} knew what it was.` : 'Blame the pencil.'];
    }
    if (v.play === 'tall' && t.teller === pid) {
      const n = r.pickers[r.key].length;
      return [n ? 'They know you' : 'Fooled them all', n > 0, n ? `${plural(n, 'person', 'people')} found the truth.` : 'Nobody found the truth.'];
    }
    if (v.play === 'tall' || v.play === 'sketchy') {
      const tale = v.play === 'tall' ? 'lie' : 'title';
      const pick = r.pickers.findIndex(p => p.includes(pid)), mine = r.by.findIndex(b => b.includes(pid));
      const fooled = mine < 0 ? [] : r.pickers[mine].map(p => by(v, p)?.name).filter(Boolean);
      const found = pick === r.key;
      const took = pick < 0 || found ? '' : r.by[pick].length ? `You fell for ${esc(list(r.by[pick].map(p => by(v, p)?.name || 'someone')))}’s ${tale}.` : 'You fell for a fake.';
      const line = [took, fooled.length ? `You fooled ${esc(list(fooled))}.` : '', mine >= 0 && r.likes?.[mine] ? `${plural(r.likes[mine], 'laugh')} for yours.` : ''].filter(Boolean).join('<br>');
      return [found ? 'You found it' : fooled.length ? `Good ${tale}` : pick < 0 ? 'No vote' : 'Fooled', found || fooled.length > 0, line,
        found ? '' : `<p class="answer-label">The ${v.play === 'tall' ? 'truth' : 'real title'}</p><p class="truth">${esc(t.options[r.key])}</p>`];
    }
    if (v.play === 'minds') {
      const g = r.groups.find(x => x.by.includes(pid));
      if (!g) return ['No answer', false, ''];
      const others = g.by.filter(p => p !== pid).map(p => by(v, p)?.name).filter(Boolean);
      return g.by.length > 1 ? ['Great minds', true, `${esc(list(others))} said it too.`] : ['Just you', false, `Nobody else said “${esc(g.text)}”.`];
    }
    const odds = by(v, r.odd), name = esc(odds?.name || 'Someone');
    if (pid === r.odd) return r.caught && r.guess === r.word ? ['Good guess', true, `They caught you, but you knew it was ${esc(r.word)}.`] : [r.caught ? 'Caught' : 'You got away', !r.caught, `The word was ${esc(r.word)}.`];
    const pointed = r.votes?.[pid] === r.odd;
    return [pointed ? 'You spotted it' : r.votes?.[pid] == null ? 'No vote' : 'Fooled', pointed, `${pointed || r.votes?.[pid] == null ? 'It was' : 'It was really'} ${name}${!r.caught ? ', who got away with it' : r.guess === r.word ? ', who still named the word' : ''}.`];
  }

  root.PartyPhone = { ask, verdict, waiting };
})(window);
