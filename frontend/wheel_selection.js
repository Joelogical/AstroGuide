/** Geometry-based picking shared by normal clicks, hover, and magnifiers. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else Object.assign(root, api);
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  function closestOnWheelSegment(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1;
    const length = dx * dx + dy * dy;
    const t = length ? Math.max(0, Math.min(1,
      ((px - x1) * dx + (py - y1) * dy) / length)) : 0;
    const x = x1 + t * dx, y = y1 + t * dy;
    return { x, y, dist: Math.hypot(px - x, py - y) };
  }

  function rankWheelTargets(targets, x, y, options) {
    const rank = { Planet: 0, Angle: 1, Aspect: 2, Sign: 3, House: 4 };
    const hits = [];
    for (const target of targets) {
      const near = target.isLine
        ? closestOnWheelSegment(x, y, target.x1, target.y1, target.x2, target.y2)
        : { x: target.x, y: target.y, dist: Math.hypot(x - target.x, y - target.y) };
      if (target.kind === "Aspect" && Math.hypot(near.x, near.y) < options.deadRadius) continue;
      const limit = target.threshold != null ? target.threshold
        : target.isLine ? options.lineRadius : options.pointRadius;
      if (near.dist <= limit) hits.push({ target, dist: near.dist, near });
    }
    hits.sort((a, b) => a.dist - b.dist ||
      (rank[a.target.kind] ?? 9) - (rank[b.target.kind] ?? 9) ||
      String(a.target.query).localeCompare(String(b.target.query)));
    const seen = new Set();
    return hits.filter(function (hit) {
      const key = hit.target.kind + "|" + hit.target.query;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  function wheelPickCandidates(ranked) {
    if (!ranked.length || ranked[0].target.askable === false) return [];
    const first = ranked[0];
    if (first.target.kind !== "Aspect") return [first.target];
    // A genuine crossing / coincident line needs a choice. Nearby parallel
    // lines stay individually selectable; wide SVG overlays do not vote.
    return ranked.filter(hit => hit.target.kind === "Aspect" &&
      hit.target.askable !== false && hit.dist - first.dist <= 0.5)
      .map(hit => hit.target);
  }
  return { closestOnWheelSegment, rankWheelTargets, wheelPickCandidates };
});
