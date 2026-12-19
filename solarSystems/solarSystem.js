const {
  ORBIT_TYPES,
  shuffleArray,
  eccentricity,
  determineHydrographics,
  meanTemperature,
  axialTilt,
  calculateDistance,
  travelTime,
  STELLAR_TYPES,
  AU,
  isBrownDwarf,
} = require('../utils');
const bodyEccentricity = require('../utils/bodyEccentricity');
const starsOrbited = require('../utils/starsOrbited');
const { twoD6, d6, d10, randomInt } = require('../dice');
const {
  PlanetoidBelt,
  determineBeltComposition,
  determineBeltBulk,
  determineBeltResourceRating,
  addSignificantBodies,
} = require('../planetoidBelts');
const Star = require('../stars/star');
const OrbitSequenceAssigner = require('../stars/OrbitSequenceAssigner');
const biomass = require('../utils/assignBiomass');
const resourceRating = require('../utils/resourceRating');
const habitabilityRating = require('../utils/habitabilityRating');
const { starColour } = require('../utils/starColours');
const assignAtmosphere = require('../atmosphere/assignAtmosphere');
const assignMoonSocialCharacteristics = require('../moons/assignMoonSocialCharacteristics');
const assignMoons = require('../moons/assignMoons');
const terrestrialWorldSize = require('../terrestrialPlanet/terrestrialWorldSize');
const TerrestrialPlanet = require('../terrestrialPlanet/terrestrialPlanet');
const terrestrialComposition = require('../terrestrialPlanet/terrestrialComposition');
const terrestrialDensity = require('../terrestrialPlanet/terrestrialDensity');

const superEarthWorldSize = require('../terrestrialPlanet/superEarthWorldSize');
const assignPhysicalCharacteristics = require('../terrestrialPlanet/assignPhysicalCharacteristics');
const assignSocialCharacteristics = require('../terrestrialPlanet/assignSocialCharacteristics');
const { rollGovernmentCode } = require('../government/rollGovernmentCode');
const summaryBlock = require('../stars/summaryBlock');
const { determineStarport, determineBases } = require('../terrestrialPlanet/assignStarport');
const PopulationGenerator = require('../population/PopulationGenerator');
const TechLevelGenerator = require('../techLevel/TechLevelGenerator');
const { applyPopulationDetails } = require('../population/applyPopulationDetails');
const systemDensity = require('../utils/systemDensity');
const { assignTradeCodes } = require('../economics/assignTradeCodes');
const assignTidalLock = require('../tidalLock/assignTidalLock');
const StellarTidalLockingPolicy = require('../tidalLock/StellarTidalLockingPolicy');
const calcRotation = require('../utils/calcRotation');
const SolarDayGenerator = require('../solarDay/SolarDayGenerator');
const ClimateGenerator = require('../climate/ClimateGenerator');

const { GasGiant } = require('../gasGiants/gasGiant');
const { GasGiantGenerator } = require('../gasGiants/GasGiantGenerator');
const { orbitPosition, recalculateSystemOrbitPositions } = require('../utils/orbitPosition');

const Random = require('random-js').Random;
const r = new Random();

class SolarSystem {
  constructor(name) {
    this.stars = [];
    this.gasGiants = 0;
    this.planetoidBelts = 0;
    this.terrestrialPlanets = 0;
    this.sector = null;
    this.coordinates = null;
    this.remainingOrbits = [];
    this.name = name ? name : '';
    this.scanPoints = 0;
    this._mainWorld = null;
    this.bases = [];
    this.basesFromDefinition = false;
    this.remarks = '';
    this.surveyIndex = 0;
    this.allegiance = null;
    this.buildLog = [];
    this.mainFromDefinition = null;
    this.mainWorldType = null;
    this.uwp = null;
    this._mainWorldHostGG = null;
    this.sophontCheck = 'standard';
    this.limitedMainWorldEccentricity = false;
    this.stellarTidalLocking = StellarTidalLockingPolicy.UNRESTRICTED;
  }

  // True when the caller pinned the main world, so it is known before any body is rolled
  // for tidal locking rather than chosen from the finished bodies.
  hasExplicitMainWorld() {
    return this._mainWorld !== null;
  }

  get x() {
    if (!this.coordinates) return null;
    return parseInt(this.coordinates.substring(0, 2), 10);
  }

  get y() {
    if (!this.coordinates) return null;
    return parseInt(this.coordinates.substring(2, 4), 10);
  }

  onlyBrownDwarfs() {
    return isBrownDwarf(this.primaryStar.stellarType);
  }

  hasNonDwarfStar() {
    return this.stars.some((star) => {
      if (!isBrownDwarf(star.stellarType) && star.stellarType !== STELLAR_TYPES.WhiteDwarf)
        return true;
      return (
        star.companion &&
        !isBrownDwarf(star.companion.stellarType) &&
        star.companion.stellarType !== STELLAR_TYPES.WhiteDwarf
      );
    });
  }

  systemLuminosity() {
    return this.stars.reduce((total, star) => total + star.totalLuminosity, 0);
  }

  assignSurveyIndex(si) {
    if (si) this.surveyIndex = si;
    else {
      if (this.onlyBrownDwarfs()) this.surveyIndex = 0;
      else if (this.hasNonDwarfStar()) this.surveyIndex = 3;
      else this.surveyIndex = this.systemLuminosity() >= 0.01 ? 2 : 1;
    }
  }

  calculateScanPoints() {
    if (this.scanPoints === 0) this.scanPoints = d6() + d6();

    return this.scanPoints;
  }

  get totalObjects() {
    return this.gasGiants + this.planetoidBelts + this.terrestrialPlanets;
  }

  addPrimary(star) {
    if (this.stars.length === 0) this.stars.push(star);
    else this.stars[0] = star;
  }

  addStar(star) {
    this.stars.push(star);
    this.primaryStar.addStellarObject(star);
    if (
      star.isAnomaly &&
      !isBrownDwarf(star.stellarType) &&
      star.stellarType !== STELLAR_TYPES.WhiteDwarf
    )
      this.remarks = '{Anomaly}';
  }

  get primaryStar() {
    return this.stars[0];
  }

  starString(star) {
    if (star.isAnomaly) return star.stellarType;
    else return `${star.stellarType}${star.subtype} ${star.stellarClass}`;
  }

  starsString() {
    let s = [];
    for (const star of this.stars) {
      let t = this.starString(star);
      if (star.companion) t += ` (${this.starString(star.companion)})`;
      s.push(t);
    }
    return s.join(', ');
  }

  // WBH 20 - "In most cases, the Primary star determines the system's age."
  get systemAge() {
    return this.primaryStar ? this.primaryStar.age : undefined;
  }

  // Every star in the system, companions included. Feeds the WBH 37 body-quantity DMs,
  // which count companions towards the system's star total.
  get starCount() {
    let count = 0;
    for (const star of this.stars) {
      count++;
      if (star.companion) count++;
    }
    return count;
  }

  determineAvailableOrbits() {
    let maxOrbit;
    let minOrbit;
    const primary = this.primaryStar;
    if (primary.stellarType !== 'D') {
      // minimumAllowableOrbit already folds in the companion blocking rule (WBH 38 rule 2).
      minOrbit = primary.minimumAllowableOrbit;

      primary.availableOrbits = [];
      if (this.stars.length > 1)
        for (let i = 1; i < this.stars.length; i++) {
          const star = this.stars[i];
          let eccMod = star.eccentricity > 0.2 ? 1 : 0;
          if (
            (star.orbitType === ORBIT_TYPES.NEAR || star.orbitType === ORBIT_TYPES.CLOSE) &&
            star.eccentricity > 0.5
          )
            eccMod++;
          maxOrbit = star.orbit - 1.0 - eccMod;
          if (maxOrbit < minOrbit) minOrbit = star.orbit + 1.0 + eccMod;
          else {
            primary.availableOrbits.push([minOrbit, maxOrbit]);
            minOrbit = star.orbit + 1.0 + eccMod;
          }
        }

      primary.availableOrbits.push([minOrbit, 20]);
    }

    for (let i = 1; i < this.stars.length; i++) {
      const star = this.stars[i];
      if (star.stellarType === 'D') continue;
      let minOrbit = star.minimumAllowableOrbit;

      maxOrbit = star.orbit - 3.0;
      if (i < this.stars.length - 1 && this.stars[i + 1].orbitType - star.orbitType === 1)
        maxOrbit -= 1;
      else if (i > 0 && star.orbitType - this.stars[i - 1].orbitType === 1) maxOrbit -= 1;

      if (maxOrbit > minOrbit) star.availableOrbits.push([minOrbit, maxOrbit]);
    }
  }

  get totalOrbits() {
    let totalOrbits = 0;
    for (const star of this.stars) totalOrbits += star.totalOrbits;
    return totalOrbits;
  }

  pickStar() {
    if (isNaN(this.totalOrbits)) return null;

    try {
      let roll = r.integer(1, this.totalOrbits);
      for (const star of this.stars) {
        roll -= star.totalOrbits;
        if (roll <= 0) return star;
      }
      return null;
    } catch (e) {
      console.log(e);
      console.log(this.totalOrbits);
      console.log(this.coordinates);
    }
  }

  distributeObjects() {
    for (let i = 0; i < this.totalObjects; i++) {
      const star = this.pickStar();
      if (star) star.totalObjects++;
    }
  }

  addPlanetoidBelt(star, orbit_index, uwp = null) {
    const pb = new PlanetoidBelt(null, uwp);
    pb.setOrbit(star, star.occupiedOrbits[orbit_index]);
    pb.span = (star.spread * twoD6()) / 10;
    determineBeltComposition(star, pb);
    determineBeltBulk(star, pb);
    determineBeltResourceRating(star, pb);
    addSignificantBodies(star, pb);
    star.addStellarObject(pb);
    return pb;
  }

  addTerrestrialPlanet({ star, orbitIndex, orbit, size, uwp }) {
    if (!size) size = terrestrialWorldSize();
    if (orbitIndex !== undefined) orbit = star.occupiedOrbits[orbitIndex];
    const p = new TerrestrialPlanet(size, orbit, uwp);
    p.setOrbit(star, orbit);

    assignPhysicalCharacteristics(star, p, this.systemAge);
    star.addStellarObject(p);
    return p;
  }

  // WBH 55 - the sizing rolls live in GasGiantGenerator; this method places the result.
  addGasGiant({ star, orbitIndex, size }) {
    const gg = new GasGiantGenerator().generate({
      size,
      primaryStar: this.primaryStar,
      spread: star.spread,
    });

    const orbit = star.occupiedOrbits[orbitIndex];
    gg.setOrbit(star, orbit);
    // WBH 27 - read the interior stars before the gas giant joins them, so it is not
    // counted among the stars it orbits.
    gg.eccentricity = bodyEccentricity({
      starsOrbited: starsOrbited(star, orbit),
      orbit,
      systemAge: this.systemAge,
    });
    gg.axialTilt = axialTilt();
    star.addStellarObject(gg);
    return gg;
  }

  assignMainWorld(orbits) {
    const mainworld = this.mainFromDefinition;
    if (!mainworld) return null;

    if (!orbits.length) return null;

    let i = null;
    let lastDiff;
    switch (typeof mainworld.orbit) {
      case 'number': {
        // findIndex returns -1 when the requested orbit is not among those available;
        // normalise that to null so the fallback below picks an orbit that does exist.
        const found = orbits.findIndex((item) => item[1] === mainworld.orbit - 1);
        i = found === -1 ? null : found;
        break;
      }
      case 'string':
        switch (mainworld.orbit.toLowerCase()) {
          case 'hzco':
            lastDiff = 99999;
            for (const orbit of orbits) {
              const star = orbit[0];
              const orbitIndex = orbit[1];
              const orbitNumber = star.occupiedOrbits[orbitIndex];
              const diff = Math.abs(orbitNumber - star.hzco);
              if (diff < lastDiff) {
                lastDiff = diff;
                i = orbits.indexOf(orbit);
              }
            }
            break;
          case 'habitable':
            for (const orbit of orbits) {
              const star = orbit[0];
              const orbitIndex = orbit[1];
              const orbitNumber = star.occupiedOrbits[orbitIndex];
              const diff = Math.abs(orbitNumber - star.hzco);
              if (diff < 1) {
                i = orbits.indexOf(orbit);
                break;
              }
            }
            break;
          case 'outer': {
            let bestOuterI = null;
            let bestOuterOrbit = -Infinity;
            for (const orbit of orbits) {
              const star = orbit[0];
              const orbitIndex = orbit[1];
              const orbitNumber = star.occupiedOrbits[orbitIndex];
              const diff = orbitNumber - star.hzco;
              if (diff > 1) {
                i = orbits.indexOf(orbit);
                break;
              }
              if (orbitNumber > bestOuterOrbit) {
                bestOuterOrbit = orbitNumber;
                bestOuterI = orbits.indexOf(orbit);
              }
            }
            if (i === null) i = bestOuterI;
            break;
          }
          case 'inner':
            for (const orbit of orbits) {
              const star = orbit[0];
              const orbitIndex = orbit[1];
              const orbitNumber = star.occupiedOrbits[orbitIndex];
              const diff = orbitNumber - star.hzco;
              if (diff < -1) {
                i = orbits.indexOf(orbit);
                break;
              }
            }
            break;
          case 'cold':
            lastDiff = 0;
            for (const orbit of orbits) {
              const star = orbit[0];
              const orbitIndex = orbit[1];
              const orbitNumber = star.occupiedOrbits[orbitIndex];
              const diff = orbitNumber - star.hzco;
              if (diff > 0 && diff < 1 && diff > lastDiff) {
                lastDiff = diff;
                i = orbits.indexOf(orbit);
              }
            }
            break;
          case 'warm':
            lastDiff = 9999;
            for (const orbit of orbits) {
              const star = orbit[0];
              const orbitIndex = orbit[1];
              const orbitNumber = star.occupiedOrbits[orbitIndex];
              const diff = orbitNumber - star.hzco;
              if (diff < 0 && diff > -1 && diff < lastDiff) {
                lastDiff = diff;
                i = orbits.indexOf(orbit);
              }
            }
            break;
        }
        break;
      case 'undefined':
        break;
    }

    // Nothing above settled on an orbit, so take one at random.
    if (i === null) i = randomInt(0, orbits.length - 1);

    const star = orbits[i][0];
    const orbitIndex = orbits[i][1];

    if (mainworld.moon) {
      const gg = this.addGasGiant({ star, orbitIndex });
      gg.isMainWorldHost = true;
      this._mainWorldHostGG = gg;
      orbits.splice(i, 1);
      return 'moon';
    }

    let mainType;
    let mainBody;
    const planetoidBeltPattern = /^.000...-./;
    if (planetoidBeltPattern.test(mainworld.uwp)) {
      mainType = 'planetoidBelt';
      mainBody = this.addPlanetoidBelt(star, orbitIndex, mainworld.uwp);
    } else {
      mainBody = this.addTerrestrialPlanet({ star, orbitIndex, uwp: mainworld.uwp });
      mainType = 'terrestrialPlanet';
    }
    if (mainType !== 'moon') {
      mainBody.name = mainworld.name || null;
      mainBody.populationDigit = mainworld.populationDigit ?? null;
      if (mainworld.eccentricity !== undefined) {
        mainBody.eccentricity = mainworld.eccentricity;
        mainBody.eccentricityFromDefinition = true;
      }
      this._mainWorld = mainBody;
      orbits.splice(i, 1);
    }
    return mainType;
  }

  buildListOfAvailableOrbits() {
    // WBH 45 - every other star in the system is a secondary and costs the baseline DM-1.
    for (const star of this.stars)
      star.assignOrbits(this.primaryStar, null, this.stars.length - 1);

    let allOrbits = [];
    for (const star of this.stars) {
      let starOrbits = [...Array(star.occupiedOrbits.length).keys()].map((x) => [star, x]);

      // WBH 45 - keep the slot nearest the HZCO out of the empty-orbit draw, so the
      // baseline orbit the system was built around still holds a world. Only when there
      // is a spare slot to empty instead.
      const hzIndex = star.habitableZoneOrbitIndex;
      let hzOrbit = null;
      if (star.emptyOrbits > 0 && hzIndex !== null && starOrbits.length > star.emptyOrbits) {
        hzOrbit = starOrbits[hzIndex];
        starOrbits.splice(hzIndex, 1);
      }

      shuffleArray(starOrbits);
      for (let i = 0; i < star.emptyOrbits; i++) starOrbits.pop();
      if (hzOrbit) starOrbits.push(hzOrbit);

      allOrbits = allOrbits.concat(starOrbits);
    }
    shuffleArray(allOrbits);
    return allOrbits;
  }

  assignFromDensity(density) {
    let bodies = systemDensity(density);
    let log = `bodiesFromDensity: ${bodies} ${density}`;

    bodies -= this.gasGiants + this.planetoidBelts + this.terrestrialPlanets;
    log += `, after counts ${bodies}`;

    const events = [];

    while (bodies > 0) {
      const r = randomInt(1, 100);

      let added = 'terrestrialPlanet';

      if (r < 15) {
        if (this.planetoidBelts < 3) {
          this.planetoidBelts++;
          added = 'planetoidBelt';
        } else {
          this.terrestrialPlanets++;
          added = 'terrestrialPlanet';
        }
      } else if (r < 45) {
        if (this.gasGiants < 3) {
          this.gasGiants++;
          added = 'gasGiant';
        } else {
          this.terrestrialPlanets++;
          added = 'terrestrialPlanet';
        }
      } else {
        this.terrestrialPlanets++;
        added = 'terrestrialPlanet';
      }

      events.push({ roll: r, added });
      bodies--;
    }

    this.buildLog.push({
      assignFromDensity: {
        summary: log,
        events,
      },
    });
  }

  assignOrbits() {
    let allOrbits = this.buildListOfAvailableOrbits();

    this.mainWorldType = this.assignMainWorld(allOrbits);

    let start = this.mainWorldType === 'gasGiant' || this.mainWorldType === 'moon' ? 1 : 0;
    for (let i = start; i < this.gasGiants; i++) {
      const p = allOrbits.pop();
      if (p === undefined) {
        break;
      } else this.addGasGiant({ star: p[0], orbitIndex: p[1] });
    }

    // Skip one belt if main world is a belt (it will be created via assignMainWorld)
    start = this.mainWorldType === 'planetoidBelt' ? 1 : 0;
    for (let i = start; i < this.planetoidBelts; i++) {
      const p = allOrbits.pop();
      if (p === undefined) {
        break;
      } else this.addPlanetoidBelt(p[0], p[1]);
    }

    // Skip one terrestrial if main world is terrestrial
    start = this.mainWorldType === 'terrestrialPlanet' ? 1 : 0;
    for (let i = start; i < this.terrestrialPlanets; i++) {
      const p = allOrbits.pop();
      if (p === undefined) {
        break;
      } else {
        let uwp = null;
        const star = p[0];
        const orbitIndex = p[1];
        this.addTerrestrialPlanet({ star, orbitIndex, uwp });
      }
    }

    this.remainingOrbits = allOrbits;
  }

  addMoons() {
    for (const star of this.stars) assignMoons(star);
  }

  resolveMainWorldMoon() {
    if (this.mainWorldType !== 'moon' || !this._mainWorldHostGG) return;

    const gg = this._mainWorldHostGG;
    const uwp = this.mainFromDefinition?.uwp;
    const candidates = uwp ? gg.moons : gg.moons.filter((m) => m.size !== 'R');
    if (candidates.length === 0) return;

    const moon = candidates[randomInt(0, candidates.length - 1)];

    if (uwp) {
      const { deconstructUWP } = require('../utils');
      const c = deconstructUWP(uwp);
      if (c) {
        moon.fromUWP = true;
        moon.size = c.size;
        moon.atmosphere.code = c.atmosphere;
        moon.hydrographics.code = c.hydrographics;
        moon.population.code = c.population;
        moon.government.code = c.government;
        moon.lawLevel.code = c.lawLevel;
        moon.starPort = c.starPort;
        moon.techLevel.code = c.techLevel;
      }
    }

    moon.name = this.mainFromDefinition?.name || this.name;
    moon.populationDigit = this.mainFromDefinition?.populationDigit ?? null;
    if (this.mainFromDefinition?.eccentricity !== undefined) {
      moon.eccentricity = this.mainFromDefinition.eccentricity;
      moon.eccentricityFromDefinition = true;
    }
    this._mainWorld = moon;
  }

  // WBH 103, Rotation Period (Day Length). Every body gets one, the significant
  // planetoids of a belt included - the Basic Rotation Rate table names their case
  // outright, "for gas giant or small body (Size 0 or S) rotation, multiply by 2
  // instead". The belt itself is a region rather than a body and has no rotation.
  setRotationPeriod() {
    const starAge = this.stars[0].age;
    for (const star of this.stars)
      for (const stellarObject of star.stellarObjects) {
        if (
          [
            ORBIT_TYPES.TERRESTRIAL,
            ORBIT_TYPES.PLANETOID_BELT_OBJECT,
            ORBIT_TYPES.GAS_GIANT,
          ].includes(stellarObject.orbitType)
        ) {
          calcRotation(stellarObject, starAge);
          for (const moon of stellarObject.moons ?? []) {
            calcRotation(moon, starAge);
          }
        }
      }
  }

  assignAtmospheres() {
    for (const star of this.stars)
      for (const stellarObject of star.stellarObjects) {
        if (
          [ORBIT_TYPES.TERRESTRIAL, ORBIT_TYPES.PLANETOID_BELT_OBJECT].includes(
            stellarObject.orbitType
          )
        ) {
          assignAtmosphere(star, stellarObject);
          stellarObject.meanTemperature = meanTemperature(star, stellarObject);
          stellarObject.hydrographics = determineHydrographics(star, stellarObject);
        }
        for (const moon of stellarObject.moons ?? []) {
          assignAtmosphere(star, moon);
          if (moon.size === 'S' || moon.size === 'R' || moon.size === 0) {
            moon.hydrographics.dryOut();
            continue;
          }
          moon.meanTemperature = meanTemperature(star, moon);
          moon.hydrographics = determineHydrographics(star, moon);
          moon.composition = terrestrialComposition(star, moon);
          moon.density = terrestrialDensity(moon.composition);
        }
      }
  }

  assignMainWorldSocialCharacteristics(populated) {
    const mainWorld = this.mainWorld;

    if (!mainWorld) return;

    if (mainWorld.fromUWP) {
      return;
    }

    mainWorld.population.code = PopulationGenerator.rollCode(mainWorld, {
      dm: populated.populationDM,
      min: populated.minPopulationCode,
      max: populated.maxPopulationCode,
    });

    mainWorld.government.code = rollGovernmentCode(mainWorld.population.code, {
      allowCaptiveGovernment: this.allowCaptiveGovernment,
      governmentTypes: this.governmentTypes,
    });

    mainWorld.lawLevel.code = Math.min(
      populated.maxLawLevel,
      Math.max(populated.minLawLevel, twoD6() - 7 + mainWorld.government.code)
    );

    mainWorld.starPort = determineStarport(mainWorld);

    TechLevelGenerator.computeTechLevel(mainWorld, {
      min: populated.minTechLevel,
      max: populated.maxTechLevel,
    });

    this.allegiance = populated.allegiance;
  }

  assignPopulationDetails() {
    const populated = [];
    for (const star of this.stars)
      for (const stellarObject of star.stellarObjects)
        for (const world of [stellarObject, ...(stellarObject.moons ?? [])])
          if (world.population?.code > 0) populated.push({ star, world });

    // WBH 193 - the main world goes first, because its importance is the ceiling for every
    // other world in the system.
    const { mainWorld } = this;
    populated.sort((a, b) => (b.world === mainWorld) - (a.world === mainWorld));

    for (const { star, world } of populated) applyPopulationDetails(star, world, this);
  }

  assignBases() {
    if (this.basesFromDefinition) return;
    this.bases = determineBases(this.mainWorld.starPort);
  }

  assignTidalLock(policy = StellarTidalLockingPolicy.unrestricted()) {
    return assignTidalLock(this.stars, policy);
  }

  // WBH 103-104 - the sunrise-to-sunrise day, derived from the rotation and the period
  // once both are final. Runs after the tidal lock stage, which is the last pass that can
  // change a rotation, and before resolveTidalLockTargets, so the lock types it reads are
  // still the ones the determination wrote.
  assignSolarDays() {
    new SolarDayGenerator().applyToSystem(this);
  }

  resolveTidalLockTargets() {
    for (const star of this.stars)
      for (const stellarObject of star.stellarObjects) {
        if (stellarObject.tidalLockTarget)
          stellarObject.tidalLockTarget = stellarObject.tidalLockTarget.orbitSequence ?? null;
        for (const moon of stellarObject.moons ?? []) {
          if (moon.tidalLockTarget)
            moon.tidalLockTarget = moon.tidalLockTarget.orbitSequence ?? null;
        }
      }
  }

  // A planetoid holds its belt as a live reference, which the orbit sequence pass groups by.
  // Serialised, that would repeat the whole belt inside every planetoid, so once the
  // sequences exist it becomes the belt's orbit sequence, as tidalLockTarget does above.
  resolveBeltReferences() {
    for (const star of this.stars)
      for (const stellarObject of star.stellarObjects)
        if (stellarObject.orbitType === ORBIT_TYPES.PLANETOID_BELT_OBJECT)
          stellarObject.belt = stellarObject.belt?.orbitSequence ?? null;
  }

  assignBiomass() {
    for (const star of this.stars)
      for (const stellarObject of star.stellarObjects)
        if (
          [
            ORBIT_TYPES.TERRESTRIAL,
            ORBIT_TYPES.GAS_GIANT,
            ORBIT_TYPES.PLANETOID_BELT_OBJECT,
          ].includes(stellarObject.orbitType)
        ) {
          if (stellarObject.orbitType !== ORBIT_TYPES.GAS_GIANT)
            biomass(star, stellarObject, this.sophontCheck);
          if (stellarObject.nativeSophont) {
            // todo: determine sophont
            assignSocialCharacteristics(star, stellarObject, {
              maxNativeSophontTechLevel: this.maxNativeSophontTechLevel,
              nativeTech: this.nativeTech,
              allowCaptiveGovernment: this.allowCaptiveGovernment,
              governmentTypes: this.governmentTypes,
            });
          }
          for (const moon of stellarObject.moons) {
            if (moon.size === 'S' || moon.size === 'R' || moon.size === 0) continue;
            biomass(star, moon, this.sophontCheck);
            if (moon.nativeSophont) {
              assignMoonSocialCharacteristics(star, moon, {
                maxNativeSophontTechLevel: this.maxNativeSophontTechLevel,
                nativeTech: this.nativeTech,
                allowCaptiveGovernment: this.allowCaptiveGovernment,
                governmentTypes: this.governmentTypes,
              });
            }
          }
        }
  }

  assignResourceRatings() {
    for (const star of this.stars)
      for (const stellarObject of star.stellarObjects)
        if (
          [ORBIT_TYPES.TERRESTRIAL, ORBIT_TYPES.PLANETOID_BELT_OBJECT].includes(
            stellarObject.orbitType
          )
        )
          stellarObject.resourceRating = resourceRating(stellarObject);
    for (const star of this.stars)
      for (const stellarObject of star.stellarObjects)
        for (const moon of stellarObject.moons ?? []) {
          if (moon.size === 'S' || moon.size === 'R' || moon.size === 0) continue;
          moon.resourceRating = resourceRating(moon);
        }
  }

  assignHabitabilityRatings() {
    for (const star of this.stars)
      for (const stellarObject of star.stellarObjects)
        if (
          [ORBIT_TYPES.TERRESTRIAL, ORBIT_TYPES.PLANETOID_BELT_OBJECT].includes(
            stellarObject.orbitType
          )
        )
          stellarObject.habitabilityRating = habitabilityRating(stellarObject);
    for (const star of this.stars)
      for (const stellarObject of star.stellarObjects)
        for (const moon of stellarObject.moons ?? []) {
          if (moon.size === 'S' || moon.size === 'R' || moon.size === 0) continue;
          moon.habitabilityRating = habitabilityRating(moon);
        }
  }

  starsSummary() {
    const summary = [];
    for (const star of this.stars) summary.push(summaryBlock(star));
    return summary;
  }

  randomStar() {
    const hasOrbits = this.stars.filter((star) => star.availableOrbits.length > 0);
    const i = r.integer(0, hasOrbits.length - 1);
    return hasOrbits[i];
  }

  get hasNativeSophont() {
    for (const star of this.stars)
      for (const stellarObject of star.stellarObjects) if (stellarObject.nativeSophont) return true;
    return false;
  }

  get hasExtinctSophont() {
    for (const star of this.stars)
      for (const stellarObject of star.stellarObjects)
        if (stellarObject.extinctSophont) return true;
    return false;
  }

  randomStarAndOrbit() {
    let star;
    let orbit;
    let count = 0;
    do {
      star = this.randomStar();
      if (!star) return [null, null];
      if (star.minimumOrbit === null)
        if (this.stars.length === 1) return [null, null];
        else continue;
      orbit = twoD6() - 2 + d10() / 10;
      if (star.minimumOrbit > 10) {
        const newO =
          r.integer(star.availableOrbits[0][0] * 10, star.availableOrbits[0][1] * 10) / 10;
        console.log(
          `high minimum orbit: ${this.sector} ${this.coordinates} ${star.minimumOrbit} ${newO}`
        );
        orbit = newO;
      } else orbit = twoD6() - 2 + d10() / 10;
      count++;
      if (count > 100) {
        console.log(JSON.stringify(this.stars, null, 2));
        throw 'bad';
      }
    } while (!star.orbitValid(orbit));
    return [star, orbit];
  }

  randomPlanet() {
    const planets = [];
    for (const star of this.stars)
      for (const object of star.stellarObjects)
        if (object.constructor.name !== 'PlanetoidBelt') planets.push([star, object]);
    return r.pick(planets);
  }

  addAnomalousPlanets() {
    let planets = twoD6() - 9;
    let star;
    let orbit;
    let original;
    while (planets > 0) {
      [star, orbit] = this.randomStarAndOrbit();
      if (star === null) {
        planets = 0;
        continue;
      }
      const roll = twoD6();
      if (roll < 12) {
        const p = this.addTerrestrialPlanet({ star: star, orbit: orbit });
        if (roll === 8) p.eccentricity = eccentricity(5);
        else p.eccentricity = eccentricity(2);

        if (roll === 9) p.inclination = d6() + 2 * 10 + d10();

        if ([10, 11].includes(roll)) p.retrograde = true;
      } else {
        [star, original] = this.randomPlanet();
        // Trojans orbit at L4/L5 (±60°) at the same orbital distance.
        // Add a tiny epsilon so both bodies have distinct orbit numbers.
        const p = this.addTerrestrialPlanet({ star: star, orbit: original.orbit + 1e-9 });
        const trojan = p.diameter > original.diameter ? original : p;
        trojan.trojanOffset = r.pick([-1, 1]) * 60;
      }
      planets--;
    }
  }

  countObjects(star) {
    let total = star.stellarObjects.length;
    if (star.companion) total += this.countObjects(star.companion);
    for (const obj of star.stellarObjects) if (obj instanceof Star) total += this.countObjects(obj);
    return total;
  }

  addLocations(star, locations) {
    // if (star.companion)
    //   locations.push(orbitPosition(star.companion, star));

    for (const obj of star.stellarObjects) {
      locations.push(orbitPosition(obj, star));
      if (obj instanceof Star) this.addLocations(obj, locations);
    }
  }

  systemMap() {
    const locations = [];
    this.addLocations(this.primaryStar, locations);

    const svg = [];
    const maxSize = Math.ceil(
      locations.reduce((m, l) => {
        return Math.max(l.radius + l.parentRadius, m);
      }, 0)
    );
    const scale = 1000 / maxSize;
    const midPoint = 1025;
    const primary = `<circle cx="${midPoint}" cy="${midPoint}" r="25" fill="${starColour(this.primaryStar)}" />`;
    svg.push('<svg width="2050" height="2050" xmlns="http://www.w3.org/2000/svg">');
    const jsize = this.primaryStar.jumpShadow * AU * scale;
    const jumpShadow = `<circle cx="${midPoint}" cy="${midPoint}" r="${jsize}" fill="#DDDDDD" />`;
    svg.push(jumpShadow);
    svg.push(primary);
    for (const l of locations) {
      let size = 10;
      let colour;
      if (l.stellarObject.orbitType <= ORBIT_TYPES.COMPANION) {
        size = 20;
        colour = starColour(l.stellarObject);
      } else if (l.stellarObject.orbitType === ORBIT_TYPES.GAS_GIANT) {
        if (l.stellarObject.code === 'GS') size = 15;
        else if (l.stellarObject.code === 'GM') size = 17;
        else size = 19;
        colour = 'purple';
      } else if (l.stellarObject.orbitType === ORBIT_TYPES.PLANETOID_BELT) {
        size = 0;
        colour = 'black';
      } else if (l.stellarObject.orbitType === ORBIT_TYPES.PLANETOID_BELT_OBJECT) {
        if (l.stellarObject.size === 'S' || l.stellarObject.size === 'R') size = 2;
        else size = 3 + l.stellarObject.size;
        colour = 'grey';
      } else {
        size = 3 + l.stellarObject.size;
        if (l.stellarObject.hydrographics.code === 0) colour = '#933A16';
        else colour = `hsl(210, ${parseInt(l.stellarObject.hydrographics.code) * 10}%, 50%)`;
      }

      if (size !== 0) {
        const circle = `<circle cx="${midPoint + l.x * scale}" cy="${midPoint + l.y * scale}" r="${size}" fill="${colour}" />`;
        svg.push(circle);
      }
      const strokeWidth = size === 0 ? 3 : l.habitableZone ? 2 : 1;
      const strokeColour = l.habitableZone ? '#008800' : 'grey';
      const orbit = `<circle cx="${midPoint + l.orbitCentreX * scale}" cy="${midPoint + l.orbitCentreY * scale}" r="${l.radius * scale}" fill="none" stroke="${strokeColour}" stroke-width="${strokeWidth}" stroke-dasharray="9, 15"/>`;
      svg.push(orbit);
    }
    svg.push('</svg>');
    return svg.join('\n');
  }

  travelGrid() {
    let totalObjects = this.countObjects(this.primaryStar);
    const distances = new Array(totalObjects);
    for (let i = 0; i < totalObjects; i++) distances[i] = new Array(totalObjects);

    const locations = [];
    this.addLocations(this.primaryStar, locations);

    for (let i = 0; i < totalObjects; i++)
      for (let j = 0; j < totalObjects; j++) {
        if (i === j)
          distances[i][j] = {
            distance: 0,
          };
        else
          distances[i][j] = {
            distance: calculateDistance(
              locations[i].x,
              locations[i].y,
              locations[j].x,
              locations[i].y
            ),
          };
      }
    let grid = '<table><thead><tr><th></th>';
    for (const i in locations) {
      const obj = locations[i].stellarObject;
      if (
        (obj.constructor.name !== 'TerrestrialPlanet' || obj.size !== 'S') &&
        !(obj instanceof Star)
      )
        grid += `<th>${obj.orbitSequence}</th>`;
    }
    grid += '</tr></thead><tbody>';
    for (let i = 0; i < totalObjects; i++) {
      const obj = locations[i].stellarObject;
      if (
        (obj.constructor.name !== 'TerrestrialPlanet' || obj.size !== 'S') &&
        !(obj instanceof Star)
      ) {
        grid += `<tr><th>${obj.orbitSequence}</th>`;
        for (let j = 0; j < totalObjects; j++) {
          const target = locations[j].stellarObject;
          if (
            (target.constructor.name !== 'TerrestrialPlanet' || target.size !== 'S') &&
            !(target instanceof Star)
          ) {
            grid += '<td>';
            if (distances[i][j].distance !== 0) grid += travelTime(distances[i][j].distance, 4);
            grid += '</td>';
          }
        }
        grid += '</tr>';
      }
    }
    grid += '</tbody></table>';
    return grid;
  }

  preassignedBody({ star, body, orbitIndex }) {
    const planetoidBelt = /^.000...-./;
    let newBody;
    if (!body.uwp) return;
    const typeName = body.uwp.toLowerCase();
    if (planetoidBelt.test(body.uwp)) {
      newBody = this.addPlanetoidBelt(star, orbitIndex, body.uwp);
      this.planetoidBelts++;
    } else if (typeName === 'planetoid belt') {
      newBody = this.addPlanetoidBelt(star, orbitIndex);
      this.planetoidBelts++;
    } else if (typeName === 'small gas giant') {
      this.gasGiants++;
      newBody = this.addGasGiant({ star: star, orbitIndex: orbitIndex, size: 'GS' });
    } else if (typeName === 'gas giant' || typeName === 'medium gas giant') {
      this.gasGiants++;
      newBody = this.addGasGiant({ star: star, orbitIndex: orbitIndex, size: 'GM' });
    } else if (typeName === 'large gas giant') {
      this.gasGiants++;
      newBody = this.addGasGiant({ star: star, orbitIndex: orbitIndex, size: 'GL' });
    } else if (typeName === 'super earth') {
      newBody = this.addTerrestrialPlanet({
        star: star,
        orbitIndex: orbitIndex,
        size: superEarthWorldSize(),
      });
      this.terrestrialPlanets++;
    } else if (typeName === 'terrestrial') {
      newBody = this.addTerrestrialPlanet({ star: star, orbitIndex: orbitIndex });
      this.terrestrialPlanets++;
    } else if (typeName !== 'empty') {
      newBody = this.addTerrestrialPlanet({ star: star, orbitIndex: orbitIndex, uwp: body.uwp });
      this.terrestrialPlanets++;
    }

    return newBody;
  }

  collectMainWorldCandidates(star, planets, moons, belts) {
    for (const stellarObject of star.stellarObjects) {
      if (stellarObject instanceof Star) {
        this.collectMainWorldCandidates(stellarObject, planets, moons, belts);
      } else if (stellarObject instanceof GasGiant) {
        for (const moon of stellarObject.moons)
          moons.push([Math.abs(stellarObject.hzcoDeviation), moon]);
      } else if (stellarObject.orbitType === ORBIT_TYPES.PLANETOID_BELT_OBJECT) {
        // skip — sub-belt bodies are not main world candidates
      } else if (stellarObject.orbitType === ORBIT_TYPES.PLANETOID_BELT) {
        belts.push([Math.abs(stellarObject.hzcoDeviation), stellarObject]);
      } else {
        planets.push([Math.abs(stellarObject.hzcoDeviation), stellarObject]);
      }
    }
  }

  get mainWorld() {
    if (this._mainWorld !== null) return this._mainWorld;

    const planets = [],
      moons = [],
      belts = [];
    for (const star of this.stars) this.collectMainWorldCandidates(star, planets, moons, belts);

    const hasPopulation = [...planets, ...moons, ...belts].some(([, b]) => b.population.code > 0);

    if (hasPopulation) {
      const all = [
        ...planets.map(([hzco, body]) => ({ hzco, body, isMoon: false })),
        ...moons.map(([hzco, body]) => ({ hzco, body, isMoon: true })),
        ...belts.map(([hzco, body]) => ({ hzco, body, isMoon: false })),
      ];
      all.sort((a, b) => {
        const popDiff = b.body.population.code - a.body.population.code;
        if (popDiff !== 0) return popDiff;
        if (a.isMoon !== b.isMoon) return a.isMoon ? 1 : -1; // planet/belt beats moon
        return a.hzco - b.hzco;
      });
      this._mainWorld = all.length > 0 ? all[0].body : null;
    } else {
      const eligibleMoons = moons.filter(([, m]) => m.size !== 'S' && m.size >= 1);
      const all = [
        ...planets.map(([hzco, body]) => ({ hzco, body, isBelt: false })),
        ...eligibleMoons.map(([hzco, body]) => ({ hzco, body, isBelt: false })),
        ...belts.map(([hzco, body]) => ({ hzco, body, isBelt: true })),
      ];
      if (all.length === 0) {
        this._mainWorld = null;
        console.log(`  ${this.coordinates} has no main world`);
      } else {
        all.sort((a, b) => {
          // habitable-zone non-belts beat everything else
          const aHab = !a.isBelt && a.hzco < 1;
          const bHab = !b.isBelt && b.hzco < 1;
          if (aHab !== bHab) return aHab ? -1 : 1;
          // highest habitability rating
          const hrDiff = (b.body.habitabilityRating ?? 0) - (a.body.habitabilityRating ?? 0);
          if (hrDiff !== 0) return hrDiff;
          // highest resource rating
          const rrDiff = (b.body.resourceRating ?? 0) - (a.body.resourceRating ?? 0);
          if (rrDiff !== 0) return rrDiff;
          // closest to HZCO
          return a.hzco - b.hzco;
        });
        this._mainWorld = all[0].body;
      }
    }

    return this._mainWorld;
  }

  enforcePopulatedWorldEccentricity() {
    if (!this.limitedMainWorldEccentricity) return;

    const capIfPopulated = (body) => {
      if (body?.population?.code > 0 && !body.eccentricityFromDefinition) {
        body.eccentricity = eccentricity(0, true);
      }
    };

    const visit = (star) => {
      for (const stellarObject of star.stellarObjects) {
        if (stellarObject instanceof Star) {
          visit(stellarObject);
          continue;
        }
        capIfPopulated(stellarObject);
      }
    };

    for (const star of this.stars) visit(star);
  }

  assignPeriapsisApoapsisTemperatures() {
    const generator = new ClimateGenerator();
    const apply = (star, obj) => generator.applyPeriapsisApoapsis(star, obj);
    for (const star of this.stars)
      for (const stellarObject of star.stellarObjects) {
        if (
          [ORBIT_TYPES.TERRESTRIAL, ORBIT_TYPES.PLANETOID_BELT_OBJECT].includes(
            stellarObject.orbitType
          )
        )
          apply(star, stellarObject);
        for (const moon of stellarObject.moons ?? []) {
          if (moon.size === 'S' || moon.size === 'R' || moon.size === 0) continue;
          apply(star, moon);
        }
      }
  }

  assignClimate() {
    const generator = new ClimateGenerator();
    for (const star of this.stars)
      for (const stellarObject of star.stellarObjects) {
        if (
          [ORBIT_TYPES.TERRESTRIAL, ORBIT_TYPES.PLANETOID_BELT_OBJECT].includes(
            stellarObject.orbitType
          )
        )
          generator.apply(star, stellarObject);
        for (const moon of stellarObject.moons ?? []) {
          if (moon.size === 'S' || moon.size === 'R' || moon.size === 0) continue;
          generator.apply(star, moon);
        }
      }
  }

  assignOrbitSequences() {
    new OrbitSequenceAssigner(this).assign();
  }

  setOrbitPositions() {
    recalculateSystemOrbitPositions(this.primaryStar);
  }

  assignTradeCodes() {
    for (const star of this.stars)
      for (const stellarObject of star.stellarObjects) {
        if (
          [
            ORBIT_TYPES.TERRESTRIAL,
            ORBIT_TYPES.PLANETOID_BELT,
            ORBIT_TYPES.PLANETOID_BELT_OBJECT,
          ].includes(stellarObject.orbitType)
        )
          assignTradeCodes(stellarObject);

        for (const moon of stellarObject.moons ?? []) if (moon.size !== 'R') assignTradeCodes(moon);
      }
  }
}

module.exports = SolarSystem;
