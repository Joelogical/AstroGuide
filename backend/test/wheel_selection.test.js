const assert = require("assert");
const { rankWheelTargets, wheelPickCandidates, closestOnWheelSegment } =
  require("../../frontend/wheel_selection");

module.exports = function () {
  const options = { deadRadius: 0, lineRadius: 14, pointRadius: 28 };
  const aspect = (query, x1, y1, x2, y2) =>
    ({ kind: "Aspect", query, isLine: true, x1, y1, x2, y2 });
  const picks = (targets, x, y, opts = options) =>
    wheelPickCandidates(rankWheelTargets(targets, x, y, opts)).map(t => t.query);

  // Actual overlapping chords from the synthetic Jan 1 2000 chart. The
  // browser hits Mercury's overlay first, 12.57 units from Saturn's center.
  const chords = [
    aspect("Saturn trine Midheaven", -158.95947760818734, 46.72690556341387,
      41.54426714676055, -160.39199821761247),
    aspect("Sun trine Saturn", 39.08821191250532, -161.00817033456124,
      -158.95947760818734, 46.72690556341387),
    aspect("Mercury trine Jupiter", 62.402852431537795, -153.48421167471176,
      -165.6463011961654, 3.5807994958187126),
    aspect("Mercury trine Ascendant", 62.402852431537795, -153.48421167471176,
      -165.68500000000003, 0),
  ];
  const x = (chords[0].x1 + chords[0].x2) / 2;
  const y = (chords[0].y1 + chords[0].y2) / 2;
  assert.deepEqual(picks(chords, x, y), ["Saturn trine Midheaven"]);
  assert.deepEqual(picks(chords.slice().reverse(), x, y), ["Saturn trine Midheaven"]);

  const crossing = [aspect("A", -20, 10, 20, 10), aspect("B", 0, -10, 0, 30)];
  assert.deepEqual(picks(crossing, 0, 10), ["A", "B"]);
  assert.deepEqual(picks(crossing.slice().reverse(), 0, 10), ["A", "B"]);
  assert.deepEqual(picks(crossing, 5, 10), ["A"]);
  assert.deepEqual(picks([crossing[0], crossing[0]], 5, 10), ["A"]);
  assert.deepEqual(picks([aspect("parallel", -20, 11.1, 20, 11.1), crossing[0]], 0, 10), ["A"]);
  assert.deepEqual(picks(crossing, 100, 100), []);

  // Point targets keep their category priority at coincident endpoints.
  const planet = { kind: "Planet", query: "Saturn", x: 0, y: 10 };
  assert.deepEqual(picks([...crossing, planet], 0, 10), ["Saturn"]);
  assert.deepEqual(picks([{ ...planet, askable: false }], 0, 10), []);
  assert.deepEqual(picks(crossing, 0, 10, { ...options, deadRadius: 15 }), []);
  assert.deepEqual(closestOnWheelSegment(3, 4, 0, 0, 0, 0), { x: 0, y: 0, dist: 5 });
};
