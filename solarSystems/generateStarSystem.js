const loadStarsFromDefinition = require('./loadStarsFromDefinition');
const assignStars = require('./assignStars');
const loadPlanetsFromDefinition = require('./loadPlanetsFromDefinition');
const { gasGiantQuantity } = require('../gasGiants/gasGiant');
const { planetoidBeltQuantity } = require('../planetoidBelts');
const terrestrialPlanetQuantity = require('../terrestrialPlanet/terrestrialPlanetQuantity');
const SolarSystem = require('./solarSystem');
const Populated = require('./populated');
const StellarTidalLockingPolicy = require('../tidalLock/StellarTidalLockingPolicy');
const StellarTidalLockingStage = require('./StellarTidalLockingStage');

const generateStarSystem = (definition, subsector, row, col, { nationMultipliers } = {}) => {
  const sector = { unusualChance: subsector?.unusualChance || 0 };
  const systemName = definition?.name;
  let unusualChance = (subsector?.unusualChance || 0) / 100.0;
  const solarSystem = new SolarSystem(systemName);
  const si = definition?.surveyIndex || subsector?.defaultSI;

  if (definition) {
    solarSystem.known = definition.known ? definition.known : false;
    if (definition.bases !== undefined) {
      solarSystem.bases = definition.bases;
      solarSystem.basesFromDefinition = true;
    }
    loadStarsFromDefinition({
      sector: sector,
      subsector: subsector,
      definition: definition,
      solarSystem: solarSystem,
      unusualChance: unusualChance,
      realisticStarDistribution: subsector?.realisticStarDistribution,
    });
  } else {
    assignStars({
      solarSystem: solarSystem,
      unusualChance: unusualChance,
      realisticStarDistribution: subsector?.realisticStarDistribution,
    });
  }

  solarSystem.sophontCheck = definition?.sophontCheck || subsector?.sophontCheck || 'standard';
  solarSystem.maxNativeSophontTechLevel =
    definition?.maxNativeSophontTechLevel ?? subsector?.maxNativeSophontTechLevel ?? 15;
  solarSystem.nativeTech = definition?.nativeTech ?? subsector?.nativeTech ?? true;
  solarSystem.allowCaptiveGovernment =
    definition?.allowCaptiveGovernment ?? subsector?.allowCaptiveGovernment ?? true;
  solarSystem.nationMultipliers = nationMultipliers;
  solarSystem.governmentTypes = definition?.governmentTypes ?? subsector?.governmentTypes;
  solarSystem.limitedMainWorldEccentricity =
    definition?.limitedMainWorldEccentricity ?? subsector?.limitedMainWorldEccentricity ?? false;
  const stellarTidalLocking = StellarTidalLockingPolicy.fromRequest(definition, subsector);
  solarSystem.stellarTidalLocking = stellarTidalLocking.mode;
  solarSystem.assignSurveyIndex(si);

  solarSystem.determineAvailableOrbits();

  if (definition) {
    loadPlanetsFromDefinition({
      sector: sector,
      subsector: subsector,
      definition: definition,
      solarSystem: solarSystem,
    });
  } else {
    solarSystem.gasGiants = gasGiantQuantity(solarSystem);
    solarSystem.planetoidBelts = planetoidBeltQuantity(solarSystem);
    solarSystem.terrestrialPlanets = terrestrialPlanetQuantity(solarSystem);

    solarSystem.distributeObjects();
    solarSystem.assignOrbits();
    solarSystem.addAnomalousPlanets();
  }
  solarSystem.addMoons();
  solarSystem.resolveMainWorldMoon();
  solarSystem.setRotationPeriod();
  solarSystem.assignAtmospheres();
  new StellarTidalLockingStage(solarSystem, stellarTidalLocking).run();
  solarSystem.assignOrbitSequences();
  solarSystem.assignSolarDays();
  solarSystem.resolveTidalLockTargets();
  solarSystem.resolveBeltReferences();

  if (definition?.allegiance) solarSystem.allegiance = definition.allegiance;

  const populatedSpec = definition?.populated ?? subsector?.populated;
  const populated = new Populated(populatedSpec);
  const zone = populated.getAllegiance(row, col);
  if (zone && !solarSystem.allegiance) solarSystem.allegiance = zone.allegiance;

  if (zone) {
    solarSystem.assignMainWorldSocialCharacteristics(zone);
  }

  // Every populated main world gets its bases here, including one whose UWP was defined and
  // one that only has a native population. Importance reads them, so this comes first.
  if (solarSystem.mainWorld?.population.code > 0) solarSystem.assignBases();

  solarSystem.assignPopulationDetails();
  solarSystem.assignTradeCodes();

  solarSystem.enforcePopulatedWorldEccentricity();
  solarSystem.assignPeriapsisApoapsisTemperatures();

  solarSystem.mainWorldOrbitSequence = solarSystem.mainWorld?.orbitSequence;
  solarSystem.setOrbitPositions();
  return solarSystem;
};

module.exports = generateStarSystem;
