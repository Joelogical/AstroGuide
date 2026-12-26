const { ensureArchitecture } = require("./chart_architecture");
const { chartCapabilities } = require("./chart_capabilities");
const { generateChartInterpretation } = require("./chart_interpreter");
const { isTraditionalChart, applyTraditionalChartView } = require("./traditional_chart");
function buildLocalChartSynthesis(birthChart) {
  const reading = isTraditionalChart(birthChart)
    ? applyTraditionalChartView(birthChart)
    : birthChart;
  const planets = (reading && reading.planets) || {};
  const sun = planets.sun;
  const moon = planets.moon;
  const asc = birthChart && birthChart.angles && birthChart.angles.ascendant;
  const caps = chartCapabilities(ensureArchitecture(birthChart));
  const parts = [];
  try {
    const arch = ensureArchitecture(birthChart);
    if (arch && arch.ok) {
      const claims = arch.thesisClaims || [];
      if (claims.length) {
        parts.push(claims.join(" "));
      }
    }
  } catch (archErr) {
    console.warn("[CHAT] local architecture failed:", archErr.message);
  }
  const house = body => caps.canUseHouses && Number.isInteger(body?.house) && body.house >= 1 && body.house <= 12 ? ` (house ${body.house})` : "";
  const placements = [];
  if (sun?.sign) placements.push(`your Sun is in ${sun.sign}${house(sun)}`);
  if (moon?.sign) placements.push(`your Moon is in ${moon.sign}${house(moon)}`);
  if (caps.canUseAscendant && asc?.sign) placements.push(`your Ascendant is ${asc.sign}`);
  if (placements.length) parts.push(placements.join("; ").replace(/^your/, "Your") + ".");
  try {
    const interp = generateChartInterpretation(reading);
    const ruler = interp.coreSynthesis && interp.coreSynthesis.chartRuler;
    if (caps.canUseHouseRulers && ruler && !parts.some((p) => /chart is steered/i.test(p))) {
      parts.push(
        `The chart ruler is ${ruler.planet} in ${ruler.sign}${house(ruler)}.`,
      );
    }
    const themes = interp.keyThemes || [];
    if (themes.length) {
      parts.push(`Themes that stand out: ${themes.slice(0, 3).join("; ")}.`);
    }
  } catch (synthErr) {
    console.warn("[CHAT] local synthesis failed:", synthErr.message);
  }
  if (!parts.length) {
    parts.push("I can still read the stored chart, but I need a more specific question.");
  }
  return parts.join(" ");
}

module.exports = { buildLocalChartSynthesis };
