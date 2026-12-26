'use strict';

const chai = require('chai');
const chaiHttp = require('chai-http');
const express = require('express');
const { ROLL_CACHE, clearCache } = require('../dice');
const BalkanisationGenerator = require('../balkanisation/BalkanisationGenerator');
const FactionGenerator = require('../balkanisation/FactionGenerator');
const FactionRelationshipGenerator = require('../balkanisation/FactionRelationshipGenerator');
const NationGenerator = require('../balkanisation/NationGenerator');
const NationMultipliers = require('../balkanisation/NationMultipliers');
const PopulationShareAllocator = require('../balkanisation/PopulationShareAllocator');
const { assignCentralisation } = require('../government/assignGovernmentDetails');
const { applyPopulationDetails } = require('../population/applyPopulationDetails');
const TerrestrialPlanet = require('../terrestrialPlanet/terrestrialPlanet');
const PostedSystem = require('../solarSystems/PostedSystem');
const romanNumeral = require('../utils/romanNumeral');

chai.use(chaiHttp);
const should = chai.should();

const sum = (values) => values.reduce((total, value) => total + value, 0);
const nationsOf = (planet) => planet.balkanisation.factions.flatMap(({ nations }) => nations);

// Zed Prime, the world the book works through.
const zedPrime = (uwp = 'C566776-8') => {
  const planet = new TerrestrialPlanet(null, 1, uwp);
  planet.habitabilityRating = 7;
  planet.resourceRating = 11;
  planet.meanTemperature = 290;
  return planet;
};

const generate = (uwp, system = {}) => {
  const planet = zedPrime(uwp);
  applyPopulationDetails({ age: 5 }, planet, Object.assign(new PostedSystem({}), system));
  return planet;
};

describe('Balkanisation', function () {
  beforeEach(clearCache);
  afterEach(clearCache);

  it('numbers in Roman numerals', function () {
    [1, 4, 9, 44, 486].map(romanNumeral).should.deep.equal(['I', 'IV', 'IX', 'XLIV', 'CDLXXXVI']);
  });

  describe('factions (WBH 156)', function () {
    it('rolls again for as long as the government is 7', function () {
      ROLL_CACHE.push(3, 4, 3, 4, 3, 4, 5, 6); // 7, 7, 7, then 11
      FactionGenerator.rollGovernment(7).should.equal(11);
      ROLL_CACHE.length.should.equal(0);
    });

    it('rolls again for a captive government only when one is not allowed', function () {
      ROLL_CACHE.push(2, 4);
      FactionGenerator.rollGovernment(7).should.equal(6);
      ROLL_CACHE.push(2, 4, 1, 2);
      FactionGenerator.rollGovernment(7, { allowCaptiveGovernment: false }).should.equal(3);
    });

    it('counts the ways a government can roll a law level', function () {
      // WBH 171 - for law level 6, Government 3 rolling a 10 is three times as likely as B rolling a 2
      FactionGenerator.waysToRollLawLevel(3, 6).should.equal(3);
      FactionGenerator.waysToRollLawLevel(11, 6).should.equal(1);
      FactionGenerator.waysToRollLawLevel(0, 6).should.equal(0);
      FactionGenerator.waysToRollLawLevel(0, 0).should.equal(21); // 2-7, all held at 0
    });

    it('never hosts the starport in a faction that could not have its law level', function () {
      const factions = [0, 3].map((code) => ({ population: 100, government: { code } }));
      for (let i = 0; i < 50; i++)
        FactionGenerator.chooseStarportHost(factions, 6).should.equal(factions[1]);
    });

    it('still picks a host when no faction could have rolled the law level', function () {
      const factions = [{ population: 100, government: { code: 0 } }];
      FactionGenerator.chooseStarportHost(factions, 15).should.equal(factions[0]);
    });
  });

  describe('nations (WBH 156)', function () {
    const both = { onFive: true, onSix: true };
    for (const [roll, pcr, population, reduction, expected] of [
      [1, 3, 7, 2, 1],
      [4, 3, 7, 2, 4],
      [5, 3, 7, 2, 35],
      [6, 3, 7, 2, 210],
      [6, 9, 2, 3, 12], // the last multiplier is at least 2
      [6, 1, 10, 1, 486],
    ])
      it(`is ${expected} on a ${roll} at PCR ${pcr} and population ${population}`, function () {
        NationGenerator.count(roll, pcr, population, reduction, both).should.equal(expected);
      });

    it('is the roll alone unless a multiplier is on', function () {
      for (const roll of [1, 2, 3, 4, 5, 6])
        NationGenerator.count(roll, 3, 7, 2).should.equal(roll);
    });

    it('multiplies a 5 and a 6 independently', function () {
      const onFive = { onFive: true, onSix: false };
      const onSix = { onFive: false, onSix: true };
      [5, 6].map((roll) => NationGenerator.count(roll, 3, 7, 2, onFive)).should.deep.equal([35, 6]);
      [5, 6].map((roll) => NationGenerator.count(roll, 3, 7, 2, onSix)).should.deep.equal([5, 210]);
    });

    it('turns a multiplier on only for a header of true', function () {
      NationMultipliers.fromHeaders({}).should.deep.equal({ onFive: false, onSix: false });
      NationMultipliers.fromHeaders({
        'x-nation-multiplier-five': 'true',
        'x-nation-multiplier-six': 'false',
      }).should.deep.equal({ onFive: true, onSix: false });
    });

    it('gives no faction more than 6 without the multipliers', function () {
      for (let i = 0; i < 100; i++)
        for (const { nations } of generate('A867A79-F').balkanisation.factions)
          nations.length.should.be.within(1, 6);
    });

    it('never outnumber the people', function () {
      ROLL_CACHE.push(6);
      const faction = { designation: 'I', population: 5 };
      NationGenerator.generate({ population: { code: 2, concentrationRating: 0 } }, faction);
      faction.nations.map(({ population }) => population).should.deep.equal([1, 1, 1, 1, 1]);
    });

    it('take the world tech levels only when hosting the starport', function () {
      const world = { worldHigh: 8, worldLow: 6, governmentCode: 3, concentrationRating: 3 };
      const host = {};
      NationGenerator.assignCommonTechLevels(host, { ...world, isHost: true });
      host.should.deep.equal({ highCommonTechLevel: 8, lowCommonTechLevel: 6 });

      const other = {};
      ROLL_CACHE.push(5, 5); // TLM +1, so 8 - 2 + 1
      NationGenerator.assignCommonTechLevels(other, { ...world, isHost: false });
      other.should.deep.equal({ highCommonTechLevel: 7, lowCommonTechLevel: 6 });
    });

    it('apply the government DMs within the bounds of the world', function () {
      const world = { isHost: false, worldHigh: 12, worldLow: 6, concentrationRating: 7 };
      const technocracy = {};
      ROLL_CACHE.push(3, 4);
      NationGenerator.assignCommonTechLevels(technocracy, { ...world, governmentCode: 5 });
      technocracy.should.deep.equal({ highCommonTechLevel: 12, lowCommonTechLevel: 9 });

      const theocracy = {};
      ROLL_CACHE.push(1, 1); // TLM -3: 12 - 2 - 3 - 2
      NationGenerator.assignCommonTechLevels(theocracy, { ...world, governmentCode: 13 });
      theocracy.should.deep.equal({ highCommonTechLevel: 6, lowCommonTechLevel: 6 });
    });
  });

  describe('population shares', function () {
    for (const count of [1, 2, 3, 4, 33, 34, 486])
      it(`split into ${count} without losing anyone`, function () {
        for (const pcr of [0, 3, 9]) {
          const shares = PopulationShareAllocator.split(18000001, count, pcr);
          shares.should.have.length(count);
          sum(shares).should.equal(18000001);
          Math.min(...shares).should.be.at.least(1);
          shares.should.deep.equal([...shares].sort((a, b) => b - a));
        }
      });

    it('puts each city in a nation that can hold it', function () {
      const nations = [1000, 100].map((population) => ({ population, majorCityIndexes: [] }));
      PopulationShareAllocator.assignMajorCities(nations, [90, 700]);
      nations[0].majorCityIndexes.should.include(1);
      sum(nations.map(({ majorCityIndexes }) => majorCityIndexes.length)).should.equal(2);
    });

    it('falls back to the nation with the most room', function () {
      const nations = [60, 50].map((population) => ({ population, majorCityIndexes: [] }));
      PopulationShareAllocator.assignMajorCities(nations, [80]);
      nations[0].majorCityIndexes.should.deep.equal([0]);
    });
  });

  describe('relationships (WBH 160-161)', function () {
    const faction = (designation, code) => ({ designation, government: { code } });

    it('are rolled once for each pair, with DM-1 for the same government', function () {
      ROLL_CACHE.push(1, 6, 4);
      FactionRelationshipGenerator.generate([
        faction('I', 11),
        faction('II', 11),
        faction('III', 3),
      ]).should.deep.equal([
        { factions: ['I', 'II'], code: 0 },
        { factions: ['I', 'III'], code: 6 },
        { factions: ['II', 'III'], code: 4 },
      ]);
    });
  });

  it('adds DM+1 to centralisation (WBH 158)', function () {
    const centralisationOf = (isBalkanised) => {
      const planet = { isBalkanised, government: { code: 11 }, population: { concentrationRating: 3 } };
      ROLL_CACHE.push(4, 4); // 8, +1 for government B, -1 for PCR 3
      assignCentralisation(planet);
      return planet.government.centralisation;
    };
    centralisationOf(false).should.equal('F');
    centralisationOf(true).should.equal('U');
  });

  // The example gives Government B a modifier of 0.9 and arrives at Cr5896.8, but the table on page
  // 189 says 0.7. The table is followed, so that faction and the world average come out lower.
  describe('the economy of Zed Prime (WBH 192)', function () {
    let planet;

    beforeEach(function () {
      planet = zedPrime();
      Object.assign(planet.population, { concentrationRating: 3, censusPopulation: 18000000 });
      planet.economics = { resourceFactor: 15, infrastructure: 13, efficiency: -2 };
      const faction = (designation, population, government, law, tl) => ({
        designation,
        population,
        government: { code: government },
        lawLevel: { code: law },
        techLevel: { code: tl },
        nations: [{ population, highCommonTechLevel: tl }],
      });
      planet.balkanisation = {
        starportNation: 'II.I',
        factions: [faction('I', 9720000, 11, 10, 7), faction('II', 8280000, 3, 6, 8)],
      };
      ROLL_CACHE.push(4, 4, 2, 3); // 8 for the governorships, 5 for the oligarchs
      BalkanisationGenerator.assignEconomics(planet);
    });

    it('matches the book by faction', function () {
      const [governorships, oligarchs] = planet.balkanisation.factions;
      governorships.economics.perCapitaGWP.should.be.closeTo((5896.8 * 0.7) / 0.9, 0.01);
      governorships.economics.inequalityRating.should.equal(64);
      oligarchs.economics.perCapitaGWP.should.be.closeTo(5990.4, 0.01);
      oligarchs.economics.inequalityRating.should.equal(51);
      oligarchs.economics.developmentScore.should.be.closeTo(2.94, 0.01);
    });

    it('averages the factions for the world', function () {
      BalkanisationGenerator.averageWorldEconomics(planet);
      planet.economics.perCapitaGWP.should.be.closeTo(4586.4 * 0.54 + 5990.4 * 0.46, 0.01);
      planet.economics.totalGWP.should.be.closeTo(94.18e9, 1e7);
      planet.economics.inequalityRating.should.equal(58);
      planet.economics.developmentScore.should.be.closeTo(5.23224 * 0.42, 0.001);
    });

    it('leaves a pinned value alone', function () {
      planet.economicsFromDefinition = { perCapitaGWP: 1000 };
      BalkanisationGenerator.averageWorldEconomics(planet);
      planet.economics.perCapitaGWP.should.equal(1000);
      planet.economics.totalGWP.should.equal(18e9);
    });
  });

  describe('culture (WBH 181)', function () {
    const worldWith = (diversity) => {
      const planet = zedPrime();
      planet.population.diversity = diversity;
      planet.population.xenophilia = 3;
      planet.population.concentrationRating = 3;
      planet.balkanisation = {
        starportNation: 'II.I',
        factions: ['I', 'II'].map((designation) => ({
          designation,
          population: 9000000,
          government: { code: 4 },
          lawLevel: { code: 5 },
          techLevel: { code: 7 },
        })),
      };
      BalkanisationGenerator.assignCulture(planet);
      return planet;
    };

    it('is shared below a diversity of 12', function () {
      const { population, balkanisation } = worldWith(11);
      population.xenophilia.should.equal(3);
      for (const { culture } of balkanisation.factions) culture.xenophilia.should.equal(3);
    });

    it('differs by faction from 12, and the world takes the one at the starport', function () {
      // Diversity 2D is 12 for each faction, so with DM+1 for PCR it is 13 and not 17.
      ROLL_CACHE.push(6, 6);
      const { population, balkanisation } = worldWith(12);
      const [first, host] = balkanisation.factions;
      first.culture.diversity.should.equal(13);
      balkanisation.worldDiversity.should.equal(12);
      for (const trait of Object.keys(host.culture))
        population[trait].should.equal(host.culture[trait]);
    });
  });

  describe('applyPopulationDetails', function () {
    it('gives any other world no factions', function () {
      const planet = generate('C566746-8');
      should.equal(planet.balkanisation, null);
      planet.government.centralisation.should.be.a('string');
    });

    it('holds together over many worlds', function () {
      this.timeout(20000);
      for (const uwp of ['C566776-8', 'A867A79-F', 'D512273-9', 'X400870-9'])
        for (let i = 0; i < 100; i++) {
          const planet = generate(uwp, { nationMultipliers: { onFive: true, onSix: true } });
          const { factions, relationships, starportNation } = planet.balkanisation;
          const nations = nationsOf(planet);
          const { censusPopulation, majorCityPopulations } = planet.population;

          factions.length.should.be.within(2, 4);
          relationships.should.have.length((factions.length * (factions.length - 1)) / 2);
          for (const { code } of relationships) code.should.be.within(0, 9);

          sum(factions.map(({ population }) => population)).should.equal(censusPopulation);
          for (const faction of factions) {
            faction.government.code.should.be.within(0, 15).and.not.equal(7);
            sum(faction.nations.map(({ population }) => population)).should.equal(
              faction.population
            );
          }
          nations
            .flatMap(({ majorCityIndexes }) => majorCityIndexes)
            .sort((a, b) => a - b)
            .should.deep.equal([...majorCityPopulations.keys()]);

          const { highCommonTechLevel: high, lowCommonTechLevel: low } = planet.techLevel;
          high.should.equal(planet.techLevel.code);
          for (const nation of nations) {
            nation.highCommonTechLevel.should.be.within(low, high);
            nation.lowCommonTechLevel.should.be.within(low, nation.highCommonTechLevel);
            nation.perCapitaGWP.should.be.above(0);
          }

          const host = factions.find(({ designation }) => `${designation}.I` === starportNation);
          host.lawLevel.should.deep.include({ code: planet.lawLevel.code });
          host.lawLevel.criminalLaw.should.equal(planet.lawLevel.criminalLaw);
          host.techLevel.energy.should.equal(planet.techLevel.energy);
          planet.lawLevel.code.should.equal(parseInt(uwp[6], 16));
          planet.techLevel.code.should.equal(parseInt(uwp[8], 16));
          for (const field of ['centralisation', 'authority', 'structure'])
            should.equal(planet.government[field], null);
        }
    });

    it('gives no faction a captive government when the system allows none', function () {
      for (let i = 0; i < 100; i++)
        for (const { government } of generate('C566776-8', { allowCaptiveGovernment: false })
          .balkanisation.factions)
          government.code.should.not.equal(6);
    });
  });
});

describe('nation multiplier headers', function () {
  this.timeout(20000);
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    req.tenantId = 'test';
    req.logger = { info: () => {}, error: () => {} };
    next();
  });
  for (const route of ['uwp', 'social_characteristics', 'star_system', 'subsector'])
    app.use(
      `/${route}`,
      require(`../service/${route.replace(/_(.)/, (_, letter) => letter.toUpperCase())}`)
    );

  const original = BalkanisationGenerator.assignFactions;
  let received;
  beforeEach(function () {
    received = [];
    BalkanisationGenerator.assignFactions = function (planet, options) {
      received.push(options.nationMultipliers);
      return original.call(this, planet, options);
    };
  });
  afterEach(function () {
    BalkanisationGenerator.assignFactions = original;
  });

  const uwp = 'C566776-8';
  const star = { hzco: 1.5, age: 4.5, mass: 0.93, spread: 0.3 };
  const world = {
    orbitType: 11,
    hzcoDeviation: 0.3,
    habitabilityRating: 8,
    resourceRating: 5,
    population: { code: 0 },
    government: { code: 0 },
    lawLevel: { code: 0 },
    techLevel: 0,
    starPort: 'X',
    size: 6,
    atmosphere: { code: 6 },
    hydrographics: { code: 5 },
    moons: [],
  };
  const social = {
    system: { primaryStar: { stellarObjects: [world] } },
    population: { min: 7, max: 7 },
    government: 7,
  };
  for (const [route, body] of [
    ['uwp', { uwp, orbit: 3, star }],
    ['social_characteristics', social],
    ['star_system', { uwp }],
    ['subsector', { type: 'EMPTY', required: [{ x: 1, y: 1, uwp }] }],
  ])
    it(`reach the factions of POST /${route}`, async function () {
      const res = await chai
        .request(app)
        .post(`/${route}`)
        .set('x-nation-multiplier-five', 'true')
        .send(body);
      res.should.have.status(200);
      received.length.should.be.above(0);
      for (const multipliers of received)
        multipliers.should.deep.equal({ onFive: true, onSix: false });
      JSON.stringify(res.body).should.not.include('nationMultipliers');
    });
});

describe('POST /factions', function () {
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    req.tenantId = 'test';
    req.logger = { info: () => {}, error: () => {} };
    next();
  });
  app.use('/factions', require('../service/factions'));

  const planet = (overrides = {}) => ({
    size: 5,
    starPort: 'C',
    atmosphere: { code: 6 },
    hydrographics: { code: 6 },
    government: { code: 7 },
    lawLevel: { code: 6, criminalLaw: 11 },
    techLevel: { code: 8, energy: 9 },
    population: {
      code: 7,
      concentrationRating: 3,
      censusPopulation: 18000000,
      majorCityPopulations: [525000, 399000],
      diversity: 12,
      xenophilia: 14,
    },
    economics: { resourceFactor: 15, infrastructure: 13, efficiency: -2 },
    ...overrides,
  });
  const post = (body) => chai.request(app).post('/factions').send(body);
  const hostOf = ({ factions, starportNation }) =>
    factions.find(({ designation }) => `${designation}.I` === starportNation);

  it('returns factions that agree with what the world already has', async function () {
    const res = await post({ planet: planet() });
    res.should.have.status(200);
    Object.keys(res.body).should.deep.equal(['balkanisation']);

    const host = hostOf(res.body.balkanisation);
    host.lawLevel.code.should.equal(6);
    host.lawLevel.criminalLaw.should.equal(11);
    host.techLevel.code.should.equal(8);
    host.techLevel.energy.should.equal(9);
    host.culture.xenophilia.should.equal(14);
    host.economics.perCapitaGWP.should.be.above(0);
  });

  it('takes the nation multipliers from the headers', async function () {
    for (let i = 0; i < 30; i++)
      for (const { nations } of (await post({ planet: planet() })).body.balkanisation.factions)
        nations.length.should.be.within(1, 6);

    const counts = new Set();
    for (let i = 0; i < 60; i++) {
      const res = await post({ planet: planet() }).set('x-nation-multiplier-five', 'true');
      for (const { nations } of res.body.balkanisation.factions) counts.add(nations.length);
    }
    for (const count of counts) count.should.be.oneOf([1, 2, 3, 4, 6, 35]);
  });

  it('leaves out the economy of a world without the factors for it', async function () {
    const res = await post({ planet: planet({ economics: undefined }) });
    res.should.have.status(200);
    for (const faction of res.body.balkanisation.factions) should.equal(faction.economics, null);
  });

  it('rolls a culture for a world without one', async function () {
    const { population } = planet();
    delete population.diversity;
    delete population.xenophilia;
    const res = await post({ planet: planet({ population }) });
    res.should.have.status(200);
    hostOf(res.body.balkanisation).culture.militancy.should.be.at.least(1);
  });

  for (const [name, overrides] of [
    ['another government', { government: { code: 4 } }],
    ['no population', { population: { code: 0 } }],
    ['no census', { population: { code: 7, concentrationRating: 3 } }],
    ['no concentration rating', { population: { code: 7, censusPopulation: 18000000 } }],
    ['no law level', { lawLevel: undefined }],
    ['no tech level', { techLevel: undefined }],
    ['an unknown starport', { starPort: 'Q' }],
    ['no size', { size: undefined }],
  ])
    it(`returns 400 for ${name}`, async function () {
      const res = await post({ planet: planet(overrides) });
      res.should.have.status(400);
      res.body.error.should.be.a('string');
    });

  it('returns 400 without a planet', async function () {
    (await post({})).should.have.status(400);
  });
});
