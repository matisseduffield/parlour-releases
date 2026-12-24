// The prompts a player writes for the games themselves, about the people they are playing
// with. They are kept on this phone and nowhere else, sent to a room this phone is in, and
// crossed off here once a game has used them.
(function (root) {
  const { esc, PLAYS } = P, KEY = 'parlour.mine', MOST = 20;
  const $ = id => document.getElementById(id);
  // What each game asks for: how long it may be, and the words over the box and in it.
  const KINDS = {
    liners: { most: 70, says: 'A line to finish', eg: n => `What ${n} keeps under the bed` },
    tall: { most: 90, says: 'A question', eg: n => `What was ${n}’s first car called?`, truth: 'The true answer', eg2: 'Big Gary' },
    point: { most: 50, says: 'Who is most likely to…', eg: () => 'cry at an ad' },
    minds: { most: 60, says: 'Name something…', eg: n => `Name something in ${n}’s car` },
    never: { most: 60, says: 'Never have I ever…', eg: () => 'cried at an ad' },
  };
  let list = [], kind = 'liners', sent = '', view = null, send = () => false;
  try { list = (JSON.parse(localStorage.getItem(KEY)) || []).filter(o => o && KINDS[o.g] && typeof o.t === 'string').slice(0, MOST); } catch {}
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch {} };

  // The room is told what there is whenever it may not know: a new list, or a new connection.
  function tell() {
    if (!view?.writes || !view.me) return;
    const now = JSON.stringify(list);
    if (now !== sent && send({ t: 'mine', list })) sent = now;
  }
  function used(gone) {
    list = list.filter(o => !(gone || []).some(x => x.g === o.g && (x.t === o.t || o.t.toLowerCase().includes(x.t.toLowerCase()))));
    keep();
    sent = JSON.stringify(list);
    if ($('mine')?.open) draw();
  }

  function draw() {
    const k = KINDS[kind], full = list.length >= MOST;
    const friend = view?.players.find(p => p.pid !== view.me?.pid)?.name || 'Tom';
    $('mine-kinds').innerHTML = Object.keys(KINDS).map(g => `<button type="button" class="kind g-${g}" data-kind="${g}" aria-pressed="${g === kind}">${Art.tile(g)}<b>${PLAYS[g].name}</b></button>`).join('');
    $('mine-says').textContent = k.says;
    $('mine-t').maxLength = k.most;
    $('mine-t').placeholder = k.eg(friend);
    $('mine-true').hidden = !k.truth;
    $('mine-a').placeholder = k.eg2 || '';
    $('mine-add').disabled = full;
    $('mine-add').textContent = full ? 'That’s plenty' : 'Add it';
    $('mine-list').innerHTML = list.map((o, i) => `<li class="g-${o.g}"><i></i><span>${esc(o.t)}${o.a ? `<small>${esc(o.a)}</small>` : ''}</span><button type="button" data-drop="${i}" aria-label="Remove ${esc(o.t)}"><svg width="16" height="16" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="m4 4 10 10M14 4 4 14"/></svg></button></li>`).reverse().join('');
  }
  function open() { draw(); $('mine').showModal(); }
  function add(e) {
    e.preventDefault();
    const t = $('mine-t').value.trim(), a = $('mine-a').value.trim();
    if (!t) return $('mine-t').focus();
    if (KINDS[kind].truth && !a) return $('mine-a').focus();
    if (list.length >= MOST) return;
    if (!list.some(o => o.g === kind && o.t === t)) list.push({ g: kind, t, ...(KINDS[kind].truth ? { a } : {}) });
    $('mine-t').value = $('mine-a').value = '';
    keep(); tell(); draw();
    $('mine-t').focus();
  }

  if ($('mine')) {
    $('mine-form').addEventListener('submit', add);
    $('mine-done').addEventListener('click', () => $('mine').close());
    $('mine').addEventListener('click', e => {
      if (e.target === $('mine')) return $('mine').close();
      const to = e.target.closest('[data-kind]'), drop = e.target.closest('[data-drop]');
      if (to) { kind = to.dataset.kind; draw(); }
      if (drop) { list.splice(+drop.dataset.drop, 1); keep(); tell(); draw(); }
    });
  }

  root.Mine = {
    // Every view from the room, and the way to talk back to it.
    seen(v, say) { view = v; send = say; tell(); },
    // A new connection: the room may be another one, or have forgotten.
    fresh() { sent = ''; },
    used, open,
    link: v => v.writes && $('mine') ? `<button class="link" id="prompts" type="button">Add prompts</button>` : '',
  };
})(window);
