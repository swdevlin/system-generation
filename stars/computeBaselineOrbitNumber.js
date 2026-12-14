const { twoD6 } = require('../dice');

// WBH 45 - in a cold system 'the first orbit is beyond a point either based on the
// primary star(s) minimum Orbit#, its HZCO or MAO, whichever is greater'. Both the
// branch taken below and the formula inside it read that point, not the MAO on its own:
// a star whose inner orbits are blocked by a close secondary has a minimum Orbit# well
// outside its MAO.
const coldSystemMinimumOrbit = (star) => {
  let minimum = star.minimumAllowableOrbit;
  if (Number.isFinite(star.hzco) && star.hzco > minimum) minimum = star.hzco;
  if (star.minimumOrbit !== null && star.minimumOrbit > minimum) minimum = star.minimumOrbit;
  return minimum;
};

const computeBaselineOrbitNumber = (star) => {
  let baselineOrbitNumber;
  let log = `baseline orbit`;

  if (star.baseline >= 1 && star.baseline <= star.totalObjects) {
    const div = star.hzco < 1.0 ? 100 : 10;
    const roll = twoD6();
    const delta = (roll - 7) / div;

    baselineOrbitNumber = star.hzco + delta;
    log += `, in range ${star.baseline}/${star.totalObjects}`;
    log += `, hzco ${star.hzco}`;
    log += `, roll ${roll}, delta ${roll - 7}/${div}=${delta}`;
    log += `, result ${baselineOrbitNumber}`;
  } else if (star.baseline < 1) {
    const minimumOrbit = coldSystemMinimumOrbit(star);
    log += `, baseline < 1 (${star.baseline})`;

    if (minimumOrbit >= 1.0) {
      const roll = twoD6();
      const delta = (roll - 2) / 10;

      baselineOrbitNumber = star.hzco - star.baseline + star.totalObjects + delta;
      log += `, minOrbit >= 1.0 (${minimumOrbit})`;
      log += `, hzco ${star.hzco} - baseline ${star.baseline} + objects ${star.totalObjects}`;
      log += `, roll ${roll}, delta ${roll - 2}/10=${delta}`;
      log += `, result ${baselineOrbitNumber}`;
    } else {
      const roll = twoD6();
      const delta = (roll - 2) / 100;

      baselineOrbitNumber = minimumOrbit - star.baseline / 10 + delta;
      log += `, minOrbit < 1.0 (${minimumOrbit})`;
      log += `, minOrbit ${minimumOrbit} - baseline/10 (${star.baseline / 10})`;
      log += `, roll ${roll}, delta ${roll - 2}/100=${delta}`;
      log += `, result ${baselineOrbitNumber}`;
    }
  } else if (star.baseline > star.totalObjects) {
    log += `, baseline > objects (${star.baseline} > ${star.totalObjects})`;

    if (star.hzco - star.baseline + star.totalObjects >= 1.0) {
      const roll = twoD6();
      const delta = (roll - 7) / 5;

      baselineOrbitNumber = star.hzco - star.baseline + star.totalObjects + delta;
      log += `, hzco - baseline + objects >= 1.0`;
      log += `, hzco ${star.hzco} - baseline ${star.baseline} + objects ${star.totalObjects}`;
      log += `, roll ${roll}, delta ${roll - 7}/5=${delta}`;
      log += `, result ${baselineOrbitNumber}`;
    } else {
      const roll = twoD6();
      const delta = (roll - 7) / 5;

      baselineOrbitNumber = star.hzco - (star.baseline + star.totalObjects + delta) / 10;
      log += `, hzco - baseline + objects < 1.0`;
      log += `, hzco ${star.hzco} - (baseline ${star.baseline} + objects ${star.totalObjects} + ${delta})/10`;
      log += `, roll ${roll}, delta ${roll - 7}/5=${delta}`;
      log += `, result ${baselineOrbitNumber}`;
    }

    if (baselineOrbitNumber < 0) {
      const clamped = Math.max(
        star.hzco - 0.1,
        star.minimumAllowableOrbit + star.totalObjects / 100
      );
      log += `, clamp < 0, result ${clamped}`;
      baselineOrbitNumber = clamped;
    }
  }

  star.buildLog.push({ baselineOrbitNumber: log });
  return baselineOrbitNumber;
};

module.exports = computeBaselineOrbitNumber;
