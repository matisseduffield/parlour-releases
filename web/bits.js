// Pieces of the party games drawn the same on the TV and on the phones: Sketchy's drawings
// and On the Dial's dial. Everything is SVG with its colours in base.css.
(function (root) {
  // ---------- drawings ----------
  // A drawing is a list of strokes, each a string: its colour (0 to 2), its width (0 or 1),
  // and then its points on a square of 1000, two characters to a number. The room checks that
  // shape before it keeps one (worker/party.js), and only numbers ever come out of it here.
  const CODE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const SIDE = 1000;
  const two = n => { const k = Math.max(0, Math.min(SIDE, Math.round(n))); return CODE[k >> 6] + CODE[k & 63]; };
  const pack = (colour, width, points) => `${colour}${width}${points.map(([x, y]) => two(x) + two(y)).join('')}`;
  function unpack(stroke) {
    const at = [];
    for (let i = 2; i + 3 < stroke.length; i += 4) {
      const [a, b, c, d] = [0, 1, 2, 3].map(k => Math.max(0, CODE.indexOf(stroke[i + k])));
      at.push([a * 64 + b, c * 64 + d]);
    }
    return at;
  }
  // A line through the points with its corners rounded off. One point alone is a dot.
  function line(p) {
    if (!p.length) return '';
    if (p.length < 3) return `M${p[0].join(' ')}L${(p[1] || [p[0][0] + .1, p[0][1]]).join(' ')}`;
    let d = `M${p[0].join(' ')}`;
    for (let i = 1; i < p.length - 1; i++) d += `Q${p[i].join(' ')} ${(p[i][0] + p[i + 1][0]) / 2} ${(p[i][1] + p[i + 1][1]) / 2}`;
    return `${d}L${p[p.length - 1].join(' ')}`;
  }
  // The points that matter of a finger's trail: those a line between their neighbours misses.
  function thin(p, slack = 2.5) {
    if (p.length < 3) return p;
    const [a, b] = [p[0], p[p.length - 1]], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
    let far = 0, at = 0;
    for (let i = 1; i < p.length - 1; i++) {
      const off = len ? Math.abs(dy * (p[i][0] - a[0]) - dx * (p[i][1] - a[1])) / len : Math.hypot(p[i][0] - a[0], p[i][1] - a[1]);
      if (off > far) { far = off; at = i; }
    }
    return far <= slack ? [a, b] : [...thin(p.slice(0, at + 1), slack).slice(0, -1), ...thin(p.slice(at), slack)];
  }
  const path = stroke => `<path class="ink c${stroke[0] === '1' ? 1 : stroke[0] === '2' ? 2 : 0} w${stroke[1] === '1' ? 1 : 0}" d="${line(unpack(stroke))}"/>`;
  const sketch = (art, cls = '') => `<svg class="sketch ${cls}" viewBox="0 0 ${SIDE} ${SIDE}" aria-hidden="true">${(art || []).map(path).join('')}</svg>`;

  // Draws a sketch again as it was drawn, over about `ms`, from `gone` ms in: each line in
  // turn, the long ones taking longer. (Not where the screen asks for no movement.)
  function replay(svg, ms, gone = 0) {
    cancelAnimationFrame(svg._raf);
    const lines = [...svg.children];
    let still = false;
    try { still = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch {}
    if (still || gone >= ms || !lines.length) return;
    const long = lines.map(l => l.getTotalLength() + 60), all = long.reduce((a, b) => a + b, 0), began = performance.now() - gone;
    lines.forEach((l, i) => { l.style.strokeDasharray = `${long[i]} ${long[i]}`; l.style.strokeDashoffset = long[i]; l.style.visibility = 'hidden'; });
    const step = () => {
      let left = all * Math.min(1, (performance.now() - began) / ms);
      lines.forEach((l, i) => {
        const on = Math.max(0, Math.min(long[i], left));
        left -= long[i];
        l.style.visibility = on ? '' : 'hidden';
        l.style.strokeDashoffset = long[i] - on;
      });
      if (left < -.5 && svg.isConnected) svg._raf = requestAnimationFrame(step);
      else for (const l of lines) l.style.strokeDasharray = l.style.strokeDashoffset = l.style.visibility = '';
    };
    step();
  }

  // ---------- the dial ----------
  // Half a circle, 0 at the left end and 100 at the right, on a drawing 1000 across.
  const MID = [500, 500], R = 460;
  const turnOf = v => Math.PI * (1 - v / 100);
  const spotAt = (v, r = R) => [MID[0] + r * Math.cos(turnOf(v)), MID[1] - r * Math.sin(turnOf(v))];
  const f = n => n.toFixed(1);
  const slice = (from, to, r, cls) => {
    const [a, b] = [spotAt(Math.max(0, from), r), spotAt(Math.min(100, to), r)];
    return `<path class="${cls}" d="M${MID.join(' ')}L${a.map(f).join(' ')}A${r} ${r} 0 0 1 ${b.map(f).join(' ')}Z"/>`;
  };
  // `spot` shows where the answer is, a bright slice with its middle marked; `hand` a needle.
  function dial({ spot = null, hand = null, cls = '' } = {}) {
    const ticks = Array.from({ length: 21 }, (_, k) => {
      const [a, b] = [spotAt(k * 5, R - 14), spotAt(k * 5, R - (k % 5 ? 40 : 66))];
      return `M${a.map(f).join(' ')}L${b.map(f).join(' ')}`;
    }).join('');
    return `<svg class="dial ${cls}" viewBox="0 0 1000 560" aria-hidden="true">
      <path class="rim" d="M8 500A492 492 0 0 1 992 500Z"/>${slice(0, 100, R, 'plate')}
      ${spot == null ? '' : `<g class="spot">${slice(spot - 14, spot + 14, R, 's3')}${slice(spot - 8, spot + 8, R, 's2')}${slice(spot - 3, spot + 3, R, 's1')}</g>`}
      <path class="ticks" d="${ticks}"/>${hand == null ? '' : needle(hand)}<circle class="hub" cx="500" cy="500" r="54"/></svg>`;
  }
  const needle = (v, cls = '') => { const [x, y] = spotAt(v, R - 60); return `<line class="hand ${cls}" x1="500" y1="500" x2="${f(x)}" y2="${f(y)}"/>`; };
  // Where on the dial a finger at (x, y) of the picture points to.
  function pointed(x, y) {
    const a = Math.atan2(Math.max(0, MID[1] - y), x - MID[0]);
    return Math.max(0, Math.min(100, Math.round(100 * (1 - a / Math.PI))));
  }

  root.Bits = { SIDE, pack, unpack, line, thin, sketch, replay, dial, needle, spotAt, pointed };
})(window);
