const terrestrialComposition = require("./terrestrialComposition");
const terrestrialDensity = require("./terrestrialDensity");
const {axialTilt, determineHydrographics} = require("../utils");
const bodyEccentricity = require("../utils/bodyEccentricity");
const starsOrbited = require("../utils/starsOrbited");
const inclination = require("../utils/inclination");
const assignAtmosphere = require("../atmosphere/assignAtmosphere");
const calculateAlbedo = require("../atmosphere/albedo");
const calculateGreenhouse = require("../atmosphere/calculateGreenhouse");

const assignPhysicalCharacteristics = (star, planet, systemAge) => {
  planet.composition = terrestrialComposition(star, planet);
  planet.density = terrestrialDensity(planet.composition);
  // WBH 27 - DM+1 per star orbited beyond the first, DM-1 for an Orbit# below 1.0 in a
  // system older than 1 Gyr. The orbited star's own age stands in when no system age is
  // given; WBH 20 takes the system age from the primary.
  planet.eccentricity = bodyEccentricity({
    starsOrbited: starsOrbited(star, planet.orbit),
    orbit: planet.orbit,
    systemAge: systemAge ?? star.age,
  });
  planet.inclination = inclination();
  planet.axialTilt = axialTilt();
  assignAtmosphere(star, planet);
  planet.hydrographics = determineHydrographics(star, planet);
  planet.albedo = calculateAlbedo(star, planet);
  planet.greenhouse = calculateGreenhouse(planet);

}

module.exports = assignPhysicalCharacteristics;
