const loadStarsFromDefinition = require('./loadStarsFromDefinition');
const assignStars = require('./assignStars');
const loadPlanetsFromDefinition = require('./loadPlanetsFromDefinition');
const { gasGiantQuantity } = require('../gasGiants/gasGiant');
const { planetoidBeltQuantity } = require('../planetoidBelts');
const terrestrialPlanetQuantity = require('../terrestrialPlanet/terrestrialPlanetQuantity');
const SolarSystem = require('./solarSystem');
const Populated = require('./populated');

const generateStarSystem = (definition, subsector, row, col) => {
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
  solarSystem.governmentTypes = definition?.governmentTypes ?? subsector?.governmentTypes;
  solarSystem.limitedMainWorldEccentricity =
    definition?.limitedMainWorldEccentricity ?? subsector?.limitedMainWorldEccentricity ?? false;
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
  solarSystem.assignTidalLock();
  solarSystem.assignClimate();
  solarSystem.assignBiomass();
  solarSystem.assignResourceRatings();
  solarSystem.assignHabitabilityRatings();
  solarSystem.assignOrbitSequences();
  solarSystem.resolveTidalLockTargets();

  if (definition?.allegiance) solarSystem.allegiance = definition.allegiance;

  const populatedSpec = definition?.populated ?? subsector?.populated;
  const populated = new Populated(populatedSpec);
  const zone = populated.getAllegiance(row, col);
  if (zone && !solarSystem.allegiance) solarSystem.allegiance = zone.allegiance;

  if (zone) {
    solarSystem.assignMainWorldSocialCharacteristics(zone);
  }

  solarSystem.assignPopulationDetails();
  solarSystem.assignTradeCodes();

  solarSystem.enforcePopulatedWorldEccentricity();
  solarSystem.assignPeriapsisApoapsisTemperatures();

  solarSystem.mainWorldOrbitSequence = solarSystem.mainWorld?.orbitSequence;
  solarSystem.setOrbitPositions();
  return solarSystem;
};

module.exports = generateStarSystem;
