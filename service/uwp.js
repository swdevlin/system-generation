'use strict';

const express = require('express');
const router = express.Router();

const { twoD6 } = require('../dice');
const { ORBIT_TYPES } = require('../utils');

const PostedStar = require('../stars/PostedStar');
const TerrestrialPlanet = require('../terrestrialPlanet/terrestrialPlanet');
const assignPhysicalCharacteristics = require('../terrestrialPlanet/assignPhysicalCharacteristics');
const terrestrialComposition = require('../terrestrialPlanet/terrestrialComposition');
const terrestrialDensity = require('../terrestrialPlanet/terrestrialDensity');

const {
  PlanetoidBelt,
  determineBeltComposition,
  determineBeltBulk,
  determineBeltResourceRating,
  addSignificantBodies,
} = require('../planetoidBelts');

const assignMoons = require('../moons/assignMoons');

const assignAtmosphere = require('../atmosphere/assignAtmosphere');
const { meanTemperature, determineHydrographics } = require('../utils');

const assignBiomass = require('../utils/assignBiomass');
const calcRotation = require('../utils/calcRotation');
const resourceRating = require('../utils/resourceRating');
const habitabilityRating = require('../utils/habitabilityRating');
const { assignTradeCodes } = require('../economics/assignTradeCodes');
const { assignCulture } = require('../population/assignCulture');
const { assignGovernmentDetails } = require('../government/assignGovernmentDetails');

const assignTidalLock = require('../tidalLock/assignTidalLock');
const SolarDayGenerator = require('../solarDay/SolarDayGenerator');
const ClimateGenerator = require('../climate/ClimateGenerator');
const toJSON = require('../utils/toJSON');

function validateRequest(req, res, next) {
  const { uwp, orbit, star } = req.body;

  if (typeof uwp !== 'string' || uwp.length < 9)
    return res.status(400).json({ error: 'uwp must be a string of at least 9 characters' });

  if (typeof orbit !== 'number' || orbit < 0)
    return res.status(400).json({ error: 'orbit must be a non-negative number' });

  if (!star || typeof star !== 'object' || Array.isArray(star))
    return res.status(400).json({ error: 'star must be an object' });

  for (const field of ['hzco', 'age', 'mass', 'spread']) {
    if (typeof star[field] !== 'number')
      return res.status(400).json({ error: `star.${field} must be a number` });
  }

  // WBH 30 - a companion's mass counts toward M, so it is only usable with a mass.
  if (star.companion !== undefined && star.companion !== null) {
    if (typeof star.companion !== 'object' || Array.isArray(star.companion))
      return res.status(400).json({ error: 'star.companion must be an object' });
    if (typeof star.companion.mass !== 'number')
      return res.status(400).json({ error: 'star.companion.mass must be a number' });
  }

  next();
}

function processTerrestrialPlanet(starProxy, uwp, orbit) {
  const planet = new TerrestrialPlanet(null, orbit, uwp);
  planet.setOrbit(starProxy, orbit);
  starProxy.addStellarObject(planet);

  assignPhysicalCharacteristics(starProxy, planet);
  assignMoons(starProxy);

  calcRotation(planet, starProxy.age);
  for (const moon of planet.moons) calcRotation(moon, starProxy.age);

  assignAtmosphere(starProxy, planet);
  planet.meanTemperature = meanTemperature(starProxy, planet);
  planet.hydrographics = determineHydrographics(starProxy, planet);

  for (const moon of planet.moons) {
    assignAtmosphere(starProxy, moon);
    if (moon.size === 'S' || moon.size === 'R' || moon.size === 0) {
      moon.hydrographics.dryOut();
      continue;
    }
    moon.meanTemperature = meanTemperature(starProxy, moon);
    moon.hydrographics = determineHydrographics(starProxy, moon);
    moon.composition = terrestrialComposition(starProxy, moon);
    moon.density = terrestrialDensity(moon.composition);
  }

  assignTidalLock([starProxy]);

  const climateGenerator = new ClimateGenerator();
  climateGenerator.apply(starProxy, planet);
  climateGenerator.applyPeriapsisApoapsis(starProxy, planet);
  for (const moon of planet.moons) {
    if (moon.size === 'S' || moon.size === 'R' || moon.size === 0) continue;
    climateGenerator.apply(starProxy, moon);
    climateGenerator.applyPeriapsisApoapsis(starProxy, moon);
  }

  assignBiomass(starProxy, planet, 'standard');
  planet.resourceRating = resourceRating(planet);
  planet.habitabilityRating = habitabilityRating(planet);

  assignTradeCodes(planet);
  assignCulture(planet);
  assignGovernmentDetails(planet);

  return planet;
}

function processPlanetoidBelt(starProxy, uwp, orbit) {
  const belt = new PlanetoidBelt(orbit, uwp);
  belt.setOrbit(starProxy, orbit);
  starProxy.addStellarObject(belt);

  determineBeltComposition(starProxy, belt);
  determineBeltBulk(starProxy, belt);
  belt.span = (starProxy.spread * twoD6()) / 10;
  determineBeltResourceRating(starProxy, belt);
  addSignificantBodies(starProxy, belt);
  assignMoons(starProxy);

  const climateGenerator = new ClimateGenerator();
  for (const obj of starProxy.stellarObjects) {
    if (obj.orbitType !== ORBIT_TYPES.PLANETOID_BELT_OBJECT) continue;
    // WBH 103 - a significant planetoid is a small body and gets a rotation period of its
    // own, the same as the generated systems give it (SolarSystem.setRotationPeriod).
    calcRotation(obj, starProxy.age);
    assignAtmosphere(starProxy, obj);
    obj.meanTemperature = meanTemperature(starProxy, obj);
    obj.hydrographics = determineHydrographics(starProxy, obj);
    climateGenerator.apply(starProxy, obj);
    climateGenerator.applyPeriapsisApoapsis(starProxy, obj);
    assignBiomass(starProxy, obj, 'standard');
    obj.resourceRating = resourceRating(obj);
    obj.habitabilityRating = habitabilityRating(obj);
  }

  assignCulture(belt);
  assignGovernmentDetails(belt);

  belt.significantBodies = starProxy.stellarObjects.filter((obj) => obj.belt === belt);

  return belt;
}

router.post('/', validateRequest, (req, res) => {
  const { uwp, orbit, star } = req.body;
  const isBelt = uwp[1] === '0';
  const starProxy = new PostedStar(star);
  const body = isBelt
    ? processPlanetoidBelt(starProxy, uwp, orbit)
    : processTerrestrialPlanet(starProxy, uwp, orbit);

  // WBH 103-104, after everything that can set a rotation has run.
  new SolarDayGenerator().applyToStar(starProxy);

  req.logger.info('Processed UWP', { tenant: req.tenantId, uwp, isBelt });
  res.json(toJSON(body));
});

module.exports = router;
