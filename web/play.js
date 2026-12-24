// A phone in the room: join with a code and a name, then answer what's on the TV.
(function () {
  const $ = id => document.getElementById(id);
  const { CATS, GENERAL, LETTERS, KINDS, AWARDS, PLAYS, INPUT, PLAYING, esc, ordinal, plural, thousands } = P;
  const NAME = 'parlour.name', TOKEN = 'parlour.token.', FACE = 'parlour.face', LAST = 'parlour.last';
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch {} },
    del(k) { try { localStorage.removeItem(k); } catch {} },
  };

  let code = null, token = null, sock = null, view = null;
  let name = store.get(NAME) || '';
  let stageKey = '';       // what the stage was built for
  let draft = null;        // a number or order answer still being made
  let sent = null;         // what this phone sent for the current question
  let sentFor = null;      // which game and question that was, as "game:i"
  let sentAt = 0;          // when, on the room's clock
  let renamed = false;     // a new name to pass on once the room answers
  let renaming = false;    // the name form is open over a game in progress
  let resent = false;      // an answer sent again after the room missed it
  let confirmTimer = null; // waits for the room to show the answer back
  let endTimer = null;     // holds the final result back while the TV reveals the scores
  const PODIUM = 6000;     // and the remote's buttons this much longer, while the podium has the room
  let typing = false;      // they asked to type a room code rather than use the one in the link
  let lobbyShape = '';     // which lobby is drawn, so a select open on it isn't redrawn away
  let pending = null;      // settings sent from here that the room hasn't shown back yet
  let pendingTimer = null;
  let trouble = '';        // why Start did nothing, shown under the button until the next try

  let freshAsk = false;    // Start fresh was pressed and is asking whether they mean it
  let endAsk = false;      // End was pressed without being held (a keyboard, a screen reader) and is asking

  // The party games have rounds of several screens, each numbered by the room (`step`); the
  // quiz's questions go by the game and the question. What an answer is for, said with it.
  const isParty = v => !!v.play && v.play !== 'quiz';
  const asks = v => v.phase === 'question' || INPUT.includes(v.phase);
  const refOf = v => isParty(v) ? v.step : `${v.game || 0}:${v.i}`;
  const playsOf = v => v.plays || { quiz: { lengths: [10, 15, 20], usual: 15, min: 1 } };

  const NO_ROOM = 'No room with that code.', NO_NET = 'Can’t reach the game. Check your connection.';
  const LETTER_RE = /[^BCDFGHJKLMNPQRSTVWXZ]/g;

  // ---------- characters ----------
  // faces.js has them. A page without it (cached from before there were any, or the file
  // never came) has none: no picker, nothing sent, and everything else as it was.
  const F = window.Faces && Array.isArray(window.Faces.ids) && window.Faces.ids.length ? window.Faces : null;
  let taken = new Set();   // the ones others in the room have, as far as this phone has heard
  let roomTakes = false;   // the room has said which are taken: so it is one that has characters
  const anyFace = () => { const free = F.ids.filter(id => !taken.has(id)); const from = free.length ? free : F.ids; return from[Math.floor(Math.random() * from.length)]; };
  // The one from last time, or one at random, so nobody has to choose.
  let face = !F ? null : F.ids.includes(store.get(FACE)) ? store.get(FACE) : anyFace();
  const hi = () => ({ t: 'join', name, ...(face ? { face } : {}) });
  // The tiles of a picker: `mine` marked, the ones in `gone` (somebody else's) not to be had.
  const tiles = (mine, gone) => F.ids.map(id => {
    const out = gone.has(id) && id !== mine;
    return `<button type="button" class="tile${out ? ' taken' : ''}" data-face="${esc(id)}" aria-pressed="${id === mine}"${out ? ' aria-disabled="true"' : ''} aria-label="${esc(F.name(id))}${out ? ', taken' : ''}">${F.pic(id)}</button>`;
  }).join('');
  const setTiles = (list, html) => { if (list._html !== html) { list._html = html; list.innerHTML = html; } };
  // The picker on the join screen. `find`: bring the chosen one into view, inside the picker's own scroll.
  function drawFaces(find = false) {
    const box = $('f-faces-field'), list = $('f-faces');
    if (!box || !list) return;
    if ($('f-pic')) setTiles($('f-pic'), F && (renaming || roomTakes || !code) ? F.pic(face) : '');
    box.hidden = !F || !(renaming ? canFace(view) : roomTakes);
    if (box.hidden) return;
    setTiles(list, tiles(face, renaming ? others() : taken));
    fitFaces();
    const on = find && list.querySelector('[aria-pressed="true"]');
    if (on && (on.offsetTop < list.scrollTop || on.offsetTop + on.offsetHeight > list.scrollTop + list.clientHeight)) list.scrollTop = on.offsetTop - (list.clientHeight - on.offsetHeight) / 2;
  }
  // As many rows as the phone has room for with Join still in view: two at the least, and
  // where there are more, half of the next one to say so.
  function fitFaces() {
    const box = $('f-faces-field'), list = $('f-faces'), join = $('s-join');
    if (!box || box.hidden || join.hidden || !list.firstElementChild) return;
    const row = list.firstElementChild.offsetHeight + 8, across = getComputedStyle(list).gridTemplateColumns.split(' ').length, all = Math.ceil(list.children.length / across);
    const last = $('f-cancel').hidden ? $('f-go') : $('f-cancel'), used = last.offsetTop + last.offsetHeight - list.offsetHeight + join.querySelector('.foot').offsetHeight + 40;
    const room = (innerHeight - used) / row;
    list.style.setProperty('--rows', room >= all ? all : Math.max(1.5, Math.floor(room - .5) + .5));
    box.classList.toggle('whole', room >= all);
  }
  addEventListener('resize', fitFaces);
  document.fonts?.ready.then(fitFaces);

  // What the room says is taken. An older room doesn't say, and has no characters: no picker
  // for it, rather than one that does nothing. One taken since it was picked here gives way
  // to another; the room would do the same.
  function heard(info) {
    Look?.heard(info, code);
    Look?.step(!renaming && !!code && !typing);
    if (!F || !info || !info.open) return;
    roomTakes = Array.isArray(info.faces);
    taken = new Set(roomTakes ? info.faces : []);
    if (taken.has(face)) face = anyFace();
    if (!$('s-join').hidden) drawFaces(true);
  }
  // (A link to a room that has closed says so at once, not after a name has been typed.)
  const seeTaken = c => {
    if (!c || c.length !== 4) return;
    fetch(`/api/rooms/${c}`, { cache: 'no-store' }).then(r => r.json()).then(info => {
      if (!info.open && c === code && !typing && !renaming && !$('s-join').hidden) return showError(NO_ROOM, 'f-code');
      heard(info);
    }).catch(() => {});
  };
  $('f-faces')?.addEventListener('click', e => {
    const b = e.target.closest('[data-face]');
    if (!b || b.classList.contains('taken')) return;
    face = b.dataset.face;
    drawFaces();
  });
  // Another character from the lobby or the final scores, in a room that takes one (it says
  // so by keeping rounds: the two came together). The sheet shows who has what as it changes.
  const canFace = v => !!F && !!v.rounds && !!$('faces') && (v.phase === 'lobby' || v.phase === 'end');
  // Everybody else's, while in the room.
  const others = () => new Set(view.players.filter(p => p.pid !== view.me.pid && p.face).map(p => p.face));
  function fillFaces() {
    const me = meOf(view);
    if (!me) return;
    setTiles($('faces-list'), tiles(me.face, others()));
  }
  $('faces-list')?.addEventListener('click', e => {
    const b = e.target.closest('[data-face]');
    if (!b || b.classList.contains('taken') || !view || !sock) return;
    face = b.dataset.face;
    store.set(FACE, face);
    sock.send({ t: 'face', face });
    $('faces').close();
  });
  $('faces-done')?.addEventListener('click', () => $('faces').close());
  // Handing the remote over, from the lobby or the final scores: the holder picks who from a
  // list of the others whose phones are here. Only in a room that says it takes it (`hand`).
  const canHand = v => !!v.hand && !!$('hand') && (v.phase === 'lobby' || v.phase === 'end') && !!v.me && v.remote === v.me.pid && v.players.some(p => p.pid !== v.me.pid && p.online);
  function fillHand() {
    const others = view.players.filter(p => p.pid !== view.me.pid && p.online).sort((a, b) => a.pid - b.pid);
    setTiles($('hand-list'), others.map(p => `<button type="button" class="who p${p.colour}" data-hand="${p.pid}">${P.face?.(p) || '<span class="face none"></span>'}<span class="pname">${esc(p.name)}</span></button>`).join(''));
  }
  // Names in full: one too wide for its tile is set smaller, by itself. (Once the sheet is open: nothing has a width before.)
  function fitHand(list = $('hand-list')) {
    for (const name of list.querySelectorAll('.pname')) {
      name.style.fontSize = '';
      for (let k = 1, tries = 0; name.scrollWidth > name.clientWidth && tries < 6; tries++) {
        k *= Math.min(.97, (name.clientWidth - .5) / name.scrollWidth);
        name.style.fontSize = `${k.toFixed(3)}em`;
      }
    }
  }
  addEventListener('resize', () => { if ($('hand')?.open) fitHand(); const whos = $('stage').querySelector('.whos'); if (whos) fitHand(whos); });
  $('hand-list')?.addEventListener('click', e => {
    const b = e.target.closest('[data-hand]');
    if (!b || !view || !sock) return;
    sock.send({ t: 'hand', pid: Number(b.dataset.hand) });
    $('hand').close();
  });
  $('hand-done')?.addEventListener('click', () => $('hand').close());
  $('hand')?.addEventListener('click', e => { if (e.target === $('hand')) $('hand').close(); });
  // A name in its colour with its character, for a line of words.
  const whoIs = p => `${P.face?.(p) || ''}<span class="pname p${p.colour}">${esc(p.name)}</span>`;
  $('faces')?.addEventListener('click', e => { if (e.target === $('faces')) $('faces').close(); });

  // ---------- joining ----------
  // A name is fourteen characters as a reader counts them, which is how the room counts: a
  // picture joined from several (a family, a shrug with its skin tone) is one, though it is
  // many to the box. So the box has no limit of its own, which would let a keyboard put in
  // half of such a picture; what is typed past the fourteenth character is taken off again
  // here, whole characters at a time, and once more as the form goes. (No more than 28 code
  // points either, as in the room. A phone that cannot count that way counts code points:
  // never fewer than fourteen, and the room has the last word.)
  const NAME_MAX = 14, NAME_POINTS = 28;
  let graphemes = null;
  try { graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' }); } catch {}
  function clipName(text) {
    // (Nothing this far in could be kept: a whole book pasted in is not counted through.)
    const from = text.length > 200 ? text.slice(0, 200) : text;
    let out = '', points = 0, k = 0;
    for (const c of graphemes ? Array.from(graphemes.segment(from), part => part.segment) : Array.from(from)) {
      const size = Array.from(c).length;
      if (k >= NAME_MAX || points + size > NAME_POINTS) break;
      out += c; points += size; k++;
    }
    return out.length === text.length ? text : out;
  }
  const nameBox = $('f-name');
  nameBox.removeAttribute('maxlength');
  const trimName = () => { const kept = clipName(nameBox.value); if (kept !== nameBox.value) nameBox.value = kept; };
  // (Not in the middle of a word still being composed on the keyboard: when it is done.)
  nameBox.addEventListener('input', e => { if (!e.isComposing) trimName(); });
  nameBox.addEventListener('compositionend', trimName);

  // `still`: nothing is focused, so no keyboard comes up unasked.
  function showJoin(error = '', still = false) {
    $('s-join').hidden = false;
    $('s-play').hidden = true;
    $('s-gone').hidden = true;
    $('f-code').value = code || $('f-code').value;
    $('f-name').value = name;
    $('f-error').textContent = error;
    $('f-go').disabled = false;
    $('f-go').textContent = renaming ? 'Save' : 'Join';
    $('f-cancel').hidden = !renaming;
    $('s-join').classList.toggle('renaming', renaming);
    if (renaming && meOf(view)?.face) face = meOf(view).face;
    joinStep();
    drawFaces(true);
    if (!renaming && !typing) seeTaken(code);
    // (The keyboard only comes up when there's a code to type.)
    if (!renaming && !still && !code && $('f-code').value.length < 4) $('f-code').focus();
  }

  // One thing at a time: the room's code, then (or straight away, from a link) who they are.
  function joinStep() {
    const you = renaming || (!!code && !typing);
    $('s-join').classList.toggle('coding', !you);
    $('f-room').hidden = !you || renaming;
    $('f-room-code').textContent = code || '';
    $('f-code-field').hidden = you;
    Look?.step(you && !renaming);
    if ($('f-you')) { $('f-you').hidden = !you; $('f-go').hidden = !you; }
    slots();
  }
  // The tiles over the code box: a letter each, and where the next one goes.
  function slots() {
    const box = $('f-code'), at = box.value.length;
    [...($('f-slots')?.querySelectorAll('i') || [])].forEach((i, k) => { i.textContent = box.value[k] || ''; i.classList.toggle('next', k === Math.min(at, 3)); });
  }
  if ($('f-gang') && F) $('f-gang').innerHTML = ['pineapple', 'cactus', 'phone', 'croc', 'fondue'].map(id => `<span>${F.pic(id)}</span>`).join('');

  $('f-cancel').addEventListener('click', () => { renaming = false; scrollTo(0, 0); if (view) render(); });
  $('f-room').addEventListener('click', () => {
    typing = true;
    $('f-code').value = $('f-error').textContent = '';
    joinStep();
    $('f-code').focus();
  });

  // Four letters in: is there such a room? If so, on to who they are.
  let asked = 0;
  async function tryCode() {
    const c = $('f-code').value.toUpperCase(), n = ++asked;
    $('f-error').textContent = '';
    let info;
    try { info = await (await fetch(`/api/rooms/${c}`, { cache: 'no-store' })).json(); } catch {}
    if (n !== asked || $('f-code').value !== c || $('s-join').hidden) return;
    if (!info) return showError(NO_NET);
    if (!info.open) return showError(NO_ROOM, 'f-code');
    // Back in a room this phone was already in: straight to the game.
    if (store.get(TOKEN + c) && name) return enter(c);
    code = c;
    typing = false;
    history.replaceState(null, '', '/' + c);
    // The keyboard stays up only for someone who has never given a name.
    if ($('f-you')) $('f-you').hidden = false;
    if (name) $('f-code').blur(); else $('f-name').focus();
    heard(info);
    joinStep();
    drawFaces(true);
  }

  $('f-code').addEventListener('input', e => {
    const v = e.target.value.toUpperCase().replace(LETTER_RE, '').slice(0, 4);
    if (v !== e.target.value) e.target.value = v;
    asked++;
    $('f-error').textContent = '';
    slots();
    if (v.length === 4) tryCode();
  });

  $('s-join').addEventListener('submit', async e => {
    e.preventDefault();
    const c = $('f-code').value.toUpperCase();
    const n = clipName($('f-name').value.replace(/\s+/g, ' ').trim()).trim();
    if (c.length !== 4) return showError('Four letters, from the TV.', 'f-code');
    if (!renaming && (typing || !code) && $('f-you')) return tryCode();
    if (!n) return showError('Enter your name.', 'f-name');
    if (renaming && c === code && sock) {
      // Already in this room: just pass the new name on.
      renaming = false;
      name = n;
      store.set(NAME, n);
      sock.send(hi());
      if (face && face !== meOf(view)?.face && canFace(view)) { store.set(FACE, face); sock.send({ t: 'face', face }); }
      scrollTo(0, 0);
      if (view) render();
      return;
    }
    renaming = false;
    $('f-go').disabled = true;
    $('f-error').textContent = '';
    try {
      const info = await (await fetch(`/api/rooms/${c}`, { cache: 'no-store' })).json();
      // A full room isn't turned away here: the room may let this name take over a player
      // of that name left offline, and says so itself if not.
      if (!info.open) return showError(NO_ROOM, 'f-code');
      heard(info);
    } catch {
      return showError(NO_NET);
    }
    name = n;
    renamed = true;
    store.set(NAME, n);
    if (face) store.set(FACE, face);
    enter(c);
  });

  function showError(msg, field) {
    $('f-error').textContent = msg;
    $('f-go').disabled = false;
    // A wrong code from the link: open it up to fix.
    if (field === 'f-code') { typing = true; joinStep(); }
    if (field) $(field).focus();
  }

  function newToken() {
    const bytes = crypto.getRandomValues(new Uint8Array(18));
    return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function enter(c) {
    if (sock) sock.close();
    code = c;
    token = store.get(TOKEN + c) || newToken();
    store.set(TOKEN + c, token);
    if (location.pathname !== '/' + c) history.replaceState(null, '', '/' + c);
    view = null;
    stageKey = '';
    lobbyShape = '';
    sock = P.connect(() => P.wsUrl(`/api/rooms/${code}/ws?role=player&token=${token}`), {
      onMessage,
      onState: s => {
        $('offline').hidden = s !== 'down';
        // A new socket counts as looking at the phone until told otherwise.
        if (s === 'open') window.Mine?.fresh();
        if (s === 'open' && document.hidden) sock.send({ t: 'away' });
        if (s === 'closed') return gone('That room has closed.');
        if (s === 'down') {
          const c = code;
          fetch(`/api/rooms/${c}`, { cache: 'no-store' }).then(r => r.json()).then(info => {
            if (!info.open && c === code) gone('That room has closed.');
          }).catch(() => {});
        }
      },
    });
    awake();
  }

  // ---------- messages ----------
  function onMessage(m) {
    if (m.t === 'hello') {
      renamed = false;
      poured = [];
      store.set(LAST, `${code} ${Date.now()}`);
      // Even when full: see the note where the code is checked.
      if (name) sock.send(hi());
      else showJoin();
      return;
    }
    if (m.t === 'error') {
      sock.close();
      // No place to play in: they watch, if the room takes an audience.
      if (m.why === 'full' && Look?.enter(code, true)) { sock = null; return; }
      return showJoin(m.why === 'full' ? 'That room is full.' : 'Enter your name.');
    }
    if (m.t === 'gone') {
      // Typing the code in again joins afresh, so a removal can be undone; reconnecting can't.
      // Moved: someone joined under this name on another phone and has this place now.
      if (m.why === 'kicked' || m.why === 'moved') store.del(TOKEN + code);
      sent = null;
      if (m.why === 'moved') return gone('You’re playing on another phone.', true);
      if (m.why === 'kicked') return gone('The host took you out of the room.');
      // Most often the host has opened a new room: say where its code is.
      return gone('The host closed the room.');
    }
    // A lie that was the truth, or near it: not kept, and theirs to change.
    if (m.t === 'used') return window.Mine?.used(m.list);
    // What the room is guessing, for whoever is up.
    if (m.t === 'said') { if (view?.turn && m.for === view.step) { view.turn.tries = m.tries; RacePhone.after(view); } return; }
    if (m.t === 'nope' && m.for === tried.for) return RacePhone.nope(m.why, tried.said);
    if (m.t === 'nope') {
      if (sent == null || m.for !== sentFor) return;
      const said = sent;
      forget();
      if (!view || renaming) return;
      render();
      if ($('say-in')) { $('say-in').value = said; $('nope').textContent = m.why === 'number' ? 'No numbers. Give them a clue.' : 'Too close to the truth. Make up another.'; $('say-in').focus(); }
      return;
    }
    if (m.t === 'note') {
      const p = wanted().play || 'quiz';
      trouble = m.why === 'few' ? `${PLAYS[p].name} needs ${playsOf(view)[p].min} players.` : 'Couldn’t load the questions. Try again.';
      if (view && !renaming) render();
      return;
    }
    if (m.t !== 'view' || !m.me) return;
    if (renamed) { renamed = false; sock.send(hi()); }
    P.sync(m.now);
    // The host's own packs, if this room has any: named, and listed with the topics (the
    // sheet is drawn from the names as they are now, each time the lobby is).
    if (P.own) P.own(m.own);
    view = m;
    window.Mine?.seen(m, msg => sock.send(msg));
    if (pending && m.settings && same(pending, m.settings)) donePending();
    recheck(m);
    if (!renaming) render();
  }

  // An answer this phone sent that the room doesn't have: it went missing in a
  // reconnect, or landed during a pause. Send it once more, or let them answer again.
  // Only ever for the question it was sent for: never carried on to the next one.
  function recheck(v) {
    if (sent == null) return;
    if (!asks(v) || sentFor !== refOf(v)) { sent = null; return; }
    if (v.mine != null) return;
    // Sent (or sent again) before the room could have had it: wait for a newer view.
    if (v.now < sentAt + 1500) return;
    if (v.paused != null) return forget();
    if (!resent) { if (sock && sock.send({ t: 'answer', v: sent, for: sentFor })) { resent = true; sentAt = P.now(); } }
    else forget();
  }
  // The room never got it: show the question again so they can answer.
  function forget() {
    sent = null;
    delete $('stage').dataset.q;
  }


  // `again`: back into this room as a new player, rather than off to another room.
  let goneAgain = false;
  function gone(note, again = false) {
    if (sock) sock.close();
    sock = null;
    goneAgain = again;
    store.del(LAST);
    $('offline').hidden = true;
    $('s-join').hidden = true;
    $('s-play').hidden = true;
    $('s-gone').hidden = false;
    $('gone-note').textContent = note;
    const pic = $('s-gone').querySelector('.scene');
    if (pic) pic.innerHTML = F?.pic(face) || '';
    $('gone-again').textContent = again ? 'Join as a new player' : 'Join another room';
  }

  // ---------- drawing ----------
  const meOf = v => v.players.find(p => p.pid === v.me.pid);
  // In teams, the places are the teams' (teams.js).
  const sides = v => window.Teams?.shown(v) || v;
  const placeOf = (v, me) => { const t = window.Teams?.mine(v, me.pid); return t ? `${t.name} ${ordinal(t.place)} of ${v.teams.length}` : `${ordinal(me.place)} of ${v.players.length}`; };

  // Puts a screen on the stage. The same screen again is left alone; a changed one is
  // drawn afresh, and told how long ago its kind of screen arrived (--since), so what
  // came in with an animation carries on from there rather than coming in again.
  let paintKey = '', paintAt = 0;
  // Scenery for the empty lower half of a screen with nothing to press: a rainbow with their
  // own character standing in front of it (put() sees to that), or on a title card what is
  // being played. It takes only spare room, and none when there is none.
  const SCENE = '<div class="scene" aria-hidden="true"></div>';
  const sceneOf = what => `<div class="scene" aria-hidden="true">${what || ''}</div>`;
  // Where next() writes what is coming.
  const NEXT = '<p class="sub num" id="next"></p>';
  // How to play, in three lines: on the waiting screen, where a first-timer has time to read.
  // (Pick one is the only kind that pays for speed: numbers go by closeness, orders by place.)
  const HOW = '<ul class="how" aria-label="How to play"><li>Answer on your phone</li><li>Pick one: faster scores more</li><li>Last question counts double</li></ul>';
  function put(html, sub = '') {
    const stage = $('stage');
    html = html.replace(SCENE, sceneOf(P.face?.(meOf(view))));
    const key = `${stageKey}:${sub}`;
    if (key !== paintKey) { paintKey = key; paintAt = performance.now(); }
    if (stage._html === html) return;
    stage._html = html;
    stage.innerHTML = html;
    stage.style.setProperty('--since', `${Math.round(paintAt - performance.now())}ms`);
  }

  // A game of a night the room would rather not play: the remote's holder can have another
  // instead, as it is announced and any time it is paused. (An older room can't.)
  const canSwap = v => v.night?.swap != null && !!v.me && v.remote === v.me.pid;
  const SWAP = play => `<button class="btn swap" type="button" data-r="swap">Skip ${PLAYS[play].name}</button>`;
  // The last game of a night is worth double, said as it begins.
  const lastGame = v => !!v.night && v.night.of > 1 && v.night.n === v.night.of - 1 && !v.i;
  // And whoever holds it needn't wait for the clock: straight on to the game.
  const ON = (v, what) => (v.me && v.remote === v.me.pid && v.paused == null ? `<button class="btn primary on" type="button" data-r="skip">${what}</button>` : '');

  function render() {
    const v = view;
    const me = meOf(v);
    $('s-join').hidden = true;
    $('s-gone').hidden = true;
    $('s-play').hidden = false;
    $('me').innerHTML = me ? `${P.face?.(me) || ''}<span class="name pname p${me.colour}">${esc(me.name)}</span>` : '';
    // Whoever holds the remote: start, pause, skip and end from here.
    const boss = !!me && v.remote === me.pid;
    const playing = PLAYING.includes(v.phase), party = isParty(v);
    // After the last question the score is the final one: kept back for the TV's countdown.
    // (So is a party game's until the TV has got to it.)
    const last = v.phase === 'reveal' && ((v.i === v.total - 1 && !v.reveal?.more) || landing(v) > 0);
    $('my-score').textContent = me && v.phase !== 'lobby' && v.phase !== 'end' && !last && (!v.night || me.score) ? thousands(me.score) : '';

    // Pause is one tap, and End is held, at any point in a game; once paused, the bar has
    // Resume and Next. Everyone else sees "Paused" in a line of text.
    $('r-pause').hidden = !boss || !playing || v.paused != null;
    if ($('r-stop')) $('r-stop').hidden = !boss || !playing || !ender;
    const bar = boss && playing && v.paused != null;
    // (Without the hold, a page or a shared.js from before it, End is in the bar and asks, as it did.)
    if (!boss || !playing || (!ender && !bar)) endAsk = false;
    $('pausebar').hidden = !bar && !endAsk;
    $('pause-do').hidden = endAsk;
    $('pause-sure').hidden = !endAsk;
    $('r-end').hidden = !!ender;
    if ($('r-swap')) $('r-swap').hidden = !canSwap(v);
    if ((!boss || v.phase !== 'lobby') && $('topics').open) $('topics').close();
    if ((!boss || v.phase !== 'lobby') && $('games')?.open) $('games').close();
    if ($('hand')?.open) { if (canHand(v)) { fillHand(); fitHand(); } else $('hand').close(); }
    if ($('faces')?.open) { if (canFace(v)) fillFaces(); else $('faces').close(); }
    if (v.phase !== 'end') freshAsk = false;
    clearTimeout(endTimer);
    clearTimeout(nextTimer);
    clearTimeout(flushTimer);

    const key = `${v.game || 0}:${v.phase}:${v.i}:${v.total}${party ? `:${v.step}` : ''}`;
    const fresh = key !== stageKey;
    if (fresh) { stageKey = key; if (asks(v)) { draft = null; sent = null; resent = false; if (v.phase !== 'clue' || v.turn?.speaker === v.me.pid) buzz(); } if (v.phase === 'draw' || inking(v)) unroll(v); else if (asks(v)) aimed = null; }
    if (party && asks(v) && v.paused == null) flushTimer = setTimeout(flush, Math.max(0, v.until - P.now() - FLUSH));

    const timer = $('timer');
    timer.hidden = !asks(v);
    if (asks(v)) P.countdown(timer, null, v.until, v.limit, v.paused);
    else cancelAnimationFrame(timer._raf);

    const stage = $('stage');
    stage.className = `stage ${v.phase}${party && playing ? ` party${asks(v) ? ' asks' : ''}` : ''}`;
    if (v.phase !== 'lobby') { lobbyShape = ''; trouble = ''; }
    const held = v.paused != null && !boss ? 'Paused' : '';
    if (v.phase === 'lobby') lobby(v, me);
    else if (v.phase === 'intro') put(`<p class="kicker num">${[v.night ? `Game ${v.night.n + 1} of ${v.night.of}` : '', v.night && !party && !v.i ? PLAYS.quiz.name : v.total > 1 || !v.night ? `${unitOf(v)} ${v.i + 1}${v.total > 1 ? ` of ${v.total}` : ''}` : '', held].filter(Boolean).join(' · ')}</p><p class="headline">${esc(party ? PLAYS[v.play].name : CATS[v.cat] || '')}</p>${v.how ? `<ol class="steps">${PLAYS[v.play].how.map(h => `<li>${esc(h)}</li>`).join('')}</ol>` : `<p class="sub">${esc(party ? PLAYS[v.play].line : KINDS[v.kind] || '')}</p>`}${v.double || lastGame(v) ? `<p class="double">Last ${lastGame(v) ? 'game' : unitOf(v).toLowerCase()} · Double points</p>` : ''}${v.how ? ON(v, 'Start') : ''}${canSwap(v) && !v.i && v.paused == null ? SWAP(v.play) : ''}${sceneOf(window.Art?.cut(party ? v.play : 'quiz'))}`);
    else if (party && asks(v)) partyAsk(v, fresh);
    else if (v.phase === 'question') question(v, fresh);
    else if (v.phase === 'reveal') {
      // The TV builds up to it, and nobody is to read the ending off their phone first.
      const wait = landing(v);
      if (wait > 0) { put(PartyPhone.waiting('Eyes on the TV'), 'wait'); endTimer = setTimeout(() => { if (view && !renaming) render(); }, wait + 30); feelAt = key; }
      else { put(reveal(v, me, held)); countUp(v); if (fresh || feelAt === key) feel(v, me); feelAt = ''; }
    }
    else if (v.phase === 'board' || v.phase === 'between') put(standing(v, me, false, held));
    else if (v.phase === 'end') {
      // Not before the TV has shown the final scores.
      const wait = (v.at || 0) + P.finale(sides(v).players.length, P.firsts ? P.firsts(sides(v)) : 1).done - P.now();
      if (wait > 0) {
        put('<p class="kicker">Final scores</p><p class="headline">Eyes on the TV</p>' + SCENE, 'wait');
        endTimer = setTimeout(() => { if (view && !renaming) render(); }, wait + 50);
      } else {
        // The remote's Next game and Start fresh come a few seconds after that: one tap of
        // Next game takes the podium off the TV, so the winner has their moment first.
        const soon = boss ? wait + PODIUM : 0;
        put(standing(v, me, true, '', soon <= 0));
        if (soon > 0) endTimer = setTimeout(() => { if (view && !renaming) render(); }, soon + 50);
      }
    }
    next();
    say(spoken(v));
    fitMe();
  }

  // How long until the TV has said how a party game's round went.
  let feelAt = '';
  const landing = v => isParty(v) && v.phase === 'reveal' && v.reveal ? (v.at || 0) + (v.reveal.wait || 0) - P.now() : 0;

  const unitOf = v => (PLAYS[v.play] || PLAYS.quiz).unit;

  // A party game's screens to answer on. (The same screen again is left alone by put, so
  // what is being typed stays; only the line over it is said afresh.)
  let freshAt = 0;
  function partyAsk(v, fresh) {
    const mine = v.mine ?? sent, stage = $('stage');
    if (fresh) freshAt = Date.now();
    // (Tall Tales asks one more thing once the vote is in.)
    const laughs = v.play === 'tall' && v.phase === 'vote' && v.turn?.liked == null;
    const own = v.phase !== 'deal' && v.phase !== 'clue' && mine != null && !laughs;
    stage.classList.toggle('locked', own);
    put(PartyPhone.ask(v, mine, strokes), mine != null ? (v.turn?.liked != null ? 'liked' : 'locked') : '');
    // Drawing live: the pad of Sketchy, and what is drawn goes to the TV as it is.
    stage.classList.toggle('draw', v.phase === 'draw' || inking(v));
    if (v.phase === 'draw' || inking(v)) tools();
    window.RacePhone?.after?.(v);
    pouring(v);
    if (fresh && stage.querySelector('.whos')) fitHand(stage.querySelector('.whos'));
    stage.classList.toggle('is-paused', v.paused != null);
    const me = meOf(v), boss = !!me && v.remote === me.pid;
    const where = $('q-where');
    const t = v.turn, thing = { liners: 'Match-up', sketchy: 'Drawing', dial: 'Clue', fire: 'Story' }[v.play] || 'Turn';
    const teller = v.play === 'tall' && t?.teller != null && v.players.find(p => p.pid === t.teller)?.name;
    const topic = v.play === 'odd' ? v.shown.text : teller ? `${t.asks ? 'All about' : 'From'} ${teller}` : v.play === 'tall' ? CATS[v.cat] : '';
    if (where) where.innerHTML = `${t?.of > 1 ? `${thing} ${t.at + 1} of ${t.of}` : `${unitOf(v)} ${v.i + 1} of ${v.total}`}${topic ? ` · ${esc(topic)}` : ''}${v.double ? ' · Double points' : ''}${v.paused != null && !boss ? ' · <b>Paused</b>' : ''}`;
    // A screen to type on is ready to type on (where the phone allows it).
    if (fresh && $('say-in')) $('say-in').focus({ preventScroll: true });
    if (fresh && $('guess-in')) $('guess-in').focus({ preventScroll: true });
  }

  // ---------- drawing, and turning the dial ----------
  // Time nearly up: what is on the phone goes as it is, sent or not. Nobody loses a drawing,
  // or a line they had typed, to the clock.
  const FLUSH = 800;
  let flushTimer = null;
  function flush() {
    const v = view;
    if (!v || !isParty(v) || !asks(v) || v.paused != null || (v.mine ?? sent) != null) return;
    if (v.phase === 'draw' && strokes.length) return answer(strokes);
    if (v.phase === 'dial' && aimed != null) return answer(aimed);
    const said = v.phase === 'write' && $('say-in')?.value.replace(/\s+/g, ' ').trim();
    if (said) answer(said);
  }

  let strokes = [];          // the drawing so far, as it is sent (bits.js)
  let trail = null;          // the line being drawn: { id, points, el }
  const pen = { colour: 0, width: 0 };
  const INK = 8800, SPAN = 590;   // what a drawing may come to, and one line of it (worker/party.js has the last word)
  const inked = () => strokes.reduce((n, s) => n + s.length, 0);
  // A page that reloads part way through has its drawing back.
  const SKETCH = 'parlour.sketch';
  const roll = () => { try { sessionStorage.setItem(SKETCH, JSON.stringify([code + refOf(view), strokes])); } catch {} };
  function unroll(v) {
    strokes = []; trail = null; pen.colour = pen.width = 0;
    try { const [ref, had] = JSON.parse(sessionStorage.getItem(SKETCH)); if (ref === code + refOf(v)) strokes = had; } catch {}
    setTimeout(redraw);
  }
  const sheet = () => document.querySelector('#pad .sketch');
  // Doodle Dash: the drawing goes to the TV as it is made. Every so often what the room has
  // is compared with what is here, the line under the finger included, and everything from
  // the first difference on is sent.
  const inking = v => !!window.RacePhone?.inking(v);
  let poured = [], pourFor = null, pourTimer = null;
  function pouring(v) {
    if (!inking(v) || v.paused != null) { clearInterval(pourTimer); pourTimer = null; return; }
    if (pourFor !== v.step) { pourFor = v.step; poured = []; }
    pourTimer ||= setInterval(pour, 300);
  }
  function pour() {
    if (!view || !inking(view) || view.paused != null || !sock) return;
    const now = trail ? [...strokes, Bits.pack(pen.colour, pen.width, Bits.thin(trail.points).slice(0, SPAN))] : strokes.slice();
    let k = 0;
    while (k < now.length && now[k] === poured[k]) k++;
    if (k === now.length && k === poured.length) return;
    if (sock.send({ t: 'ink', for: view.step, from: k, list: now.slice(k) })) poured = now;
  }
  function redraw() {
    const at = sheet();
    if (at) at.outerHTML = Bits.sketch(strokes);
    tools();
  }
  function tools() {
    if (!$('pad')) return;
    for (const b of document.querySelectorAll('[data-crayon]')) b.setAttribute('aria-pressed', Number(b.dataset.crayon) === pen.colour);
    document.querySelector('[data-fat]').setAttribute('aria-pressed', !!pen.width);
    for (const b of document.querySelectorAll('[data-undo], [data-drawn], [data-clear]')) b.disabled = !strokes.length;
  }
  const spotOn = (box, e) => { const r = box.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
  const point = e => spotOn(sheet(), e).map(n => Math.max(0, Math.min(Bits.SIDE, n * Bits.SIDE)));
  function turnTo(e) {
    const [x, y] = spotOn(document.querySelector('#gauge .dial'), e);
    setDial(Bits.pointed(x * 1000, y * 560));
  }
  let aimed = null, turning = null;
  function setDial(v) {
    if (aimed === v) return;
    aimed = v;
    const [x, y] = Bits.spotAt(v, 400), hand = document.querySelector('#gauge .hand');
    hand.setAttribute('x2', x); hand.setAttribute('y2', y);
    $('turn').value = v;
    $('set').disabled = false;
    $('set').textContent = 'Lock it in';
  }
  $('stage').addEventListener('pointerdown', e => {
    if (!view || view.paused != null) return;
    if (e.target.closest('#gauge') && turning == null) { turning = e.pointerId; e.target.closest('#gauge').setPointerCapture(e.pointerId); return turnTo(e); }
    const on = e.target.closest('#pad');
    if (!on || trail || inked() > INK) return;
    e.preventDefault();
    on.setPointerCapture(e.pointerId);
    sheet().insertAdjacentHTML('beforeend', `<path class="ink c${pen.colour} w${pen.width}"/>`);
    trail = { id: e.pointerId, points: [point(e)], el: sheet().lastElementChild };
    trail.el.setAttribute('d', Bits.line(trail.points));
  });
  $('stage').addEventListener('pointermove', e => {
    if (turning === e.pointerId && $('gauge')) return turnTo(e);
    if (!trail || trail.id !== e.pointerId || !sheet()) return;
    for (const m of e.getCoalescedEvents?.() || [e]) {
      const p = point(m), was = trail.points[trail.points.length - 1];
      if (Math.hypot(p[0] - was[0], p[1] - was[1]) > 4) trail.points.push(p);
    }
    trail.el.setAttribute('d', Bits.line(trail.points));
  });
  const lift = e => {
    if (turning === e.pointerId) turning = null;
    if (!trail || trail.id !== e.pointerId) return;
    const points = Bits.thin(trail.points);
    trail = null;
    for (let i = 0; i === 0 || i < points.length - 1; i += SPAN - 1) strokes.push(Bits.pack(pen.colour, pen.width, points.slice(i, i + SPAN)));
    // (The very last line of a drawing that is nearly full goes back if it doesn't fit.)
    if (inked() > INK + 180) { while (inked() > INK) strokes.pop(); }
    roll();
    redraw();
  };
  $('stage').addEventListener('pointerup', lift);
  $('stage').addEventListener('pointercancel', lift);
  // (iPhones older than touch-action on an SVG would scroll the page under the finger.)
  $('stage').addEventListener('touchmove', e => { if (e.target.closest('#pad, #gauge')) e.preventDefault(); }, { passive: false });
  $('stage').addEventListener('click', e => {
    if (!view || view.paused != null) return;
    const crayon = e.target.closest('[data-crayon]');
    if (crayon) { pen.colour = Number(crayon.dataset.crayon); return tools(); }
    if (e.target.closest('[data-fat]')) { pen.width = pen.width ? 0 : 1; return tools(); }
    if (e.target.closest('[data-undo]')) { strokes.pop(); roll(); return redraw(); }
    if (e.target.closest('[data-clear]')) { strokes = []; roll(); return redraw(); }
    const own = window.RacePhone?.tap?.(e.target);
    if (own) return own.t && sock.send({ ...own, for: view.step });
    if (e.target.closest('[data-buzz]')) { sock.send({ t: 'buzz', for: view.step }); return buzz(); }
    if (e.target.closest('[data-drawn]') && strokes.length) return answer(strokes);
    if (e.target.closest('#set') && aimed != null) return answer(aimed);
    if (e.target.closest('[data-spare]')) return answer(true);
    const laugh = e.target.closest('[data-like]');
    if (laugh && !laugh.disabled && Date.now() - lockedAt > 350) sock.send({ t: 'like', v: Number(laugh.dataset.like), for: view.step });
  });

  // The name at the top is never cut short: one too long for its line is set smaller until
  // it fits (the line keeps its height). Again when the phone turns or the font arrives.
  function fitMe() {
    const el = $('me').querySelector('.name');
    if (!el) return;
    el.style.fontSize = el.style.lineHeight = '';
    const need = el.scrollWidth, room = el.clientWidth;
    if (!room || need <= room) return;
    const k = Math.max(.4, (room - 1) / need);
    el.style.fontSize = `${(parseFloat(getComputedStyle(el).fontSize) * k).toFixed(1)}px`;
    el.style.lineHeight = (1.15 / k).toFixed(3);
  }
  addEventListener('resize', fitMe);
  document.fonts?.ready.then(fitMe);

  // Under a result or the standings: what comes next and in how many seconds, counted from
  // the time the room gives for the end of this screen (`until`). It is a label only: it
  // moves nothing on, and says nothing while paused or if the room gave no time.
  let nextTimer = null;
  function next() {
    clearTimeout(nextTimer);
    const el = $('next'), v = view;
    if (!el || !v) return;
    const left = v.until - P.now();
    if (v.paused != null || !(v.until > 0) || left > 60000) { el.textContent = ''; return; }
    const what = v.phase === 'between' ? PLAYS[v.night.games[v.night.n + 1]].name : v.night && v.phase === 'reveal' && !v.reveal?.more && v.i >= v.total - 1 && v.night.n < v.night.of - 1 ? 'Scores' : v.phase === 'board' ? `Next ${unitOf(v).toLowerCase()}` : v.reveal?.more ? window.RacePhone?.coming?.(v) || 'Next one' : v.i >= v.total - 1 ? 'Final scores' : 'Moving on';
    const secs = Math.ceil(left / 1000);
    const text = secs > 0 ? `${what} in ${secs}` : `${what} now`;
    if (el.textContent !== text) el.textContent = text;
    if (secs > 0) nextTimer = setTimeout(next, left - (secs - 1) * 1000 + 20);
  }

  // One short line for screen readers, since the stage is redrawn under them.
  function say(text) { if ($('say').textContent !== text) $('say').textContent = text; }
  function spoken(v) {
    const paused = v.paused != null ? ', paused' : '';
    if (v.phase === 'lobby') return 'You’re in';
    if (v.phase === 'intro' || (asks(v) && (v.mine ?? sent) == null)) return `${unitOf(v)} ${v.i + 1} of ${v.total}, ${isParty(v) ? PLAYS[v.play].name : CATS[v.cat] || ''}${v.phase === 'clue' && v.turn?.speaker === v.me.pid ? ', your turn' : ''}${paused}`;
    if (asks(v)) return 'Locked in' + paused;
    // Otherwise what the stage leads with: the verdict and points, or the place and score.
    const text = sel => $('stage').querySelector(sel)?.textContent.replace(/\s+/g, ' ').trim() || '';
    // (The points as they will be, not wherever the count has got to.)
    const points = $('pts') ? `+${thousands(Number($('pts').dataset.to))}` : '';
    return [text('.verdict'), points, text('.headline'), text('.headline + .sub')].filter(Boolean).join(', ') + paused;
  }

  // Drawn once, then filled in, so the Questions picker isn't swept away when someone joins.
  function lobby(v, me) {
    const others = v.players.length - 1;
    const boss = !!me && v.remote === me.pid;
    const now = wanted(), plays = playsOf(v), play = plays[now.play] ? now.play : 'quiz', lengths = plays[play].lengths;
    const shelf = Object.keys(plays).length > 1;
    // How to play whatever is picked, for everybody to read while they wait.
    const HOWTO = play === 'quiz' ? HOW : `<ol class="steps">${PLAYS[play].how.map(h => `<li>${esc(h)}</li>`).join('')}</ol>`;
    const shape = `${boss ? 'boss' : 'player'} ${play}` + (canFace(v) ? ' faces' : '') + (v.writes ? ' writes' : '') + (canHand(v) ? ' hand' : '');
    const links = ['<button class="link" id="rename" type="button">Edit player</button>', window.Mine?.link(v), canHand(v) ? HAND : ''].filter(Boolean);
    if (lobbyShape !== shape) {
      lobbyShape = shape;
      put(`<p class="headline">You’re in</p>
        <p class="sub" id="l-how"></p>
        <p class="sub num" id="l-round"></p>
        <p class="here" id="l-others" role="img"></p>
        ${boss ? `<div class="spare">${SCENE}</div><div class="card">
          ${shelf ? `<div class="row"><button class="row-hit pic" type="button" id="l-game" aria-haspopup="dialog">${Art.tile(play)}<span class="row-k">Game</span><span class="row-v">${PLAYS[play].name}</span></button></div>` : ''}
          <div class="row"><div class="row-hit"><span class="row-k">${PLAYS[play].unit}s</span><span class="row-v num" id="l-count" hidden></span>
            <div class="seg" id="l-seg" role="group" aria-label="${PLAYS[play].unit}s">${lengths.map(n => `<button type="button" class="num" data-len="${n}" aria-pressed="false">${n}</button>`).join('')}</div>
            <select id="l-len" aria-label="${PLAYS[play].unit}s" hidden>${lengths.map(n => `<option value="${n}">${n}</option>`).join('')}</select></div></div>
          ${play === 'quiz' ? '<div class="row"><button class="row-hit" type="button" id="l-topics" aria-haspopup="dialog"><span class="row-k">Topics</span><span class="row-v" id="l-cats"></span></button></div>' : ''}
        </div>
        <button class="btn primary start" type="button" data-r="start">Start the game</button>
        <p class="sub" id="l-note" role="status"></p>` : HOWTO + SCENE}
        ${links.length > 1 ? `<div class="links">${links.join('')}</div>` : links[0]}`, shape);
    }
    // Between rounds: which round is next, and what they take into it.
    $('l-round').textContent = v.round > 1 && me ? `Game ${v.round} · ${thousands(me.score)} points` : '';
    // Who starts it: this phone, another with the remote, or nobody's phone at all.
    const holder = v.players.find(p => p.pid === v.remote);
    const how = boss ? '' : holder ? `${whoIs(holder)} starts the game` : 'The game starts on the TV';
    if ($('l-how')._html !== how) $('l-how').innerHTML = $('l-how')._html = how;
    // Everyone else who is here, as their characters.
    $('l-others').setAttribute('aria-label', others ? `${plural(others, 'other player')} here` : 'Nobody else yet');
    setTiles($('l-others'), v.players.filter(p => p.pid !== v.me.pid).map(p => `<span class="${p.online ? '' : 'away'}">${P.face?.(p) || `<span class="face none p${p.colour}"></span>`}</span>`).join(''));
    Side?.lobby(v, me, boss);
    if (!boss) { trouble = ''; return; }
    const { count, cats } = now;
    $('l-count').textContent = count;
    if ($('l-len').value !== String(count)) $('l-len').value = String(count);
    for (const b of $('l-seg').children) b.setAttribute('aria-pressed', b.dataset.len === String(count));
    if ($('l-cats')) $('l-cats').textContent = topicsText(cats);
    topics(cats);
    if ($('games')) setTiles($('games-list'), Object.keys(PLAYS).filter(k => plays[k]).map(k => `<button type="button" class="game g-${k}" data-play="${k}" aria-pressed="${k === play}">${Art.tile(k)}<span><b>${PLAYS[k].name}</b><small>${PLAYS[k].line}</small></span></button>`).join(''));
    $('l-note').textContent = trouble;
  }

  const HAND = '<button class="link" id="rehand" type="button">Pass remote</button>';

  // What the Topics row says: none picked is the everyday mix.
  // (A shared.js from before the short names, met for a minute in a release, has no P.chip.)
  const chip = k => P.chip ? P.chip(k) : CATS[k];
  // (All eight everyday topics are one thing, the mix, with whatever is picked beside them.
  // A shared.js from before P.picks, met for a minute in a release, counts them one by one.)
  function topicsText(cats) {
    if (!cats.length) return 'Everyday';
    const names = P.picks ? P.picks(cats) : cats.map(chip);
    if (names.length === 1) return names[0] === 'Everyday mix' ? 'Everyday' : names[0] || '1 topic';
    return names[0] === 'Everyday mix' ? `Everyday +${names.length - 1}` : `${names.length} topics`;
  }

  // The topic sheet: the TV's headings as tabs at the top, each with how many of its topics
  // are in play, and under them the topics of the one shown, as checks two across. Same
  // rules as the TV. The tabs and the checks are drawn again only when they are other ones
  // (another heading, a pack of the host's own come or gone); what is in play is marked on
  // the buttons that are there.
  const check = ([k, label]) => `<button type="button" class="check" data-cat="${esc(k)}" aria-pressed="false"><span>${esc(label)}</span></button>`;
  const mine = pair => check(pair).replace('class="check"', 'class="check own"');
  // (A shared.js from before the headings counted what is picked, met for a minute in a release, has no P.headings.)
  function headings(cats) {
    if (P.headings) return P.headings(cats);
    const on = new Set(cats.length ? cats : Object.keys(GENERAL));
    const list = (P.groups ? P.groups() : [{ title: 'Topics', keys: Object.keys(CATS) }]).map(g => ({ ...g, on: g.keys.filter(k => on.has(k)) }));
    return { list, first: Math.max(0, list.findIndex(g => g.on.length)) };
  }
  let tab = '';            // the heading whose topics are showing, by its title: none yet, and the sheet opens on the first with a topic in play
  // The tab shown, brought to the middle of its row (which is pulled sideways to reach the rest).
  function centreTab() {
    const tabs = $('topics-tabs'), b = tabs && [...tabs.children].find(x => x.dataset.tab === tab);
    if (b) tabs.scrollLeft = b.offsetLeft - (tabs.clientWidth - b.offsetWidth) / 2;
  }
  function topics(cats) {
    const { list, first } = headings(cats);
    const shown = list.find(g => g.title === tab) || list[first], was = tab;
    tab = shown.title;
    // (A page cached from before the tabs has nowhere for them: they go above the checks.)
    if (!$('topics-tabs')) $('topics-list').insertAdjacentHTML('beforebegin', '<div class="tabs" id="topics-tabs"></div>');
    const tabs = $('topics-tabs'), checks = $('topics-list');
    setTiles(tabs, list.map(g => `<button type="button" class="tab" data-tab="${esc(g.title)}"><span>${esc(g.title)}</span><b class="num"></b></button>`).join(''));
    [...tabs.children].forEach((b, k) => {
      const g = list[k], count = b.lastElementChild;
      b.setAttribute('aria-pressed', g === shown);
      b.setAttribute('aria-label', g.on.length ? `${g.title}, ${g.on.length} picked` : g.title);
      if (count.textContent !== String(g.on.length)) count.textContent = g.on.length;
      count.hidden = !g.on.length;
    });
    setTiles(checks, shown.keys.map(k => (shown.own ? mine : check)([k, chip(k)])).join(''));
    for (const b of checks.children) b.setAttribute('aria-pressed', shown.on.includes(b.dataset.cat));
    // The checks keep the room of the fullest heading, so the tabs stay where they are under the thumb.
    const most = Math.max(...list.map(g => g.keys.length));
    checks.style.setProperty('--rows', Math.ceil(most / 2));
    checks.style.setProperty('--rows4', Math.ceil(most / 4));
    if (tab !== was) centreTab();
  }
  $('topics-done').addEventListener('click', () => $('topics').close());
  // A tap on the dimmed page behind closes it.
  $('topics').addEventListener('click', e => { if (e.target === $('topics')) $('topics').close(); });

  // The shelf, for the remote: one tap picks a game and goes back.
  $('games-list')?.addEventListener('click', e => {
    const b = e.target.closest('[data-play]');
    if (!b || !view) return;
    const next = P.pickPlay(wanted(), playsOf(view), b.dataset.play);
    settings(next.count, next.cats, next.play);
    $('games').close();
  });
  $('games-done')?.addEventListener('click', () => $('games').close());
  $('games')?.addEventListener('click', e => { if (e.target === $('games')) $('games').close(); });

  // ---------- answering ----------
  function question(v, fresh) {
    const s = v.shown;
    const stage = $('stage');
    const mine = v.mine ?? sent;
    if (mine != null) {
      stage.classList.add('locked');
      // What they sent, in the middle of the screen, stamped.
      put(`<div class="lockbox"><p class="stamp">Locked in</p>${summary(s, mine)}</div><p class="sub">${v.paused != null ? 'Paused' : 'Waiting for the others'}</p>`, 'locked');
      return;
    }
    // Which game as well as which question: the stage may still hold the last game's.
    const which = `${v.game || 0}:${v.i}`;
    if (!fresh && stage.dataset.q === which) { pausedNote(v); return; }
    stage.dataset.q = which;
    // A little rainbow over the answers, where there is room for one.
    const head = `<p class="q-where num" id="q-where"></p><h1 class="q-text${s.text.length > 90 ? ' long' : ''}" id="q-text" tabindex="-1">${esc(s.text)}</h1>`;
    const ARC = '<div class="arc" aria-hidden="true"></div>';
    // Long answers get smaller type, all four alike.
    const long = list => list.some(o => String(o).length > 15) ? ' long' : '';
    if (s.type === 'choice') {
      put(head + ARC + `<div class="choices${long(s.options)}">${s.options.map((o, i) => `<button class="choice opt-${'abcd'[i]}" data-i="${i}"><span class="letter">${LETTERS[i]}</span><span class="text">${esc(o)}</span></button>`).join('')}</div>`);
    } else if (s.type === 'number') {
      draft = draft ?? '';
      put(head + '<div class="arc flat" aria-hidden="true"></div>' + `<div class="entry"><output class="typed num" id="typed"></output>${s.unit ? `<span class="unit">${esc(s.unit)}</span>` : ''}</div>
        <div class="keypad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-k="${n}">${n}</button>`).join('')}
        ${s.negative ? '<button data-k="-" aria-label="Minus">−</button>' : '<span></span>'}<button data-k="0">0</button><button data-k="back" aria-label="Delete"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5.5h10a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9L3 12zM12 9.5l5 5M17 9.5l-5 5"/></svg></button></div>
        <button class="btn primary lock" id="lock" disabled>Lock in</button>`);
      typed();
    } else {
      draft = draft ?? [];
      put(head + '<p class="sub">Tap them in order.</p>' + ARC + `<div class="order${long(s.items)}">${s.items.map((o, i) => `<button class="item opt-${'abcd'[i]}" data-i="${i}"><span class="pos num"></span><span class="letter">${LETTERS[i]}</span><span class="text">${esc(o)}</span></button>`).join('')}</div>
        <button class="btn primary lock" id="lock" disabled>Lock in</button>`);
      ordered();
    }
    pausedNote(v);
    // A screen reader starts at the new question. Only when focus was on the old stage or
    // nowhere, so it never takes anyone's place (and a heading brings up no keyboard).
    const at = document.activeElement;
    if (!at || at === document.body) $('q-text').focus({ preventScroll: true });
  }


  // Paused shows in the line above the question, for all but the remote (it has the bar).
  function pausedNote(v) {
    $('stage').classList.toggle('is-paused', v.paused != null);
    const me = meOf(v), boss = !!me && v.remote === me.pid;
    const where = $('q-where');
    if (where) where.innerHTML = `Question ${v.i + 1} of ${v.total} · ${esc(CATS[v.cat] || '')}${v.double ? ' · Double points' : ''}${v.paused != null && !boss ? ' · <b>Paused</b>' : ''}`;
  }

  function typed() {
    const out = $('typed');
    if (!out) return;
    const neg = draft.startsWith('-');
    const digits = draft.replace('-', '');
    out.textContent = draft === '' ? '–' : (neg ? '−' : '') + (digits ? Number(digits).toLocaleString('en-AU', { useGrouping: !view.shown.year }) : '');
    out.classList.toggle('empty', draft === '');
    out.classList.toggle('long', digits.length > 7);
    $('lock').disabled = !/\d/.test(draft);
  }

  function ordered() {
    for (const b of document.querySelectorAll('.item')) {
      const at = draft.indexOf(Number(b.dataset.i));
      b.classList.toggle('placed', at >= 0);
      b.querySelector('.pos').textContent = at >= 0 ? at + 1 : '';
    }
    $('lock').disabled = draft.length !== 4;
  }

  let lockedAt = 0;
  function answer(v) {
    if (!view || !asks(view) || view.paused != null) return;
    // Shown as locked in only once it has actually gone.
    const which = refOf(view);
    if (!sock || !sock.send({ t: 'answer', v, for: which })) return;
    sent = v;
    lockedAt = Date.now();
    sentFor = which;
    sentAt = P.now();
    resent = false;
    if (navigator.vibrate) navigator.vibrate(15);
    if (isParty(view)) partyAsk(view, false); else question(view, false);
    say(spoken(view));
    // A socket can look open and be dead. A ping after the answer gets a pong back on any
    // line that works, however slow the room; if not even that has come in, start a new
    // socket: its first view lets recheck() send the answer again.
    const at = Date.now();
    sock.ping();
    clearTimeout(confirmTimer);
    confirmTimer = setTimeout(() => {
      if (sock && sent != null && sentFor === which && view && view.mine == null && sock.heard() < at) sock.reopen();
    }, 3000);
  }

  $('stage').addEventListener('click', e => {
    if (!view) return;
    if (e.target.closest('#prompts')) return Mine.open();
    if (e.target.closest('#rename')) { renaming = true; return showJoin(); }
    if (e.target.closest('#reface')) { if (canFace(view)) { fillFaces(); $('faces').showModal(); } return; }
    if (e.target.closest('#rehand')) { if (canHand(view)) { fillHand(); $('hand').showModal(); fitHand(); } return; }
    if (e.target.closest('#fresh-ask, #fresh-no')) { freshAsk = !!e.target.closest('#fresh-ask'); return render(); }
    const word = e.target.closest('#word');
    if (word) return word.setAttribute('aria-pressed', word.classList.toggle('up'));
    // (The second of two quick taps on Done isn't a vote for whoever comes up under it.)
    const tap = e.target.closest('[data-v]');
    if (tap && isParty(view) && Date.now() - freshAt < 350) return;
    if (tap && isParty(view) && !tap.disabled) return answer(Number(tap.dataset.v));
    const own = isParty(view) && asks(view) && view.paused == null && Date.now() - freshAt >= 350 && SecretsPhone.tap(e.target, view);
    if (own) return own === true ? partyAsk(view, false) : answer(own);
    if (view.phase !== 'question' || view.paused != null) return;
    const s = view.shown;
    const choice = e.target.closest('.choice');
    if (choice) return answer(Number(choice.dataset.i));
    const key = e.target.closest('[data-k]');
    if (key) {
      const k = key.dataset.k;
      if (k === 'back') draft = draft.slice(0, -1);
      else if (k === '-') draft = draft.startsWith('-') ? draft.slice(1) : '-' + draft;
      else if (draft.replace('-', '').length < 10) draft = (draft.replace('-', '') === '0' ? draft.replace('0', '') : draft) + k;
      return typed();
    }
    const item = e.target.closest('.item');
    if (item) {
      const i = Number(item.dataset.i);
      const at = draft.indexOf(i);
      if (at >= 0) draft.splice(at, 1); else draft.push(i);
      return ordered();
    }
    if (e.target.closest('#lock')) {
      if (s.type === 'number' && /\d/.test(draft)) answer(Number(draft));
      if (s.type === 'order' && draft.length === 4) answer(draft.slice());
    }
  });

  // A guess in a race: gone, and the box empty and ready for the next. The keyboard stays up
  // (a press on the button never takes the cursor out of the box).
  let tried = {};
  $('stage').addEventListener('pointerdown', e => { if (e.target.closest('#guess-go')) e.preventDefault(); });
  function guessed() {
    const box = $('guess-in'), said = box.value.replace(/\s+/g, ' ').trim();
    if (!said || view.paused != null) return box.focus();
    if (!sock.send({ t: 'guess', v: said, for: view.step })) return;
    tried = { said, for: view.step };
    box.value = '';
    box.focus({ preventScroll: true });
  }
  $('stage').addEventListener('submit', e => {
    e.preventDefault();
    if ($('guess-in')) return guessed();
    const said = $('say-in')?.value.replace(/\s+/g, ' ').trim();
    if (said) answer(said); else $('say-in')?.focus();
  });
  $('stage').addEventListener('input', e => {
    if (e.target.id === 'turn') setDial(Number(e.target.value)); if ($('nope')) $('nope').textContent = ''; });

  // What you sent, shown back while you wait.
  function summary(s, mine) {
    if (s.type === 'choice') return `<div class="picked opt-${'abcd'[mine]}"><span class="letter">${LETTERS[mine]}</span><span class="text">${esc(s.options[mine])}</span></div>`;
    if (s.type === 'number') return `<p class="headline num">${numberText(mine)}${s.unit ? ` <span class="unit">${esc(s.unit)}</span>` : ''}</p>`;
    return `<ol class="mini-order">${mine.map(i => `<li class="opt-${'abcd'[i]}"><span class="letter">${LETTERS[i]}</span>${esc(s.items[i])}</li>`).join('')}</ol>`;
  }
  const numberText = n => (view.shown.year ? String(n) : thousands(n)).replace('-', '−');

  // ---------- results ----------
  function reveal(v, me, held) {
    if (isParty(v)) return partyReveal(v, me, held);
    const s = v.shown, r = v.reveal, mine = v.mine;
    // Joined after it was asked and didn't answer: no verdict on a question they never saw.
    if (v.late && mine == null) return `<p class="headline">${v.i < v.total - 1 ? 'Next question soon' : v.night && v.night.n < v.night.of - 1 ? 'You’re in the next game' : 'Final scores next'}</p>${held ? `<p class="sub">${held}</p>` : ''}${SCENE}`;
    const gain = me?.gain || 0;
    const single = v.double ? gain / 2 : gain;   // the verdict goes by the usual points
    let verdict, detail = '';
    if (s.type === 'choice') {
      verdict = mine == null ? 'No answer' : mine === r.key ? 'Right' : 'Wrong';
      // Wrong: what they picked, gone dark, over what it was.
      if (mine !== r.key) detail = `${mine != null && s.options[mine] != null ? `<p class="answer-label">You picked</p><div class="picked was opt-${'abcd'[mine]}"><span class="letter">${LETTERS[mine]}</span><span class="text">${esc(s.options[mine])}</span></div>` : ''}<p class="answer-label">The answer</p><div class="picked opt-${'abcd'[r.key]}"><span class="letter">${LETTERS[r.key]}</span><span class="text">${esc(r.answer)}</span></div>`;
      else if (me && r.quickest?.pid === me.pid && v.players.length > 1) detail = '<p class="sub">Quickest in the room</p>';
    } else if (s.type === 'number') {
      verdict = mine == null ? 'No answer' : mine === r.answer ? 'Spot on' : single >= 500 ? 'Close' : single > 0 ? 'Some way off' : 'Way off';
      detail = `<p class="sub">The answer: <strong class="num">${numberText(r.answer)}${s.unit ? ' ' + esc(s.unit) : ''}</strong>${mine != null && mine !== r.answer ? `<br>You said <span class="num">${numberText(mine)}</span>` : ''}</p>`;
    } else {
      const right = mine ? mine.filter((x, k) => x === r.key[k]).length : 0;
      verdict = mine == null ? 'No answer' : right === 4 ? 'All in order' : `${right} of 4 in place`;
      // The years and figures behind the order are on the TV.
      detail = `<ol class="mini-order">${r.items.map((it, k) => `<li class="opt-${'abcd'[r.key[k]]}${mine && mine[k] === r.key[k] ? ' ok' : ''}"><span class="letter">${LETTERS[r.key[k]]}</span>${esc(it.label)}</li>`).join('')}</ol>`;
    }
    const good = gain > 0;
    const place = me && v.i < v.total - 1 ? placeOf(v, me) : '';
    // In the middle of the screen: their character on a starburst, the verdict, and the
    // points counting up (countUp, below). No points line at zero: "Wrong" or "No answer" says it.
    return `<div class="result"><div class="star ${good ? 'good' : 'bad'}" data-mood="${good ? 'glad' : 'sad'}">${P.face?.(me) || ''}</div>
      <p class="verdict ${good ? 'good' : 'bad'}">${verdict}</p>
      ${good ? `<p class="points num"><span id="pts" data-to="${gain}">+${thousands(gain)}</span>${v.double ? ' <span class="x2">double</span>' : ''}</p>` : ''}</div>
      ${detail}
      <p class="sub num">${[place, held].filter(Boolean).join(' · ')}</p>${NEXT}`;
  }

  function partyReveal(v, me, held) {
    const gain = me?.gain || 0;
    // Sat this one out: joined after it began, and had no part in it.
    if (!me || (me.gain == null && (v.late || v.turn?.out))) return `<p class="headline">${v.reveal.more ? 'Next one coming up' : v.i < v.total - 1 ? 'You’re in the next round' : v.night && v.night.n < v.night.of - 1 ? 'You’re in the next game' : 'Final scores next'}</p>${held ? `<p class="sub">${held}</p>` : ''}${SCENE}`;
    const told = PartyPhone.verdict(v, me);
    // No part in this one: whoever watched a duel, or never turned the dial.
    if (!told) return `<p class="headline">${v.reveal.more ? 'Next one coming up' : 'That’s the round'}</p>${held ? `<p class="sub">${held}</p>` : ''}${SCENE}`;
    const [said, good, line, more = ''] = told;
    const place = v.i < v.total - 1 && !v.reveal.more ? placeOf(v, me) : '';
    return `<div class="result"><div class="star ${good ? 'good' : 'bad'}" data-mood="${good ? 'glad' : 'sad'}">${P.face?.(me) || ''}</div>
      <p class="verdict ${good ? 'good' : 'bad'}">${said}</p>
      ${gain ? `<p class="points num"><span id="pts" data-to="${gain}">+${thousands(gain)}</span>${v.double ? ' <span class="x2">double</span>' : ''}</p>` : ''}</div>
      ${line ? `<p class="sub">${line}</p>` : ''}${more}
      <p class="sub num">${[place, held].filter(Boolean).join(' · ')}</p>${NEXT}`;
  }

  // The points on a result count up from nothing, once: timed from when the result came,
  // so a redraw (or a reload) carries on from where the count was.
  let ptsKey = '', ptsAt = 0, ptsFrame = 0;
  function countUp(v) {
    cancelAnimationFrame(ptsFrame);
    if (!$('pts')) return;
    if (ptsKey !== stageKey) { ptsKey = stageKey; ptsAt = performance.now() - Math.max(0, isParty(v) ? -landing(v) : P.now() - (v.at || P.now())); }
    let still = false;
    try { still = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch {}
    const step = () => {
      const el = $('pts');
      if (!el) return;
      const k = still ? 1 : Math.min(1, Math.max(0, (performance.now() - ptsAt - 300) / 800));
      const text = '+' + thousands(Math.round(Number(el.dataset.to) * (1 - (1 - k) * (1 - k))));
      if (el.textContent !== text) el.textContent = text;
      if (k < 1) ptsFrame = requestAnimationFrame(step);
    };
    step();
  }
  // A result is felt as well as seen: two short buzzes for points, one long one for a wrong answer.
  function feel(v, me) {
    if (!navigator.vibrate || !me || v.late) return;
    try { if (me.gain > 0) navigator.vibrate([40, 60, 40]); else if (v.mine != null) navigator.vibrate(120); } catch {}
  }

  // `ready`: the remote's ways on from the final scores can be shown (see PODIUM).
  function standing(v, me, end, held = '', ready = true) {
    if (!me) return '';
    const boss = v.remote === me.pid;
    // Whoever holds the remote, by name, when it is one of the players.
    const holder = v.players.find(p => p.pid === v.remote);
    // A room that keeps the scores from round to round has two ways on: Next game, with the
    // scores kept, and Start fresh, which is what Play again was (and asks first, in round
    // one as in any other: it is everyone's scores). An older room has only Play again.
    const later = v.round > 1;
    const quiet = end ? [canFace(v) ? '<button class="link" id="reface" type="button">Change character</button>' : '', canHand(v) ? HAND : ''].filter(Boolean) : [];
    const swap = quiet.length > 1 ? `<div class="links">${quiet.join('')}</div>` : quiet.join('');
    const again = (boss && !ready ? '' : !boss ? `<p class="sub fin">${holder ? `${whoIs(holder)} can start ${v.rounds && !v.night ? 'the next game' : 'another game'}.` : `${v.rounds && !v.night ? 'The next game' : 'Another game'} starts from the TV.`}</p>`
      : !v.rounds ? '<button class="btn primary again" type="button" data-r="again">Play again</button>'
      : freshAsk ? '<p class="sub fin">Everyone’s scores go back to zero.</p><button class="btn primary again" type="button" data-r="fresh">Start fresh</button><button class="btn" type="button" id="fresh-no">Cancel</button>'
      : `<button class="btn primary again" type="button" data-r="again">${v.night ? 'Play again' : 'Next game'}</button>` + (v.night ? '' : '<button class="btn" type="button" id="fresh-ask">Start fresh</button>')) + swap;
    // (The winner's character is on a starburst over the words, and everybody else's in the scene under them.)
    // (In teams it is the team's place and points, and theirs in a line under it.)
    const team = window.Teams?.mine(v, me.pid), my = team || me, rows = team ? Teams.all(v) : v.players;
    const crowned = end && rows.length > 1 && my.place === 1 && !rows.every(p => !p.score);
    const hero = crowned && P.face?.(my) ? `<div class="hero won${team ? ' side-hero' : ''}" data-mood="glad">${P.face(my)}</div>` : '';
    // Joined too late to play any of this game: no result of theirs to show.
    if (end && v.played === false) return `<p class="headline">Next game soon</p>${SCENE}${again}`;
    const top = rows.length > 1 && my.place === 1;
    // A game nobody scored in has no winner (and no "1st" for everyone).
    const none = rows.every(p => !p.score), nil = end && none;
    const ahead = rows.filter(p => p.place < my.place).pop();
    const moved = my.moved ? `<p class="sub moved ${my.moved > 0 ? 'rise' : 'fall'}">${my.moved > 0 ? 'Up' : 'Down'} ${plural(Math.abs(my.moved), 'place')}</p>` : '';
    const mine = end ? (sides(v).awards || []).filter(a => a.pid === me.pid) : [];
    return `${hero}<p class="kicker">${end ? (v.night ? 'Game Night · Final' : later ? `Game ${v.round} · Final` : 'Final') : `After ${v.night ? `game ${v.night.n + 1} of ${v.night.of}` : `${v.i + 1} of ${v.total}`}${held ? ' · ' + held : ''}`}</p>
      ${team ? `<p class="side-of pt${team.team}">${team.name}</p>` : ''}
      <p class="headline num${crowned ? ' won' : ''}">${nil ? 'Nobody scored' : none ? 'No points yet' : end && top ? 'You won' : ordinal(my.place)}</p>
      <p class="sub num">${none ? '' : `${thousands(my.score)} points`}${end && later && my.pts != null ? `, ${thousands(my.pts)} this game` : ''}${!end && ahead && !none ? `, ${thousands(ahead.score - my.score)} behind ${esc(ahead.name)}` : ''}${team && !none ? `<br>You made ${thousands(me.score)}, ${ordinal(me.place)} of ${v.players.length}` : ''}</p>
      ${moved}${end ? '' : NEXT}${v.phase === 'between' ? ON(v, `Play ${PLAYS[v.night.games[v.night.n + 1]].name}`) : ''}${v.phase === 'between' && canSwap(v) && v.paused == null ? SWAP(v.night.games[v.night.n + 1]) : ''}
      ${mine.map(a => `<p class="award"><i class="rosette" aria-hidden="true"></i><strong>${esc(AWARDS[a.kind])}</strong>${P.awardDetail(a) ? `<span class="num">${esc(P.awardDetail(a))}</span>` : ''}</p>`).join('')}
      ${crowned ? '<i class="gap"></i>' : SCENE}${end ? again : ''}`;
  }

  // ---------- the remote ----------
  // Settings changed here count from what was last sent, not the last view, so quick taps
  // on a slow link build on each other instead of undoing each other.
  const wanted = () => pending || view.settings;
  const same = (a, b) => (a.play || 'quiz') === (b.play || 'quiz') && a.count === b.count && a.cats.join() === b.cats.join();
  function donePending() { pending = null; clearTimeout(pendingTimer); }
  function settings(count, cats, play = wanted().play || 'quiz') {
    pending = { play, count, cats };
    clearTimeout(pendingTimer);
    // The room has the last word: if it never echoes these back, show what it has.
    pendingTimer = setTimeout(() => { pending = null; if (view && !renaming) render(); }, 4000);
    sock.send({ t: 'settings', play, count, cats });
    if (view.phase === 'lobby') lobby(view, meOf(view));
  }
  document.addEventListener('click', e => {
    if (!view || !sock) return;
    // A tab shows its heading's topics.
    const head = e.target.closest('[data-tab]');
    if (head) { tab = head.dataset.tab; topics(wanted().cats); centreTab(); return; }
    const cat = e.target.closest('[data-cat]');
    if (cat) {
      const cats = P.toggle(wanted().cats, cat.dataset.cat);
      if (cats) settings(wanted().count, cats);
      return;
    }
    // (The sheet opens on the heading that holds the first topic in play.)
    // (Its tab is brought to the middle once the sheet is open: closed, the row has no width.)
    if (e.target.closest('#l-game')) return $('games')?.showModal();
    if (e.target.closest('#l-topics')) { tab = ''; topics(wanted().cats); $('topics').showModal(); return centreTab(); }
    // The Questions switch sets the unseen select, which is still what is read.
    const len = e.target.closest('#l-seg [data-len]');
    if (len) {
      const sel = $('l-len');
      if (sel.value !== len.dataset.len) { sel.value = len.dataset.len; sel.dispatchEvent(new Event('change', { bubbles: true })); }
      return;
    }
    const r = e.target.closest('[data-r]');
    if (!r) return;
    let t = r.dataset.r;
    // (The second of two quick taps on Play isn't a Start on the title card that came up under it.)
    if (t === 'skip' && r.closest('#stage') && performance.now() - paintAt < 700) return;
    if (t === 'pause' && view.paused != null) t = 'resume';
    if (t === 'start' && trouble) { trouble = ''; render(); }
    // A skip says which screen it's for, so one that lands after the screen moved on does nothing.
    sock.send(t === 'swap' ? { t, for: P.swapKey(view) } : t === 'skip' ? { t, for: isParty(view) ? view.step : `${view.game || 0}:${view.i}:${view.phase}` } : { t });
  });
  document.addEventListener('change', e => {
    if (e.target.id === 'l-len' && view && sock) settings(Number(e.target.value), wanted().cats);
  });
  // Focus rings for the keyboard only: a tapped row shouldn't stay ringed.
  addEventListener('keydown', () => document.documentElement.classList.add('kbd'), true);
  addEventListener('pointerdown', () => document.documentElement.classList.remove('kbd'), true);
  // End is held, not tapped: 1.2 s with a finger on it, a fill sweeping across, and the game
  // ends with nothing more asked; let go early and it says "Hold to end". A press that came
  // without a finger at all (a keyboard, a screen reader) asks in the bar instead, as End
  // used to; so does the bar's own End on a page from before the hold.
  const askEnd = on => { endAsk = on; if (view && !renaming) render(); };
  const ender = P.hold && $('r-stop') ? P.hold($('r-stop'), { ms: 1200, hint: 'Hold to end', done: () => { if (view && sock && !$('r-stop').hidden) sock.send({ t: 'stop' }); }, other: () => askEnd(true) }) : null;
  $('r-end').addEventListener('click', () => askEnd(true));
  $('r-keep').addEventListener('click', () => askEnd(false));

  // ---------- phone niceties ----------
  function buzz() { if (navigator.vibrate) navigator.vibrate(30); }

  let lock = null;
  async function awake() {
    try { if ('wakeLock' in navigator && !lock && !document.hidden) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } } catch {}
  }
  // A locked phone or one in a pocket: the room needn't wait for its answer.
  document.addEventListener('visibilitychange', () => {
    if (!sock) return;
    sock.send({ t: document.hidden ? 'away' : 'back' });
    if (!document.hidden) awake();
  });

  $('gone-again').addEventListener('click', () => {
    if (goneAgain) return showJoin();
    // The old code goes from the box (it is full, so a new one couldn't be typed over it).
    code = null; typing = true; history.replaceState(null, '', '/'); $('f-code').value = ''; showJoin('', true);
  });

  // Their own character, tapped, performs on the TV too.
  if (F) F.tapped = id => { if (view && sock && meOf(view)?.face === id) { sock.send({ t: 'wave' }); buzz(); } };

  // The page opened with no code, by a phone that was in a room tonight which is still
  // open: one tap back into it.
  async function backInto() {
    const [c, at] = (store.get(LAST) || '').split(' ');
    if (!$('f-back') || !name || !c || !store.get(TOKEN + c) || Date.now() - at > 6 * 3600e3) return;
    try { if (!(await (await fetch(`/api/rooms/${c}`, { cache: 'no-store' })).json()).open) return; } catch { return; }
    $('f-back').textContent = `Back to ${c}`;
    $('f-back').hidden = false;
    $('f-back').onclick = () => enter(c);
  }

  // ---------- teams, and the audience ----------
  const Side = window.TeamsPhone?.({ $, send: m => sock?.send(m) });
  // (From the audience to playing: the join page, for a name and a character.)
  const Look = window.CrowdPhone?.({ $, gone, awake, back: c => { code = c; view = null; typing = false; showJoin('', true); } });

  // ---------- start ----------
  const fromPath = location.pathname.slice(1).toUpperCase();
  if (/^[BCDFGHJKLMNPQRSTVWXZ]{4}$/.test(fromPath)) {
    code = fromPath;
    // Back in a room this phone was already in: straight to the game.
    if (Look?.resume(code)) { /* it was watching */ }
    else if (store.get(TOKEN + code) && name) enter(code);
    else showJoin();
  } else {
    showJoin();
    backInto();
  }
})();
