const {
  determineDataKey,
  ORBIT_TYPES,
  computeBaseline,
  SOL_DIAMETER,
  orbitToAU,
  auToOrbit,
  StarColour,
  STELLAR_TYPES,
  isAnomaly,
  isBrownDwarf,
} = require('../utils');
const { MINIMUM_ALLOWABLE_ORBIT } = require('./index');
const { twoD6 } = require('../dice');
const { StarAgeGenerator } = require('./StarAgeGenerator');
const starMass = require('./starMass');
const starDiameter = require('./starDiameter');
const starTemperature = require('./starTemperature');
const computeBaselineOrbitNumber = require('./computeBaselineOrbitNumber');
const StellarObject = require('../stellarObject');

class Star extends StellarObject {
  // Luminosity classes the book treats as giants and supergiants. Class IV subgiants are
  // deliberately excluded - both WBH rules that use this set name Ia, Ib, II and III only.
  static GIANT_CLASSES = ['Ia', 'Ib', 'II', 'III'];

  constructor(classification, orbitType) {
    super();
    this.stellarClass = classification.stellarClass;
    this.stellarType = classification.stellarType;
    this.isProtostar = classification.isProtostar;
    this.subtype = classification.subtype;

    this.totalObjects = 0;
    this.orbitType = orbitType;

    this.mass = starMass(this);
    if (this.stellarType === 'BD') {
      if (this.mass >= 0.08) {
        this.stellarType = 'L';
        this.subtype = 0;
      } else if (this.mass >= 0.06) {
        this.stellarType = 'L';
        this.subtype = 5;
      } else if (this.mass >= 0.05) {
        this.stellarType = 'T';
        this.subtype = 0;
      } else if (this.mass >= 0.04) {
        this.stellarType = 'T';
        this.subtype = 5;
      } else if (this.mass >= 0.025) {
        this.stellarType = 'Y';
        this.subtype = 0;
      } else {
        this.stellarType = 'Y';
        this.subtype = 5;
      }
    }

    try {
      this.diameter = starDiameter(this);
    } catch (e) {
      console.log(JSON.stringify(classification, null, 2));
      throw e;
    }

    this.temperature = starTemperature(this);

    // WBH 20-22
    this.age = new StarAgeGenerator().generate(this);

    this.colour = StarColour[this.stellarType];
    if (this.colour === undefined) this.colour = null;

    // Eccentricity is left at the 0 StellarObject sets. WBH 27 needs the Orbit# and the
    // number of stars orbited to roll it, and neither is known here, so the generator that
    // places this star fills it in (see starEccentricity). A primary keeps 0.

    this.companion = null;
    this.orbit = 0;
    this.period = 0;
    this.baseline = 0;

    this.totalObjects = 0;
    this.emptyOrbits = 0;
    this.spread = 1;

    this.availableOrbits = [];
    this.stellarObjects = [];
    this.occupiedOrbits = [];
    this.orbitSequence = '';
  }

  get minimumOrbit() {
    if (this.availableOrbits.length > 0) return this.availableOrbits[0][0];
    else return null;
  }

  get isAnomaly() {
    return [
      STELLAR_TYPES.Anomaly,
      STELLAR_TYPES.BlackHole,
      STELLAR_TYPES.BrownDwarf,
      'L',
      'T',
      'Y',
      STELLAR_TYPES.Nebula,
      STELLAR_TYPES.NeutronStar,
      STELLAR_TYPES.Protostar,
      STELLAR_TYPES.Pulsar,
      STELLAR_TYPES.StarCluster,
      STELLAR_TYPES.WhiteDwarf,
    ].includes(this.stellarType);
  }

  get dataKey() {
    return determineDataKey(this.stellarType, this.subtype);
  }

  get isCompanion() {
    return this.orbitType === ORBIT_TYPES.COMPANION;
  }

  get isGiant() {
    return Star.GIANT_CLASSES.includes(this.stellarClass);
  }

  // WBH 23, Multiple Stars Presence: "Stars of class Ia, Ib, II and III cannot have Close
  // secondary stars." Their Near and Far secondaries are unaffected.
  get allowsCloseSecondary() {
    return !this.isGiant;
  }

  // WBH 30 - the stars a body at `orbit` actually circles: this star, its companion, and
  // any stars already placed inside that orbit along with their own companions. This is
  // the 'orbits around' column of the book's star period table, and the same set the
  // eccentricity DM for "each star an object directly orbits beyond the first" counts.
  interiorStars(orbit) {
    const stars = [this];
    if (this.companion) stars.push(this.companion);

    for (const body of this.stellarObjects) {
      if (body.orbitType >= ORBIT_TYPES.GAS_GIANT) continue;
      if (body.orbit >= orbit) continue;
      stars.push(body);
      if (body.companion) stars.push(body.companion);
    }

    return stars;
  }

  // WBH 39 - the Minimum Allowable Orbit# table, with no companion adjustment applied.
  // Use this when attaching a companion, as minimumAllowableOrbit reads this.companion.
  get tableMinimumAllowableOrbit() {
    if (this.stellarType === STELLAR_TYPES.WhiteDwarf) return 0;
    else if (this.stellarType === STELLAR_TYPES.NeutronStar) return 0.001;
    else if (isAnomaly(this.stellarType) && !isBrownDwarf(this.stellarType)) return 0.0;
    else return MINIMUM_ALLOWABLE_ORBIT[this.dataKey][this.stellarClass];
  }

  // WBH 38 rule 2 - orbits around a star and its companion are circumbinary. Any Orbit#
  // below 0.50 plus the companion's eccentricity is unavailable, and for stars with an MAO
  // greater than 0.2 the MAO is added to that unavailable range.
  get minimumAllowableOrbit() {
    const mao = this.tableMinimumAllowableOrbit;
    if (!this.companion) return mao;

    const blocked = 0.5 + this.companion.eccentricity;
    if (mao > 0.2) return blocked + mao;
    else return blocked;
  }

  // WBH 30 - Period (years) = sqrt(AU^3 / (M + m)), where M is the combined mass of every
  // star inside the orbit and m the mass of the orbiting body itself. Planets and belts
  // carry their mass in Earth masses rather than solar, so only a star contributes m.
  addStellarObject(item) {
    let mass = this.interiorStars(item.orbit).reduce((total, star) => total + star.mass, 0);
    if (item.orbitType < ORBIT_TYPES.GAS_GIANT) mass += item.mass;

    let i = 0;
    while (i < this.stellarObjects.length && this.stellarObjects[i].orbit < item.orbit) i++;
    this.stellarObjects.splice(i, 0, item);

    item.period = Math.sqrt(orbitToAU(item.orbit) ** 3 / mass) * 365.25;
  }

  get luminosity() {
    return this.diameter ** 2 * (this.temperature / 5772) ** 4;
  }

  get totalLuminosity() {
    let l = this.luminosity;
    if (this.companion) l += this.companion.luminosity;
    return l;
  }

  get hzco() {
    let luminosity = this.luminosity;
    if (this.companion) luminosity += this.companion.luminosity;
    const d = Math.sqrt(luminosity);
    return auToOrbit(d);
  }

  get jumpShadow() {
    return 100 * this.diameter * SOL_DIAMETER;
  }

  get totalOrbits() {
    let orbits = 0;
    for (const o of this.availableOrbits) orbits += o[1] - o[0];
    if (orbits > 0 && !this.companion) orbits += 1;
    return Math.trunc(orbits);
  }

  debugOrbits() {
    let orbits = 0;
    for (const o of this.availableOrbits) {
      console.log(o);
      orbits += o[1] - o[0];
    }
    if (orbits > 0 && !this.companion) orbits += 1;
    return Math.trunc(orbits);
  }

  orbitValid(orbit) {
    if (this.availableOrbits.length === 0) return false;
    for (const range of this.availableOrbits)
      if (range[0] <= orbit && range[1] >= orbit) return true;
    return orbit > this.availableOrbits.at(-1)[1];
  }

  assignOrbits(primary, maxSpread = null, secondaryStars = 0) {
    this.baseline = computeBaseline(this, secondaryStars);
    if (this.availableOrbits.length === 0) return;

    let baselineOrbitNumber = computeBaselineOrbitNumber(this);

    this.emptyOrbits = Math.max(0, twoD6() - 9);

    this.spread = (baselineOrbitNumber - this.minimumAllowableOrbit) / Math.max(1, this.baseline);

    if (this.spread <= 0) this.spread = this.minimumAllowableOrbit / Math.max(1, this.baseline);

    if (Number.isFinite(this.hzco) && this.hzco > this.minimumAllowableOrbit) {
      const minSpreadForHZ =
        (this.hzco - this.minimumAllowableOrbit) /
        Math.max(1, this.totalObjects + this.emptyOrbits - 1);
      if (this.spread < minSpreadForHZ) this.spread = minSpreadForHZ;
    }

    const possibleOrbits = this.availableOrbits.reduce((orbits, range) => {
      return orbits + range[1] - range[0];
    }, 0);

    // if (this.spread * (this.totalObjects + this.emptyOrbits) > 20)
    if (this.spread * (this.totalObjects + this.emptyOrbits) > possibleOrbits)
      if (this.orbit === 0) this.spread = possibleOrbits / (this.totalObjects + this.emptyOrbits);
      else this.spread = possibleOrbits / (this.totalObjects + this.emptyOrbits + 1);

    if (maxSpread !== null && this.spread > maxSpread) this.spread = maxSpread;

    this.markOccupiedOrbits();
  }

  // WBH 45 - the baseline number is "the sequence number of the planetary object closest
  // to the HZCO", so the slot sitting nearest the habitable zone centre holds a world and
  // is never handed out as an empty orbit. Null when the star has no slots at all.
  get habitableZoneOrbitIndex() {
    if (this.occupiedOrbits.length === 0) return null;
    if (!Number.isFinite(this.hzco)) return null;

    let best = 0;
    for (let i = 1; i < this.occupiedOrbits.length; i++)
      if (
        Math.abs(this.occupiedOrbits[i] - this.hzco) <
        Math.abs(this.occupiedOrbits[best] - this.hzco)
      )
        best = i;

    return best;
  }

  nextAvailableOrbit(orbit) {
    const dr = twoD6();
    let orbitOffet = this.spread + ((dr - 7) * this.spread) / 10;
    for (const range of this.availableOrbits)
      if (range[0] >= orbit) {
        return Math.max(range[0], range[0] + orbitOffet);
      } else if (range[0] <= orbit && range[1] >= orbit) {
        return orbit + orbitOffet;
      }
    return orbit + orbitOffet;
  }

  markOccupiedOrbits() {
    let orbit = this.minimumAllowableOrbit + this.spread + ((twoD6() - 7) * this.spread) / 10;
    this.occupiedOrbits.push(orbit);
    for (let i = 1; i < this.totalObjects + this.emptyOrbits; i++) {
      orbit = this.nextAvailableOrbit(orbit);
      this.occupiedOrbits.push(orbit);
    }
  }

  orbitAdjacentToUnavailabilityZone(orbit) {
    if (this.availableOrbits.length === 0) return false;

    if (this.availableOrbits[0][1] - this.spread < orbit) return true;

    for (let i = 1; i < this.availableOrbits.length; i++) {
      if (this.availableOrbits[i][0] - this.spread < orbit) return true;
      if (this.availableOrbits[i][1] + this.spread > orbit) return true;
    }
    return false;
  }

  orbitAdjacentToOuterMostUnavailability(orbit) {
    if (this.availableOrbits.length === 0) return false;

    for (const so of this.stellarObjects)
      if (so.orbitType === ORBIT_TYPES.FAR)
        return this.availableOrbits[this.availableOrbits.length - 1][1] + this.spread > orbit;

    return false;
  }

  resetNonStarBodies(totalObjects, maxSpread = null, secondaryStars = 0) {
    this.totalObjects = totalObjects;
    for (let i = this.stellarObjects.length - 1; i >= 0; i--)
      if (this.stellarObjects[i].orbitType >= 10) this.stellarObjects.splice(i, 1);
    this.occupiedOrbits = [];
    this.assignOrbits(null, maxSpread, secondaryStars);
  }

  nextOrbit(body, orbitIndex) {
    if (body.orbit) {
      if (body.orbit === 'outer') {
        while (this.occupiedOrbits[orbitIndex] <= this.hzco + 1) orbitIndex++;
      } else if (body.orbit === 'inner') {
        while (this.occupiedOrbits[orbitIndex + 1] < this.hzco - 1) orbitIndex++;
      } else if (body.orbit === 'warm') {
        while (this.occupiedOrbits[orbitIndex] < this.hzco - 1) orbitIndex++;
      } else if (body.orbit === 'cold') {
        while (this.occupiedOrbits[orbitIndex + 1] < this.hzco + 1) orbitIndex++;
      } else if (body.orbit === 'habitable') {
        while (this.occupiedOrbits[orbitIndex + 1] < this.hzco + 1) orbitIndex++;
      } else if (body.orbit === 'hzco') {
        while (
          orbitIndex + 1 < this.occupiedOrbits.length &&
          Math.abs(this.occupiedOrbits[orbitIndex + 1] - this.hzco) <
            Math.abs(this.occupiedOrbits[orbitIndex] - this.hzco)
        ) orbitIndex++;
      } else {
        throw `Invalid orbit specified: ${body.orbit}`;
      }
    } else orbitIndex++;

    return orbitIndex;
  }
}

module.exports = Star;
