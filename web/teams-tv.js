// The teams on the TV: how many, dealt again, and in the lobby a bench for each with its
// players on it. (Standings and the podium are host.js's own, given teams.js's rows.)
(function (root) {
  const { NAMES } = root.Teams;
  root.TeamsTV = function (H) {
    const { $, fill, flowing } = H, list = $('lobby-players');
    const box = document.createElement('div');
    box.className = 'sides';
    box.hidden = true;
    box.innerHTML = `<p><span class="label" id="sides-label">Teams</span><button type="button" data-deal>Shuffle</button></p><div class="seg" role="group" aria-labelledby="sides-label">${[0, 2, 3, 4].map(n => `<button type="button" data-teams="${n}">${n || 'Off'}</button>`).join('')}</div>`;
    const place = () => { const go = document.querySelector('#s-lobby .go'); if (flowing.matches) go.before(box); else $('pick-hint').before(box); };
    flowing.addEventListener?.('change', place);
    place();
    box.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (b) H.send(b.dataset.deal != null ? { t: 'shuffle' } : { t: 'settings', teams: Number(b.dataset.teams) });
    });

    // Under the players: only once there are enough of them, and only as many as they make.
    function draw(v) {
      const now = v.settings.teams || 0, most = Math.min(4, Math.floor(v.players.length / 2));
      box.hidden = !v.sides || (most < 2 && !now);
      $('s-lobby').classList.toggle('sided', !box.hidden);
      document.body.classList.toggle('at-sides', !box.hidden);
      for (const b of box.querySelectorAll('[data-teams]')) {
        const n = Number(b.dataset.teams);
        b.hidden = n > Math.max(most, now);
        b.classList.toggle('on', n === now);
        b.setAttribute('aria-pressed', n === now);
      }
      box.querySelector('[data-deal]').hidden = !now;
    }

    let was = null, still = 0;   // who was where, to know a fresh deal from somebody walking in
    // `cards` are the players' own, as host.js makes them, in the order of `people`.
    function benches(v, people, cards) {
      const teams = root.Teams.on(v);
      list.classList.toggle('benches', teams);
      if (!teams) { was = null; return cards.join(''); }
      const now = new Map(people.map(p => [p.pid, p.team]));
      if (!was || [...now].filter(([pid, t]) => was.has(pid) && was.get(pid) !== t).length > 1) {
        list.classList.add('dealt');
        clearTimeout(still);
        still = setTimeout(() => list.classList.remove('dealt'), 900);
      }
      was = now;
      const kept = v.players.some(p => p.score), of = id => people.flatMap((p, k) => (p.team === id ? [cards[k]] : []));
      return [...v.teams].sort((a, b) => a.id - b.id).map(t => `<li class="bench pt${t.id}"><p class="bench-name"><b>${NAMES[t.id]}</b>${kept ? `<span class="num">${root.P.thousands(t.score)}</span>` : ''}</p><ul>${of(t.id).join('')}</ul></li>`).join('');
    }
    // Every bench as tall as the others, and the characters all one size: as large as the
    // fullest bench has room for, in one row or two. True if it was benches that were there.
    function pack() {
      if (!list.classList.contains('benches')) return false;
      $('s-lobby').classList.remove('snug', 'tight');
      const all = [...list.children], rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      const most = Math.max(...all.map(b => b.querySelector('ul').children.length));
      const set = (name, v) => list.style.setProperty(name, v);
      if (flowing.matches) { set('--across', 4); set('--f', '3.4rem'); set('--nm', '1.05rem'); set('--bench', 'auto'); }
      else {
        if (all.length > 2 || innerHeight < 800) $('s-lobby').classList.add('snug');
        const gap = parseFloat(getComputedStyle(list).rowGap) || 0, each = Math.min((list.clientHeight - gap * (all.length - 1)) / all.length, 17 * rem);
        set('--bench', `${each.toFixed(1)}px`);
        const wide = all[0].querySelector('ul').clientWidth, tall = each - .9 * rem;
        let best = null;
        for (const rows of [1, 2]) {
          const across = Math.max(Math.ceil(most / rows), 2), w = (wide - .4 * rem * (across - 1)) / across, h = tall / rows;
          const nm = Math.min(1.7 * rem, h * .24, w * .24), f = Math.min(w * .82, h - nm * 1.3 - .15 * rem);
          if (!best || f > best.f * 1.15) best = { across, f, nm };
        }
        set('--across', best.across); set('--f', `${best.f.toFixed(1)}px`); set('--nm', `${Math.max(.95 * rem, best.nm).toFixed(1)}px`); set('--bd', '1.3rem');
      }
      for (const name of list.querySelectorAll('.name')) {
        name.style.fontSize = '';
        const need = name.scrollWidth, room = name.clientWidth;
        if (room && need > room) name.style.fontSize = `${Math.max(.5, (room - 1) / need).toFixed(3)}em`;
      }
      return true;
    }
    return { draw, benches, pack };
  };
})(window);
