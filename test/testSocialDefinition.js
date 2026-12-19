'use strict';

const chai = require('chai');
const chaiHttp = require('chai-http');
const express = require('express');
const { ROLL_CACHE, clearCache } = require('../dice');
const { ORBIT_TYPES } = require('../utils');
const toJSON = require('../utils/toJSON');
const CultureGenerator = require('../population/CultureGenerator');
const EconomicsGenerator = require('../economics/EconomicsGenerator');
const generateStarSystem = require('../solarSystems/generateStarSystem');
const { socialDefinitionError } = require('../service/validateSocialDefinition');
const subsectorRouter = require('../service/subsector');
const starSystemRouter = require('../service/starSystem');

chai.use(chaiHttp);
chai.should();
const expect = chai.expect;

const TERRESTRIAL_UWP = 'A646930-D';
const BELT_UWP = 'A000930-D';
const UNPOPULATED_UWP = 'X646000-0';

// Efate in the Spinward Marches: {5} (B8H+1) [4E18]
const ECONOMICS = {
  importance: 5,
  resourceFactor: 11,
  labourFactor: 8,
  infrastructure: 17,
  efficiency: 1,
};
const RESOURCE_UNITS = 1496;
const CULTURE = { diversity: 4, xenophilia: 14, uniqueness: 1, symbology: 8 };

const countsWith = (mainWorld) => ({
  counts: { gasGiants: 1, terrestrialPlanets: 2, planetoidBelts: 1, mainWorld },
});

const bodiesWith = (...bodies) => ({ primary: { type: 'G2', class: 'V', bodies } });

const shouldCarry = (world, { economics = {}, culture = {} }) => {
  world.economics.should.include(economics);
  world.population.should.include(culture);
};

describe('economics and culture pinned by a definition', function () {
  beforeEach(clearCache);
  afterEach(clearCache);

  describe('where a world can be defined', function () {
    const pinned = { economics: ECONOMICS, culture: CULTURE };

    it('counts.mainWorld, terrestrial', function () {
      const { mainWorld } = generateStarSystem(countsWith({ uwp: TERRESTRIAL_UWP, ...pinned }));
      shouldCarry(mainWorld, pinned);
      mainWorld.economics.resourceUnits.should.equal(RESOURCE_UNITS);
    });

    it('counts.mainWorld, planetoid belt', function () {
      const { mainWorld } = generateStarSystem(countsWith({ uwp: BELT_UWP, ...pinned }));
      mainWorld.orbitType.should.equal(ORBIT_TYPES.PLANETOID_BELT);
      shouldCarry(mainWorld, pinned);
    });

    it('counts.mainWorld, moon of a gas giant', function () {
      const { mainWorld } = generateStarSystem(
        countsWith({ uwp: TERRESTRIAL_UWP, moon: true, ...pinned })
      );
      expect(mainWorld.satelliteOrbit).to.exist;
      shouldCarry(mainWorld, pinned);
    });

    it('mainWorld at the top of the definition', function () {
      for (const definition of [{}, { primary: { type: 'G2', class: 'V' } }, countsWith()]) {
        const { mainWorld } = generateStarSystem({
          ...definition,
          mainWorld: { uwp: TERRESTRIAL_UWP, name: 'Efate', ...pinned },
        });
        mainWorld.name.should.equal('Efate');
        shouldCarry(mainWorld, pinned);
      }
    });

    it('mainWorld on a star', function () {
      const { mainWorld } = generateStarSystem({
        primary: { type: 'G2', class: 'V', mainWorld: { uwp: TERRESTRIAL_UWP, ...pinned } },
      });
      shouldCarry(mainWorld, pinned);
    });

    it('a main world, a secondary world and a moon in a bodies list', function () {
      const secondary = { economics: { importance: 9 }, culture: { militancy: 3 } };
      const moon = { economics: { importance: 7 }, culture: { cohesion: 12 } };
      const system = generateStarSystem(
        bodiesWith(
          { uwp: TERRESTRIAL_UWP, mainWorld: true, ...pinned },
          { uwp: 'C565779-8', ...secondary, moons: [{ uwp: 'D311396-9', ...moon }] }
        )
      );
      const body = system.stars[0].stellarObjects.find((so) => so.starPort === 'C');

      shouldCarry(system.mainWorld, pinned);
      // Above the main world's 5: the WBH 193 ceiling is for calculated importance only.
      shouldCarry(body, secondary);
      shouldCarry(body.moons[0], moon);
    });
  });

  it('ignores them on an unpopulated world', function () {
    const { mainWorld } = generateStarSystem(
      countsWith({ uwp: UNPOPULATED_UWP, economics: ECONOMICS, culture: CULTURE })
    );
    expect(mainWorld.economics?.importance).to.equal(undefined);
  });

  it('does not serialise the input onto the world', function () {
    const system = generateStarSystem(
      bodiesWith({ uwp: TERRESTRIAL_UWP, mainWorld: true, economics: ECONOMICS, culture: CULTURE })
    );
    const world = toJSON(system.mainWorld);
    world.economics.importance.should.equal(ECONOMICS.importance);
    world.should.not.have.any.keys('economicsFromDefinition', 'cultureFromDefinition');
  });

  // Population 7, TL 9, starport C: nothing here is rolled before it is needed.
  const makePlanet = (overrides = {}) => ({
    orbitType: ORBIT_TYPES.TERRESTRIAL,
    starPort: 'C',
    size: 5,
    resourceRating: 7,
    atmosphere: { code: 9 },
    hydrographics: { code: 9 },
    population: { code: 7, concentrationRating: 5, censusPopulation: 1e7 },
    government: { code: 4 },
    lawLevel: { code: 5 },
    techLevel: { code: 9 },
    ...overrides,
  });

  describe('CultureGenerator', function () {
    it('can pin all eight traits', function () {
      const planet = makePlanet({ cultureFromDefinition: { ...CultureGenerator.MAXIMUMS } });
      CultureGenerator.assign(planet);
      planet.population.should.include(CultureGenerator.MAXIMUMS);
    });

    it('rolls the traits left out from the ones pinned', function () {
      // Diversity 3 is DM-2 to xenophilia, which without it would be the 7 that was rolled.
      for (let i = 0; i < 14; i++) ROLL_CACHE.push(i % 2 ? 3 : 4);
      const planet = makePlanet({ cultureFromDefinition: { diversity: 3 } });
      CultureGenerator.assign(planet);
      planet.population.diversity.should.equal(3);
      planet.population.xenophilia.should.equal(5);
    });
  });

  describe('EconomicsGenerator', function () {
    const assign = (economicsFromDefinition) => {
      const planet = makePlanet({ economicsFromDefinition });
      CultureGenerator.assign(planet);
      EconomicsGenerator.assign({ gasGiants: 0, planetoidBelts: 0, bases: [] }, planet);
      return planet.economics;
    };

    it('can pin every value', function () {
      const pinned = {
        ...ECONOMICS,
        resourceUnits: -10,
        perCapitaGWP: 24000,
        totalGWP: 5,
        worldTradeNumber: 11,
        inequalityRating: 0,
        developmentScore: 0,
        tariffs: { regime: 'high', rate: 35 },
      };
      assign(pinned).should.deep.equal(pinned);
    });

    it('works out later values from the ones pinned', function () {
      const economics = assign({ perCapitaGWP: 24000, inequalityRating: 50 });
      economics.totalGWP.should.equal(24000 * 1e7);
      economics.developmentScore.should.equal(12);
    });

    it('rolls a rate for a regime pinned without one', function () {
      for (const regime of Object.keys(EconomicsGenerator.TARIFF_RATE_ROLLS)) {
        const { tariffs } = assign({ tariffs: { regime } });
        tariffs.regime.should.equal(regime);
        tariffs.rate.should.be.above(0);
      }
      for (const regime of EconomicsGenerator.LIMITED_TARIFF_REGIMES) {
        const { tariffs } = assign({ tariffs: { regime } });
        tariffs.regime.should.equal(regime);
        tariffs.rateRegime.should.be.a('string');
      }
      for (const regime of EconomicsGenerator.RATELESS_TARIFF_REGIMES)
        assign({ tariffs: { regime } }).tariffs.should.deep.equal({ regime, rate: null });
    });
  });

  describe('validation', function () {
    const errorFor = (world) => socialDefinitionError(countsWith(world), 'body');

    for (const [description, world] of [
      ['efficiency 0', { economics: { efficiency: 0 } }],
      ['efficiency beyond 5', { economics: { efficiency: -6 } }],
      ['a negative factor', { economics: { infrastructure: -1 } }],
      ['a value that is not a number', { economics: { importance: '5' } }],
      ['inequality over 100', { economics: { inequalityRating: 101 } }],
      ['negative GWP', { economics: { perCapitaGWP: -1 } }],
      ['an unknown name', { economics: { labor: 5 } }],
      ['a list', { economics: [] }],
      ['an unknown tariff regime', { economics: { tariffs: { regime: 'steep' } } }],
      ['tariffs with no regime', { economics: { tariffs: { rate: 5 } } }],
      ['a rate for free trade', { economics: { tariffs: { regime: 'free_trade', rate: 5 } } }],
      ['a trait below 1', { culture: { diversity: 0 } }],
      ['a trait above its maximum', { culture: { symbology: 22 } }],
    ])
      it(`rejects ${description}`, function () {
        errorFor(world).should.be.a('string');
      });

    it('accepts valid values, and blocks that are absent or null', function () {
      for (const world of [
        {},
        { economics: null, culture: null },
        { economics: ECONOMICS, culture: CULTURE },
        { economics: { efficiency: -5, resourceUnits: -100, tariffs: { regime: 'varying' } } },
      ])
        expect(errorFor(world)).to.equal(null);
    });

    it('checks a mainWorld at the top of the definition', function () {
      socialDefinitionError({ mainWorld: { culture: { diversity: 0 } } }, 'body').should.include(
        'body.mainWorld.culture.diversity'
      );
    });

    it('names the world the error is on, however deep', function () {
      const culture = { diversity: 0 };
      socialDefinitionError(
        { primary: { far: { companion: { bodies: [{}, { moons: [{ culture }] }] } } } },
        'body'
      ).should.match(
        /^body\.primary\.far\.companion\.bodies\[1\]\.moons\[0\]\.culture\.diversity /
      );
    });

    const app = express();
    app.use(express.json());
    app.use((req, res, next) => {
      req.tenantId = 'test';
      req.logger = { info: () => {}, error: () => {} };
      next();
    });
    app.use('/subsector', subsectorRouter);
    app.use('/star_system', starSystemRouter);

    const bad = countsWith({ uwp: TERRESTRIAL_UWP, economics: { efficiency: 0 } });

    for (const list of ['systems', 'required'])
      it(`returns 400 from POST /subsector for a bad value in ${list}`, async function () {
        const res = await chai
          .request(app)
          .post('/subsector')
          .send({ type: 'EMPTY', [list]: [{ x: 1, y: 1, ...bad }] });
        res.should.have.status(400);
        res.body.error.should.include(`${list}[0].counts.mainWorld.economics.efficiency`);
      });

    it('returns 400 from POST /star_system for a bad value', async function () {
      const res = await chai.request(app).post('/star_system').send(bad);
      res.should.have.status(400);
      res.body.error.should.include('body.counts.mainWorld.economics.efficiency');
    });
  });
});
