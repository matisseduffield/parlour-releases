// The audience, for both pages (worker/crowd.js counts its votes): its picture, and the
// ways it cheers. What the TV does with them is crowd-tv.js, the phone in it crowd-phone.js.
(function (root) {
  const svg = (box, what) => `<svg viewBox="${box}" aria-hidden="true">${what}</svg>`;
  // Three heads over a seat back.
  const one = (x, y, c, s) => `<g transform="translate(${x} ${y}) scale(${s})" fill="${c}"><circle cy="-17" r="13"/><path d="M-22 24a22 22 0 0 1 44 0v6h-44z"/></g>`;
  const PEOPLE = svg('0 0 100 100', `${one(25, 50, '#E9682A', 1)}${one(75, 50, '#7DD3C2', 1)}${one(50, 58, '#F0B12B', 1.2)}<path d="M0 76h100v8a13 13 0 0 1-13 13H13A13 13 0 0 1 0 84z" fill="#B93B1C"/>`);
  const HEART = svg('0 0 100 100', '<path d="M50 90C20 68 8 52 8 34 8 20 18 11 30 11c9 0 16 5 20 13 4-8 11-13 20-13 12 0 22 9 22 23 0 18-12 34-42 56z" fill="#F0567A"/><path d="M22 36c0-7 4-11 10-12" fill="none" stroke="#FFD9DF" stroke-width="7" stroke-linecap="round"/>');
  // Two hands, one behind the other: four fingers, a thumb and a cuff each.
  const hand = (c, d) => `<g stroke="${d}" stroke-width="3.5" stroke-linejoin="round"><path d="M-17 34v-26c-6-7-13-13-16-19-3-7 5-12 10-7l9 9v-31c0-9 11-9 11 0v-6c0-9 11-9 11 0v5c0-9 11-9 11 0v9c0-8 10-8 10 0v34c0 12-5 18-9 24v8z" fill="${c}"/><path d="M-3-39v24M8-41v26M19-32v18" fill="none" stroke-linecap="round"/><path d="M-20 34h42v13h-42z" fill="#E9682A"/></g>`;
  const CLAP = svg('0 0 100 100', `<g transform="translate(65 52) rotate(24) scale(.86)">${hand('#F0B12B', '#8A5A08')}</g><g transform="translate(37 56) rotate(-10) scale(.9)">${hand('#F7E8C9', '#8A6A44')}</g>`);
  const LAUGH = svg('0 0 100 100', '<circle cx="50" cy="50" r="42" fill="#F0B12B"/><path d="M24 42c3-8 13-8 16 0M60 42c3-8 13-8 16 0" fill="none" stroke="#2B160C" stroke-width="6" stroke-linecap="round"/><path d="M24 54h52a26 26 0 0 1-52 0z" fill="#6E2410"/><path d="M36 73a20 13 0 0 1 28 0 26 26 0 0 1-28 0z" fill="#F0567A"/><path d="M27 54h46v7H28z" fill="#F7E8C9"/>');
  root.Crowd = { PEOPLE, CHEERS: [{ name: 'Clap', pic: CLAP }, { name: 'Love it', pic: HEART }, { name: 'Ha!', pic: LAUGH }] };
})(window);
