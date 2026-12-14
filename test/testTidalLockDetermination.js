'use strict';

const chai = require('chai');
const TidalLockDetermination = require('../tidalLock/TidalLockDetermination');
const { clearCache, ROLL_CACHE } = require('../dice');

chai.should();

const makeBody = (overrides = {}) =>
  Object.assign(
    {
      orbit: 0.5,
      eccentricity: 0,
      axialTilt: 0,
      size: 5,
      atmosphere: { code: 7 },
      period: 100,
      rotation: 50,
      moons: [],
      buildLog: [],
    },
    overrides
  );

const findEntry = (body) => body.buildLog[0]['Tidal Lock Determination'];

describe('TidalLockDetermination confirmation reroll', function () {
  beforeEach(() => {
    clearCache();
  });

  it('applies a 1:1 lock when the auto-succeed confirmation roll is not a natural 12', function () {
    const body = makeBody();
    const det = new TidalLockDetermination(body, { mass: 1 }, 5);
    const caseResult = { name: 'planet-to-star', caseDMs: {}, commonDMs: {}, totalDM: 10, target: 'star', targetBody: null };

    ROLL_CACHE.push(2, 3); // confirmation roll = 5, not a natural 12

    det.apply(caseResult);

    body.tidalLock.should.equal('1:1');
    body.rotation.should.equal(100 * 24);
    const entry = findEntry(body);
    entry.lockConfirmation.should.deep.equal({ roll: 5, naturalTwelve: false });
  });

  it('downgrades an auto-succeed lock when the confirmation roll is a natural 12', function () {
    const body = makeBody();
    const det = new TidalLockDetermination(body, { mass: 1 }, 5);
    const caseResult = { name: 'planet-to-star', caseDMs: {}, commonDMs: {}, totalDM: 10, target: 'star', targetBody: null };

    ROLL_CACHE.push(6, 6, 1, 3); // confirmation roll = 12 (natural), free reroll (no DMs) = 4 -> day-stretch x2

    det.apply(caseResult);

    body.tidalLock.should.equal('day-stretch');
    body.rotation.should.equal(50 * 2);
    const entry = findEntry(body);
    entry.lockConfirmation.should.deep.equal({ roll: 12, naturalTwelve: true, freeReroll: 4 });
  });

  it('applies the same confirmation check when a normal roll reaches 12+', function () {
    const body = makeBody();
    const det = new TidalLockDetermination(body, { mass: 1 }, 5);
    const caseResult = { name: 'planet-to-star', caseDMs: {}, commonDMs: {}, totalDM: 5, target: 'star', targetBody: null };

    ROLL_CACHE.push(3, 4, 2, 3); // raw roll = 7 (+5 DM = 12), confirmation roll = 5, not a natural 12

    det.apply(caseResult);

    const entry = findEntry(body);
    entry.roll.should.deep.equal({ raw: 7, total: 12 });
    body.tidalLock.should.equal('1:1');
    entry.lockConfirmation.should.deep.equal({ roll: 5, naturalTwelve: false });
  });
});

describe('TidalLockDetermination retrograde axial tilt', function () {
  beforeEach(() => {
    clearCache();
  });

  it('flips the axial tilt past the pole rather than rerolling it (WBH 105)', function () {
    const body = makeBody({ axialTilt: 20 });
    const det = new TidalLockDetermination(body, { mass: 1 }, 3);
    const caseResult = { name: 'planet-to-star', caseDMs: {}, commonDMs: {}, totalDM: 0, target: 'star', targetBody: null };

    ROLL_CACHE.push(4, 5, 3); // raw roll = 9 -> retrograde, then 1D of 3 for the rotation

    det.apply(caseResult);

    body.tidalLock.should.equal('retrograde');
    body.rotation.should.equal(3 * 10 * 24);
    body.axialTilt.should.equal(160);
  });

  it('leaves an axial tilt of 90 or more alone on a retrograde result', function () {
    const body = makeBody({ axialTilt: 120 });
    const det = new TidalLockDetermination(body, { mass: 1 }, 3);
    const caseResult = { name: 'planet-to-star', caseDMs: {}, commonDMs: {}, totalDM: 1, target: 'star', targetBody: null };

    ROLL_CACHE.push(4, 5, 2); // raw roll = 9 (+1 DM = 10) -> retrograde, then 1D of 2

    det.apply(caseResult);

    body.tidalLock.should.equal('retrograde');
    body.rotation.should.equal(2 * 50 * 24);
    body.axialTilt.should.equal(120);
  });
});

describe('TidalLockDetermination atmospheric pressure DM', function () {
  beforeEach(() => {
    clearCache();
  });

  it('takes no DM for a dense atmosphere that stays below 2.5 bar', function () {
    const body = makeBody({ size: 0, atmosphere: { code: 8, bar: 2.0 } });
    const det = new TidalLockDetermination(body, { mass: 1 }, 3);

    det.commonDMs().should.not.have.property('atmosphere');
  });

  it('takes DM-2 whenever the pressure is above 2.5 bar, whatever the code', function () {
    const body = makeBody({ size: 0, atmosphere: { code: 10, bar: 3.4 } });
    const det = new TidalLockDetermination(body, { mass: 1 }, 3);

    det.commonDMs().atmosphere.should.equal(-2);
  });
});

describe('TidalLockDetermination DM-free reroll', function () {
  beforeEach(() => {
    clearCache();
  });

  it('lets the DM-free reroll stand instead of confirming it again', function () {
    const body = makeBody();
    const det = new TidalLockDetermination(body, { mass: 1 }, 5);
    const caseResult = { name: 'planet-to-star', caseDMs: {}, commonDMs: {}, totalDM: 10, target: 'star', targetBody: null };

    // confirmation roll = 12 (natural), DM-free reroll = 12 -> 1:1, with no second confirmation
    ROLL_CACHE.push(6, 6, 6, 6, 1, 1);

    det.apply(caseResult);

    body.tidalLock.should.equal('1:1');
    body.rotation.should.equal(100 * 24);
    ROLL_CACHE.length.should.equal(2); // the trailing pair must go unused
  });

  it('keeps a moon in a 1:1 lock when the reroll leaves its day longer than its orbit (WBH 105)', function () {
    const parent = { mass: 1500 };
    const body = makeBody({ period: 10, rotation: 100 });
    const det = new TidalLockDetermination(body, { mass: 1 }, 5);
    const caseResult = { name: 'moon-to-planet', caseDMs: {}, commonDMs: {}, totalDM: 10, target: 'planet', targetBody: parent };

    // confirmation = 12 (natural), DM-free reroll = 8 -> prograde 1D x 20 x 24 = 480h,
    // longer than the moon's 10 day (240h) orbit, so the 1:1 lock stands
    ROLL_CACHE.push(6, 6, 3, 5, 1);

    det.apply(caseResult);

    body.tidalLock.should.equal('1:1');
    body.rotation.should.equal(10 * 24);
    const entry = findEntry(body);
    entry.lockConfirmation.retainedByPeriod.should.equal(true);
  });
});

describe('TidalLockDetermination tied cases', function () {
  beforeEach(() => {
    clearCache();
  });

  it('rolls each tied case until a lock comes up and applies the highest roll (WBH 106)', function () {
    const moon = { size: 1, orbit: 8, period: 4 };
    const body = makeBody({ size: 0, moons: [moon] });
    const det = new TidalLockDetermination(body, { mass: 1 }, 3);
    const moonCase = { name: 'planet-to-moon', caseDMs: {}, commonDMs: {}, totalDM: -5, target: 'moon', targetBody: moon };
    const starCase = { name: 'planet-to-star', caseDMs: {}, commonDMs: {}, totalDM: -5, target: 'star', targetBody: null };

    // moon case: raw 3 -> total -2, no effect; star case: raw 10 -> total 5, day length x3
    ROLL_CACHE.push(1, 2, 5, 5);

    det.applyCases([moonCase, starCase]);

    body.tidalLock.should.equal('day-stretch');
    body.rotation.should.equal(50 * 3);
    body.buildLog.filter((e) => e['Tidal Lock Determination']).length.should.equal(2);
  });

  it('stops rolling as soon as a tied case produces a lock', function () {
    const moon = { size: 1, orbit: 8, period: 4 };
    const body = makeBody({ size: 0, moons: [moon] });
    const det = new TidalLockDetermination(body, { mass: 1 }, 3);
    const moonCase = { name: 'planet-to-moon', caseDMs: {}, commonDMs: {}, totalDM: 0, target: 'moon', targetBody: moon };
    const starCase = { name: 'planet-to-star', caseDMs: {}, commonDMs: {}, totalDM: 0, target: 'star', targetBody: null };

    // moon case: raw 11 -> 3:2 lock, so the star case is never rolled
    ROLL_CACHE.push(5, 6, 6, 6);

    det.applyCases([moonCase, starCase]);

    body.tidalLock.should.equal('3:2');
    ROLL_CACHE.length.should.equal(2);
  });
});
