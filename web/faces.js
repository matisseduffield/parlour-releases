// The characters a guest can pick to sit beside their name: seventies kitsch and
// Australian backyard, as little models. The pictures are web/faces/<id>.webp, 384 square
// with nothing behind them, made by scripts/art/faces.py.
//   Faces.ids        the 28 ids, in the order the picker shows them
//   Faces.name(id)   what to call one; '' for an id nobody made
//   Faces.pic(id)    its picture, as an <img>; '' likewise
//   Faces.has(id)    whether there is such a face
//   Faces.act(img, what)   one of pic's images does something: 'move' (its own: the croc
//                    snaps, the phone rings), 'blink', 'glad' (a hop and its move), or 'sad'
//                    (its face falls, and stays so)
//   Faces.tapped     set to a function: told the id of a character that was tapped
// Those big enough to see move by themselves, a few at a time. A picture put inside something
// marked data-mood="glad" or "sad" is that as soon as it is there; data-mood="hello" is its
// move once. The frames are in web/faces/<id>-moves.webp, made by scripts/art/moves.py.
(function (root) {
  const document = root.document;
  const V = 1;   // up by one when any picture changes: browsers keep them for a week
  const NAMES = {
    disco: 'Disco ball', lava: 'Lava lamp', cocky: 'Cocky', ibis: 'Bin chicken',
    maggie: 'Swooping maggie', roo: 'Aerobics roo', koala: 'Over-it koala', pie: 'Meat pie',
    snag: 'Snag in bread', goon: 'Goon bag', coffee: 'Iced coffee', thong: 'Thong',
    esky: 'Esky', phone: 'Rotary phone', tape: 'Mixtape', skate: 'Roller skate',
    host: 'The host', perm: 'The perm', vinyl: 'Vinyl', macrame: 'Macramé fern',
    fondue: 'Fondue', pineapple: 'Pineapple', prawn: 'Raw prawn', shark: 'Shark',
    croc: 'Croc', wombat: 'Wombat', cactus: 'Cactus in flares', fairy: 'Fairy bread',
  };
  const ids = Object.keys(NAMES);
  const has = id => typeof id === 'string' && Object.prototype.hasOwnProperty.call(NAMES, id);
  const src = id => `faces/${id}.webp?v=${V}`;
  // A picture once shown is held on to, so a screen drawn again has it there at once.
  const held = {};
  function pic(id) {
    if (!has(id)) return '';
    if (!held[id] && root.Image) (held[id] = new root.Image()).src = src(id);
    return `<img src="${src(id)}" data-who="${id}" alt="" width="384" height="384" decoding="sync" draggable="false">`;
  }

  // ---------- moving ----------
  // In a sheet: the move from the pose of the still (half of it, for those that go there and
  // back; all of a turn, for the rest), then the eyes half shut and shut, then sad.
  const TURN = { disco: 14, lava: 14, snag: 12, goon: 12, coffee: 6, phone: 12, tape: 12, host: 12, perm: 12, vinyl: 8, macrame: 14, fondue: 12, pineapple: 12, wombat: 12, cactus: 12 };
  const SHADES = ['disco', 'perm'];   // no eyes to see shut
  const WIDE = 1.3, ACROSS = 4;       // a frame has this much more room round it than the still
  // Frames a second, and how often over: what is quick is quick, and the koala is not.
  const PACE = { koala: 5, croc: 22, shark: 18, coffee: 20, maggie: 20, phone: 20, disco: 15, lava: 8, macrame: 11, wombat: 13, perm: 13, cocky: 16, thong: 18 };
  const OVER = { croc: 2, shark: 2, coffee: 5, maggie: 3, vinyl: 3, cocky: 2, thong: 2, roo: 2, phone: 2, prawn: 2, cactus: 2, perm: 2, snag: 2, tape: 2, wombat: 2, fondue: 2 };
  const sheetOf = id => {
    const n = TURN[id] || 6, shut = !SHADES.includes(id), one = [];
    for (let k = 0; k < n; k++) one.push(k);
    if (!TURN[id]) for (let k = n - 2; k > 0; k--) one.push(k);
    const move = [];
    for (let k = OVER[id] || 1; k > 0; k--) move.push(...one);
    return { move: [...move, 0], blink: shut ? [n, n + 1, n + 1, n, 0] : null, sad: n + (shut ? 2 : 0), rows: Math.ceil((n + (shut ? 3 : 1)) / ACROSS) };
  };
  const still = !!root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)');
  const can = !!root.Element && !!root.Element.prototype.animate && !!root.CSS && root.CSS.supports('scale', '1.3');
  // Sheets are fetched when first wanted, and the last few used are held on to.
  const sheets = new Map();
  function sheet(id) {
    let got = sheets.get(id);
    if (got) sheets.delete(id);
    else {
      const im = new root.Image();
      got = { im, url: `faces/${id}-moves.webp?v=${V}`, ready: false };
      im.src = got.url;
      got.wait = im.decode().then(() => { got.ready = true; }, () => { got.bad = true; });
    }
    sheets.set(id, got);
    if (sheets.size > 8) sheets.delete(sheets.keys().next().value);
    return got;
  }
  const busy = new WeakMap();   // image -> what puts it back
  const KEEP = ['objectPosition', 'backgroundImage', 'backgroundRepeat', 'backgroundSize', 'backgroundPosition', 'backgroundOrigin', 'scale', 'transformOrigin'];
  const frame = (k, rows) => `${(k % ACROSS) / (ACROSS - 1) * 100}% ${rows > 1 ? Math.floor(k / ACROSS) / (rows - 1) * 100 : 0}%`;
  const wait = ms => new Promise(ok => setTimeout(ok, ms));
  async function act(img, what) {
    const id = img && img.dataset.who;
    if (!can || still.matches || !has(id)) return;
    if (what === 'glad') hop(img);   // at once, and whatever else they are in the middle of
    if (busy.has(img)) return;
    const s = sheetOf(id), go = what === 'blink' ? s.blink : what === 'sad' ? null : s.move;
    if (what !== 'sad' && !go) return;
    busy.set(img, null);
    const got = sheet(id);
    await got.wait;
    const side = img.clientWidth;
    if (!got.ready || !img.isConnected || !side || Math.abs(side - img.clientHeight) > 2) { busy.delete(img); return; }
    // First behind the still, just as large and in the same pose, so nothing shows when the
    // still steps aside for it.
    const was = KEEP.map(k => img.style[k]), st = img.style, first = `${-(WIDE - 1) / 2 * side}px ${-(WIDE - 1) / 2 * side}px`;
    st.backgroundImage = `url("${got.url}")`; st.backgroundRepeat = 'no-repeat'; st.backgroundOrigin = 'content-box';
    st.backgroundSize = `${ACROSS * WIDE * side}px ${s.rows * WIDE * side}px`; st.backgroundPosition = first;
    const back = () => { KEEP.forEach((k, i) => { st[k] = was[i]; }); busy.delete(img); };
    await wait(60);
    if (!img.isConnected) return back();
    st.backgroundSize = `${ACROSS * 100}% ${s.rows * 100}%`; st.backgroundPosition = frame(0, s.rows);
    st.objectPosition = '-9999px 0'; st.transformOrigin = '50% 50%'; st.scale = String(WIDE);
    if (what === 'sad') {
      if (s.blink) for (const k of s.blink.slice(0, 2)) { st.backgroundPosition = frame(k, s.rows); await wait(70); }
      st.backgroundPosition = frame(s.sad, s.rows);
      img.animate([{ transform: 'none' }, { transform: 'translateY(4%) scale(1.03, .94)' }], { duration: 420, easing: 'cubic-bezier(.3, 0, .2, 1)', fill: 'forwards' });
      return;
    }
    const each = 1000 / (what === 'blink' ? 22 : PACE[id] || 14), n = go.length;
    const run = img.animate(go.map((k, i) => ({ backgroundPosition: frame(k, s.rows), offset: i / n, easing: 'steps(1, end)' })).concat({ backgroundPosition: frame(0, s.rows), offset: 1 }), { duration: each * n });
    run.onfinish = run.oncancel = back;
  }
  // Down, up and over, and down again: no wider without being shorter.
  const HOP = [
    { transform: 'none', offset: 0, easing: 'cubic-bezier(.3, 0, .6, 1)' },
    { transform: 'translateY(5%) scale(1.08, .9)', offset: .18, easing: 'cubic-bezier(.2, .6, .4, 1)' },
    { transform: 'translateY(-15%) scale(.95, 1.06) rotate(-3deg)', offset: .45, easing: 'cubic-bezier(.6, 0, .8, .4)' },
    { transform: 'translateY(4%) scale(1.07, .92)', offset: .72, easing: 'ease-out' },
    { transform: 'translateY(-2%) scale(.99, 1.02)', offset: .86, easing: 'ease-in-out' },
    { transform: 'none', offset: 1 },
  ];

  const hopping = new WeakSet();
  function hop(img) {
    if (hopping.has(img)) return;
    hopping.add(img);
    const a = img.animate(HOP, { duration: 900, iterations: 2 });
    a.onfinish = a.oncancel = () => hopping.delete(img);
  }

  // Who does something next. Anything with a mood is seen to first; then one at a time, of
  // those on the screen and large enough, and more often the more there are.
  const seen = new WeakSet(), last = new WeakMap();
  let next = 0, turn = 0;
  function tick() {
    if (document.hidden || still.matches) return;
    const now = Date.now(), big = [];
    for (const img of document.querySelectorAll('img[data-who]')) {
      const mood = img.closest('[data-mood]');
      if (mood && mood.dataset.mood !== 'winner' && !seen.has(img)) { seen.add(img); last.set(img, now); act(img, mood.dataset.mood === 'hello' ? 'move' : mood.dataset.mood); continue; }
      if (busy.has(img) || img.clientWidth < 44 || img.closest('.tile:not([aria-pressed="true"]), .away')) continue;
      const at = img.getBoundingClientRect();
      if (at.bottom > 0 && at.top < root.innerHeight) big.push(img);
    }
    if (now < next || !big.length) return;
    // The winner has the stage: every other turn is theirs.
    const top = big.find(img => img.closest('[data-mood="winner"]') && last.get(img) !== turn);
    turn = now;
    big.sort((a, b) => (last.get(a) || 0) - (last.get(b) || 0));
    const img = top || big[Math.floor(Math.random() * Math.ceil(big.length / 2))];
    last.set(img, now);
    act(img, img.closest('[data-mood="glad"], [data-mood="winner"]') ? 'glad' : Math.random() < .5 ? 'blink' : 'move');
    next = now + Math.max(700, 3200 / Math.sqrt(big.length)) * (.7 + Math.random() * .6);
  }
  if (can && root.document) { next = Date.now() + 1200; setInterval(tick, 250); }

  // A character tapped cheers, wherever there is nothing else there to press. (The scene is
  // drawn behind the page, so what is under the finger is looked through for it.)
  if (can && root.document) document.addEventListener('click', e => {
    if (e.target.closest?.('button, a, input, select, label, dialog')) return;
    const img = document.elementsFromPoint(e.clientX, e.clientY).find(el => el.matches('img[data-who]'));
    if (!img) return;
    act(img, 'glad');
    root.Faces.tapped?.(img.dataset.who);
  });

  root.Faces = { ids, has, pic, act, name: id => (has(id) ? NAMES[id] : '') };
})(window);
