'use strict';

const CultureGenerator = require('../population/CultureGenerator');

// A faction or nation as the social rules expect to see a world. The rule functions read and
// write a planet, so this stands in for one: what belongs to the faction is its own, and the
// size, atmosphere, starport and the rest are read through from the real planet, which is never
// written to.
//
// The population code is the world's. Government (WBH 156) and tech level (WBH 180) DMs use it
// whatever the faction's size, and so do the trade codes. Only culture uses the faction's own.
class FactionWorldView {
  static forFaction(planet, faction) {
    const view = Object.create(planet);
    view.population = { ...planet.population };
    view.government = { ...faction.government };
    view.lawLevel = { ...faction.lawLevel };
    view.techLevel = { ...faction.techLevel };
    view.buildLog = [];
    // Read by the DMs the book applies to every nation of a Government 7 world on top of those
    // for its own government.
    view.isBalkanised = true;
    // Read by the trade code that depends on government.
    view.worldGovernmentCode = planet.government.code;
    return view;
  }

  static forNation(planet, faction, nation) {
    const view = FactionWorldView.forFaction(planet, faction);
    view.techLevel = { code: nation.highCommonTechLevel };
    return view;
  }

  // WBH 181 - a faction's culture is "based on their individual PGL values".
  static forCulture(planet, faction, { isHost }) {
    const view = FactionWorldView.forFaction(planet, faction);
    view.population.code = FactionWorldView.populationCode(faction.population);
    for (const trait of CultureGenerator.TRAITS) delete view.population[trait];
    // A pinned culture is the world's, and the world's culture is the starport host's.
    if (!isHost) view.cultureFromDefinition = null;
    return view;
  }

  static populationCode(population) {
    return Math.max(1, String(Math.floor(population)).length - 1);
  }
}

module.exports = FactionWorldView;
