// Charades, Don't Say It, Doodle Dash and Emoji Code on a phone: the card to pick when it is
// your turn, what you are acting, saying or drawing, and for everybody else a line to type
// guesses on that is always ready for the next one. play.js puts these on the stage and
// sends what comes back.
(function (root) {
  const { esc, ordinal } = P;
  const PLAYS = ['charades', 'hush', 'dash', 'emoji'];
  const SCENE = '<div class="scene" aria-hidden="true"></div>', ARC = '<div class="arc" aria-hidden="true"></div>';
  const WHERE = '<p class="q-where num" id="q-where"></p>';
  // (Somebody who has just left is still called by their name.)
  const known = {};
  const by = (v, pid) => (known[`${v.code}:${pid}`] = v.players.find(p => p.pid === pid) || known[`${v.code}:${pid}`]);
  const named = p => p ? `${P.face?.(p) || ''}<span class="pname p${p.colour}">${esc(p.name)}</span>` : 'Someone';
  const is = v => PLAYS.includes(v.play);
  const mineUp = v => v.turn?.actor === v.me?.pid;
  // Whether this phone is the one drawing.
  const inking = v => v.play === 'dash' && v.phase === 'race' && mineUp(v) && !!v.turn.word;

  // The answer's blanks, a word at a time, so that a line breaks between two words.
  const blanks = shape => `<p class="blanks" aria-label="${shape.replace(/[^_]/g, '').length} letters">${shape.split(' ').map(w => `<span>${[...w].map(c => c === '_' ? '<i></i>' : `<u>${esc(c)}</u>`).join('')}</span>`).join('')}</p>`;
  const BANNED = list => `<ul class="banned">${list.map(w => `<li>${esc(w)}</li>`).join('')}</ul>`;
  const secs = ms => `${Math.max(1, Math.round(ms / 1000))} s`;

  function pick(v) {
    const t = v.turn;
    if (!mineUp(v)) return `${WHERE}<p class="headline up-next">${named(by(v, t.actor))}<span>is up</span></p>${SCENE}`;
    return `${WHERE}<h1 class="q-text" id="q-text" tabindex="-1">You’re up. Pick one.</h1><div class="cards">${t.choices.map((c, i) => `<button type="button" class="pickcard opt-${'abc'[i]}" data-v="${i}">${c.kind ? `<small>${esc(c.kind)}</small>` : ''}<b>${esc(c.text)}</b></button>`).join('')}${t.canSwap ? '<button type="button" class="btn again" data-swap>Three others</button>' : ''}</div>`;
  }

  // Whoever is up: their word, large, and under it what the room is guessing (filled in by
  // `after`, so that nothing else on the screen is made again, least of all a drawing).
  const HEARD = '<div class="heard"><p class="cracked-n num" id="cracked"></p><ul class="tries" id="tries"></ul><button type="button" class="fold" data-fold>Give up</button></div>';
  function up(v) {
    const t = v.turn;
    if (v.play === 'dash') return `<p class="kicker">Draw this</p><h1 class="q-text" id="q-text" tabindex="-1">${esc(t.word)}</h1><div class="pad" id="pad" role="img" aria-label="Your drawing">${Bits.sketch([])}</div>
      <div class="tools"><button type="button" class="crayon c0" data-crayon="0" aria-pressed="true" aria-label="Brown"></button><button type="button" class="crayon c1" data-crayon="1" aria-pressed="false" aria-label="Orange"></button><button type="button" class="crayon c2" data-crayon="2" aria-pressed="false" aria-label="Green"></button>
      <button type="button" class="tool" data-fat aria-pressed="false" aria-label="Thick line"><i></i></button><button type="button" class="tool undo" data-undo disabled>Undo</button><button type="button" class="tool undo" data-clear disabled>Clear</button></div>${HEARD}`;
    return `${WHERE}<div class="word card-up"><span>${esc(t.kind || (v.play === 'hush' ? 'Get them to say' : 'Act this out'))}</span><b>${esc(t.word)}</b></div>
      ${v.play === 'hush' ? `<p class="kicker dont">Don’t say</p>${BANNED(t.banned)}${t.buzzes ? `<p class="buzz-n" data-n="${t.buzzes}">Buzzed ${t.buzzes === 1 ? '' : `${t.buzzes} times `}· −${100 * t.buzzes}</p>` : ''}` : '<p class="sub quiet">No talking. No noises.</p>'}${HEARD}`;
  }
  // How many have it, and the last few guesses, the newest first; a near miss stands out.
  function after(v) {
    const list = document.getElementById('tries'), t = v?.turn;
    if (!list || !t?.got) return;
    const n = t.got.length, of = Math.max(n, t.who.filter(p => p !== t.actor).length), score = document.getElementById('cracked');
    score.innerHTML = `${n} of ${of}<span> have it</span>`;
    score.classList.toggle('some', n > 0);
    const has = new Set([...list.children].map(x => x.dataset.n));
    const html = t.tries.filter(x => x.text).slice(-4).reverse().map(x => `<li data-n="${x.n}" class="${x.near ? 'near' : ''}${has.has(String(x.n)) ? '' : ' new'}">${esc(x.text)}</li>`).join('');
    if (list._html !== html) list.innerHTML = list._html = html;
  }
  // The buttons that are only in these games, and what each sends. Giving up takes two taps:
  // a phone that is waved about gets touched.
  let sure = null;
  function tap(el) {
    if (el.closest('[data-swap]')) return { t: 'others' };
    const b = el.closest('[data-fold]');
    if (!b) return null;
    clearTimeout(sure);
    if (b.classList.contains('sure')) return { t: 'fold' };
    b.classList.add('sure');
    b.textContent = 'Sure?';
    sure = setTimeout(() => { b.classList.remove('sure'); b.textContent = 'Give up'; }, 3000);
    return {};
  }
  // Who is up once this result is over.
  const coming = v => v.turn?.next == null ? '' : v.turn.next === v.me?.pid ? 'You’re up' : `${by(v, v.turn.next)?.name || 'Next one'} is up`;

  function got(v) {
    const t = v.turn, k = t.got.findIndex(g => g.pid === v.me.pid);
    return `${WHERE}<div class="gotit"><p class="headline">You got it</p><p class="sub num">${k < 0 ? '' : `${ordinal(k + 1)} · ${secs(t.got[k].ms)}`}</p>
      <div class="word small"><b>${esc(t.word)}</b></div></div>
      ${v.play === 'hush' ? `<p class="kicker dont">${esc(by(v, t.actor)?.name || 'They')} can’t say</p>${BANNED(t.banned)}<button type="button" class="btn buzz" data-buzz${t.canBuzz ? '' : ' disabled'}>${t.canBuzz ? 'Buzz' : 'Buzzed'}</button>${ARC}` : SCENE}`;
  }

  function ask(v) {
    const t = v.turn;
    if (v.phase === 'pick') return pick(v);
    if (mineUp(v)) return up(v);
    if (t.got) return t.got.some(g => g.pid === v.me.pid) && t.word ? got(v)
      : `${WHERE}${t.kind && v.play !== 'emoji' ? `<p class="kicker sort">${esc(t.kind)}</p>` : ''}${blanks(t.shape)}
      <form class="race-form" id="guess-form"><input id="guess-in" maxlength="40" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="send" aria-label="${v.play === 'dash' ? 'What is it?' : 'Your guess'}" placeholder="${v.play === 'emoji' ? 'What does it say?' : 'What is it?'}"><button class="btn primary" type="submit" id="guess-go">Guess</button></form>
      <p class="hot" id="hot" role="status"></p>${ARC}`;
    return '';
  }
  // The room says a guess was wrong, or nearly right: the box shakes, and is ready again.
  let cool = null;
  function nope(why, said) {
    const box = document.getElementById('guess-form'), hot = document.getElementById('hot');
    if (!box) return;
    clearTimeout(cool);
    box.classList.remove('no', 'near');
    void box.offsetWidth;
    box.classList.add(why === 'close' ? 'near' : 'no');
    hot.className = `hot ${why === 'close' ? 'near' : ''}`;
    hot.innerHTML = why === 'close' ? `So close: <b>${esc(said)}</b>` : `Not <b>${esc(said)}</b>`;
    cool = setTimeout(() => box.classList.remove('no', 'near'), 700);
  }

  function verdict(v, me) {
    const r = v.reveal, pid = me.pid, t = v.turn;
    if (r.void) return ['No points', false, `${esc(by(v, t.actor)?.name || 'Whoever was up')} has left.`];
    if (r.actor === pid) {
      const n = r.got.length, all = t.who.filter(p => p !== pid).length, off = r.buzzes ? `<br>Buzzed: −${100 * r.buzzes}` : '';
      return [!n ? 'Nobody got it' : n >= all ? 'They all got it' : `${n} of ${all} got it`, (me.gain || 0) > 0, off.slice(4)];
    }
    const k = r.got.findIndex(g => g.pid === pid);
    return k >= 0 ? [k ? 'You got it' : 'First to get it', true, `In ${secs(r.got[k].ms)}`]
      : ['Not this time', false, '', `<p class="answer-label">It was</p><p class="truth">${esc(r.word)}</p>`];
  }

  root.RacePhone = { is, ask, after, tap, coming, inking, nope, verdict, mineUp };
})(window);
