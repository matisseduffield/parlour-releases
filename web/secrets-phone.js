// Pants on Fire and Never Have I Ever on a phone, for party-phone.js. What somebody owns up
// to in Never Have I Ever is on their screen only while they press it, and goes to the room
// with their guess: no phone shows it afterwards, their own included.
(function (root) {
  const { esc, plural } = P;
  const CAP = s => s.charAt(0).toUpperCase() + s.slice(1);
  let own = null, ownAt = '';      // I have, or never, and for which screen it was said
  let page = 0, idea = 0, at = '';   // which two stories are shown to pick from, and which lie to tell
  // Something for each of the others to ask, once the story is told: some fit any story (a
  // haircut, a nickname, a neighbour), and some only a thing that happened one day.
  const ANY = ['How old were you?', 'Where was this, exactly?', 'Who’d back you up on this?', 'Have you got a photo?', 'Who else knows about this?', 'What did your family say?', 'What are you leaving out?', 'Why haven’t we heard this before?',
    'What year was this?', 'What do you remember best?', 'Who was with you?', 'How did it end?'];
  const DAY = ['What were you wearing?', 'What happened next?', 'What did everybody say?', 'What time of day was it?', 'Who did you tell first?', 'What was the weather like?', 'How did you get home?', 'What was going through your head?', 'What did you do the day after?', 'What would you do differently?', ...ANY];
  const asks = text => (/^a time /i.test(text || '') ? DAY : ANY);
  const refOf = v => `${v.code}:${v.game}:${v.step}`;

  // A story to pick: for whoever has to lie, with the lie to tell written on it.
  const story = (topic, n, k, lie) => `<button type="button" class="pickone opt-${'cd'[k]}${lie ? ' ready' : ''}" data-v="${n}">${lie ? `<small>${esc(CAP(topic))}</small>${esc(lie)}` : esc(CAP(topic))}</button>`;

  function ask(v, mine, { WHERE, ARC, waiting, locked, by, text }) {
    const t = v.turn, me = v.me.pid;
    if (v.play === 'never') {
      if (t.out) return waiting('You’re in the next one');
      if (mine != null) return locked(`<p class="headline">${mine.n === 0 ? 'Nobody' : `${mine.n} of you`}</p>`, 'Waiting for the others');
      if (ownAt !== refOf(v)) own = null;
      const said = `<p class="nhie">Never have I ever</p>${text(v.shown.text.replace(/^Never have I ever /, ''))}`;
      if (own == null) return `${WHERE}${said}<div class="own"><button type="button" class="big yes" data-own="1">I have</button><button type="button" class="big no" data-own="0">Never</button></div><p class="sub hush">Nobody will know it was you.</p>`;
      return `${WHERE}${said}<p class="howmany">How many of you have?</p><div class="nums n${t.who.length + 1}">${Array.from({ length: t.who.length + 1 }, (_, n) => `<button type="button" class="num" data-owned="${n}">${n}</button>`).join('')}</div><button type="button" class="link stuck" data-own="">Change my answer</button>`;
    }
    const name = esc(by(v, t.actor)?.name || 'Someone');
    if (t.actor === me) {
      if (v.phase === 'vote') return waiting('They’re making up their minds', 'Keep a straight face.');
      if (at !== refOf(v)) { at = refOf(v); page = idea = 0; }
      const order = say => `<div class="orders ${t.lie ? 'lie' : 'honest'}"><b>${t.lie ? 'Tell a lie' : 'Tell the truth'}</b><span>${say}</span></div>`;
      if (v.phase === 'pick') {
        const from = 2 * page % t.choices.length;
        return `${WHERE}${order(t.lie ? 'Pick one to tell.' : 'Pick one that happened to you.')}<div class="picks">${t.choices.slice(from, from + 2).map((c, k) => story(c, from + k, k, t.ideas?.[from + k]?.[0])).join('')}</div>${t.choices.length > 2 ? '<button type="button" class="link stuck" data-more="page">Neither of these</button>' : ''}`;
      }
      const lie = t.lie && t.ideas?.length ? t.ideas[idea % t.ideas.length] : '';
      return `${WHERE}${order(t.lie ? 'Add your own details, and take questions.' : 'Out loud, then take questions.')}${lie ? `<p class="fib-of">${esc(CAP(t.text))}</p><p class="fib">${esc(lie)}</p>${t.ideas.length > 1 ? '<button type="button" class="link" data-more="idea">Another lie</button>' : ''}` : text(CAP(t.text))}<button class="btn primary lock" type="button" data-v="1">Done</button>${lie ? '' : ARC}`;
    }
    if (v.phase === 'pick') return waiting(`${name} is choosing a story`);
    if (v.phase === 'tell') return `${WHERE}<p class="headline">Listen to ${name}</p><p class="probe"><small>Then ask them</small>${asks(t.text)[(5 * t.at + me) % asks(t.text).length]}</p>${ARC}`;
    if (mine != null) return locked(`<p class="headline">${mine ? 'Made up' : 'True'}</p>`, 'Waiting for the others');
    return `${WHERE}<p class="headline">Do you believe ${name}?</p><p class="tale">${esc(CAP(t.text || ''))}</p><div class="own"><button type="button" class="big yes" data-v="0">True</button><button type="button" class="big no" data-v="1">Made up</button></div>`;
  }

  function verdict(v, me, { by }) {
    const r = v.reveal, t = v.turn, pid = me.pid;
    if (r.void) return null;
    if (v.play === 'never') {
      const n = r.guesses[pid], line = r.have === 0 ? 'nobody has.' : r.have === r.of ? 'every one of you has.' : `${r.have} of ${r.of} have.`;
      if (n == null) return ['No answer', false, CAP(line)];
      const d = Math.abs(n - r.have);
      return [d === 0 ? 'Spot on' : d === 1 ? 'One out' : d === 2 ? 'Two out' : 'Way off', (me.gain || 0) > 0, `You said ${n}, and ${line}`];
    }
    const all = Object.values(r.votes), name = esc(by(v, r.actor)?.name || 'They');
    if (r.actor === pid) {
      const n = all.filter(x => !!x === r.truth).length;
      return !all.length ? ['No votes', false, ''] : [n === all.length ? 'Fooled the lot' : n ? `Fooled ${n} of ${all.length}` : 'Nobody was fooled', n > 0, r.truth ? 'And it was true.' : ''];
    }
    const mine = r.votes[pid], good = mine != null && !!mine !== r.truth;
    return [mine == null ? 'No vote' : good ? 'Good call' : 'Fooled', good, r.truth ? 'It really happened.' : `${name} made it all up.`];
  }

  root.SecretsPhone = {
    has: play => play === 'fire' || play === 'never', ask, verdict,
    // What a tap on the stage comes to: something to send, `true` for the next half of the
    // question, or nothing of ours.
    tap(el, v) {
      const mine = el.closest('[data-own]'), n = el.closest('[data-owned]'), more = el.closest('[data-more]');
      if (more) { if (more.dataset.more === 'page') page++; else idea++; return true; }
      if (mine) { own = mine.dataset.own === '' ? null : Number(mine.dataset.own); ownAt = refOf(v); return true; }
      if (n && own != null && ownAt === refOf(v)) { const out = { me: own, n: Number(n.dataset.owned) }; own = null; return out; }
    },
  };
})(window);
