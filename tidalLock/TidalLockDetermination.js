const { twoD6, d6 } = require('../dice');
const eccentricity = require('../utils/eccentricity');

class TidalLockDetermination {
  // WBH 106 - a case whose DMs reach these bounds skips the roll entirely.
  static AUTO_FAIL_DM = -10;
  static AUTO_SUCCEED_DM = 10;

  // WBH 106 - the atmospheric pressure, in bar, above which the thick-atmosphere DM applies.
  static HIGH_PRESSURE_BAR = 2.5;

  // WBH 105, Tidal Lock Status results 7-10: 1D x multiplier x 24 hours.
  static ROTATION_MULTIPLIERS = { 7: 5, 8: 20, 9: 10, 10: 50 };

  // WBH 105 - results 9 and 10 turn the rotation retrograde.
  static RETROGRADE_RESULTS = new Set([9, 10]);

  // WBH 105, Tidal Lock Status results 3-6: the existing day length is stretched.
  static STRETCH_MULTIPLIERS = { 3: 1.5, 4: 2, 5: 3, 6: 5 };

  constructor(body, star, systemAge) {
    this.body = body;
    this.star = star;
    this.systemAge = systemAge;
  }

  numericSize() {
    const s = this.body.size;
    return typeof s === 'number' ? s : 0;
  }

  // WBH 106 - the DM keys off actual pressure, not the atmosphere code: Dense (8, 9, D)
  // tops out at 2.49 bar and does not qualify, while several other codes can exceed 2.5.
  isHighPressure() {
    return (this.body.atmosphere?.bar ?? 0) > TidalLockDetermination.HIGH_PRESSURE_BAR;
  }

  commonDMs() {
    const dms = {};
    const size = this.numericSize();
    if (size >= 1) dms.size = Math.ceil(size / 3);

    if (this.body.eccentricity > 0.1)
      dms.eccentricity = -Math.floor(this.body.eccentricity * 10);

    const tilt = this.body.axialTilt ?? 0;
    if (tilt > 30) dms.axialTilt30 = -2;
    if (tilt >= 60 && tilt <= 120) dms.axialTilt60_120 = -4;
    if (tilt >= 80 && tilt <= 100) dms.axialTilt80_100 = -4;

    if (this.isHighPressure()) dms.atmosphere = -2;

    if (this.systemAge < 1) dms.systemAge = -2;
    else if (this.systemAge >= 5 && this.systemAge <= 10) dms.systemAge = 2;
    else if (this.systemAge > 10) dms.systemAge = 4;

    return dms;
  }

  sumDMs(dmsObj) {
    return Object.values(dmsObj).reduce((a, v) => a + v, 0);
  }

  // WBH 106, DMs for a planet's lock to a star
  planetToStarCase() {
    const caseDMs = { base: -4 };
    const orbit = this.body.orbit;

    if (orbit < 1) caseDMs.orbit = 4 + Math.floor(10 * (1 - orbit));
    else if (orbit <= 2) caseDMs.orbit = 4;
    else if (orbit <= 3) caseDMs.orbit = 1;
    else caseDMs.orbit = -Math.floor(orbit) * 2;

    const starMass = this.star.mass + (this.star.companion?.mass ?? 0);
    if (starMass < 0.5) caseDMs.starMass = -2;
    else if (starMass <= 1.0) caseDMs.starMass = -1;
    else if (starMass > 2.0 && starMass <= 5.0) caseDMs.starMass = 1;
    else if (starMass > 5.0) caseDMs.starMass = 2;

    const starsOrbited = 1 + (this.star.companion ? 1 : 0);
    if (starsOrbited > 1) caseDMs.multiStar = -starsOrbited;

    const significantMoons = (this.body.moons ?? []).filter(
      (m) => typeof m.size === 'number' && m.size >= 1
    );
    if (significantMoons.length > 0)
      caseDMs.moons = -significantMoons.reduce((s, m) => s + m.size, 0);

    const commonDMs = this.commonDMs();
    const totalDM = this.sumDMs(caseDMs) + this.sumDMs(commonDMs);
    return { name: 'planet-to-star', caseDMs, commonDMs, totalDM, target: 'star', targetBody: null };
  }

  // WBH 106, DMs for a moon's lock to a planet
  moonToPlanetCase(parentBody) {
    const caseDMs = { base: 6 };
    const orbitPD = this.body.satelliteOrbit?.orbit ?? this.body.orbit;

    if (orbitPD > 20) caseDMs.orbitDistance = -Math.floor(orbitPD / 20);
    if (this.body.retrograde) caseDMs.retrograde = -2;

    const parentMass = parentBody.mass ?? 0;
    if (parentMass >= 1 && parentMass < 10) caseDMs.parentMass = 2;
    else if (parentMass >= 10 && parentMass < 100) caseDMs.parentMass = 4;
    else if (parentMass >= 100 && parentMass < 1000) caseDMs.parentMass = 6;
    else if (parentMass >= 1000) caseDMs.parentMass = 8;

    const commonDMs = this.commonDMs();
    const totalDM = this.sumDMs(caseDMs) + this.sumDMs(commonDMs);
    return { name: 'moon-to-planet', caseDMs, commonDMs, totalDM, target: 'planet', targetBody: parentBody };
  }

  // WBH 107, DMs for a planet's lock to its moon
  planetToMoonCase(moon) {
    const caseDMs = { base: -10 };
    const moonSize = typeof moon.size === 'number' ? moon.size : 0;
    if (moonSize >= 1) caseDMs.moonSize = moonSize;

    const orbitPD = moon.satelliteOrbit?.orbit ?? moon.orbit;
    if (orbitPD < 5) caseDMs.moonOrbit = 5 + Math.ceil((5 - orbitPD) * 5);
    else if (orbitPD <= 10) caseDMs.moonOrbit = 4;
    else if (orbitPD <= 20) caseDMs.moonOrbit = 2;
    else if (orbitPD <= 40) caseDMs.moonOrbit = 1;
    else if (orbitPD > 60) caseDMs.moonOrbit = -6;

    const significantMoons = (this.body.moons ?? []).filter(
      (m) => typeof m.size === 'number' && m.size >= 1
    );
    if (significantMoons.length > 1)
      caseDMs.multipleMoons = -(significantMoons.length - 1) * 2;

    const commonDMs = this.commonDMs();
    const totalDM = this.sumDMs(caseDMs) + this.sumDMs(commonDMs);
    return { name: 'planet-to-moon', caseDMs, commonDMs, totalDM, target: 'moon', targetBody: moon };
  }

  apply(caseResult) {
    this.applyCases([caseResult]);
  }

  // WBH 106 - where several cases are possible only the one with the highest DM is rolled.
  // On a tie the caller orders the cases (moons first, closest first, then the star); each
  // is rolled in turn until a lock condition comes up, and the highest adjusted roll of
  // those made is the one that takes effect.
  applyCases(orderedCases) {
    const rolls = [];
    for (const caseResult of orderedCases) {
      const roll = this.rollCase(caseResult);
      if (!roll) continue;
      rolls.push(roll);
      if (TidalLockDetermination.isLockResult(roll)) break;
    }
    if (rolls.length === 0) return;

    const best = rolls.reduce((a, b) =>
      TidalLockDetermination.rollRank(b) > TidalLockDetermination.rollRank(a) ? b : a
    );
    for (const roll of rolls)
      if (roll !== best)
        roll.log.note = 'Rolled but not applied: a tied case produced the higher adjusted roll';

    this.applyRoll(best);
  }

  static rollRank(roll) {
    return roll.auto ? Infinity : roll.total;
  }

  static isLockResult(roll) {
    return roll.auto || roll.total >= 11;
  }

  // Rolls the Tidal Lock Status table for one case and logs it, without applying the
  // result. Returns null when the case auto-fails on its DMs.
  rollCase(caseResult) {
    const logEntry = {
      'Tidal Lock Determination': {
        case: caseResult.name,
        inputs: this.buildInputs(caseResult.target, caseResult.targetBody),
        dms: { ...caseResult.caseDMs, ...caseResult.commonDMs, total: caseResult.totalDM },
        roll: null,
        result: null,
        note: null,
      },
    };
    const log = logEntry['Tidal Lock Determination'];
    this.body.buildLog.push(logEntry);

    if (caseResult.totalDM <= TidalLockDetermination.AUTO_FAIL_DM) {
      log.result = { lockType: 'none' };
      log.note = 'Tidal effect auto-failed: total DMs ≤ −10';
      return null;
    }

    if (caseResult.totalDM >= TidalLockDetermination.AUTO_SUCCEED_DM) {
      log.roll = { raw: null, total: 'auto-succeed' };
      return { caseResult, log, auto: true, total: null };
    }

    const raw = twoD6();
    const total = raw + caseResult.totalDM;
    log.roll = { raw, total };
    return { caseResult, log, auto: false, total };
  }

  applyRoll(roll) {
    const { target, targetBody } = roll.caseResult;
    if (roll.auto) this.resolveOneToOneWithConfirmation(target, targetBody, roll.log);
    else this.applyRollResult(roll.total, target, targetBody, roll.log);
  }

  buildInputs(target, targetBody) {
    const b = this.body;
    const inputs = {
      orbit: b.orbit,
      eccentricity: b.eccentricity,
      axialTilt: b.axialTilt,
      size: b.size,
      systemAge: this.systemAge,
      highPressureAtmosphere: this.isHighPressure(),
    };
    if (target === 'star') {
      inputs.starMass = this.star.mass + (this.star.companion?.mass ?? 0);
      inputs.starsOrbited = 1 + (this.star.companion ? 1 : 0);
      const sigMoons = (b.moons ?? []).filter((m) => typeof m.size === 'number' && m.size >= 1);
      inputs.significantMoons = sigMoons.length;
      inputs.totalMoonSize = sigMoons.reduce((s, m) => s + m.size, 0);
    } else if (target === 'planet' && targetBody) {
      inputs.parentMass = targetBody.mass;
      inputs.moonOrbitPD = b.satelliteOrbit?.orbit ?? b.orbit;
      inputs.retrograde = !!b.retrograde;
    } else if (target === 'moon' && targetBody) {
      inputs.moonSize = targetBody.size;
      inputs.moonOrbitPD = targetBody.satelliteOrbit?.orbit ?? targetBody.orbit;
    }
    return inputs;
  }

  // WBH 105, Tidal Lock Status table. allowConfirmation is false for the DM-free reroll
  // that follows a broken lock: that reroll stands as rolled.
  applyRollResult(total, target, targetBody, log, allowConfirmation = true) {
    const body = this.body;

    if (total <= 2) {
      log.result = { lockType: 'none' };
      log.note = 'No tidal effect';
      return;
    }

    if (total <= 6) {
      const mult = TidalLockDetermination.STRETCH_MULTIPLIERS[total];
      const prevRotation = body.rotation;
      body.rotation *= mult;
      body.tidalLock = 'day-stretch';
      body.tidalLockTarget = targetBody ?? this.star;
      body.tidalLockNote = `Tidal braking: day length extended to ${mult}× baseline (${body.rotation.toFixed(1)}h)`;
      log.result = { lockType: 'day-stretch', multiplier: mult, previousRotation: prevRotation, newRotation: body.rotation };
      log.note = body.tidalLockNote;
      return;
    }

    if (total <= 10) {
      this.applySlowRotation(total, targetBody, log);
      return;
    }

    if (total === 11) {
      this.apply3to2Lock(target, targetBody, log);
      return;
    }

    // 12+
    if (allowConfirmation) this.resolveOneToOneWithConfirmation(target, targetBody, log);
    else this.apply1to1Lock(target, targetBody, log);
  }

  // WBH 105, results 7-10: a slow prograde or retrograde rotation of 1D x multiplier days.
  applySlowRotation(total, targetBody, log) {
    const body = this.body;
    const retrograde = TidalLockDetermination.RETROGRADE_RESULTS.has(total);
    const roll = d6();

    body.rotation = roll * TidalLockDetermination.ROTATION_MULTIPLIERS[total] * 24;
    body.tidalLock = retrograde ? 'retrograde' : 'prograde';
    body.tidalLockTarget = targetBody ?? this.star;

    // WBH 105 - a retrograde result tips the pole over: the tilt becomes 180° minus itself.
    let tiltFlipped = false;
    const prevTilt = body.axialTilt ?? 0;
    if (retrograde && prevTilt < 90) {
      body.axialTilt = 180 - prevTilt;
      tiltFlipped = true;
      this.logAxialTiltFlip(prevTilt, body.axialTilt);
    }

    const direction = retrograde ? 'retrograde' : 'prograde';
    body.tidalLockNote = `Tidal drag: slow ${direction} rotation, day length ${body.rotation}h${tiltFlipped ? `, axial tilt flipped to ${body.axialTilt.toFixed(1)}°` : ''}`;
    log.result = {
      lockType: body.tidalLock,
      diceRoll: roll,
      newRotation: body.rotation,
      axialTiltFlipped: tiltFlipped,
      newAxialTilt: body.axialTilt,
    };
    log.note = body.tidalLockNote;
  }

  // WBH 105 - a 1:1 lock may have been broken by an impact or a close passage: on a
  // natural 12 the table is rolled again with no DMs and that result stands.
  resolveOneToOneWithConfirmation(target, targetBody, log) {
    const confirmationRoll = twoD6();
    const naturalTwelve = confirmationRoll === 12;
    log.lockConfirmation = { roll: confirmationRoll, naturalTwelve };

    if (!naturalTwelve) {
      this.apply1to1Lock(target, targetBody, log);
      return;
    }

    const freeRerollTotal = twoD6();
    log.lockConfirmation.freeReroll = freeRerollTotal;
    this.applyRollResult(freeRerollTotal, target, targetBody, log, false);

    // WBH 105 - for a moon locked to a planet only, a resultant day length longer than
    // the moon's orbital period leaves it in a 1:1 lock after all.
    if (target === 'planet' && this.dayLongerThanOrbit()) {
      log.lockConfirmation.retainedByPeriod = true;
      this.apply1to1Lock(target, targetBody, log);
    }
  }

  dayLongerThanOrbit() {
    return (this.body.rotation ?? 0) > (this.body.period ?? 0) * 24;
  }

  lockPeriodDays(target, targetBody) {
    if (target === 'moon') return targetBody?.period ?? 0;
    return this.body.period ?? 0;
  }

  apply3to2Lock(target, targetBody, log) {
    const body = this.body;
    const periodDays = this.lockPeriodDays(target, targetBody);
    body.rotation = periodDays * 24 * (2 / 3);
    body.tidalLock = '3:2';
    body.tidalLockTarget = targetBody ?? this.star;

    const prevTilt = body.axialTilt ?? 0;
    let tiltRerolled = false;
    if (prevTilt > 3) {
      body.axialTilt = (twoD6() - 2) / 10;
      tiltRerolled = true;
      this.logAxialTiltReroll(prevTilt, body.axialTilt);
    }

    const targetDesc = target === 'star' ? 'primary star' : target === 'planet' ? 'parent planet' : 'moon';
    body.tidalLockNote = `3:2 orbital resonance with ${targetDesc}: rotates 3 times per 2 orbits, day length ${body.rotation.toFixed(1)}h${tiltRerolled ? `, axial tilt reduced to ${body.axialTilt.toFixed(1)}°` : ''}`;
    log.result = { lockType: '3:2', newRotation: body.rotation, axialTiltRerolled: tiltRerolled, newAxialTilt: body.axialTilt };
    log.note = body.tidalLockNote;
  }

  apply1to1Lock(target, targetBody, log) {
    const body = this.body;
    const periodDays = this.lockPeriodDays(target, targetBody);
    body.rotation = periodDays * 24;
    body.siderealDay = body.rotation;
    body.tidalLock = '1:1';
    body.tidalLockTarget = targetBody ?? this.star;
    if (target === 'star') body.twilightZone = true;

    const prevTilt = body.axialTilt ?? 0;
    let tiltRerolled = false;
    if (prevTilt > 3) {
      body.axialTilt = (twoD6() - 2) / 10;
      tiltRerolled = true;
      this.logAxialTiltReroll(prevTilt, body.axialTilt);
    }

    const prevEcc = body.eccentricity ?? 0;
    let eccRerolled = false;
    if (prevEcc > 0.1) {
      const newEcc = eccentricity(-2);
      if (newEcc < prevEcc) {
        body.eccentricity = newEcc;
        eccRerolled = true;
        this.logEccentricityReroll(prevEcc, body.eccentricity);
      }
    }

    const targetDesc = target === 'star' ? 'primary star' : target === 'planet' ? 'parent planet' : 'moon';
    const parts = [`1:1 tidal lock to ${targetDesc}: rotation period ${body.rotation.toFixed(1)}h`];
    if (target === 'star') parts.push('permanent day/night hemispheres, twilight zone at terminator');
    if (tiltRerolled) parts.push(`axial tilt reduced to ${body.axialTilt.toFixed(1)}°`);
    if (eccRerolled) parts.push(`eccentricity reduced to ${body.eccentricity.toFixed(3)}`);
    body.tidalLockNote = parts.join('. ');

    log.result = {
      lockType: '1:1',
      newRotation: body.rotation,
      twilightZone: body.twilightZone,
      axialTiltRerolled: tiltRerolled,
      newAxialTilt: body.axialTilt,
      eccentricityRerolled: eccRerolled,
      newEccentricity: body.eccentricity,
    };
    log.note = body.tidalLockNote;
  }

  logAxialTiltFlip(prevTilt, newTilt) {
    this.body.buildLog.push({
      'Tidal Lock Axial Tilt Flip': {
        inputs: { previousAxialTilt: Number(prevTilt.toFixed(2)) },
        result: { newAxialTilt: Number(newTilt.toFixed(2)) },
        note: `Axial tilt flipped by retrograde rotation from ${prevTilt.toFixed(1)}° to ${newTilt.toFixed(1)}°`,
      },
    });
  }

  logAxialTiltReroll(prevTilt, newTilt) {
    this.body.buildLog.push({
      'Tidal Lock Axial Tilt Reroll': {
        inputs: { previousAxialTilt: Number(prevTilt.toFixed(2)) },
        result: { newAxialTilt: Number(newTilt.toFixed(2)) },
        note: `Axial tilt reduced by tidal lock from ${prevTilt.toFixed(1)}° to ${newTilt.toFixed(1)}°`,
      },
    });
  }

  logEccentricityReroll(prevEcc, newEcc) {
    this.body.buildLog.push({
      'Tidal Lock Eccentricity Reroll': {
        inputs: { previousEccentricity: Number(prevEcc.toFixed(4)) },
        result: { newEccentricity: Number(newEcc.toFixed(4)) },
        note: `Eccentricity reduced by 1:1 tidal lock from ${prevEcc.toFixed(3)} to ${newEcc.toFixed(3)}`,
      },
    });
  }
}

module.exports = TidalLockDetermination;
