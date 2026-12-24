// Charades, Don't Say It, Doodle Dash and Emoji Code on the TV: who is up, the answer as
// blank tiles that fill in, everyone who is guessing with what they just said in a bubble,
// and the drawing as it is drawn. party-tv.js draws the screen and asks here for its parts.
(function (root) {
  const { PLAYS, esc, thousands, ordinal, plural } = P;
  const GAMES = ['charades', 'hush', 'dash', 'emoji'];
  const LETTER = /[\p{L}\p{N}]/u;
  const still = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };

  root.RaceTV = function (H) {
    const { $, fill, face, here } = H;
    // (Somebody who has just left is still called by their name.)
    const known = {};
    const by = (v, pid) => (known[`${v.code}:${pid}`] = v.players.find(p => p.pid === pid) || known[`${v.code}:${pid}`]);
    const nameOf = (v, pid) => by(v, pid)?.name || 'Someone';
    const is = v => GAMES.includes(v.play);
    const acts = v => v.play !== 'emoji';
    const left = v => v.paused != null ? v.paused : Math.max(0, v.until - P.now());

    // ---------- the lines at the top ----------
    const topic = v => v.phase !== 'pick' && (v.turn.kind || v.reveal?.kind) || PLAYS[v.play].name;
    function count(v) {
      const t = v.turn, turn = t.of > 1 ? `Turn ${t.at + 1} of ${t.of}` : '', round = v.total > 1 ? turn ? `Round ${v.i + 1}` : `${v.i + 1} of ${v.total}` : '';
      return [topic(v) === PLAYS[v.play].name ? '' : PLAYS[v.play].name, round, turn].filter(Boolean).join(' · ') || PLAYS[v.play].line;
    }
    function headline(v, out) {
      const t = v.turn, r = v.reveal, who = acts(v) ? nameOf(v, t.actor) : '';
      if (r?.void) return `${who} has left`;
      if (r) {
        const n = r.got.length, all = Math.max(n, t.who.filter(p => p !== t.actor).length);
        return !out ? 'It was…' : !n ? 'Nobody got it' : n === all && n > 1 ? 'Everyone got it' : n === 1 ? `Only ${nameOf(v, r.got[0].pid)} got it` : `${n} of you got it`;
      }
      if (v.phase === 'pick') return `${who} is up`;
      return v.play === 'emoji' ? 'What does it say?' : v.play === 'dash' ? `What is ${who} drawing?` : v.play === 'hush' ? `What is ${who} describing?` : `What is ${who} acting out?`;
    }

    // ---------- the pieces ----------
    // The answer, a tile to a letter and a word to a line's piece. `text` fills them all in.
    let k = 0;
    function tiles(shape, text) {
      k = 0;
      const all = [...(text || shape)];
      return `<p class="letters${text ? ' full' : ''}" aria-label="${esc(text || `${all.filter(c => c === '_').length} letters`)}">${all.join('').split(' ').map(w => {
        const word = `<span>${[...w].map((c, i) => text && LETTER.test(c) ? `<i data-i="${k + i}" class="on">${esc(c)}</i>` : c === '_' ? `<i data-i="${k + i}"></i>` : `<u>${esc(c)}</u>`).join('')}</span>`;
        k += [...w].length + 1;
        return word;
      }).join('')}</p>`;
    }
    const pics = (list, cls = '') => `<p class="pics n${list.length} ${cls}">${list.map(c => `<img src="emoji/${c.replace(/[^0-9a-f-]/g, '')}.webp" alt="">`).join('')}</p>`;
    // Whoever is up, in the light.
    const lit = (v, small) => { const p = by(v, v.turn.actor); return `<div class="lit p${p?.colour ?? 0}${small ? ' small' : ''}">${H.RAYS}${p ? face(p) || '<span class="face none"></span>' : ''}${v.play === 'hush' && v.phase === 'race' ? '<b class="minus num" hidden></b><em class="buzzed" hidden>Buzz!</em>' : ''}</div>`; };
    // (How full the room is, for the stylesheet: the browsers in older TVs have no :is().)
    const size = n => `n${n} ${n < 5 ? 'few' : n < 9 ? n > 6 ? 'mid' : 'some' : 'lots'}`;
    const RACERS = '<ul class="racers"></ul>';

    // (Nothing in here changes while the phase lasts: what does is put in by `update`.)
    function middle(v) {
      const t = v.turn, r = v.reveal;
      if (r?.void) return `<div class="rc gone">${lit(v)}</div>`;
      if (v.phase === 'pick') return `<div class="rc picking">${lit(v)}<p class="picks" aria-hidden="true"><i></i><i></i><i></i></p></div>`;
      const word = tiles(t.shape, r?.word);
      const paper = `<div class="paper">${Bits.sketch([])}</div>`;
      const score = r ? '<ol class="racers got"></ol>' : RACERS;
      if (v.play === 'dash') return `<div class="rc sheet">${paper}<div class="race-side">${word}${score}</div></div>`;
      if (v.play === 'emoji') return `<div class="rc codes">${pics(t.emoji)}${word}${score}</div>`;
      if (r) return `<div class="rc over">${word}${r.banned ? `<ul class="nots">${r.banned.map(w => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}${score}</div>`;
      return `<div class="rc acting">${lit(v, true)}${word}${score}</div>`;
    }

    // ---------- what changes while it lasts ----------
    let step = '', seen = 0, hintAt = null, had = new Set(), buzzes = 0;
    const cell = (v, p, extra = '') => `<li class="p${p.colour}" data-pid="${p.pid}">${face(p) || '<span class="face none"></span>'}<b>${esc(p.name)}</b>${extra}</li>`;
    function update(v, fresh) {
      const body = $('q-body'), t = v.turn, list = body.querySelector('.racers');
      clearTimeout(hintAt);
      if (v.reveal?.void || v.phase === 'pick') return;
      if (t.art) paint(t.art, fresh && !v.reveal);
      const key = `${v.game || 0}:${v.step}`, came = key !== step;
      step = key;
      if (v.reveal) return results(v, list);
      const top = Math.max(0, ...t.tries.map(x => x.n));
      if (came) { seen = top; had = new Set(t.got.map(g => g.pid)); buzzes = t.buzzes || 0; }
      const all = v.players.filter(p => p.pid !== t.actor).sort((a, b) => a.pid - b.pid);
      list.className = `racers ${size(all.length)}${v.play === 'dash' || all.length > 8 ? ' rows' : ''}`;
      if (fill(list, all.map(p => cell(v, p, '<em class="at num"></em>')).join(''))) fit(v);
      for (const p of all) {
        const li = list.querySelector(`[data-pid="${p.pid}"]`), at = t.got.findIndex(g => g.pid === p.pid);
        li.classList.toggle('away', !here(p));
        li.classList.toggle('has', at >= 0);
        li.querySelector('.at').textContent = at < 0 ? '' : ordinal(at + 1);
        // Somebody has just got it: they jump for it.
        if (at >= 0 && !had.has(p.pid)) {
          had.add(p.pid);
          hush(li);
          li.classList.add('just');
          const img = li.querySelector('img');
          if (img) window.Faces?.act?.(img, 'glad');
        }
      }
      if (t.got.length !== list._got) { list._got = t.got.length; names(body); }
      for (const x of t.tries) if (x.n > seen) say(list, x);
      seen = Math.max(seen, top);
      hints(v);
      if (v.play === 'hush') {
        const off = body.querySelector('.minus'), flash = body.querySelector('.buzzed');
        off.hidden = !t.buzzes;
        off.textContent = `−${100 * t.buzzes}`;
        if (t.buzzes > buzzes) { flash.hidden = true; void flash.offsetWidth; flash.hidden = false; clearTimeout(flash._t); flash._t = setTimeout(() => { flash.hidden = true; }, 1500); }
        buzzes = t.buzzes;
      }
    }
    const hush = li => { li.querySelector('.bubble')?.remove(); li.classList.remove('talks'); };
    // What somebody just guessed, beside them for a moment. A near miss is not read out: the
    // rest of the room would have it.
    function say(list, { pid, text, near }) {
      const li = list.querySelector(`[data-pid="${pid}"]`);
      if (!li) return;
      hush(li);
      const b = document.createElement('q');
      b.className = `bubble${near ? ' near' : text.length > 14 ? ' long' : ''}`;
      b.textContent = near ? 'So close!' : text;
      li.append(b);
      li.classList.add('talks');
      // A long one is set smaller, down to a point.
      const fits = b.clientWidth / b.scrollWidth;
      if (fits < .99) b.style.fontSize = `${(parseFloat(getComputedStyle(b).fontSize) * Math.max(.68, fits * .97)).toFixed(1)}px`;
      setTimeout(() => b.classList.add('going'), 2400);
      setTimeout(() => { if (b.isConnected) hush(li); }, 2700);
    }
    // The letters the TV lets slip, each at its time (by the room's clock, so a pause waits).
    function hints(v) {
      clearTimeout(hintAt);
      const gone = v.limit - left(v), wait = [];
      for (const h of v.turn.hints || []) {
        if (h.at > gone + 40) { wait.push(h.at - gone); continue; }
        const at = $('q-body').querySelector(`.letters [data-i="${h.i}"]`);
        if (at && !at.textContent) { at.textContent = h.ch; at.classList.add('on'); H.sound()?.beat?.(); }
      }
      if (wait.length && v.paused == null) hintAt = setTimeout(() => hints(v), Math.min(...wait) + 20);
    }

    // Who got it, in order, and what each made; whoever performed first of all.
    function results(v, list) {
      const r = v.reveal, up = by(v, r.actor), rows = r.got.map((g, n) => ({ ...g, p: by(v, g.pid), n })).filter(g => g.p);
      const plus = (n, off = '') => `<span class="plus num">+${thousands(n)}${off}</span>`;
      // Nobody had it: what they said instead, each one's last.
      if (!rows.length) return missed(v, list);
      const all = [...(up ? [cell(v, up, plus(r.actorGain)).replace('<li class="', `<li data-at="${r.wait}" class="up `)] : []),
        ...rows.map((g, n) => cell(v, g.p, `<em class="at num">${ordinal(g.n + 1)}</em>${plus(g.gain)}`).replace('<li ', `<li data-at="${r.wait + 250 + Math.round(n * Math.min(180, 1300 / rows.length))}" data-note `))];
      list.className = `racers got ${size(all.length)}${v.play === 'dash' || all.length > 8 ? ' rows' : ''}`;
      if (fill(list, all.join(''))) {
        const letters = $('q-body').querySelectorAll('.letters i');
        letters.forEach((el, n) => { el.style.animationDelay = `${Math.round(n * Math.min(45, r.wait / letters.length))}ms`; });
        fit(v);
      }
    }

    function missed(v, list) {
      const last = new Map(v.turn.tries.map(t => [t.pid, t])), said = [...last.values()].filter(t => t.text && by(v, t.pid)).slice(-6);
      list.className = `racers got missed ${size(said.length)}`;
      if (fill(list, said.map((t, n) => `<li data-at="${v.reveal.wait + 500 + n * 260}" data-note>${face(by(v, t.pid)) || ''}<q class="bubble">${esc(t.text)}</q></li>`).join(''))) fit(v);
    }

    // ---------- the drawing ----------
    // What is on the paper is brought to `art`: lines that have grown go on from where they
    // were, new ones are drawn in, what was rubbed out goes. The same whether it came a bit
    // at a time or all at once.
    let art = [];
    function paint(next, all = false) {
      const svg = $('q-body').querySelector('.paper .sketch');
      art = next.slice();
      if (!svg) return;
      const calm = all || still();
      while (svg.children.length > art.length) svg.lastElementChild.remove();
      art.forEach((s, n) => {
        let el = svg.children[n];
        if (el?._s === s) return;
        const from = el && el._s.slice(0, 6) === s.slice(0, 6) ? el.getTotalLength() : 0;
        const box = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        box.innerHTML = Bits.sketch([s]);
        const now = box.querySelector('path');
        now._s = s;
        if (el) el.replaceWith(now); else svg.append(now);
        if (calm || !now.animate) return;
        const long = now.getTotalLength();
        if (long <= from + 1) return;
        now.style.strokeDasharray = `${long + 60} ${long + 60}`;
        const run = now.animate([{ strokeDashoffset: `${long + 60 - from}` }, { strokeDashoffset: '60' }], { duration: Math.min(330, 90 + (long - from)), easing: 'linear' });
        run.onfinish = run.oncancel = () => { now.style.strokeDasharray = ''; };
      });
    }
    // A bit of the drawing, straight from the phone.
    function ink(m, v) {
      if (!v || v.play !== 'dash' || v.phase !== 'race' || m.step !== v.step || m.from > art.length) return;
      paint([...art.slice(0, m.from), ...m.list]);
    }

    // As large as there is room for: everything goes by --k, but a long word by itself.
    function fit(v) {
      const body = $('q-body'), el = body.querySelector('.rc'), row = body.querySelector('.letters');
      if (!el || !row) return;
      el.style.removeProperty('--k');
      el.style.removeProperty('--w');
      el.classList.add('fitting');   // what is being said is no matter
      const wide = () => [...row.children].some(x => x.offsetWidth > row.clientWidth + 1);
      for (let w = 1; w > .4 && wide(); w -= .04) el.style.setProperty('--w', (w - .04).toFixed(2));
      if (!H.flowing.matches) {
        // (The words give way first, down to a point, and then everything.)
        const tall = () => body.scrollHeight > body.clientHeight + 1 || el.scrollHeight > el.clientHeight + 1 || [...el.querySelectorAll('.race-side')].some(x => x.scrollHeight > x.clientHeight + 1);
        for (let n = 1; n > .45 && tall(); n -= .04) el.style.setProperty('--k', (n - .04).toFixed(2));
      }
      el.classList.remove('fitting');
      names(el);
    }
    // A long name is set smaller by itself.
    function names(el) {
      for (const b of el.querySelectorAll('.racers b')) {
        b.style.removeProperty('--n');
        const fits = (b.clientWidth - 1) / b.scrollWidth;
        if (fits < .99) b.style.setProperty('--n', Math.max(.4, fits).toFixed(3));
      }
    }

    return { is, topic, count, headline, middle, update, ink, fit };
  };
})(window);
