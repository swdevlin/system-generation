const { twoD6, d6 } = require('../dice');
const eccentricity = require('../utils/eccentricity');
const StellarTidalLockingPolicy = require('./StellarTidalLockingPolicy');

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

  // WBH 105, Tidal Lock Status results 3-6: the existing sidereal day is stretched.
  // The note calls it a rotation period: the sunrise-to-sunrise day is `solarDay`,
  // derived from it and the orbital period (see solarDay/SolarDayGenerator.js).
  static STRETCH_MULTIPLIERS = { 3: 1.5, 4: 2, 5: 3, 6: 5 };

  constructor(body, star, systemAge, policy = StellarTidalLockingPolicy.unrestricted()) {
    this.body = body;
    this.star = star;
    this.systemAge = systemAge;
    this.policy = policy;
    // Set when a stellar 1:1 result has been rolled but the policy cannot yet judge it,
    // because the main world it keys off has not been selected. See resolveDeferred.
    this.deferred = null;
  }

  get isDeferred() {
    return this.deferred !== null;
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
  //
  // Deviation from the book, for the stellarTidalLocking referee option only: a refused
  // stellar 1:1 result must not take the other cases down with it. Any tied case already
  // rolled is tried next in rank order, and only if the whole tier is refused is the next
  // DM tier down rolled. An unrestricted system never leaves its first tier, so its rolls
  // and their order are exactly the book's.
  applyCases(orderedCases) {
    const tiers = TidalLockDetermination.dmTiers(orderedCases);
    for (let i = 0; i < tiers.length; i++) {
      const outcome = this.applyTier(tiers[i]);
      if (outcome === 'deferred') {
        this.deferred.tiers = tiers;
        this.deferred.tierIndex = i;
        return;
      }
      if (outcome !== 'refused') return;
    }
  }

  // The cases grouped by total DM, highest tier first, keeping the caller's order within
  // each tier.
  static dmTiers(orderedCases) {
    const byDM = new Map();
    for (const caseResult of orderedCases) {
      if (!byDM.has(caseResult.totalDM)) byDM.set(caseResult.totalDM, []);
      byDM.get(caseResult.totalDM).push(caseResult);
    }
    return [...byDM.keys()].sort((a, b) => b - a).map((dm) => byDM.get(dm));
  }

  // Returns 'applied' when a result took effect, 'none' when every case auto-failed,
  // 'refused' when the policy forbade every result this tier produced, and 'deferred'
  // when judging the winning result has to wait for the main world.
  applyTier(tier) {
    const rolls = [];
    for (const caseResult of tier) {
      const roll = this.rollCase(caseResult);
      if (!roll) continue;
      rolls.push(roll);
      if (TidalLockDetermination.isLockResult(roll)) break;
    }
    if (rolls.length === 0) return 'none';

    const ranked = [...rolls].sort((a, b) => {
      const rankA = TidalLockDetermination.rollRank(a);
      const rankB = TidalLockDetermination.rollRank(b);
      if (rankA === rankB) return 0;
      return rankB > rankA ? 1 : -1;
    });

    return this.commitFrom(rolls, ranked, 0);
  }

  // Tries the rolls already made, best first, from `startIndex` on.
  commitFrom(rolls, ranked, startIndex) {
    for (let i = startIndex; i < ranked.length; i++) {
      const outcome = this.applyRoll(ranked[i]);

      if (outcome === 'deferred') {
        this.deferred.rolls = rolls;
        this.deferred.ranked = ranked;
        this.deferred.rollIndex = i;
        return 'deferred';
      }

      if (!outcome) continue;

      TidalLockDetermination.markUnapplied(rolls, ranked[i]);
      return 'applied';
    }

    return 'refused';
  }

  static markUnapplied(rolls, applied) {
    for (const roll of rolls)
      if (roll !== applied && roll.log.note === null)
        roll.log.note = 'Rolled but not applied: a tied case produced the higher adjusted roll';
  }

  // Completes a determination held back by an unresolved policy, without rolling the Tidal
  // Lock Status table again: the held 1:1 result is either committed or refused, and a
  // refusal resumes the fallback through the cases already rolled and the tiers below.
  // True when a result took effect, so the caller can refresh anything derived from it.
  resolveDeferred(policy) {
    if (!this.deferred) return false;

    const held = this.deferred;
    this.deferred = null;
    this.policy = policy;

    if (this.apply1to1Lock(held.target, held.targetBody, held.log) === true) {
      TidalLockDetermination.markUnapplied(held.rolls, held.ranked[held.rollIndex]);
      return true;
    }

    let outcome = this.commitFrom(held.rolls, held.ranked, held.rollIndex + 1);
    for (let i = held.tierIndex + 1; outcome === 'refused' && i < held.tiers.length; i++)
      outcome = this.applyTier(held.tiers[i]);

    return outcome === 'applied';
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

  // True when a result took effect, false when the stellarTidalLocking policy refused it,
  // and 'deferred' when the policy cannot judge it yet.
  applyRoll(roll) {
    const { target, targetBody } = roll.caseResult;
    if (roll.auto) return this.resolveOneToOneWithConfirmation(target, targetBody, roll.log);
    return this.applyRollResult(roll.total, target, targetBody, roll.log);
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
      return true;
    }

    if (total <= 6) {
      const mult = TidalLockDetermination.STRETCH_MULTIPLIERS[total];
      const prevRotation = body.rotation;
      body.rotation *= mult;
      body.tidalLock = 'day-stretch';
      body.tidalLockTarget = targetBody ?? this.star;
      body.tidalLockNote = `Tidal braking: sidereal rotation period extended to ${mult}× baseline (${body.rotation.toFixed(1)}h)`;
      log.result = { lockType: 'day-stretch', multiplier: mult, previousRotation: prevRotation, newRotation: body.rotation };
      log.note = body.tidalLockNote;
      return true;
    }

    if (total <= 10) return this.applySlowRotation(total, targetBody, log);

    if (total === 11) return this.apply3to2Lock(target, targetBody, log);

    // 12+
    if (allowConfirmation) return this.resolveOneToOneWithConfirmation(target, targetBody, log);
    return this.apply1to1Lock(target, targetBody, log);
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
    body.tidalLockNote = `Tidal drag: slow ${direction} rotation, rotation period ${body.rotation}h${tiltFlipped ? `, axial tilt flipped to ${body.axialTilt.toFixed(1)}°` : ''}`;
    log.result = {
      lockType: body.tidalLock,
      diceRoll: roll,
      newRotation: body.rotation,
      axialTiltFlipped: tiltFlipped,
      newAxialTilt: body.axialTilt,
    };
    log.note = body.tidalLockNote;
    return true;
  }

  // WBH 105 - a 1:1 lock may have been broken by an impact or a close passage: on a
  // natural 12 the table is rolled again with no DMs and that result stands.
  resolveOneToOneWithConfirmation(target, targetBody, log) {
    const confirmationRoll = twoD6();
    const naturalTwelve = confirmationRoll === 12;
    log.lockConfirmation = { roll: confirmationRoll, naturalTwelve };

    if (!naturalTwelve) return this.apply1to1Lock(target, targetBody, log);

    const freeRerollTotal = twoD6();
    log.lockConfirmation.freeReroll = freeRerollTotal;
    const applied = this.applyRollResult(freeRerollTotal, target, targetBody, log, false);

    // WBH 105 - for a moon locked to a planet only, a resultant day length longer than
    // the moon's orbital period leaves it in a 1:1 lock after all.
    if (target === 'planet' && this.dayLongerThanOrbit()) {
      log.lockConfirmation.retainedByPeriod = true;
      return this.apply1to1Lock(target, targetBody, log);
    }

    return applied;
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
    body.tidalLockNote = `3:2 orbital resonance with ${targetDesc}: rotates 3 times per 2 orbits, rotation period ${body.rotation.toFixed(1)}h${tiltRerolled ? `, axial tilt reduced to ${body.axialTilt.toFixed(1)}°` : ''}`;
    log.result = { lockType: '3:2', newRotation: body.rotation, axialTiltRerolled: tiltRerolled, newAxialTilt: body.axialTilt };
    log.note = body.tidalLockNote;
    return true;
  }

  apply1to1Lock(target, targetBody, log) {
    const body = this.body;

    // The stellarTidalLocking referee option. Checked before anything is written and
    // before the axial tilt and eccentricity rerolls, so a refused lock leaves the body
    // exactly as the rest of generation left it and consumes none of their dice.
    if (target === 'star' && !this.policy.resolved) {
      this.deferred = { target, targetBody, log };
      return 'deferred';
    }

    if (target === 'star' && !this.policy.allowsStellarLock(body, this.star)) {
      log.result = {
        lockType: 'none',
        suppressed: true,
        suppressedLockType: '1:1',
        target: 'star',
        policy: this.policy.mode,
      };
      log.note = `1:1 lock to the star suppressed by stellarTidalLocking=${this.policy.mode}; baseline rotation retained`;
      return false;
    }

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
    return true;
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
