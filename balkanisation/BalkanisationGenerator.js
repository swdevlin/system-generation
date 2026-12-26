'use strict';

const CultureGenerator = require('../population/CultureGenerator');
const EconomicsGenerator = require('../economics/EconomicsGenerator');
const TechLevelGenerator = require('../techLevel/TechLevelGenerator');
const { assignGovernmentDetails } = require('../government/assignGovernmentDetails');
const { assignLawDetails } = require('../lawLevel/assignLawDetails');
const habitabilityRating = require('../utils/habitabilityRating');
const FactionGenerator = require('./FactionGenerator');
const FactionRelationshipGenerator = require('./FactionRelationshipGenerator');
const FactionWorldView = require('./FactionWorldView');
const NationGenerator = require('./NationGenerator');
const PopulationShareAllocator = require('./PopulationShareAllocator');

// WBH 156-193, worlds with Government 7: the factions and nations that share the world out. The
// only writer of planet.balkanisation.
//
// The stages are separate because the world's own social passes run between them, in the order
// applyPopulationDetails gives. One nation hosts the starport, and the law level, tech level and
// culture of the world are that nation's.
class BalkanisationGenerator {
  // WBH 181 - "a result of C (12) or greater indicates divergence among nations"
  static DIVERGENT_DIVERSITY = 12;

  static applies(planet) {
    return planet.government.code === FactionGenerator.BALKANISED && planet.population.code > 0;
  }

  // Everything the later stages read: who the factions and nations are, their law and tech levels.
  static assignFactions(planet, { allowCaptiveGovernment = true, nationMultipliers } = {}) {
    planet.balkanisation = null;
    if (!this.applies(planet)) return;

    const factions = FactionGenerator.generate(planet, { allowCaptiveGovernment });
    for (const faction of factions) NationGenerator.generate(planet, faction, nationMultipliers);
    PopulationShareAllocator.assignMajorCities(
      factions.flatMap((faction) => faction.nations),
      planet.population.majorCityPopulations
    );

    const host = FactionGenerator.chooseStarportHost(factions, planet.lawLevel.code);
    // WBH 171 - "the largest, is host to the world's downport"
    const [hostNation] = host.nations;

    planet.balkanisation = {
      worldDiversity: null,
      starportNation: hostNation.designation,
      factions,
      relationships: FactionRelationshipGenerator.generate(factions),
    };

    for (const faction of factions)
      faction.lawLevel.code =
        faction === host
          ? planet.lawLevel.code
          : FactionGenerator.rollLawLevel(faction.government.code);

    this.assignCommonTechLevels(planet, hostNation);

    planet.buildLog?.push({
      Balkanisation: {
        factions: factions.map(({ designation, government, nations }) => ({
          designation,
          governmentCode: government.code,
          nations: nations.length,
        })),
        starportNation: hostNation.designation,
      },
    });
  }

  // Shares out a world that already has its social characteristics, and returns only the result.
  // What the world holds is taken as the starport host's, and the planet is not written to.
  static generateFor(original, options) {
    const planet = structuredClone(original);
    planet.habitabilityRating ??= habitabilityRating(planet);
    const { population, lawLevel, techLevel } = structuredClone(planet);

    this.assignFactions(planet, options);

    planet.cultureFromDefinition = this.traits(population);
    if (population.diversity == null) CultureGenerator.assign(planet);
    this.assignCulture(planet);

    this.assignGovernmentDetails(planet);
    if (this.hasEconomicFactors(planet)) this.assignEconomics(planet);
    this.assignLawDetails(planet);
    this.assignTechLevelDetails(planet);

    const host = this.hostFaction(planet);
    Object.assign(host.lawLevel, this.known(lawLevel));
    Object.assign(host.techLevel, this.known(techLevel));

    return planet.balkanisation;
  }

  static hasEconomicFactors({ economics }) {
    return ['resourceFactor', 'infrastructure', 'efficiency'].every((factor) =>
      Number.isFinite(economics?.[factor])
    );
  }

  static known(details) {
    return Object.fromEntries(Object.entries(details).filter(([, value]) => value != null));
  }

  static assignCommonTechLevels(planet, hostNation) {
    const { techLevel, population } = planet;
    techLevel.highCommonTechLevel = techLevel.code;
    // A world posted to POST /factions may already have one.
    techLevel.lowCommonTechLevel ??= TechLevelGenerator.lowCommonTechLevel(planet);

    for (const faction of planet.balkanisation.factions) {
      for (const nation of faction.nations)
        NationGenerator.assignCommonTechLevels(nation, {
          isHost: nation === hostNation,
          worldHigh: techLevel.highCommonTechLevel,
          worldLow: techLevel.lowCommonTechLevel,
          governmentCode: faction.government.code,
          concentrationRating: population.concentrationRating,
        });

      const [largest] = faction.nations;
      faction.techLevel = {
        code: largest.highCommonTechLevel,
        highCommonTechLevel: largest.highCommonTechLevel,
        lowCommonTechLevel: largest.lowCommonTechLevel,
      };
    }
  }

  // Runs after the world's own culture, whose diversity decides whether the factions differ.
  static assignCulture(planet) {
    const { balkanisation, population } = planet;
    balkanisation.worldDiversity = population.diversity;

    const host = this.hostFaction(planet);
    const isDivergent = population.diversity >= this.DIVERGENT_DIVERSITY;

    for (const faction of balkanisation.factions) {
      let source = population;
      if (isDivergent) {
        const view = FactionWorldView.forCulture(planet, faction, { isHost: faction === host });
        CultureGenerator.assign(view);
        source = view.population;
      }
      faction.culture = this.traits(source);
    }

    if (isDivergent) Object.assign(population, host.culture);
  }

  // WBH 158 - each faction has a structure of its own, and the world has none.
  static assignGovernmentDetails(planet) {
    Object.assign(planet.government, { centralisation: null, authority: null, structure: null });

    for (const faction of planet.balkanisation.factions) {
      const view = FactionWorldView.forFaction(planet, faction);
      assignGovernmentDetails(view);
      faction.government = view.government;
    }
  }

  // WBH 189-193, the optional balkanised world procedures. GWP is by nation and inequality by
  // faction, which has every value it depends on. The resource, labour, infrastructure and
  // efficiency factors, the WTN and the tariffs stay the world's.
  static assignEconomics(planet) {
    for (const faction of planet.balkanisation.factions) {
      const inequalityRating = EconomicsGenerator.inequalityRating(
        FactionWorldView.forFaction(planet, faction)
      );

      for (const nation of faction.nations) {
        nation.perCapitaGWP = EconomicsGenerator.perCapitaGWP(
          FactionWorldView.forNation(planet, faction, nation)
        );
        nation.developmentScore = EconomicsGenerator.developmentScore({
          perCapitaGWP: nation.perCapitaGWP,
          inequalityRating,
        });
      }

      const perCapitaGWP = this.weightedAverage(faction.nations, (nation) => nation.perCapitaGWP);
      faction.economics = {
        perCapitaGWP,
        totalGWP: perCapitaGWP * faction.population,
        inequalityRating,
        developmentScore: EconomicsGenerator.developmentScore({ perCapitaGWP, inequalityRating }),
      };
    }
  }

  // A value the definition pins on the world still stands.
  static averageWorldEconomics(planet) {
    const pinned = planet.economicsFromDefinition ?? {};
    const { economics, population, balkanisation } = planet;
    const average = (key) =>
      this.weightedAverage(balkanisation.factions, (faction) => faction.economics[key]);

    economics.perCapitaGWP = pinned.perCapitaGWP ?? average('perCapitaGWP');
    economics.totalGWP = pinned.totalGWP ?? economics.perCapitaGWP * population.censusPopulation;
    economics.inequalityRating =
      pinned.inequalityRating ?? Math.round(average('inequalityRating'));
    economics.developmentScore =
      pinned.developmentScore ?? EconomicsGenerator.developmentScore(economics);
  }

  static assignLawDetails(planet) {
    for (const faction of planet.balkanisation.factions) {
      const view = FactionWorldView.forFaction(planet, faction);
      assignLawDetails(view);
      faction.lawLevel = view.lawLevel;
    }
  }

  static assignTechLevelDetails(planet) {
    for (const faction of planet.balkanisation.factions) {
      const view = FactionWorldView.forFaction(planet, faction);
      TechLevelGenerator.computeTechLevelDetails(view);
      faction.techLevel = view.techLevel;
    }
  }

  // Law and tech details of the world are those of the nation at the starport.
  static copyHostDetailsToWorld(planet) {
    const host = this.hostFaction(planet);
    Object.assign(planet.lawLevel, host.lawLevel);
    Object.assign(planet.techLevel, host.techLevel);
  }

  // Why posted factions cannot have their cultures rolled, or null when they can or there are none.
  static cultureInputError({ balkanisation }) {
    if (balkanisation === undefined || balkanisation === null) return null;

    const { factions, starportNation } = balkanisation;
    if (!Array.isArray(factions) || factions.length === 0)
      return 'planet.balkanisation.factions must be a non-empty array';

    for (const faction of factions) {
      if (!Number.isInteger(faction?.government?.code) || !Number.isInteger(faction.lawLevel?.code))
        return 'each faction needs a government.code and a lawLevel.code';
      if (!Number.isInteger(faction.population) || faction.population < 1)
        return 'each faction needs a population of at least 1';
    }

    if (typeof starportNation !== 'string' || !this.hostFaction({ balkanisation }))
      return 'planet.balkanisation.starportNation must name a nation of one of the factions';
    return null;
  }

  static hostFaction({ balkanisation }) {
    const [designation] = balkanisation.starportNation.split('.');
    return balkanisation.factions.find((faction) => faction.designation === designation);
  }

  static traits(population) {
    return Object.fromEntries(CultureGenerator.TRAITS.map((trait) => [trait, population[trait]]));
  }

  static weightedAverage(parts, valueOf) {
    const population = parts.reduce((sum, part) => sum + part.population, 0);
    return parts.reduce((sum, part) => sum + valueOf(part) * (part.population / population), 0);
  }
}

module.exports = BalkanisationGenerator;
