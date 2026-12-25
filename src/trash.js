// Where the trash goes while you carry a session in the normal view: the bottom middle of the screen or, if your panel
// or a board is there, the nearest free place above or beside it. Pure: rectangles in, a corner out (main.js showTrash).
const overlaps = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

// area: the screen without the taskbar; size: { width, height }; taken: the windows on screen.
function trashSpot(area, size, taken = []) {
  const home = { x: Math.round(area.x + (area.width - size.width) / 2), y: area.y + area.height - size.height };
  const spots = [home, ...taken.flatMap((r) => [
    { x: home.x, y: r.y - size.height },
    { x: r.x - size.width, y: home.y },
    { x: r.x + r.width, y: home.y },
  ])];
  const far = (p) => Math.hypot(p.x - home.x, p.y - home.y);
  const free = spots.filter((p) => p.x >= area.x && p.y >= area.y && p.x + size.width <= area.x + area.width
    && !taken.some((r) => overlaps({ ...p, ...size }, r)));
  const best = free.sort((a, b) => far(a) - far(b))[0] || home; // no room anywhere: on top, where you expect it
  return { x: Math.round(best.x), y: Math.round(best.y) };
}

module.exports = { trashSpot };
