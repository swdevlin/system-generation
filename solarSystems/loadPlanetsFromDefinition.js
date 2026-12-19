const { ORBIT_TYPES } = require('../utils');
const { gasGiantQuantity } = require('../gasGiants/gasGiant');
const { planetoidBeltQuantity } = require('../planetoidBelts');
const terrestrialPlanetQuantity = require('../terrestrialPlanet/terrestrialPlanetQuantity');
const assignMoonsFromDefinition = require('../moons/assignMoonsFromDefinition');

const LABEL_TARGETS = {
  warm: (hzco) => hzco,
  cold: (hzco) => hzco + 1,
  habitable: (hzco) => hzco + 1,
  inner: (hzco) => hzco - 1,
  hzco: (hzco) => hzco,
};

const computeMaxSpread = (star, bodies) => {
  let maxSpread = null;
  for (let i = 1; i < bodies.length; i++) {
    const label = bodies[i].orbit;
    if (!label || !(label in LABEL_TARGETS)) continue;
    const target = LABEL_TARGETS[label](star.hzco);
    if (target <= star.minimumAllowableOrbit) continue;
    const candidate = (target - star.minimumAllowableOrbit) / ((i + 1) * 1.3);
    if (maxSpread === null || candidate < maxSpread) maxSpread = candidate;
  }
  return maxSpread;
};

const hasBodies = (definition) => {
  if (!definition.primary) return false;
  if (definition.primary.bodies) return true;

  for (const d of ['close', 'near', 'far']) {
    const star = definition.primary[d];
    if (star && star.bodies) return true;
  }
  return false;
};

// The mainWorld of the hex definition itself, or the one on any of its stars.
const findDefinedMainWorld = (definition) => {
  const found = [];
  if (definition.mainWorld) found.push(definition.mainWorld);
  const collect = (starDef) => {
    if (starDef?.mainWorld) found.push(starDef.mainWorld);
    if (starDef?.companion?.mainWorld) found.push(starDef.companion.mainWorld);
  };
  collect(definition.primary);
  for (const d of ['close', 'near', 'far']) collect(definition.primary?.[d]);
  if (found.length > 1) throw new Error('Multiple mainWorld definitions found across stars');
  const mw = found[0];
  if (!mw) return null;
  return { ...mw, orbit: mw.orbit ?? 'habitable' };
};

const assignBodies = (star, definition, solarSystem) => {
  if (!definition.bodies) return;
  let loops = 1;
  let orbitIndex;
  const maxSpread = computeMaxSpread(star, definition.bodies);
  do {
    star.resetNonStarBodies(
      definition.bodies.length + loops,
      maxSpread,
      solarSystem.stars.length - 1
    );
    if (star.occupiedOrbits.length === 0) {
      console.log(
        `${solarSystem.sector} ${solarSystem.coordinates} ${definition.type} has no possible orbits`
      );
      return;
    }

    orbitIndex = 0;
    for (const body of definition.bodies) {
      const orbitBody = body.mainWorld && !body.orbit ? { ...body, orbit: 'habitable' } : body;
      orbitIndex = star.nextOrbit(orbitBody, orbitIndex);
      if (orbitIndex > star.occupiedOrbits.length - 1) break;
      const newSO = solarSystem.preassignedBody({ star: star, body: body, orbitIndex: orbitIndex });
      if (!newSO) continue;
      newSO.name = body.name ? body.name : null;
      newSO.setSocialDefinition(body);
      if (body.eccentricity !== undefined) {
        newSO.eccentricity = body.eccentricity;
        newSO.eccentricityFromDefinition = true;
      }
      if (body.moonCount || body.ringCount || body.moons) {
        assignMoonsFromDefinition({ star, stellarObject: newSO, body });
      }
      if (body.mainWorld) solarSystem._mainWorld = newSO;
    }
    loops++;
  } while (orbitIndex > star.occupiedOrbits.length - 1);
};

const loadPlanetsFromDefinition = ({ definition, solarSystem }) => {
  if (hasBodies(definition)) {
    for (const star of solarSystem.stars) {
      switch (star.orbitType) {
        case ORBIT_TYPES.PRIMARY:
          assignBodies(star, definition.primary, solarSystem);
          break;
        case ORBIT_TYPES.CLOSE:
          assignBodies(star, definition.primary.close, solarSystem);
          break;
        case ORBIT_TYPES.NEAR:
          assignBodies(star, definition.primary.near, solarSystem);
          break;
        case ORBIT_TYPES.FAR:
          assignBodies(star, definition.primary.far, solarSystem);
          break;
      }
    }
  } else if (definition.counts) {
    solarSystem.gasGiants = definition.counts.gasGiants || 0;
    solarSystem.planetoidBelts = definition.counts.planetoidBelts || 0;
    solarSystem.terrestrialPlanets = definition.counts.terrestrialPlanets || 0;
    if (definition.counts.density) {
      solarSystem.assignFromDensity(definition.counts.density);
    }
    solarSystem.mainFromDefinition = definition.counts.mainWorld || null;
    if (!solarSystem.mainFromDefinition) {
      solarSystem.mainFromDefinition = findDefinedMainWorld(definition);
    }
    if (!solarSystem.mainFromDefinition && definition.uwp) {
      solarSystem.mainFromDefinition = {
        uwp: definition.uwp,
        name: definition.name || null,
        orbit: definition.orbit ?? 'habitable',
        eccentricity: definition.eccentricity,
      };
    }
  } else {
    solarSystem.gasGiants = gasGiantQuantity(solarSystem, definition.densityIndex);
    solarSystem.planetoidBelts = planetoidBeltQuantity(solarSystem, definition.densityIndex);
    solarSystem.terrestrialPlanets = terrestrialPlanetQuantity(
      solarSystem,
      definition.densityIndex
    );
    solarSystem.mainFromDefinition = findDefinedMainWorld(definition);
    if (!solarSystem.mainFromDefinition && definition.uwp) {
      solarSystem.mainFromDefinition = {
        uwp: definition.uwp,
        name: definition.name || null,
        orbit: definition.orbit ?? 'habitable',
        eccentricity: definition.eccentricity,
      };
    }
  }
  if (!hasBodies(definition)) {
    solarSystem.distributeObjects();
    solarSystem.assignOrbits();
    if (definition.counts) {
      if (solarSystem.mainWorldType === 'moon') solarSystem.uwp = definition.counts.mainWorld?.uwp;
    } else solarSystem.addAnomalousPlanets();
  }
};

module.exports = loadPlanetsFromDefinition;
module.exports.computeMaxSpread = computeMaxSpread;
