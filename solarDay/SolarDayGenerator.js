'use strict';

const { ORBIT_TYPES } = require('../utils/constants');

// WBH 103-104, Days In A Year And Solar Days.
//
// `rotation` is the sidereal day: one turn on the axis, measured against the background
// stars. What a surface dweller calls a day is the solar day, the time from one noon to
// the next, which differs because the body moves around its star while it turns. The book
// computes it in two steps:
//
//   Solar Days in a local year = Year(hours) / Sidereal Day(hours) - 1
//   Solar Day (hours)          = Year(hours) / Solar Days in a local year
//
// and treats the sidereal day of a world that spins against its orbit as a negative
// number, "leading to even greater disparities" (WBH 104). Those two steps reduce to
//
//   1/S = 1/R - 1/Y   spinning with the orbit
//   1/S = 1/R + 1/Y   spinning against it
//
// which is what this class evaluates, to keep one division out of the result.
//
// This is derived output only. Nothing here rolls dice, and nothing here changes a
// rotation, a period or a tidal lock.
class SolarDayGenerator {
  // solarDayType, the machine-readable reason a body has or has not got a solar day.
  static NORMAL = 'normal';
  // WBH 107: "solar day is undefined (twilight zone world)" - one face in constant
  // sunlight, so there is no noon to noon at all.
  static PERMANENT = 'permanent';
  static NO_ROTATION = 'no-rotation';
  static NO_STAR = 'no-star';

  // WBH 104 - "if the length of the year and sidereal day are the same, there are zero
  // solar days in a year and the length of the solar day is undefined or infinite".
  // A committed 1:1 lock sets the rotation to the period exactly, so this only has to
  // absorb floating point drift.
  static TOLERANCE = 1e-9;

  // WBH 104, Extreme Axial Tilt: "Retrograde rotation is any rotation between 90 and
  // 180 degrees. It means the planet spins in the direction opposite to that of its
  // revolution around its primary", and such a tilt "can also be expressed as 180 minus
  // its tilt with the day considered negative".
  static RETROGRADE_TILT = 90;

  // WBH 105 results 9 and 10. The table flips the tilt past 90 degrees itself, so this
  // agrees with the tilt on every body it touches; both are read so that neither field
  // alone decides the sense.
  static RETROGRADE_LOCK = 'retrograde';

  // True when the body turns against the direction it orbits in, which is what the solar
  // day depends on - not which way round the system either motion runs.
  //
  // `retrograde` on a planet or a moon is an ORBIT, not a spin: WBH 39 anomalous planets
  // circle the star backwards and WBH 55 moons circle their planet backwards. Neither
  // changes the sense of the spin relative to that orbit, which is what the axial tilt
  // already measures, so neither is read here. The handbook does the same: Zed Prime
  // orbits its gas giant retrograde and is still computed with a positive sidereal day
  // (WBH 103, 107).
  static isRetrograde(body) {
    if (body.tidalLock === SolarDayGenerator.RETROGRADE_LOCK) return true;
    return (body.axialTilt ?? 0) > SolarDayGenerator.RETROGRADE_TILT;
  }

  // WBH 104, step one. Kept separate because the book prints it on the world record sheet
  // and the worked examples check against it.
  static solarDaysInYear(rotationHours, yearHours, retrograde = false) {
    const sidereal = retrograde ? -rotationHours : rotationHours;
    return yearHours / sidereal - 1;
  }

  // The solar day for one rotation and one year, both in hours. Returns the length and
  // the type together; the length is null whenever there is none to report.
  //
  // The book lets the solar day go negative - a world whose spin cannot keep up with its
  // orbit sees its star rise in the west - and reads "the absolute value of the solar day"
  // wherever it uses the figure (WBH 113). This returns that absolute value, so the field
  // is always a length; the sign is recoverable from the axial tilt and the period.
  static compute(rotationHours, yearHours, retrograde) {
    if (!retrograde && SolarDayGenerator.matchesOrbit(rotationHours, yearHours))
      return { solarDay: null, solarDayType: SolarDayGenerator.PERMANENT };

    const divisor = retrograde ? yearHours + rotationHours : yearHours - rotationHours;
    const solarDay = Math.abs((rotationHours * yearHours) / divisor);

    if (!Number.isFinite(solarDay))
      return { solarDay: null, solarDayType: SolarDayGenerator.PERMANENT };

    return { solarDay, solarDayType: SolarDayGenerator.NORMAL };
  }

  static matchesOrbit(rotationHours, yearHours) {
    const scale = Math.max(Math.abs(rotationHours), Math.abs(yearHours));
    return Math.abs(rotationHours - yearHours) <= SolarDayGenerator.TOLERANCE * scale;
  }

  // The period, in hours, over which the star's direction changes as seen from the body.
  //
  // For anything orbiting a star that is the body's own orbital period, which the star it
  // orbits already gave it (WBH 30, OrbitHost.orbitalPeriod): a body of a secondary star
  // is measured against that secondary, and a body of a star with a companion against the
  // pair, because the companion's mass is already in the period. That is the same star the
  // climate, illumination and temperature passes use.
  //
  // For a moon it is the PARENT PLANET's year, not the moon's orbit around the planet.
  // WBH 103 does this for Zed Prime: "since the sun is the source of heat, not its gas
  // giant primary, the length of the gas giant's year is considered instead".
  referencePeriodHours(body, parentBody) {
    const periodDays = parentBody ? parentBody.period : body.period;
    if (typeof periodDays !== 'number' || !Number.isFinite(periodDays) || periodDays <= 0)
      return null;
    return periodDays * 24;
  }

  // Writes solarDay and solarDayType onto `body`. `parentBody` is the planet a moon
  // orbits, and is left out for anything that orbits a star directly.
  apply(body, parentBody = null) {
    const rotation = body.rotation;

    if (typeof rotation !== 'number' || !Number.isFinite(rotation) || rotation <= 0)
      return SolarDayGenerator.write(body, null, SolarDayGenerator.NO_ROTATION);

    const yearHours = this.referencePeriodHours(body, parentBody);
    if (yearHours === null) return SolarDayGenerator.write(body, null, SolarDayGenerator.NO_STAR);

    const { solarDay, solarDayType } = SolarDayGenerator.compute(
      rotation,
      yearHours,
      SolarDayGenerator.isRetrograde(body)
    );

    return SolarDayGenerator.write(body, solarDay, solarDayType);
  }

  static write(body, solarDay, solarDayType) {
    body.solarDay = solarDay;
    body.solarDayType = solarDayType;
    return body;
  }

  // Every body one star holds, moons included. Stars themselves are skipped: a secondary
  // is reached through solarSystem.stars, where it carries its own bodies.
  applyToStar(star) {
    for (const body of star.stellarObjects ?? []) {
      if (body.orbitType <= ORBIT_TYPES.COMPANION) continue;
      this.apply(body);
      for (const moon of body.moons ?? []) this.apply(moon, body);
    }
  }

  applyToSystem(solarSystem) {
    for (const star of solarSystem.stars) this.applyToStar(star);
  }
}

module.exports = SolarDayGenerator;
