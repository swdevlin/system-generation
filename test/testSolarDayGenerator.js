'use strict';

const chai = require('chai');
const SolarDayGenerator = require('../solarDay/SolarDayGenerator');

chai.should();
const expect = chai.expect;

// WBH 103-104, Days In A Year And Solar Days:
//   Solar Days in a local year = Year(hours) / Sidereal Day(hours) - 1
//   Solar Day (hours)          = Year(hours) / Solar Days in a local year
// with a retrograde sidereal day (axial tilt over 90 degrees) treated as negative.
const HOUR = 1 / 3600;

const makeBody = (overrides = {}) =>
  Object.assign(
    {
      orbit: 1,
      period: 365.25,
      rotation: 24,
      axialTilt: 0,
      tidalLock: null,
      moons: [],
    },
    overrides
  );

describe('SolarDayGenerator formula', function () {
  it('gives Terra a 24 hour solar day from a 23.9345 hour sidereal day', function () {
    const result = SolarDayGenerator.compute(23.9345, 8766.15, false);
    result.solarDayType.should.equal(SolarDayGenerator.NORMAL);
    result.solarDay.should.be.closeTo(24.0, 0.001);
  });

  it('gives Venus a 2802 hour solar day from an opposing 5832.5 hour rotation', function () {
    const result = SolarDayGenerator.compute(5832.5, 5392.7, true);
    result.solarDayType.should.equal(SolarDayGenerator.NORMAL);
    result.solarDay.should.be.closeTo(2802, 1);
  });

  it('makes the solar day of a 3:2 resonance exactly two orbits', function () {
    const periodDays = 51.66283472618012;
    const year = periodDays * 24;
    const rotation = year * (2 / 3);

    const result = SolarDayGenerator.compute(rotation, year, false);

    result.solarDay.should.be.closeTo(2 * year, 1e-9);
    result.solarDay.should.be.closeTo(2479.8, 0.05);
  });

  // WBH 107, the Zed Prime worked example: a Size 5 moon of a gas giant, 1:1 locked and
  // then day-stretched to 84.74 hours, against the gas giant's 0.805 standard year.
  it('reproduces the handbook Zed Prime worked example', function () {
    const year = 0.805 * 8766;
    const rotation = 84.74;

    SolarDayGenerator.solarDaysInYear(rotation, year).should.be.closeTo(82.2739, 0.001);
    SolarDayGenerator.compute(rotation, year, false).solarDay.should.be.closeTo(85.77, 0.01);
  });

  it('reads the same whichever way round the book writes it', function () {
    const year = 8766.15;
    const rotation = 500;
    const viaDaysInYear = year / SolarDayGenerator.solarDaysInYear(rotation, year);

    SolarDayGenerator.compute(rotation, year, false).solarDay.should.be.closeTo(
      viaDaysInYear,
      1e-9
    );
  });

  it('reports a positive length when a prograde rotation is slower than the orbit', function () {
    const result = SolarDayGenerator.compute(2000, 1000, false);
    result.solarDayType.should.equal(SolarDayGenerator.NORMAL);
    result.solarDay.should.be.closeTo(2000, 1e-9);
  });
});

describe('SolarDayGenerator edge cases', function () {
  it('has no solar day when the rotation matches the orbit in the same direction', function () {
    const result = SolarDayGenerator.compute(1000, 1000, false);
    expect(result.solarDay).to.equal(null);
    result.solarDayType.should.equal(SolarDayGenerator.PERMANENT);
  });

  it('tolerates floating point drift between the rotation and the orbit', function () {
    const result = SolarDayGenerator.compute(1000, 1000 + 1e-9, false);
    expect(result.solarDay).to.equal(null);
    result.solarDayType.should.equal(SolarDayGenerator.PERMANENT);
  });

  it('still has a solar day when an opposing rotation matches the orbit', function () {
    const result = SolarDayGenerator.compute(1000, 1000, true);
    result.solarDayType.should.equal(SolarDayGenerator.NORMAL);
    result.solarDay.should.be.closeTo(500, 1e-9);
  });

  it('never reports Infinity or NaN for a 1:1 stellar lock', function () {
    const body = makeBody({ period: 100, rotation: 100 * 24, tidalLock: '1:1' });
    new SolarDayGenerator().apply(body);
    expect(body.solarDay).to.equal(null);
    body.solarDayType.should.equal(SolarDayGenerator.PERMANENT);
  });

  it('reports no star for a rogue body with a rotation but no orbital period', function () {
    const body = makeBody({ period: null });
    new SolarDayGenerator().apply(body);
    expect(body.solarDay).to.equal(null);
    body.solarDayType.should.equal(SolarDayGenerator.NO_STAR);
  });

  it('reports no rotation for a body that was never given one', function () {
    const body = makeBody({ rotation: undefined });
    new SolarDayGenerator().apply(body);
    expect(body.solarDay).to.equal(null);
    body.solarDayType.should.equal(SolarDayGenerator.NO_ROTATION);
  });

  it('reports no rotation for a planetoid belt, which the tidal rules skip', function () {
    const belt = makeBody({ rotation: 0 });
    new SolarDayGenerator().apply(belt);
    expect(belt.solarDay).to.equal(null);
    belt.solarDayType.should.equal(SolarDayGenerator.NO_ROTATION);
  });
});

describe('SolarDayGenerator spin direction', function () {
  it('treats an axial tilt over 90 degrees as a retrograde rotation', function () {
    const prograde = makeBody({ period: 100, rotation: 50, axialTilt: 20 });
    const retrograde = makeBody({ period: 100, rotation: 50, axialTilt: 120 });

    SolarDayGenerator.isRetrograde(prograde).should.equal(false);
    SolarDayGenerator.isRetrograde(retrograde).should.equal(true);

    const generator = new SolarDayGenerator();
    generator.apply(prograde);
    generator.apply(retrograde);

    prograde.solarDay.should.be.greaterThan(50);
    retrograde.solarDay.should.be.lessThan(50);
  });

  it('treats a retrograde tidal drag result as a retrograde rotation', function () {
    // WBH 105 results 9 and 10 flip the axial tilt to 180 minus itself, so the tilt and
    // the lock type always agree; both are checked so neither alone carries the decision.
    const body = makeBody({ tidalLock: 'retrograde', axialTilt: 160 });
    SolarDayGenerator.isRetrograde(body).should.equal(true);
  });

  it('lets an extreme axial tilt stand against a slow prograde drag result', function () {
    // WBH 105 results 7 and 8 set the speed of the rotation, not its sense: only the
    // retrograde results touch the tilt, so a tilt left over 90 degrees still means the
    // world spins against its orbit (WBH 104).
    const body = makeBody({ tidalLock: 'prograde', axialTilt: 150 });
    SolarDayGenerator.isRetrograde(body).should.equal(true);
  });

  it('ignores a retrograde orbit around the star, which is not a spin direction', function () {
    const body = makeBody({ retrograde: true, axialTilt: 10 });
    SolarDayGenerator.isRetrograde(body).should.equal(false);
  });

  it('ignores a retrograde moon orbit, as the handbook does for Zed Prime', function () {
    const moon = makeBody({ retrograde: true, axialTilt: 73.65, tidalLock: '1:1' });
    SolarDayGenerator.isRetrograde(moon).should.equal(false);
  });
});

describe('SolarDayGenerator moons', function () {
  it('measures a moon against its parent planet year, not its own orbit', function () {
    const planet = makeBody({ period: 365.25, rotation: 24, moons: [] });
    const moon = makeBody({ period: 27.3, rotation: 655.2 });
    planet.moons = [moon];

    new SolarDayGenerator().apply(moon, planet);

    const year = 365.25 * 24;
    const expected = (655.2 * year) / (year - 655.2);
    moon.solarDay.should.be.closeTo(expected, 1e-9);
    moon.solarDayType.should.equal(SolarDayGenerator.NORMAL);
  });

  it('gives a moon locked 1:1 to its planet the synodic month, not a permanent day', function () {
    const planetPeriodDays = 365.25;
    const moonPeriodDays = 27.321661;
    const planet = makeBody({ period: planetPeriodDays, moons: [] });
    const moon = makeBody({
      period: moonPeriodDays,
      rotation: moonPeriodDays * 24,
      tidalLock: '1:1',
      tidalLockTarget: planet,
      axialTilt: 0.4,
    });
    planet.moons = [moon];

    new SolarDayGenerator().apply(moon, planet);

    const year = planetPeriodDays * 24;
    const month = moonPeriodDays * 24;
    const synodic = 1 / (1 / month - 1 / year);

    moon.solarDayType.should.equal(SolarDayGenerator.NORMAL);
    moon.solarDay.should.be.closeTo(synodic, 1e-9);
    moon.solarDay.should.be.closeTo(29.530588 * 24, 0.5);
  });

  it('keeps a planet locked to its moon on its own year', function () {
    const moon = makeBody({ period: 10, rotation: 240, tidalLock: '1:1' });
    const planet = makeBody({ period: 400, rotation: 240, tidalLock: '1:1', moons: [moon] });
    moon.tidalLockTarget = planet;
    planet.tidalLockTarget = moon;

    new SolarDayGenerator().apply(planet);

    const year = 400 * 24;
    planet.solarDayType.should.equal(SolarDayGenerator.NORMAL);
    planet.solarDay.should.be.closeTo((240 * year) / (year - 240), 1e-9);
  });
});

describe('SolarDayGenerator precision', function () {
  it('keeps full float precision in the payload', function () {
    const body = makeBody({ period: 51.66283472618012, rotation: 826.605355618882 });
    new SolarDayGenerator().apply(body);
    body.solarDay.should.not.equal(Math.round(body.solarDay));
    String(body.solarDay).length.should.be.greaterThan(10);
  });

  it('is accurate to better than a second on a Terran day', function () {
    const result = SolarDayGenerator.compute(23.9344696, 8766.15264, false);
    result.solarDay.should.be.closeTo(24.0, HOUR);
  });
});
