const assert = require("assert");
const { buildLocalChartSynthesis } = require("../local_chart_synthesis");
const { timedChart, unknownTimeChart } = require("./fixtures");
module.exports = function () {
  for (const system of ["modern", "traditional"]) {
    // Keep placeholder houses and angles: unknown time must suppress them.
    const chart = unknownTimeChart();
    chart.birthData = { date:"2000-1-1", time:"12:0", location:{ latitude:51.5, longitude:-0.12, timezone:0 } };
    chart.chartSystem = system;
    const reply = buildLocalChartSynthesis(chart);
    assert.ok(reply.includes("Sun is in Capricorn"));
    assert.ok(reply.includes("Moon is in Cancer"));
    assert.equal(/ascendant|house|chart ruler|midheaven/i.test(reply), false, reply);
    for (const body of Object.values(chart.planets)) body.house = null;
    assert.equal(/house null|house undefined/i.test(buildLocalChartSynthesis(chart)), false);
  }
  const timedInput = timedChart();
  timedInput.birthData = { date:"2000-1-1", time:"12:0", location:{ latitude:51.5, longitude:-0.12, timezone:0 } };
  const timed = buildLocalChartSynthesis(timedInput);
  assert.ok(timed.includes("Ascendant is Capricorn"));
  assert.ok(timed.includes("house 1"));
};
