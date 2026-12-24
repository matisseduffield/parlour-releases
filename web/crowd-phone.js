// A phone in the audience: it watches, votes when the players do, and claps in between. No
// name and nothing to join: play.js hands it a room's code, and gets the phone back when
// there is a place to play in, or the room has gone.
(function (root) {
  const { esc, LETTERS, PLAYS } = root.P, { PEOPLE, CHEERS } = root.Crowd;
  const document = root.document, KEPT = 'parlour.crowd';
  const keep = c => { try { if (c) sessionStorage.setItem(KEPT, c); else sessionStorage.removeItem(KEPT); } catch {} };
  // What the vote is for, over the answers of a game whose question isn't its own.
  const ASK = { tall: 'Which one is the truth?', sketchy: 'Which is the real title?', odd: 'Who has no word?', fire: 'True story, or made up?' };
  const HANDFUL = 700;   // claps go this often, together

  root.CrowdPhone = function ({ $, back, gone, awake }) {
    const page = document.createElement('section');
    page.id = 's-crowd';
    page.className = 'screen play looks';
    page.hidden = true;
    page.innerHTML = `<div class="head"><header class="top"><span class="me"><span class="face audience">${PEOPLE}</span><span class="name pname">Audience</span></span>
      <button class="link" type="button" data-play-too hidden>Play instead</button></header><div class="timer" id="look-timer" hidden><i></i></div></div>
      <div class="stage" id="look"></div>
      <div class="claps" role="group" aria-label="Cheer">${CHEERS.map((c, k) => `<button type="button" data-clap="${k}" aria-label="${c.name}">${c.pic}</button>`).join('')}</div>`;
    $('app').append(page);
    const stage = page.querySelector('.stage'), timer = page.querySelector('.timer'), claps = page.querySelector('.claps'), too = page.querySelector('[data-play-too]');
    let sock = null, code = null, view = null, late = null, full = false, room = null;
    let ballot = null, voted = null;   // the last vote asked for, and what this phone said: { step, v }

    // ---------- on the join page ----------
    const link = document.createElement('button');
    link.type = 'button';
    link.className = 'link watch';
    link.textContent = 'Just watching';
    link.hidden = true;
    $('f-go').after(link);
    link.addEventListener('click', () => enter(room));
    // What the room says of itself: whether it takes an audience, and for `c` now.
    let info = null;
    function heard(i, c) { info = i; room = c; }
    const step = you => { link.hidden = !you || !info?.crowd || !room; };

    function enter(c, isFull = false) {
      if (!c || info?.crowd === false) return false;
      leave();
      code = c; full = isFull; view = ballot = voted = null; stage._html = '';
      keep(c);
      for (const s of $('app').querySelectorAll(':scope > .screen')) s.hidden = s !== page;
      stage.innerHTML = '';
      root.scrollTo(0, 0);
      sock = root.P.connect(() => root.P.wsUrl(`/api/rooms/${code}/ws?role=crowd`), {
        onMessage,
        onState: s => {
          $('offline').hidden = s !== 'down';
          if (s === 'closed') return over('That room has closed.');
          if (s === 'down') {
            const c = code;
            fetch(`/api/rooms/${c}`, { cache: 'no-store' }).then(r => r.json()).then(i => { if (!i.open && c === code && sock) over('That room has closed.'); }).catch(() => {});
          }
        },
      });
      awake?.();
      return true;
    }
    function leave() {
      if (sock) sock.close();
      sock = null;
      clearTimeout(late);
      cancelAnimationFrame(timer._raf);
      page.hidden = true;
      $('offline').hidden = true;
      keep(null);
    }
    const over = note => { leave(); gone(note); };
    // The page opened again by a phone that was in the audience of this room.
    function resume(c) {
      let was = null;
      try { was = sessionStorage.getItem(KEPT); } catch {}
      return !!c && was === c && enter(c);
    }

    function onMessage(m) {
      if (m.t === 'gone') return over(m.why === 'closed' ? 'The host closed the room.' : 'That room has closed.');
      if (m.t !== 'crowd' || !m.phase) return;
      root.P.sync(m.now);
      const fresh = !view || view.step !== m.step || view.phase !== m.phase;
      view = m;
      if (m.ballot) ballot = { ...m.ballot, step: m.step, play: m.play };
      draw(fresh);
    }

    // ---------- drawing ----------
    // Five of the characters for a crowd, not the same five on every phone.
    const five = [...(root.Faces?.ids || [])].sort(() => Math.random() - .5).slice(0, 5);
    const SCENE = `<div class="gang" aria-hidden="true">${five.map(id => `<span>${root.Faces.pic(id)}</span>`).join('')}</div>`;
    const told = (head, sub = '') => `<p class="headline">${head}</p>${sub ? `<p class="sub">${sub}</p>` : ''}${SCENE}`;
    const chip = (b, v) => {
      if (b.who) { const p = b.who.find(x => x.pid === v); return p ? `<p class="headline vote-for">${root.P.face(p)}<span class="pname p${p.colour}">${esc(p.name)}</span></p>` : ''; }
      return b.play === 'quiz' ? `<div class="picked opt-${'abcd'[v]}"><span class="letter">${LETTERS[v]}</span><span class="text">${esc(b.options[v])}</span></div>` : `<p class="headline said-it">${esc(b.options[v])}</p>`;
    };
    function vote(b, v) {
      const head = b.text || ASK[b.play], off = v.paused != null ? ' disabled' : '';
      const top = `${ASK[b.play] && b.text ? `<p class="q-where">${ASK[b.play]}</p>` : ''}<h1 class="q-text${head.length > 90 ? ' long' : ''}">${esc(head)}</h1>`;
      if (b.who) return `${top}<div class="whos">${b.who.map(p => `<button type="button" class="who p${p.colour}" data-pick="${p.pid}"${off}>${root.P.face(p) || '<span class="face none"></span>'}<span class="pname">${esc(p.name)}</span></button>`).join('')}</div>`;
      if (b.play === 'quiz') return `${top}<div class="arc" aria-hidden="true"></div><div class="choices${b.options.some(o => String(o).length > 15) ? ' long' : ''}">${b.options.map((o, i) => `<button type="button" class="choice opt-${'abcd'[i]}" data-pick="${i}"${off}><span class="letter">${LETTERS[i]}</span><span class="text">${esc(o)}</span></button>`).join('')}</div>`;
      return `${top}<div class="picks">${b.options.map((o, i) => `<button type="button" class="pickone opt-${'abcd'[i % 4]}" data-pick="${i}"${off}>${esc(o)}</button>`).join('')}</div>`;
    }
    // How it went: whether this phone had it, and what the audience said as one.
    function result(v) {
      const r = v.reveal, b = ballot, mine = voted && b && voted.step === b.step ? voted.v : null;
      if (!r || r.void || !b) return told('Give them a hand');
      const share = k => Math.round(100 * (r.by[k] || 0) / r.n), name = k => b.who ? b.who.find(p => p.pid === k)?.name || '' : b.options[k];
      if (r.key == null) {
        if (r.pick == null) return told('The audience is split');
        return `<p class="kicker">The audience says</p>${chip(b, r.pick)}<p class="sub num">${r.n > 1 ? `${share(r.pick)}% of you` : ''}</p>${SCENE}`;
      }
      const got = mine === r.key;
      return `<div class="result"><p class="verdict ${got ? 'good' : mine == null ? '' : 'bad'}">${mine == null ? 'It was' : got ? 'You got it' : 'Not this time'}</p></div>${got || !name(r.key) ? '' : `${mine == null ? '' : '<p class="answer-label">It was</p>'}${chip(b, r.key)}`}
        ${r.n > 1 ? `<p class="sub num">${share(r.key) ? `${share(r.key)}% of the audience got it` : 'Nobody in the audience got it'}</p>` : ''}${SCENE}`;
    }
    let paint = '';
    function put(html, key) {
      if (stage._html === html) return;
      if (key !== paint) { paint = key; stage.dataset.at = root.performance.now(); }
      stage.style.setProperty('--since', `${Math.round(Number(stage.dataset.at) - root.performance.now())}ms`);
      stage._html = html;
      stage.innerHTML = html;
      fitNames();
    }
    function draw(fresh) {
      const v = view, asks = !!v.ballot, mine = asks && voted?.step === v.step ? voted.v : null, key = `${v.phase}:${v.step}`;
      clearTimeout(late);
      timer.hidden = !asks;
      if (asks) root.P.countdown(timer, null, v.until, v.limit, v.paused); else cancelAnimationFrame(timer._raf);
      too.hidden = !v.free;
      claps.hidden = asks && mine == null;
      stage.className = `stage${v.phase === 'question' ? ' question' : ''}${asks && mine == null ? ' party asks' : ''}${asks && mine != null ? ' locked' : ''}`;
      const wait = v.phase === 'reveal' && v.reveal ? v.at + (v.play === 'quiz' ? 1600 : v.reveal.wait) - root.P.now() : 0;
      if (asks && mine == null) { put(vote({ ...v.ballot, play: v.play }, v), key); if (fresh && root.navigator.vibrate) root.navigator.vibrate(30); }
      else if (asks) put(`<div class="lockbox"><p class="stamp">Voted</p>${chip({ ...v.ballot, play: v.play }, mine)}</div>`, key + 'in');
      else if (wait > 0) { put(told('Eyes on the TV'), 'tv'); late = setTimeout(() => draw(false), wait + 30); }
      else if (v.reveal) put(result(v), key);
      else if (v.phase === 'lobby') put(told(full ? 'The room is full' : 'You’re in the audience', full ? 'You’re in the audience. You still get a vote.' : 'You vote with the players, and clap in between.'), 'lobby');
      else if (v.phase === 'end') put(told('That’s the show', 'Give them a hand.'), 'end');
      else put(told('Eyes on the TV', v.paused != null ? 'Paused' : v.phase === 'intro' ? esc(PLAYS[v.play]?.name || '') : ''), 'tv');
    }
    // Names in full, as play.js has them on its own tiles.
    function fitNames() {
      for (const name of stage.querySelectorAll('.whos .pname')) if (name.scrollWidth > name.clientWidth) name.style.fontSize = `${Math.max(.5, (name.clientWidth - 1) / name.scrollWidth).toFixed(3)}em`;
    }

    // ---------- taps ----------
    let shownAt = 0;
    stage.addEventListener('click', e => {
      const b = e.target.closest('[data-pick]');
      if (!b || !view?.ballot || view.paused != null || !sock) return;
      const v = Number(b.dataset.pick);
      if (!sock.send({ t: 'vote', for: view.step, v })) return;
      voted = { step: view.step, v };
      shownAt = Date.now();
      if (root.navigator.vibrate) root.navigator.vibrate(15);
      draw(false);
    });
    // Every tap floats up from the button at once here; they go to the TV by the handful.
    let mine = [0, 0, 0], going = null;
    claps.addEventListener('click', e => {
      const b = e.target.closest('[data-clap]');
      // (The second of two quick taps on an answer is not a clap.)
      if (!b || !sock || Date.now() - shownAt < 350) return;
      const k = Number(b.dataset.clap);
      mine[k]++;
      if (b.querySelectorAll('i').length < 6) {
        const i = document.createElement('i');
        i.innerHTML = CHEERS[k].pic;
        i.style.setProperty('--sway', `${Math.round(Math.random() * 60 - 30)}px`);
        i.addEventListener('animationend', () => i.remove());
        b.append(i);
      }
      if (root.navigator.vibrate) root.navigator.vibrate(10);
      going ||= setTimeout(() => {
        const had = mine;
        mine = [0, 0, 0]; going = null;
        had.forEach((n, k) => { if (n && sock) sock.send({ t: 'cheer', k, n: Math.min(5, n) }); });
      }, HANDFUL);
    });
    too.addEventListener('click', () => { const c = code; leave(); back(c); });

    return { enter, resume, heard, step };
  };
})(window);
