// Teams, for both pages (worker/teams.js deals them): what they are called, and a view with
// its teams where its players were, so that whatever draws standings or a podium draws them.
//   Teams.on(v)         this room is playing in teams
//   Teams.mine(v, pid)  the team somebody is in
//   Teams.shown(v)      the view for a board, or for the end: each row a team
(function (root) {
  const P = root.P;
  const NAMES = ['Galahs', 'Drop Bears', 'Bin Chickens', 'Bluebottles'];
  const on = v => !!v && !!v.teams && v.teams.length > 0;
  const card = (v, t) => ({ ...t, pid: -1 - t.id, team: t.id, name: NAMES[t.id], colour: `t${t.id}`, online: true, mates: v.players.filter(p => p.team === t.id).sort((a, b) => b.score - a.score || a.pid - b.pid) });
  const all = v => (on(v) ? v.teams.map(t => card(v, t)) : []);
  const mine = (v, pid) => all(v).find(t => t.mates.some(p => p.pid === pid)) || null;

  let last = null, made = null;   // (asked for many times a view)
  function shown(v, always = false) {
    if (!on(v) || !(always || ['board', 'between', 'end'].includes(v.phase))) return v;
    if (last === v) return made;
    // At the end the best of the players has a rosette too: the podium is the teams'.
    const best = v.phase === 'end' && v.players.length ? v.players[0] : null;
    last = v;
    made = { ...v, players: all(v), awards: [...(best?.score ? [{ kind: 'star', pid: best.pid, n: best.score }] : []), ...(v.awards || [])] };
    return made;
  }
  P.AWARDS.star = 'Top scorer';
  const detail = P.awardDetail;
  P.awardDetail = a => a.kind === 'star' ? `${P.thousands(a.n)} points` : detail(a);

  // A team's face is everybody's in it; the audience's is a crowd (crowd.js).
  const face = P.face;
  P.face = p => p && p.mates ? `<span class="face mates m${Math.min(9, p.mates.length)}">${p.mates.map(m => `<span data-pid="${m.pid}">${face(m) || `<i class="face none p${m.colour}"></i>`}</span>`).join('')}</span>`
    : p && p.crowd ? `<span class="face audience">${root.Crowd.PEOPLE}</span>` : face(p);

  root.Teams = { NAMES, on, all, mine, shown };
})(window);
