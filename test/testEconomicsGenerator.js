'use strict';

const chai = require('chai');
const { ROLL_CACHE, clearCache } = require('../dice');
const { ORBIT_TYPES } = require('../utils');
const EconomicsGenerator = require('../economics/EconomicsGenerator');
const { assignEconomics } = require('../population/assignEconomics');

chai.should();
const expect = chai.expect;

// Population 8, TL 9, starport C, atmosphere 9 and hydrographics 9: no trade code of this
// world modifies its economy, and nothing else about it carries an importance modifier.
const makePlanet = ({
  pop = 8,
  pcr = 5,
  progressiveness = 6,
  expansionism = 6,
  xenophilia = 6,
  census = 1e8,
  gov = 7,
  law = 5,
  tl = 9,
  starPort = 'C',
  size = 5,
  atm = 9,
  hyd = 9,
  rating = 7,
  orbitType = ORBIT_TYPES.TERRESTRIAL,
  economics = {},
} = {}) => ({
  orbitType,
  starPort,
  size,
  resourceRating: rating,
  economics,
  atmosphere: { code: atm },
  hydrographics: { code: hyd },
  population: {
    code: pop,
    concentrationRating: pcr,
    censusPopulation: census,
    progressiveness,
    expansionism,
    xenophilia,
  },
  government: { code: gov },
  lawLevel: { code: law },
  techLevel: { code: tl },
});

const makeSystem = (overrides = {}) => ({
  gasGiants: 0,
  planetoidBelts: 0,
  bases: [],
  ...overrides,
});

const AGRICULTURAL = { atm: 9, hyd: 5, pop: 6 };
const INDUSTRIAL = { atm: 9, hyd: 5, pop: 9 };
const BELT = { orbitType: ORBIT_TYPES.PLANETOID_BELT, size: 0, atm: 0, hyd: 0 };

// Each row is [input, value, expected].
const check = (fn, rows) => {
  for (const [input, value, expected] of rows)
    it(`${input} ${value} gives ${expected}`, function () {
      fn(makePlanet({ [input]: value })).should.be.closeTo(expected, 1e-9);
    });
};

describe('EconomicsGenerator', function () {
  beforeEach(clearCache);
  afterEach(clearCache);

  describe('importance (WBH 186)', function () {
    check(
      (planet) => EconomicsGenerator.importance(makeSystem(), planet),
      [
        ['starPort', 'A', 1],
        ['starPort', 'B', 1],
        ['starPort', 'C', 0],
        ['starPort', 'D', -1],
        ['starPort', 'E', -1],
        ['starPort', 'X', -1],
        ['pop', 3, -1],
        ['pop', 7, 0],
        ['pop', 8, 0],
        ['tl', 0, -1],
        ['tl', 8, -1],
        ['tl', 9, 0],
        ['tl', 10, 1],
        ['tl', 15, 1],
        ['tl', 16, 2],
      ]
    );

    it('adds 1 for high population and 1 for industrial', function () {
      EconomicsGenerator.importance(makeSystem(), makePlanet(INDUSTRIAL)).should.equal(2);
    });

    it('needs two bases for the base modifier', function () {
      EconomicsGenerator.importance(makeSystem({ bases: ['N'] }), makePlanet()).should.equal(0);
      EconomicsGenerator.importance(makeSystem({ bases: ['N', 'S'] }), makePlanet()).should.equal(
        1
      );
    });

    it('holds a secondary world to the importance of the main world (WBH 193)', function () {
      const mainWorld = makePlanet({ economics: { importance: -1 } });
      const system = makeSystem({ mainWorld });
      EconomicsGenerator.importance(system, makePlanet({ starPort: 'A' })).should.equal(-1);
      EconomicsGenerator.importance(system, makePlanet({ starPort: 'D', pop: 3 })).should.equal(-2);
    });

    it('does not hold a world to a main world that has no economy', function () {
      const system = makeSystem({ mainWorld: { economics: undefined } });
      EconomicsGenerator.importance(system, makePlanet({ starPort: 'A' })).should.equal(1);
    });
  });

  describe('resource factor (WBH 187)', function () {
    const system = makeSystem({ gasGiants: 4, planetoidBelts: 2 });
    const factor = (planet, sys = system) =>
      EconomicsGenerator.resourceFactor(sys, makePlanet(planet));

    it('starts from the resource rating', function () {
      factor({ rating: 7 }, makeSystem()).should.equal(7);
    });

    it('adds the gas giants and belts from TL8', function () {
      factor({ rating: 7, tl: 7 }).should.equal(7);
      factor({ rating: 7, tl: 8 }).should.equal(13);
    });

    it('depletes an agricultural or an industrial world by 1D-1', function () {
      ROLL_CACHE.push(3, 3);
      factor({ ...AGRICULTURAL, rating: 11, tl: 8 }).should.equal(15); // Zed Prime's figures
      factor({ ...INDUSTRIAL, rating: 11, tl: 7 }).should.equal(9);
    });

    it('depletes to no less than 2 before the system bodies are added', function () {
      ROLL_CACHE.push(6, 6);
      factor({ ...AGRICULTURAL, rating: 3, tl: 7 }).should.equal(2);
      factor({ ...AGRICULTURAL, rating: 3, tl: 8 }).should.equal(8);
    });

    it('does not count a belt main world as one of the other belts', function () {
      factor({ ...BELT, rating: 5, pop: 8 }).should.equal(10);
      factor({ ...BELT, rating: 5, pop: 8 }, makeSystem()).should.equal(5);
    });

    it('rolls 2D when no resource rating was ever determined', function () {
      ROLL_CACHE.push(4, 5);
      factor({ rating: null }, makeSystem()).should.equal(9);
    });
  });

  describe('labour factor (WBH 187)', function () {
    check(
      (planet) => EconomicsGenerator.labourFactor(planet),
      [
        ['pop', 1, 0],
        ['pop', 2, 1],
        ['pop', 9, 8],
      ]
    );
  });

  describe('infrastructure (WBH 187)', function () {
    for (const [pop, importance, expected] of [
      [3, 1, 1],
      [4, 1, 5],
      [6, 1, 5],
      [7, 1, 10],
      [3, -1, 0],
    ])
      it(`is ${expected} for population ${pop} and importance ${importance}`, function () {
        ROLL_CACHE.push(4, 5);
        EconomicsGenerator.infrastructure(
          makePlanet({ pop, economics: { importance } })
        ).should.equal(expected);
      });
  });

  describe('efficiency DMs (WBH 187)', function () {
    check(
      (planet) => EconomicsGenerator.efficiencyDMs(planet),
      [
        ...[0, 3, 6, 9, 11, 12, 15].map((gov) => ['gov', gov, -1]),
        ...[1, 2, 4, 5, 8].map((gov) => ['gov', gov, 1]),
        ...[7, 10, 13, 14].map((gov) => ['gov', gov, 0]),
        ['law', 4, 1],
        ['law', 5, 0],
        ['law', 9, 0],
        ['law', 10, -1],
        ['pcr', 3, -1],
        ['pcr', 4, 0],
        ['pcr', 7, 0],
        ['pcr', 8, 1],
        ['progressiveness', 3, -1],
        ['progressiveness', 4, 0],
        ['progressiveness', 8, 0],
        ['progressiveness', 9, 1],
        ['expansionism', 3, -1],
        ['expansionism', 4, 0],
        ['expansionism', 8, 0],
        ['expansionism', 9, 1],
      ]
    );

    it('treats 0 as 1 and holds the factor to +5 and -5', function () {
      ROLL_CACHE.push(3, 4, 6, 6, 1, 1);
      EconomicsGenerator.efficiency(makePlanet({ pop: 5 })).should.equal(1);
      EconomicsGenerator.efficiency(makePlanet({ pop: 5, gov: 5 })).should.equal(5);
      EconomicsGenerator.efficiency(makePlanet({ pop: 5, gov: 0 })).should.equal(-5);
    });
  });

  describe('resource units (WBH 188)', function () {
    it('treats a factor of 0 as 1', function () {
      EconomicsGenerator.resourceUnits({
        resourceFactor: 5,
        labourFactor: 0,
        infrastructure: 0,
        efficiency: -2,
      }).should.equal(-10);
    });
  });

  describe('GWP modifiers (WBH 188-189)', function () {
    // TL 10 makes the tech level modifier 1, leaving only the one under test.
    const total = (overrides) =>
      EconomicsGenerator.gwpModifier(makePlanet({ tl: 10, ...overrides }));

    for (const [port, expected] of Object.entries({
      A: 1.5,
      B: 1.2,
      C: 1,
      D: 0.8,
      E: 0.5,
      F: 0.9,
      G: 0.7,
      H: 0.4,
      Y: 0.2,
      X: 0.2,
    }))
      it(`multiplies by ${expected} for port ${port}`, function () {
        total({ starPort: port }).should.be.closeTo(expected, 1e-9);
        total({ starPort: port, tl: 8 }).should.be.closeTo(expected * 0.8, 1e-9);
      });

    [1, 1.5, 1.2, 0.8, 1.2, 1.3, 0.6, 1, 0.9, 0.8, 1, 0.7, 1, 0.6, 0.5, 0.8].forEach(
      (expected, gov) =>
        it(`multiplies by ${expected} for government ${gov}`, function () {
          total({ gov }).should.be.closeTo(expected, 1e-9);
        })
    );

    it('has a floor of 0.05 at TL0', function () {
      total({ tl: 0 }).should.be.closeTo(0.05, 1e-9);
    });

    for (const [name, world, expected] of [
      ['agricultural and non-industrial', { atm: 9, hyd: 5, pop: 6 }, 0.81],
      ['asteroid and non-agricultural', { size: 0, atm: 0, hyd: 0 }, 1.08],
      ['garden', { size: 7, atm: 5, hyd: 6 }, 1.2],
      ['industrial', INDUSTRIAL, 1.1],
      ['poor', { atm: 5, hyd: 3 }, 0.8],
      ['rich', { atm: 6, hyd: 9 }, 1.2],
    ])
      it(`multiplies by ${expected} for a world that is ${name}`, function () {
        total(world).should.be.closeTo(expected, 1e-9);
      });
  });

  describe('gross world product (WBH 188-189)', function () {
    const perCapita = (resourceFactor, infrastructure, efficiency) =>
      EconomicsGenerator.perCapitaGWP(
        makePlanet({ tl: 10, economics: { resourceFactor, infrastructure, efficiency } })
      );

    it('limits the base value to twice the infrastructure, and to no less than 2', function () {
      perCapita(15, 13, 1).should.be.closeTo(26000, 1e-6);
      perCapita(5, 13, 1).should.be.closeTo(18000, 1e-6);
      perCapita(5, 0, 1).should.be.closeTo(2000, 1e-6);
    });

    it('multiplies by a positive efficiency and divides by a negative one less 1', function () {
      perCapita(15, 13, 3).should.be.closeTo(78000, 1e-6);
      perCapita(15, 13, -1).should.be.closeTo(13000, 1e-6);
    });

    it('totals over the census population, not the population code', function () {
      const planet = makePlanet({ census: 1.8e8 });
      assignEconomics(makeSystem(), planet);
      planet.economics.totalGWP.should.be.closeTo(planet.economics.perCapitaGWP * 1.8e8, 1);
    });
  });

  describe('world trade number (WBH 190)', function () {
    check(
      (planet) => EconomicsGenerator.baseWTN(planet),
      [
        ['tl', 0, 7],
        ['tl', 1, 7],
        ['tl', 2, 8],
        ['tl', 4, 8],
        ['tl', 5, 9],
        ['tl', 8, 9],
        ['tl', 9, 10],
        ['tl', 14, 10],
        ['tl', 15, 11],
      ]
    );

    const rows = {
      A: [3, 2, 2, 1, 1, 0, 0, 0],
      B: [2, 2, 1, 1, 0, 0, -1, -2],
      C: [2, 1, 1, 0, 0, -1, -2, -3],
      D: [1, 1, 0, 0, -1, -2, -3, -4],
      E: [1, 0, 0, -1, -2, -3, -4, -5],
      X: [0, 0, -5, -6, -7, -8, -9, -10],
    };
    for (const [starPort, modifiers] of Object.entries(rows))
      it(`reads the whole class ${starPort} column of the starport table`, function () {
        modifiers.forEach((expected, band) => {
          EconomicsGenerator.wtnStarportModifier(band * 2, starPort).should.equal(expected);
          EconomicsGenerator.wtnStarportModifier(band * 2 + 1, starPort).should.equal(expected);
        });
      });

    it('extends the table past both ends and gives a spaceport no modifier', function () {
      EconomicsGenerator.wtnStarportModifier(-1, 'A').should.equal(3);
      EconomicsGenerator.wtnStarportModifier(18, 'X').should.equal(-10);
      EconomicsGenerator.wtnStarportModifier(8, 'F').should.equal(0);
    });

    it('is never less than 0', function () {
      EconomicsGenerator.worldTradeNumber(
        makePlanet({ pop: 4, starPort: 'X', tl: 3 })
      ).should.equal(0);
    });
  });

  describe('inequality rating (WBH 190-191)', function () {
    const rating = (overrides, economics = {}) =>
      EconomicsGenerator.inequalityRating(
        makePlanet({
          pcr: 0,
          ...overrides,
          economics: { efficiency: 1, infrastructure: 0, ...economics },
        })
      );

    // 2D of 7 leaves 50 - 5 for the efficiency of 1.
    [5, 5, -10, 5, -5, 0, 10, 0, -5, 5, 0, 10, 5, 0, 0, 10].forEach((dm, gov) =>
      it(`takes ${dm} for government ${gov}`, function () {
        ROLL_CACHE.push(3, 4);
        rating({ gov }).should.equal(45 + dm);
      })
    );

    it('takes the law, concentration, infrastructure and roll', function () {
      ROLL_CACHE.push(3, 4, 3, 4, 3, 4, 3, 4, 4, 5);
      rating({ law: 8 }).should.equal(45);
      rating({ law: 9 }).should.equal(46);
      rating({ pcr: 3 }).should.equal(48);
      rating({}, { infrastructure: 13 }).should.equal(32);
      rating({}).should.equal(49);
    });

    it('stays within 0 and 100', function () {
      ROLL_CACHE.push(6, 6, 1, 1);
      rating({ gov: 15, law: 15, pcr: 9 }, { efficiency: -5 }).should.equal(100);
      rating({ gov: 2 }, { efficiency: 5, infrastructure: 17 }).should.equal(0);
    });
  });

  describe('tariffs (WBH 191)', function () {
    check(
      (planet) => EconomicsGenerator.tariffDMs(planet),
      [
        // Population 8 at TL9 has a base WTN of 10, where starport C is -1, hence DM+1.
        ['gov', 7, 1],
        ['gov', 0, -6],
        ['gov', 2, -3],
        ['gov', 4, -3],
        ['gov', 9, 3],
        ['law', 8, 1],
        ['law', 9, 3],
        ['xenophilia', 3, 3],
        ['xenophilia', 4, 1],
        ['xenophilia', 8, 1],
        ['xenophilia', 9, -1],
        ['starPort', 'A', 0],
        ['starPort', 'X', 8],
        // A base WTN of 8, which takes nothing for starport C.
        ['tl', 4, 0],
      ]
    );

    for (const [roll, dice, expected] of [
      [3, [], { regime: 'free_trade', rate: null }],
      [4, [2, 3, 4], { regime: 'foreign_polity', rate: 7, rateRegime: 'moderate' }],
      [4, [3], { regime: 'foreign_polity', rate: null, rateRegime: 'varying' }],
      [5, [1, 5], { regime: 'class_goods', rate: 5, rateRegime: 'low' }],
      [5, [6, 3, 4], { regime: 'class_goods', rate: 35, rateRegime: 'high' }],
      [6, [4], { regime: 'low', rate: 4 }],
      [7, [4, 4], { regime: 'moderate', rate: 8 }],
      [9, [], { regime: 'varying', rate: null }],
      [11, [4, 4], { regime: 'high', rate: 40 }],
      [13, [4, 4], { regime: 'extreme', rate: 80 }],
      [14, [4, 4], { regime: 'prohibitive', rate: 160 }],
    ])
      it(`resolves ${roll}${dice.length ? ` then ${dice}` : ''} to ${expected.regime} ${expected.rateRegime ?? ''}`, function () {
        ROLL_CACHE.push(...dice);
        EconomicsGenerator.resolveTariffRoll(roll).should.deep.equal(expected);
      });
  });

  describe('WBH 192-193 worked examples', function () {
    it('reproduces Zed Secundus, C340552-9', function () {
      // Infrastructure 4, efficiency 9, inequality 6, tariff 7. The Referee credits the
      // moon with the one gas giant it orbits.
      ROLL_CACHE.push(4, 4, 5, 3, 3, 3, 4);
      const planet = makePlanet({
        size: 3,
        atm: 4,
        hyd: 0,
        pop: 5,
        gov: 5,
        law: 2,
        tl: 9,
        rating: 6,
        pcr: 8,
        progressiveness: 10,
        expansionism: 9,
        xenophilia: 5,
        census: 5e5,
      });
      planet.freeport = true;
      assignEconomics(makeSystem({ gasGiants: 1 }), planet);

      const { economics } = planet;
      economics.importance.should.equal(-1);
      economics.resourceFactor.should.equal(7);
      economics.labourFactor.should.equal(4);
      economics.infrastructure.should.equal(3);
      economics.efficiency.should.equal(5);
      economics.resourceUnits.should.equal(420);
      economics.perCapitaGWP.should.be.closeTo(25272, 1e-6);
      economics.worldTradeNumber.should.equal(7);
      economics.inequalityRating.should.equal(28);
      economics.developmentScore.should.be.closeTo(18.2, 0.01);
      economics.tariffs.should.deep.equal({ regime: 'free_trade', rate: null });
    });

    it('reproduces the whole-world figures of Zed Prime, C566776-8', function () {
      ROLL_CACHE.push(3, 6, 6);
      const planet = makePlanet({
        size: 5,
        atm: 6,
        hyd: 6,
        pop: 7,
        gov: 7,
        law: 6,
        tl: 8,
        rating: 11,
        pcr: 3,
        census: 1.8e7,
      });
      assignEconomics(makeSystem({ gasGiants: 4, planetoidBelts: 2 }), planet);

      const { economics } = planet;
      economics.importance.should.equal(1);
      economics.resourceFactor.should.equal(15);
      economics.labourFactor.should.equal(6);
      economics.infrastructure.should.equal(13);
      economics.resourceUnits.should.equal(15 * 6 * 13 * economics.efficiency);
      economics.worldTradeNumber.should.equal(8);
      expect(EconomicsGenerator.efficiencyDMs(planet)).to.equal(-1);
    });
  });
});
