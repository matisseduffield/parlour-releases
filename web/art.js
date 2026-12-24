// The games' pictures (web/art/), rendered from models of our own in the room's colours.
//   Art.tile(play)   the picture on a game's tile, its own backdrop to every edge
//   Art.cut(play)    the same thing standing free, for any other screen ('phone' is a cut-out only)
// scripts/art/ has the models and how to render them again.
(function (root) {
  const V = 2;   // up by one when any of the pictures is drawn again: they are kept a week
  const img = (cls, file, h) => `<img class="${cls}" src="art/${file}.webp?v=${V}" width="800" height="${h}" alt="" decoding="async" draggable="false">`;
  // The shelf: the thing itself beside the name.
  const shelf = play => img('art', `${play}-cut`, 800);
  root.Art = { shelf, tile: play => img('art', play, 960), cut: play => img('cut', `${play}-cut`, 800) };
})(window);
