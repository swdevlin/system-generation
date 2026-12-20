'use strict';

const CultureGenerator = require('../population/CultureGenerator');
const EconomicsGenerator = require('../economics/EconomicsGenerator');

const STAR_LINKS = ['companion', 'close', 'near', 'far'];
const MAX_EFFICIENCY = 5;
const MAX_INEQUALITY = 100;

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isAbsent = (value) => value === undefined || value === null;

const integer = { accepts: Number.isInteger, expected: 'an integer' };
const nonNegativeInteger = {
  accepts: (value) => Number.isInteger(value) && value >= 0,
  expected: 'a non-negative integer',
};
const nonNegativeNumber = {
  accepts: (value) => Number.isFinite(value) && value >= 0,
  expected: 'a non-negative number',
};
const integerBetween = (min, max) => ({
  accepts: (value) => Number.isInteger(value) && value >= min && value <= max,
  expected: `an integer from ${min} to ${max}`,
});

const ECONOMICS_RULES = {
  importance: integer,
  resourceFactor: nonNegativeInteger,
  labourFactor: nonNegativeInteger,
  infrastructure: nonNegativeInteger,
  // WBH 188 - "a factor of 0 is always treated as +1 instead"
  efficiency: {
    accepts: (value) => Number.isInteger(value) && value !== 0 && Math.abs(value) <= MAX_EFFICIENCY,
    expected: `an integer from -${MAX_EFFICIENCY} to ${MAX_EFFICIENCY}, and not 0`,
  },
  resourceUnits: integer,
  perCapitaGWP: nonNegativeNumber,
  totalGWP: nonNegativeNumber,
  worldTradeNumber: nonNegativeInteger,
  inequalityRating: integerBetween(0, MAX_INEQUALITY),
  developmentScore: nonNegativeNumber,
  tariffs: { accepts: isObject, expected: 'an object' },
};

const CULTURE_RULES = Object.fromEntries(
  CultureGenerator.TRAITS.map((trait) => [
    trait,
    integerBetween(CultureGenerator.MINIMUM, CultureGenerator.MAXIMUMS[trait]),
  ])
);

const TARIFF_RULES = {
  regime: {
    accepts: (value) => EconomicsGenerator.TARIFF_REGIMES.includes(value),
    expected: `one of ${EconomicsGenerator.TARIFF_REGIMES.join(', ')}`,
  },
  rate: nonNegativeNumber,
};

const blockError = (block, rules, path) => {
  if (isAbsent(block)) return null;
  if (!isObject(block)) return `${path} must be an object`;

  for (const [name, value] of Object.entries(block)) {
    if (!Object.hasOwn(rules, name)) return `${path}.${name} is not a recognised value`;
    if (!isAbsent(value) && !rules[name].accepts(value))
      return `${path}.${name} must be ${rules[name].expected}`;
  }

  return null;
};

const tariffsError = (tariffs, path) => {
  if (isAbsent(tariffs)) return null;
  if (isAbsent(tariffs.regime)) return `${path}.regime is required`;

  const error = blockError(tariffs, TARIFF_RULES, path);
  if (error) return error;

  if (
    !isAbsent(tariffs.rate) &&
    EconomicsGenerator.RATELESS_TARIFF_REGIMES.includes(tariffs.regime)
  )
    return `${path}.rate cannot be set when the regime is ${tariffs.regime}`;

  return null;
};

const worldError = (world, path) => {
  if (!isObject(world)) return null;

  return (
    blockError(world.economics, ECONOMICS_RULES, `${path}.economics`) ||
    tariffsError(world.economics?.tariffs, `${path}.economics.tariffs`) ||
    blockError(world.culture, CULTURE_RULES, `${path}.culture`)
  );
};

const starError = (star, path) => {
  if (!isObject(star)) return null;

  const mainWorldError = worldError(star.mainWorld, `${path}.mainWorld`);
  if (mainWorldError) return mainWorldError;

  for (const [i, body] of (star.bodies ?? []).entries()) {
    const bodyPath = `${path}.bodies[${i}]`;
    const bodyError = worldError(body, bodyPath);
    if (bodyError) return bodyError;

    for (const [j, moon] of (body?.moons ?? []).entries()) {
      const moonError = worldError(moon, `${bodyPath}.moons[${j}]`);
      if (moonError) return moonError;
    }
  }

  for (const link of STAR_LINKS) {
    const linkError = starError(star[link], `${path}.${link}`);
    if (linkError) return linkError;
  }

  return null;
};

// The first error in the `economics` and `culture` blocks of any world a hex definition
// names, or null.
const socialDefinitionError = (definition, path) => {
  if (!isObject(definition)) return null;

  return (
    worldError(definition.counts?.mainWorld, `${path}.counts.mainWorld`) ||
    worldError(definition.mainWorld, `${path}.mainWorld`) ||
    starError(definition.primary, `${path}.primary`)
  );
};

module.exports = { socialDefinitionError };
