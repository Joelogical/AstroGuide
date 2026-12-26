const assert = require("assert");
const { calculateNatalChart } = require("../birth_chart_service");
const { buildChartArchitecture } = require("../chart_architecture");

function near(actual, expected) {
  assert.ok(
    Math.abs(actual - expected) < 0.02,
    actual + " not near " + expected,
  );
}

async function test() {
  const input = {
    year: 2000,
    month: 1,
    day: 1,
    hour: 12,
    minute: 0,
    latitude: 51.5,
    longitude: 0,
    timezone: 0,
  };
  const chart = await calculateNatalChart(input);
  assert.equal(chart.planets.sun.sign, "Capricorn");
  near(chart.planets.sun.degree, 280.3689);
  assert.equal(chart.planets.sun.house, 10);
  assert.equal(chart.planets.sun.isRetrograde, false);
  assert.equal(chart.planets.moon.sign, "Scorpio");
  near(chart.planets.moon.degree, 223.3238);
  assert.equal(chart.planets.moon.house, 7);
  assert.equal(chart.planets.mercury.sign, "Capricorn");
  assert.equal(chart.planets.mercury.isRetrograde, false);
  assert.equal(chart.angles.ascendant.sign, "Aries");
  near(chart.angles.ascendant.degree, 24.2873);
  assert.equal(chart.angles.midheaven.sign, "Capricorn");
  near(chart.angles.midheaven.degree, 279.6111);
  assert.equal(chart.houses.length, 12);
  assert.equal(chart.houses[0].sign, "Aries");
  near(chart.houses[0].degree, 24.2873);
  assert.equal(chart.houses[9].number, 10);
  const sextile = chart.aspects.filter(function (item) {
    return item.planet1 === "sun" && item.planet2 === "moon";
  })[0];
  assert.equal(sextile.aspect, "sextile");
  near(sextile.orb, 2.9548);

  const arch = buildChartArchitecture(chart);
  assert.equal(arch.chartRuler.planet, "mars");
  assert.equal(arch.planetConditions.sun.house, 10);
  const annotated = arch.aspectsAnnotated.filter(function (item) {
    return (
      (item.planet1 === "sun" && item.planet2 === "moon") ||
      (item.planet1 === "moon" && item.planet2 === "sun")
    );
  })[0];
  assert.equal(annotated.aspect, "sextile");
  assert.equal(typeof annotated.applying, "boolean");

  const { houseAnswer, houseContext, applyEqualHouses } = require("../house_system");
  const equal = await calculateNatalChart({ ...input, houseSystem: "equal", asteroids: ["chiron"] });
  assert.equal(equal.houseSystem, "equal");
  assert.equal(chart.houseSystem, "placidus");
  const asc = equal.angles.ascendant.degree;
  equal.houses.forEach((h, i) => near(h.degree, (asc + 30 * i) % 360));
  near(equal.angles.midheaven.degree, chart.angles.midheaven.degree);
  near(equal.houses[9].degree, 294.2873);
  assert.equal(buildChartArchitecture(equal).planetConditions.sun.house, 9);
  assert.equal(equal.planets.sun.sign, chart.planets.sun.sign);
  assert.equal(equal.points.northNode.house, 4);
  const converted = await calculateNatalChart({ ...input, asteroids: ["chiron"] });
  applyEqualHouses(converted);
  assert.equal(converted.asteroids.chiron.house, equal.asteroids.chiron.house);
  assert.deepEqual(converted.aspects, equal.aspects);
  assert.deepEqual(converted.planets, equal.planets);
  assert.match(houseContext(equal), /MC in Capricorn in house 9/);
  assert.match(houseAnswer("What changed between Placidus and Equal houses?", equal), /Sun: house 10 .*house 9/);
  assert.match(houseAnswer("Compare Equal houses and Placidus", chart), /Mercury → Venus/);
  assert.match(houseAnswer("Which house system am I using?", equal), /Equal/);
  const unknown = await calculateNatalChart({ ...input, houseSystem: "equal", unknownBirthTime: true });
  assert.equal(unknown.houseSystem, null);
  assert.equal(unknown.planets.sun.house, null);
  assert.equal(houseContext(unknown), "");
  const serverKey = require("../conversation_state").chartKeyFromChart;
  const browserKey = require("../../frontend/profile_lifecycle").chartKeyFromChart;
  assert.equal(serverKey(equal), browserKey(equal));
  assert.notEqual(serverKey(equal), serverKey(chart));
}

module.exports = test;
