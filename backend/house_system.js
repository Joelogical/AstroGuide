const { normalizeDegree, getSignFromDegree, getElementFromSign, houseForLongitude } = require("./chart_format");
const { getChartRuler } = require("./chart_architecture");

const themes = ["", "identity and self-expression", "money and personal values", "communication and learning",
  "home and family", "creativity and romance", "daily routines and service", "partnerships",
  "shared resources and trust", "beliefs and higher learning", "career and public responsibilities",
  "friends and community", "solitude and private patterns"];
const label = name => name === "northNode" ? "North Node" : name[0].toUpperCase() + name.slice(1);

function equalCusps(asc) {
  return Array.from({ length: 12 }, (_, i) => normalizeDegree(asc + i * 30));
}

// The secondary provider returns Placidus. Keep the astronomical angles intact.
function applyEqualHouses(chart) {
  const asc = chart.angles?.ascendant?.degree;
  if (!Number.isFinite(asc)) throw Error("Equal houses require an Ascendant");
  chart.placidusCusps = chart.houses.map(h => h.degree);
  const cusps = equalCusps(asc);
  chart.houses = cusps.map((degree, i) => {
    const sign = getSignFromDegree(degree);
    return { number: i + 1, degree, sign, element: getElementFromSign(sign) };
  });
  for (const group of [chart.planets, chart.asteroids, chart.points]) {
    for (const point of Object.values(group || {})) {
      if (Number.isFinite(point?.degree)) point.house = houseForLongitude(point.degree, cusps);
    }
  }
  chart.houseSystem = "equal";
}

function houseContext(chart) {
  if (!chart || chart.unknownBirthTime || chart.houses?.length !== 12) return "";
  const equal = chart.houseSystem === "equal";
  const mc = chart.angles?.midheaven;
  const tenth = chart.houses[9];
  const mcHouse = Number.isFinite(mc?.degree) ? houseForLongitude(mc.degree, chart.houses.map(h => h.degree)) : null;
  return [
    equal ? "Equal houses: each house spans 30 degrees from the exact Ascendant. The MC and IC are independent of cusps 10 and 4."
      : "Placidus houses: the MC and IC mark cusps 10 and 4. House sizes can vary.",
    "Only use the current houses, occupants and cusp rulers, even when earlier replies used different ones. A change of house changes the life area, not planetary signs or aspects.",
    "Distinguish angular house occupancy from actual conjunctions to angles. Use the actual MC for visibility and direction, and the tenth cusp and its ruler for career responsibilities.",
    mcHouse ? "MC in " + mc.sign + " in house " + mcHouse + ". Tenth cusp in " + tenth.sign +
      ", ruled by " + getChartRuler(tenth.sign) + "." : "",
    "Current placements: " + Object.entries({ ...chart.planets, ...chart.asteroids,
      ...(chart.chartSystem === "traditional" ? {} : chart.points) }).filter(([,p]) => p?.house)
      .map(([name,p]) => label(name) + " in house " + p.house).join(", ") + ".",
  ].join(" ");
}

function houseAnswer(message, chart) {
  const text = String(message).toLowerCase();
  const namesSystem = /\b(placidus|equal houses?|equal house system|house systems?)\b/.test(text);
  const compare = /\b(compare|comparison|difference|differences|different|change|changes|changed|moved|switching|versus|vs)\b/.test(text);
  const current = /(?:what|which) house system (?:do|is|are|am)|what houses? (?:are we|am i) using/.test(text);
  if (!current && !(compare && namesSystem)) return null;
  if (chart.unknownBirthTime || chart.houses?.length !== 12) return "A birth time is needed to calculate or compare house placements.";
  const equal = chart.houseSystem === "equal";
  const intro = equal ? "You’re using Equal houses." : "You’re using Placidus.";
  if (!compare) return intro;
  const active = chart.houses.map(h => h.degree);
  const other = equal ? chart.placidusCusps : equalCusps(chart.angles.ascendant.degree);
  const parts = [intro + " Equal houses start at the exact Ascendant and span 30° each. Placidus uses time-based divisions, so the houses can vary in size. Your planetary signs and aspects stay the same."];
  if (other?.length !== 12 || !other.every(Number.isFinite)) return parts[0] + " A Placidus comparison is unavailable for this chart.";
  const eq = equal ? active : other, pl = equal ? other : active;
  const moves = [];
  const points = { ...chart.planets, ...chart.asteroids, ...(chart.chartSystem === "traditional" ? {} : chart.points) };
  for (const [name, point] of Object.entries(points)) {
    if (!Number.isFinite(point?.degree)) continue;
    const a = houseForLongitude(point.degree, pl), b = houseForLongitude(point.degree, eq);
    if (a !== b) moves.push(label(name) + ": house " + a + " (" + themes[a] + ") → house " + b + " (" + themes[b] + ").");
  }
  parts.push(moves.length ? "Placidus → Equal, by life area:\n" + moves.join("\n") : "All active bodies stay in the same houses.");
  const rulers = [];
  eq.forEach((degree, i) => {
    const from = getChartRuler(getSignFromDegree(pl[i])), to = getChartRuler(getSignFromDegree(degree));
    if (from !== to) rulers.push("house " + (i+1) + " " + label(from) + " → " + label(to));
  });
  if (rulers.length) parts.push("Changed house rulers (Placidus → Equal): " + rulers.join(", ") + ". These planets now guide how you read those areas in Equal houses.");
  const mc = chart.angles.midheaven;
  if (Number.isFinite(mc?.degree)) {
    const n = houseForLongitude(mc.degree, eq);
    parts.push("The Midheaven stays in " + mc.sign + ". It marks the Placidus 10th cusp. In Equal houses it falls in house " + n +
      ", linking public visibility to " + themes[n] + ". The Equal 10th cusp is in " + getSignFromDegree(eq[9]) + ".");
  }
  return parts.join("\n\n");
}

module.exports = { applyEqualHouses, houseContext, houseAnswer };
