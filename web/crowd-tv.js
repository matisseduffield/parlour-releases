// The audience on the TV: how many are watching, one more voter in a result, and what they
// clap floating up the screen.
(function (root) {
  const { PEOPLE, CHEERS } = root.Crowd;
  const document = root.document;
  // The audience among the voters: number 0, with how sure of it they were.
  const voter = v => { const c = v.crowd; return c && c.pick != null ? { pid: 0, crowd: true, colour: 'crowd', name: `Audience${c.n > 1 ? ` ${Math.round(100 * c.by[c.pick] / c.n)}%` : ''}` } : null; };

  root.CrowdTV = function ({ $, fill }) {
    const count = document.createElement('span'), sky = document.createElement('div');
    count.className = 'watching num';
    sky.className = 'cheers';
    sky.setAttribute('aria-hidden', 'true');
    $('count').after(count);
    document.body.append(sky);
    let here = 0;

    function draw(v) {
      if (v && v.crowd) here = v.crowd.here;
      count.hidden = !here;
      fill(count, `<span class="face audience">${PEOPLE}</span>${here} watching`);
    }
    const LIVE = 36;   // on the screen at once
    function cheer(n) {
      root.Sound?.claps?.(n.reduce((a, b) => a + b, 0));
      n.forEach((much, k) => {
        for (let i = 0; i < Math.min(12, much) && sky.children.length < LIVE; i++) {
          const el = document.createElement('i'), set = (name, v) => el.style.setProperty(name, v);
          el.innerHTML = CHEERS[k].pic;
          set('--x', `${(4 + Math.random() * 92).toFixed(1)}%`);
          set('--lag', `${Math.round(Math.random() * 450)}ms`);
          set('--sway', `${(Math.random() * 7 - 3.5).toFixed(1)}rem`);
          set('--big', (.8 + Math.random() * .6).toFixed(2));
          set('--rise', `${Math.round(48 + Math.random() * 34)}vh`);
          el.addEventListener('animationend', () => el.remove());
          sky.append(el);
          setTimeout(() => el.remove(), 4200);
        }
      });
    }
    // Its own messages: how many there are now, and the claps of the last half second.
    function hear(m) {
      if (m.t === 'crowd') { here = m.here; draw(); }
      else if (m.t === 'cheer' && Array.isArray(m.n)) cheer(m.n.slice(0, CHEERS.length));
      else return false;
      return true;
    }
    // In the quiz it picks an answer like anybody else.
    function answers(v) {
      if (v.play !== 'quiz' || !v.reveal?.answers || !voter(v)) return;
      v.reveal.answers[0] = v.crowd.pick;
    }
    return { draw, hear, answers };
  };
  root.CrowdTV.voter = voter;
})(window);
