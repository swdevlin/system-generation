const { twoD6, d6, d10 } = require('../dice');
const SurfaceLiquidGenerator = require('./ExoticLiquidsGenerator');
const Hydrographics = require('./Hydrographics');
const SurfaceDistribution = require('./SurfaceDistribution');

// WBH 99-100 - hydrographics code, refined percentage, surface distribution and the
// fundamental geography (world ocean or world continent) of a terrestrial world.
class HydrographicsGenerator {
  // WBH 48 - Habitable Zones Regions. A hot world averages 304-353K, a boiling world above 353K.
  static HOT_FROM_K = 304;
  static BOILING_ABOVE_K = 353;

  // Atmosphere codes exempt from the temperature DMs (WBH 99).
  static VERY_DENSE_ATMOSPHERE = 13; // D
  static UNUSUAL_ATMOSPHERE = 15; // F
  static PANTHALASSIC_SUBTYPE = '7';

  // WBH 99 - Size 0 and 1 worlds have a Hydrographics code of 0. Size S and R bodies are
  // smaller still, so they are dry too (WBH 58 counts them with Size 1).
  static tooSmallForLiquid(size) {
    const value = typeof size === 'number' ? size : Number(size);
    if (!Number.isFinite(value)) return true;
    return value < 2;
  }

  // WBH 99 - the refined percentage adds a d10 numbered 0-9 to the bottom of the code's range,
  // which reproduces the Hydrographics Ranges table exactly. The extreme codes extend below 0%
  // and above 100% and are clamped, giving `nothing' and `all' their greater chances.
  static percentage(code, size) {
    if (code === null || code === undefined) return 0;
    const spread = d10() - 1;
    if (code <= 0) return Math.max(0, -4 + spread);
    if (code >= 10) {
      // WBH 99 - a world above Size code 9 with Hydrographics A is always wholly liquid.
      const value = typeof size === 'number' ? size : Number(size);
      if (Number.isFinite(value) && value > 9) return 100;
      return Math.min(100, 96 + spread);
    }
    return code * 10 - 4 + spread;
  }

  // WBH 99 - the temperature DMs are ignored for a very dense (D) atmosphere and for the
  // panthalassic subtype (7) of an unusual (F) atmosphere.
  exemptFromTemperatureDM(planet) {
    const atmosphere = planet.atmosphere ?? {};
    if (atmosphere.code === HydrographicsGenerator.VERY_DENSE_ATMOSPHERE) return true;
    if (atmosphere.code !== HydrographicsGenerator.UNUSUAL_ATMOSPHERE) return false;
    return String(atmosphere.subtype ?? '')
      .split('+')
      .includes(HydrographicsGenerator.PANTHALASSIC_SUBTYPE);
  }

  // WBH 99 - DM-2 for a hot world, DM-6 for a boiling one. The mean temperature stands in for
  // the book's provisional temperature range; worlds generated before their temperature is
  // known take no DM.
  temperatureDM(planet) {
    if (this.exemptFromTemperatureDM(planet)) return 0;
    // WBH 81 - a runaway greenhouse world counts as boiling for hydrographics generation.
    if (planet.runawayGreenhouse) return -6;
    const temperature = planet.meanTemperature;
    if (!Number.isFinite(temperature)) return 0;
    if (temperature > HydrographicsGenerator.BOILING_ABOVE_K) return -6;
    if (temperature >= HydrographicsGenerator.HOT_FROM_K) return -2;
    return 0;
  }

  // WBH 99 - 2D-7 plus the Atmosphere code, DM-4 for Atmosphere 0, 1 or A and above.
  rollCode(planet) {
    let roll = twoD6() - 7 + planet.atmosphere.code;
    if (
      planet.atmosphere.code === 0 ||
      planet.atmosphere.code === 1 ||
      planet.atmosphere.code >= 10
    )
      roll -= 4;
    roll += this.temperatureDM(planet);
    return Math.max(0, Math.min(10, roll));
  }

  // WBH 100 - the dominant surface feature is spread by a 2D-2 roll.
  rollDistribution() {
    return SurfaceDistribution.forRoll(twoD6() - 2);
  }

  // WBH 100 - Hydrographics 6+ is a world ocean dotted with continents, 4- a world continent
  // holding isolated oceans and seas. A 5, or a percentage of exactly 50%, could go either way.
  rollGeography(code, percentage) {
    if (code === 5 || percentage === 50)
      return d6() <= 3 ? Hydrographics.OCEAN : Hydrographics.LAND;
    if (code >= 6) return Hydrographics.OCEAN;
    return Hydrographics.LAND;
  }

  generate(star, planet) {
    const supplied = Hydrographics.from(planet.hydrographics);
    let hydrographics;

    if (supplied.code === null) {
      hydrographics = Hydrographics.dry();

      if (HydrographicsGenerator.tooSmallForLiquid(planet.size)) return hydrographics;

      hydrographics.code = this.rollCode(planet);
      // Panthalassic and Steam unusual atmospheres require a minimum hydrographics
      if (planet.atmosphere.minHydrographics)
        hydrographics.code = Math.max(hydrographics.code, planet.atmosphere.minHydrographics);
      hydrographics.percentage = HydrographicsGenerator.percentage(hydrographics.code, planet.size);
    } else {
      hydrographics = supplied;
      hydrographics.percentage ??= HydrographicsGenerator.percentage(
        hydrographics.code,
        planet.size
      );
    }

    // WBH 102 - a world with no surface liquid has no liquid to name, so only a world with
    // coverage picks one.
    if (hydrographics.code === 0) {
      hydrographics.dryOut();
    } else {
      hydrographics.distribution ??= this.rollDistribution();
      hydrographics.geography ??= this.rollGeography(hydrographics.code, hydrographics.percentage);
      hydrographics.liquid = new SurfaceLiquidGenerator().getLiquid(planet);
    }

    return hydrographics;
  }
}

module.exports = HydrographicsGenerator;
