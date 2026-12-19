'use strict';

const chai = require('chai');
const { ROLL_CACHE, clearCache } = require('../dice');
const StarportGenerator = require('../starport/StarportGenerator');
const StarportCapacityGenerator = require('../starportCapacity/StarportCapacityGenerator');
const TechLevelGenerator = require('../techLevel/TechLevelGenerator');
const EconomicsGenerator = require('../economics/EconomicsGenerator');
const TerrestrialPlanet = require('../terrestrialPlanet/terrestrialPlanet');
const assignSocialCharacteristics = require('../terrestrialPlanet/assignSocialCharacteristics');
const generateStarSystem = require('../solarSystems/generateStarSystem');

chai.should();

const makeWorld = ({
  pop = 7,
  census = 1.8e7,
  starPort = 'C',
  tl = 8,
  importance = 1,
  efficiency = 1,
  infrastructure = 5,
  worldTradeNumber,
  freeport,
} = {}) => ({
  starPort,
  freeport,
  population: { code: pop, censusPopulation: census },
  techLevel: { code: tl },
  atmosphere: { code: 6 },
  economics: { importance, efficiency, infrastructure, worldTradeNumber },
});

describe('starport rules', function () {
  beforeEach(clearCache);
  afterEach(clearCache);

  describe('class (WBH 193-194)', function () {
    for (const [pop, roll, expected] of [
      [7, 2, 'X'],
      [7, 3, 'E'],
      [7, 4, 'E'],
      [7, 5, 'D'],
      [7, 6, 'D'],
      [7, 7, 'C'],
      [7, 8, 'C'],
      [7, 9, 'B'],
      [7, 10, 'B'],
      [7, 11, 'A'],
      [2, 8, 'D'],
      [2, 9, 'C'],
      [3, 7, 'D'],
      [4, 8, 'C'],
      [8, 9, 'B'],
      [8, 10, 'A'],
      [9, 6, 'C'],
      [10, 8, 'B'],
      [10, 9, 'A'],
    ])
      it(`is ${expected} for population ${pop} on a roll of ${roll}`, function () {
        ROLL_CACHE.push(roll - 1, 1);
        StarportGenerator.rollClass({ population: { code: pop } }).should.equal(expected);
      });

    it('is no better than E for a world with no population', function () {
      ROLL_CACHE.push(6, 6, 1, 1);
      StarportGenerator.rollClass({ population: { code: 0 } }).should.equal('E');
      StarportGenerator.rollClass({ population: { code: 0 } }).should.equal('X');
    });
  });

  describe('bases (WBH 194)', function () {
    for (const [starPort, dice, expected] of [
      ['A', [8, 10, 8], ['N', 'S', 'M']],
      ['A', [7, 9, 7], []],
      ['B', [8, 9, 8], ['N', 'S', 'M']],
      ['B', [7, 8, 7], []],
      ['C', [9, 10], ['S', 'M']],
      ['C', [8, 9], []],
      ['D', [8], ['S']],
      ['D', [7], []],
      ['E', [], []],
      ['X', [], []],
    ])
      it(`gives class ${starPort} [${expected}] on [${dice}]`, function () {
        for (const roll of dice) ROLL_CACHE.push(roll - 4, 4);
        StarportGenerator.rollBases(starPort).should.deep.equal(expected);
        ROLL_CACHE.length.should.equal(0);
      });

    it('are rolled for a populated main world defined by a UWP', function () {
      // The chance that fifty class A worlds in a row have none is below 10^-25.
      let withBases = 0;
      for (let i = 0; i < 50; i++)
        if (generateStarSystem({ uwp: 'A867977-C' }, undefined, 1, 1).bases.length) withBases++;
      withBases.should.be.greaterThan(0);
    });

    it('are not rolled over the ones a definition states', function () {
      for (let i = 0; i < 10; i++)
        generateStarSystem(
          { uwp: 'A867977-C', bases: [] },
          undefined,
          1,
          1
        ).bases.should.deep.equal([]);
    });
  });

  describe('importance from bases (WBH 186)', function () {
    // Population 7, TL9, starport C: nothing else modifies it.
    const importance = (bases) =>
      EconomicsGenerator.importance(
        { bases },
        {
          starPort: 'C',
          size: 5,
          population: { code: 7 },
          techLevel: { code: 9 },
          government: { code: 7 },
          atmosphere: { code: 9 },
          hydrographics: { code: 9 },
          lawLevel: { code: 5 },
        }
      );

    for (const [bases, expected] of [
      [['N'], 0],
      [['N', 'S'], 1],
      [['N', 'C'], 0],
      [['N', 'S', 'C'], 1],
      [['W'], 1],
      [['N', 'W'], 2],
    ])
      it(`is ${expected} for [${bases}]`, function () {
        importance(bases).should.equal(expected);
      });
  });

  describe('tech level DMs (WBH 172)', function () {
    for (const [starPort, dm] of Object.entries({
      A: 6,
      B: 4,
      C: 2,
      D: 0,
      E: 0,
      F: 1,
      G: 0,
      H: 0,
      Y: 0,
      X: -4,
    }))
      it(`is ${dm} for class ${starPort}`, function () {
        TechLevelGenerator.starPortTechLevelDMs({ starPort }).should.equal(dm);
      });

    it('spread the main worlds of a populated subsector by starport class', function () {
      this.timeout(20000);
      const levels = { A: [], X: [] };
      for (let i = 0; i < 1500 && (levels.A.length < 20 || levels.X.length < 20); i++) {
        const { mainWorld } = generateStarSystem(undefined, { populated: true }, 1, 1);
        if (!mainWorld?.population.code) continue;
        mainWorld.techLevel.code.should.be.within(0, 16);
        levels[mainWorld.starPort]?.push(mainWorld.techLevel.code);
      }
      const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;
      // About 12 against 4.
      mean(levels.A).should.be.greaterThan(mean(levels.X) + 3);
    });

    it('does not read the placeholder class of a native world whose starport is not rolled yet', function () {
      const planet = new TerrestrialPlanet(6, 1);
      planet.atmosphere.code = 6;
      planet.hydrographics.code = 6;
      planet.starPort.should.equal('X');
      TechLevelGenerator.computeTechLevel(planet, { min: 1, max: 15, starportPending: true });
      const pending = planet.techLevel.dm;
      TechLevelGenerator.computeTechLevel(planet, { min: 1, max: 15 });
      planet.techLevel.dm.should.equal(pending - 4);
    });

    it('is left out of a native world generated without native technology', function () {
      const planet = new TerrestrialPlanet(6, 1);
      planet.atmosphere.code = 6;
      planet.hydrographics.code = 6;
      assignSocialCharacteristics({ age: 5 }, planet, { nativeTech: false });
      const starPort = planet.starPort;
      planet.starPort = 'D'; // a class with no DM
      const expected = TechLevelGenerator.techLevelDMs(planet);
      planet.starPort = starPort;
      planet.techLevel.dm.should.equal(expected);
    });
  });

  describe('space transport (WBH 178)', function () {
    it('adds 2 for class A and 1 for class B', function () {
      const dms = (starPort) =>
        TechLevelGenerator.spaceTransportDMs({ size: 6, starPort, population: { code: 7 } });
      dms('A').should.equal(2);
      dms('B').should.equal(1);
      dms('C').should.equal(0);
    });

    it('adds 2 for Size 0, S and 1 only', function () {
      const dms = (size) =>
        TechLevelGenerator.spaceTransportDMs({ size, starPort: 'C', population: { code: 7 } });
      for (const size of [0, 'S', 1]) dms(size).should.equal(2);
      for (const size of [2, 6, 10]) dms(size).should.equal(0);
    });

    it('takes the population DMs', function () {
      const dms = (code) =>
        TechLevelGenerator.spaceTransportDMs({ size: 6, starPort: 'C', population: { code } });
      [dms(5), dms(6), dms(8), dms(9)].should.deep.equal([-1, 0, 0, 1]);
    });
  });

  describe('traffic (WBH 193, 197)', function () {
    const traffic = (overrides, options) =>
      StarportCapacityGenerator.trafficImportance(makeWorld(overrides), options);

    for (const [wtn, expected] of [
      [0, 1],
      [4, 1],
      [5, 2],
      [9, 2],
      [10, 3],
      [14, 3],
      [undefined, 2],
    ])
      it(`reads importance 2 as ${expected} at WTN ${wtn}`, function () {
        traffic({ importance: 2, worldTradeNumber: wtn }).should.equal(expected);
      });

    it('is one lower for a secondary world, unless it is a freeport', function () {
      traffic({ importance: -1, worldTradeNumber: 7 }, { isSecondary: true }).should.equal(-2);
      traffic(
        { importance: -1, worldTradeNumber: 7, freeport: true },
        { isSecondary: true }
      ).should.equal(-1);
    });

    it('gives Corella 1,000 ships a week, sized by its actual importance of 4', function () {
      // 1D of 1 and efficiency +1 make the last factor 1.4.
      ROLL_CACHE.push(1);
      const corella = makeWorld({
        starPort: 'A',
        pop: 8,
        tl: 13,
        importance: 4,
        worldTradeNumber: 10,
      });
      StarportCapacityGenerator.expectedWeeklyTraffic(
        StarportCapacityGenerator.trafficImportance(corella)
      ).should.equal(1000);
      StarportCapacityGenerator.highportCapacity(corella).should.equal(
        100000 + 4 * 1000 * 500 * 8 * 1.4
      );
    });
  });

  describe('rounding', function () {
    it('does not round an exact result up by another 100 tons', function () {
      ROLL_CACHE.push(5, 3);
      StarportCapacityGenerator.highportCapacity(
        makeWorld({ starPort: 'A', pop: 1, importance: 6, efficiency: 1 })
      ).should.equal(13300000);
      StarportCapacityGenerator.downportCapacity(
        makeWorld({ starPort: 'A' }),
        true,
        20000
      ).should.equal(6000);
    });

    it('still rounds a real remainder up', function () {
      StarportCapacityGenerator.roundUpToHundred(100.01).should.equal(200);
      StarportCapacityGenerator.roundUpToHundred(0.001).should.equal(100);
    });
  });

  describe('WBH 200 worked examples', function () {
    const assign = (world, ...dice) => {
      ROLL_CACHE.push(...dice);
      StarportCapacityGenerator.assign(world);
      return world.starportCapacity;
    };

    it('reproduces Zed Prime', function () {
      // Highport 6, yard 4, capacity 2.
      assign(
        makeWorld({ importance: 1, efficiency: -2, infrastructure: 13, worldTradeNumber: 8 }),
        3,
        3,
        4,
        2
      ).should.deep.equal({
        hasHighport: false,
        highport: null,
        downport: 34000,
        internalBayCapacity: 0,
        downportBayCapacity: 3400,
        trafficImportance: 1,
        expectedWeeklyTraffic: 10,
        shipyardCapability: 'smallCraft',
        shipyardBuildCapacity: 1500,
        annualShipyardOutput: 15000,
      });
    });

    it('reproduces Zed Secundus', function () {
      // Highport 7, yard 4, capacity 2. The Referee later raises the 100 ton yard to 200.
      const capacity = assign(
        makeWorld({
          pop: 5,
          census: 140000,
          tl: 9,
          importance: -1,
          efficiency: 5,
          infrastructure: 3,
          worldTradeNumber: 7,
        }),
        3,
        4,
        4,
        2
      );
      capacity.hasHighport.should.equal(false);
      capacity.downport.should.equal(27200);
      capacity.trafficImportance.should.equal(-1);
      capacity.expectedWeeklyTraffic.should.equal(3);
      capacity.shipyardBuildCapacity.should.equal(100);
    });

    it('gives enclosed bays to class D and better downports only', function () {
      assign(makeWorld({ starPort: 'D' }), 1, 1, 1).downportBayCapacity.should.be.greaterThan(0);
      clearCache();
      assign(makeWorld({ starPort: 'E' }), 1).downportBayCapacity.should.equal(0);
      assign(makeWorld({ starPort: 'X' })).downportBayCapacity.should.equal(0);
    });
  });
});
