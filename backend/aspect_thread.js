const { parseClickedAspect } = require("./chart_architecture");

function key(a) {
  return [a.planet1, a.planet2].sort().join("/") + "/" + a.aspect;
}
function name(point) {
  return point === "northnode" ? "North Node" : point[0].toUpperCase() + point.slice(1);
}
function label(a) {
  return [name(a.planet1), a.aspect, name(a.planet2)].join(" ");
}

function aspectTheme(a) {
  const pair = [a.planet1, a.planet2].sort().join("/");
  const themes = {
    "mercury/venus": "communication in your relationships",
    "mars/venus": "the way you express attraction",
    "mars/sun": "the way you stand up for yourself",
    "mars/moon": "the way you react when feelings run high",
    "mars/mercury": "the way you handle disagreements",
    "moon/venus": "what makes you feel loved",
    "moon/sun": "the way you balance your goals and emotional needs",
    "mercury/moon": "the way you put feelings into words",
    "sun/venus": "the way you express affection",
    "mars/saturn": "the way you handle setbacks",
  };
  return themes[pair];
}

function aspectThread(message, history, chart) {
  const current = parseClickedAspect(message);
  if (!current) return null;
  const focus = label(current);
  const theme = aspectTheme(current);
  const connect = "Curious how " + focus + " ties into the other aspects we discussed?";
  const deepen = theme
    ? "Want to delve deeper into how " + focus + " shapes " + theme + "?"
    : "Want to explore how " + focus + " shows up in your daily life?";
  // Older profiles can still have pending chips saved with the previous wording.
  const text = message.trim().toLowerCase();
  const matches = (...choices) => choices.some(choice => text === choice.toLowerCase());
  const mode = matches(connect, "How does " + focus + " connect with the other aspects we discussed?",
    "Connect " + focus + " with my recent aspects") ? "connect"
    : matches(deepen, "Go deeper into " + focus + " on its own") ? "deepen" : "bridge";
  if (mode === "bridge" && text !== focus.toLowerCase()) return null;

  // Recheck prior selections against the current profile and chart settings.
  const available = new Map();
  for (const item of chart.aspects || []) {
    const a = parseClickedAspect([item.planet1, item.aspect, item.planet2].join(" "));
    if (a) available.set(key(a), a);
  }
  if (!available.has(key(current))) return null;
  const selected = new Map([[key(current), current]]);
  const points = new Set([current.planet1, current.planet2]);
  for (const turn of history.filter(t => t.role === "user").slice(-6).reverse()) {
    const a = parseClickedAspect(turn.content);
    if (!a || !available.has(key(a))) break;
    if (!points.has(a.planet1) && !points.has(a.planet2)) break;
    if (selected.has(key(a))) continue;
    selected.set(key(a), a);
    points.add(a.planet1);
    points.add(a.planet2);
  }
  if (selected.size < 2) return null;
  const contacts = [...selected.values()].reverse();
  const shared = [...points].filter(p => contacts.every(a => a.planet1 === p || a.planet2 === p));
  const pattern = shared.length ? "Shared point: " + name(shared[0]) + "."
    : "Trace the overlapping pairs without assuming a single shared point.";
  const context = "Recent verified aspects in order: " + contacts.map(label).join(", ") + ". " + pattern;
  const instruction = mode === "deepen"
    ? "Deepen only " + focus + ". Give a fresh concrete example. Leave earlier contacts out."
    : context + (mode === "connect"
      ? " Synthesize all these contacts as one pattern. Explain how their effects reinforce or complicate one another in one everyday situation."
      : " Lead with " + focus + ". Briefly connect it to the earlier contacts, showing what this adds or changes in one concrete situation.");
  return {
    instruction: instruction + " Respect the current reading level. Avoid separate mini-readings and unsupported configurations. Do not search the web or save a chart summary.",
    suggestions: mode === "connect" ? [deepen, "Want to see how this pattern plays out in everyday life?"]
      : mode === "deepen" ? [connect, "Want to explore practical ways to work with " + focus + "?"]
      : [connect, deepen],
  };
}
module.exports = { aspectThread };
