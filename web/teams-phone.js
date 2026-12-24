// The teams on a phone: which one they are in, a change of sides in the lobby, and for
// whoever has the remote how many there are.
(function (root) {
  const { P, Teams } = root, document = root.document;
  const CLOSE = '<svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 4l10 10M14 4L4 14"/></svg>';
  root.TeamsPhone = function ({ $, send }) {
    const sheet = document.createElement('dialog');
    sheet.className = 'sheet';
    sheet.id = 'sides';
    sheet.setAttribute('aria-label', 'Your team');
    sheet.innerHTML = `<div class="sheet-head"><h2 tabindex="-1" autofocus>Your team</h2><button class="icon-btn" type="button" data-shut aria-label="Done">${CLOSE}</button></div><div class="side-list"></div>`;
    document.body.append(sheet);
    const list = sheet.querySelector('.side-list');
    sheet.addEventListener('click', e => {
      const b = e.target.closest('[data-side]');
      if (b) send({ t: 'team', team: Number(b.dataset.side) });
      if (b || e.target === sheet || e.target.closest('[data-shut]')) sheet.close();
    });
    const fill = (el, html) => { if (el._html !== html) el.innerHTML = el._html = html; };
    const faces = t => P.face(t);
    // (As the room has it: nobody leaves a team empty, or makes one more than two up on the smallest.)
    const open = (all, from, to) => {
      const size = t => t.mates.length + (t === to ? 1 : t === from ? -1 : 0);
      return from.mates.length > 1 && size(to) - Math.min(...all.map(size)) <= 2;
    };

    // In the lobby, under "You're in": put there again whenever play.js has drawn it afresh.
    function lobby(v, me, boss) {
      const mine = me && Teams.mine(v, me.pid), stage = $('stage');
      let chip = $('l-team');
      if (!mine) { chip?.remove(); if (sheet.open) sheet.close(); }
      else {
        if (!chip) {
          $('l-others').insertAdjacentHTML('afterend', '<button type="button" id="l-team" aria-haspopup="dialog"></button>');
          chip = $('l-team');
        }
        chip.className = `side-chip pt${mine.team}`;
        fill(chip, `<span><small>Your team</small><b>${mine.name}</b></span>${faces(mine)}`);
        const all = Teams.all(v).sort((a, b) => a.team - b.team), from = all.find(t => t.team === mine.team);
        fill(list, all.map(t => `<button type="button" class="side-chip pt${t.team}"${t === from ? ' aria-current="true" data-shut' : ` data-side="${t.team}"${open(all, from, t) ? '' : ' disabled'}`}><span><b>${t.name}</b></span>${faces(t)}</button>`).join(''));
      }
      stage.classList.toggle('sided', !!mine);

      // The remote's card has a row for it, once there are enough people.
      const card = boss && stage.querySelector('.card'), now = v.settings.teams || 0, most = Math.min(4, Math.floor(v.players.length / 2));
      if (!card) return;
      let row = $('l-sides');
      if (!v.sides || (most < 2 && !now)) { row?.remove(); return; }
      if (!row) {
        card.insertAdjacentHTML('beforeend', `<div class="row" id="l-sides"><div class="row-hit"><span class="row-k">Teams</span><button type="button" class="deal" data-deal>Shuffle</button>
          <div class="seg" role="group" aria-label="Teams">${[0, 2, 3, 4].map(n => `<button type="button" class="num" data-teams="${n}">${n || 'Off'}</button>`).join('')}</div></div></div>`);
        row = $('l-sides');
      }
      for (const b of row.querySelectorAll('[data-teams]')) {
        const n = Number(b.dataset.teams);
        b.hidden = n > Math.max(most, now);
        b.setAttribute('aria-pressed', n === now);
      }
      row.querySelector('[data-deal]').hidden = !now;
    }
    $('stage').addEventListener('click', e => {
      if (e.target.closest('#l-team')) return sheet.showModal();
      if (e.target.closest('[data-deal]')) return send({ t: 'shuffle' });
      const b = e.target.closest('[data-teams]');
      if (b) send({ t: 'settings', teams: Number(b.dataset.teams) });
    });
    return { lobby };
  };
})(window);
