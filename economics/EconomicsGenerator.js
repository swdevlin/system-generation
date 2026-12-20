'use strict';

const { d3, d6, twoD6 } = require('../dice');
const { ORBIT_TYPES } = require('../utils/constants');
const {
  isAgricultural,
  isAsteroid,
  isGarden,
  isIndustrial,
  isNonAgricultural,
  isNonIndustrial,
  isPoor,
  isRich,
} = require('./assignTradeCodes');

// WBH 186-193, Economics. Each value is built from the ones before it, so the order in
// assign() is the order of the book and cannot be changed. The culture traits and the
// census population have to be on the world already.
//
// Government, law and tech levels are eHex codes, so a band the book prints as "A-F" is 10
// to 15 here.
class EconomicsGenerator {
  // WBH 188, Port Modifier. F, G, H and Y are the spaceport classes.
  static PORT_MODIFIERS = {
    A: 1.5,
    B: 1.2,
    C: 1.0,
    D: 0.8,
    E: 0.5,
    F: 0.9,
    G: 0.7,
    H: 0.4,
    Y: 0.2,
    X: 0.2,
  };

  // WBH 189, Government Modifier, indexed by government code.
  static GOVERNMENT_MODIFIERS = [
    1.0, 1.5, 1.2, 0.8, 1.2, 1.3, 0.6, 1.0, 0.9, 0.8, 1.0, 0.7, 1.0, 0.6, 0.5, 0.8,
  ];

  // WBH 189, Trade Code Modifier. Every code that applies is a separate multiplier.
  static TRADE_CODE_MODIFIERS = [
    [isAgricultural, 0.9],
    [isAsteroid, 1.2],
    [isGarden, 1.2],
    [isIndustrial, 1.1],
    [isNonAgricultural, 0.9],
    [isNonIndustrial, 0.9],
    [isPoor, 0.8],
    [isRich, 1.2],
  ];

  // WBH 190, WTN Starport Modifier. The columns are the base WTN in steps of two: 0-1,
  // 2-3, 4-5 and so on up to E+ (14+).
  static WTN_STARPORT_MODIFIERS = {
    A: [3, 2, 2, 1, 1, 0, 0, 0],
    B: [2, 2, 1, 1, 0, 0, -1, -2],
    C: [2, 1, 1, 0, 0, -1, -2, -3],
    D: [1, 1, 0, 0, -1, -2, -3, -4],
    E: [1, 0, 0, -1, -2, -3, -4, -5],
    X: [0, 0, -5, -6, -7, -8, -9, -10],
  };

  // WBH 191, Tariff Rates: the regimes with a rate of their own, and the roll that gives it.
  static TARIFF_RATE_ROLLS = {
    low: () => d6(),
    moderate: () => twoD6(),
    high: () => twoD6() * 5,
    extreme: () => twoD6() * 10,
    prohibitive: () => twoD6() * 20,
  };

  // Tariffs on some trade only. The rate comes from a second roll on the table.
  static LIMITED_TARIFF_REGIMES = ['foreign_polity', 'class_goods'];

  // No single rate: nothing is charged, or the book rolls for each type of trade good.
  static RATELESS_TARIFF_REGIMES = ['free_trade', 'varying'];

  static TARIFF_REGIMES = [
    ...this.RATELESS_TARIFF_REGIMES,
    ...this.LIMITED_TARIFF_REGIMES,
    ...Object.keys(this.TARIFF_RATE_ROLLS),
  ];

  // A value the definition pins is used as it stands, and the ones after it are worked out
  // from it. Nothing is worked backwards, so pinned values need not agree with each other.
  static assign(starSystem, planet) {
    const pinned = planet.economicsFromDefinition ?? {};
    const economics = {};
    planet.economics = economics;

    economics.importance = pinned.importance ?? this.importance(starSystem, planet);
    economics.resourceFactor = pinned.resourceFactor ?? this.resourceFactor(starSystem, planet);
    economics.labourFactor = pinned.labourFactor ?? this.labourFactor(planet);
    economics.infrastructure = pinned.infrastructure ?? this.infrastructure(planet);
    economics.efficiency = pinned.efficiency ?? this.efficiency(planet);
    economics.resourceUnits = pinned.resourceUnits ?? this.resourceUnits(economics);
    economics.perCapitaGWP = pinned.perCapitaGWP ?? this.perCapitaGWP(planet);
    // WBH 189 - P x 10^code is only for a population known to one digit: "If total world
    // population has been determined to a greater degree of accuracy, then that value
    // should be used".
    economics.totalGWP =
      pinned.totalGWP ?? economics.perCapitaGWP * planet.population.censusPopulation;
    economics.worldTradeNumber = pinned.worldTradeNumber ?? this.worldTradeNumber(planet);
    economics.inequalityRating = pinned.inequalityRating ?? this.inequalityRating(planet);
    economics.developmentScore = pinned.developmentScore ?? this.developmentScore(economics);
    economics.tariffs = pinned.tariffs
      ? this.pinnedTariffs(pinned.tariffs)
      : this.resolveTariffRoll(twoD6() + this.tariffDMs(planet));
  }

  // WBH 186
  static importance(starSystem, planet) {
    const pop = planet.population.code;
    const tl = planet.techLevel.code;
    let importance = 0;

    if (['A', 'B'].includes(planet.starPort)) importance += 1;
    else if (['D', 'E', 'X'].includes(planet.starPort)) importance -= 1;

    if (pop <= 6) importance -= 1;
    else if (pop >= 9) importance += 1;

    if (tl <= 8) importance -= 1;
    else if (tl >= 16) importance += 2;
    else if (tl >= 10) importance += 1;

    if (isAgricultural(planet)) importance += 1;
    if (isIndustrial(planet)) importance += 1;
    if (isRich(planet)) importance += 1;

    // "The presence of a corsair base does not count as a basis for importance calculations"
    const bases = starSystem.bases ?? [];
    if (bases.filter((base) => base !== 'C').length >= 2) importance += 1;
    if (bases.includes('W')) importance += 1; // X-boat waystation

    // WBH 193 - "A secondary world can never have a higher importance than the mainworld".
    // The main world has to have been through here first; see
    // SolarSystem.assignPopulationDetails.
    const { mainWorld } = starSystem;
    if (mainWorld && mainWorld !== planet && mainWorld.economics)
      importance = Math.min(importance, mainWorld.economics.importance);

    return importance;
  }

  // WBH 187
  static resourceFactor(starSystem, planet) {
    // "If this determination is not conducted, use an unmodified 2D roll".
    let factor = Number.isFinite(planet.resourceRating) ? planet.resourceRating : twoD6();

    if (isIndustrial(planet)) factor += 1 - d6();

    // See also https://forum.mongoosepublishing.com/threads/world-builders-handbook-feedback.124027/page-9
    if (isAgricultural(planet)) factor += 1 - d6();

    // Depletion stops at 2 and the system's bodies go on top of that: "treat the value as 2
    // plus the number of planetoid belts and gas giants".
    factor = Math.max(2, factor);

    if (planet.techLevel.code >= 8)
      factor += starSystem.gasGiants + this.otherPlanetoidBelts(starSystem, planet);

    return factor;
  }

  // WBH 187 counts "each non-mainworld planetoid belt", so a belt does not count itself. Its
  // own resources are already in its resource rating.
  static otherPlanetoidBelts(starSystem, planet) {
    const isBelt = planet.orbitType === ORBIT_TYPES.PLANETOID_BELT;
    return Math.max(0, starSystem.planetoidBelts - (isBelt ? 1 : 0));
  }

  // WBH 187
  static labourFactor(planet) {
    return Math.max(0, planet.population.code - 1);
  }

  // WBH 187
  static infrastructure(planet) {
    const pop = planet.population.code;
    let infrastructure = planet.economics.importance;

    if (pop >= 7) infrastructure += twoD6();
    else if (pop >= 4) infrastructure += d6();

    return Math.max(0, infrastructure);
  }

  // WBH 187
  static efficiencyDMs(planet) {
    const { concentrationRating: pcr, progressiveness, expansionism } = planet.population;
    const gov = planet.government.code;
    const law = planet.lawLevel.code;
    let dm = 0;

    if ([0, 3, 6, 9, 11, 12, 15].includes(gov)) dm -= 1;
    else if ([1, 2, 4, 5, 8].includes(gov)) dm += 1;

    if (law <= 4) dm += 1;
    else if (law >= 10) dm -= 1;

    if (pcr <= 3) dm -= 1;
    else if (pcr >= 8) dm += 1;

    if (progressiveness <= 3) dm -= 1;
    else if (progressiveness >= 9) dm += 1;

    if (expansionism <= 3) dm -= 1;
    else if (expansionism >= 9) dm += 1;

    return dm;
  }

  // WBH 187-188
  static efficiency(planet) {
    const roll = planet.population.code >= 7 ? d3() + d3() - 4 : twoD6() - 7;
    const efficiency = roll + this.efficiencyDMs(planet);

    // "a factor of 0 is always treated as +1 instead"
    if (efficiency === 0) return 1;
    return Math.min(5, Math.max(-5, efficiency));
  }

  // WBH 188 - only efficiency can be negative; any other factor of 0 counts as 1.
  static resourceUnits({ resourceFactor, labourFactor, infrastructure, efficiency }) {
    return (
      Math.max(1, resourceFactor) *
      Math.max(1, labourFactor) *
      Math.max(1, infrastructure) *
      efficiency
    );
  }

  // WBH 189 - "All GWP modifiers are multiplied together"
  static gwpModifier(planet) {
    let modifier = Math.max(0.05, planet.techLevel.code / 10);
    modifier *= this.PORT_MODIFIERS[planet.starPort] ?? 1;
    modifier *= this.GOVERNMENT_MODIFIERS[planet.government.code] ?? 1;

    for (const [applies, tradeCodeModifier] of this.TRADE_CODE_MODIFIERS)
      if (applies(planet)) modifier *= tradeCodeModifier;

    return modifier;
  }

  // WBH 188-189
  static perCapitaGWP(planet) {
    const { resourceFactor, infrastructure, efficiency } = planet.economics;
    const baseValue = Math.max(2, Math.min(infrastructure + resourceFactor, 2 * infrastructure));
    const gwp = 1000 * baseValue * this.gwpModifier(planet);

    return efficiency > 0 ? gwp * efficiency : gwp / -(efficiency - 1);
  }

  // WBH 190. TL2-4 takes no DM.
  static baseWTN(planet) {
    const tl = planet.techLevel.code;
    let wtn = planet.population.code;

    if (tl <= 1) wtn -= 1;
    else if (tl >= 15) wtn += 3;
    else if (tl >= 9) wtn += 2;
    else if (tl >= 5) wtn += 1;

    return wtn;
  }

  // WBH 190
  static wtnStarportModifier(baseWTN, starPort) {
    const modifiers = this.WTN_STARPORT_MODIFIERS[starPort];
    if (!modifiers) return 0;

    const band = Math.floor(Math.max(0, baseWTN) / 2);
    return modifiers[Math.min(band, modifiers.length - 1)];
  }

  // WBH 190
  static worldTradeNumber(planet) {
    const base = this.baseWTN(planet);
    return Math.max(0, base + this.wtnStarportModifier(base, planet.starPort));
  }

  // WBH 190-191
  static inequalityRating(planet) {
    const { efficiency, infrastructure } = planet.economics;
    const gov = planet.government.code;
    const law = planet.lawLevel.code;
    let rating = 50 - efficiency * 5 + (twoD6() - 7) * 2;

    if ([6, 11, 15].includes(gov)) rating += 10;
    else if ([0, 1, 3, 9, 12].includes(gov)) rating += 5;
    else if ([4, 8].includes(gov)) rating -= 5;
    else if (gov === 2) rating -= 10;

    if (law >= 9) rating += law - 8;

    rating += planet.population.concentrationRating;
    rating -= infrastructure;

    // The book defines 0 as equal shares and 100 as one person holding everything, but gives
    // no cap. Extreme worlds can roll past both ends, which would turn the development score
    // negative. See README.md.
    return Math.min(100, Math.max(0, rating));
  }

  // WBH 191
  static developmentScore({ perCapitaGWP, inequalityRating }) {
    return (perCapitaGWP / 1000) * (1 - inequalityRating / 100);
  }

  // WBH 191. The DM for interstellar polity policy is the Referee's and is not applied.
  static tariffDMs(planet) {
    const { xenophilia } = planet.population;
    const gov = planet.government.code;
    let dm = 0;

    if (gov === 0) dm -= 7;
    else if (gov === 2 || gov === 4) dm -= 4;
    else if (gov === 9) dm += 2;

    if (planet.lawLevel.code >= 9) dm += 2;

    // planet.freeport is not yet assigned by any pipeline step; defaults to falsy.
    if (planet.freeport) dm -= 7;

    if (xenophilia <= 3) dm += 2;
    else if (xenophilia >= 9) dm -= 2;

    // "positive DM for a negative modifier"
    return dm - this.wtnStarportModifier(this.baseWTN(planet), planet.starPort);
  }

  // WBH 191, Tariff Rates. A `varying` tariff has no rate of its own: the book rolls
  // 1D x 1D% for each type of trade good, which is left to the caller.
  static resolveTariffRoll(roll) {
    if (roll <= 3) return { regime: 'free_trade', rate: null };
    if (roll === 4) return this.limitedTariff('foreign_polity');
    if (roll === 5) return this.limitedTariff('class_goods');
    if (roll === 6) return this.ratedTariff('low');
    if (roll === 7) return this.ratedTariff('moderate');
    if (roll <= 9) return { regime: 'varying', rate: null };
    if (roll <= 11) return this.ratedTariff('high');
    if (roll <= 13) return this.ratedTariff('extreme');
    return this.ratedTariff('prohibitive');
  }

  static ratedTariff(regime) {
    return { regime, rate: this.TARIFF_RATE_ROLLS[regime]() };
  }

  // A definition can pin the regime alone, which leaves the rate to be rolled for it.
  static pinnedTariffs({ regime, rate }) {
    if (this.RATELESS_TARIFF_REGIMES.includes(regime)) return { regime, rate: null };
    if (this.LIMITED_TARIFF_REGIMES.includes(regime))
      return Number.isFinite(rate)
        ? { regime, rate, rateRegime: null }
        : this.limitedTariff(regime);
    return Number.isFinite(rate) ? { regime, rate } : this.ratedTariff(regime);
  }

  // "Roll again with 1D+5, ignoring the DMs". rateRegime is the row that second roll landed
  // on, without which a null rate could not be told from a missing one.
  static limitedTariff(regime) {
    const { regime: rateRegime, rate } = this.resolveTariffRoll(d6() + 5);
    return { regime, rate, rateRegime };
  }
}

module.exports = EconomicsGenerator;
