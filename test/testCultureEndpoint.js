'use strict';

const chai = require('chai');
const chaiHttp = require('chai-http');
const express = require('express');
const { ROLL_CACHE, clearCache } = require('../dice');
const cultureRouter = require('../service/culture');

chai.use(chaiHttp);
chai.should();

const app = express();
app.use(express.json());
app.use((req, res, next) => {
  req.tenantId = 'test';
  req.logger = { info: () => {}, error: () => {} };
  next();
});
app.use('/culture', cultureRouter);

const post = (planet) => chai.request(app).post('/culture').send({ planet });

const makePlanet = (overrides = {}) => ({
  population: { code: 7, concentrationRating: 5 },
  government: { code: 4 },
  lawLevel: { code: 5 },
  techLevel: { code: 5 },
  ...overrides,
});

const TRAITS = [
  'diversity',
  'xenophilia',
  'uniqueness',
  'symbology',
  'cohesion',
  'progressiveness',
  'expansionism',
  'militancy',
];

describe('POST /culture', function () {
  beforeEach(clearCache);
  afterEach(clearCache);

  // Diversity, xenophilia and uniqueness all roll 7; class X is DM-4 to xenophilia and
  // DM+4 to uniqueness.
  const expectClassXDMs = async (starportFields) => {
    ROLL_CACHE.push(3, 4, 3, 4, 3, 4);
    const res = await post(makePlanet(starportFields));
    res.should.have.status(200);
    res.body.planet.population.xenophilia.should.equal(3);
    res.body.planet.population.uniqueness.should.equal(11);
    return res.body.planet;
  };

  it('applies the starport DMs from starPort, the field every other route returns', async function () {
    const planet = await expectClassXDMs({ starPort: 'X' });
    planet.should.not.have.property('starport');
  });

  it('applies the starport DMs from the starport alias', async function () {
    const planet = await expectClassXDMs({ starport: 'X' });
    planet.starport.should.equal('X');
    planet.starPort.should.equal('X');
  });

  it('accepts both fields when they agree', async function () {
    await expectClassXDMs({ starPort: 'X', starport: 'X' });
  });

  it('accepts a spaceport class, which takes no culture DM', async function () {
    const res = await post(makePlanet({ starPort: 'F' }));
    res.should.have.status(200);
  });

  for (const [name, fields] of [
    ['no starport', {}],
    ['an unknown starport class', { starPort: 'Q' }],
    ['a starport that is not a string', { starPort: 3 }],
    ['an unknown class in the alias', { starport: 'Q' }],
    ['fields that disagree', { starPort: 'A', starport: 'X' }],
  ])
    it(`rejects ${name}`, async function () {
      const res = await post(makePlanet(fields));
      res.should.have.status(400);
      res.body.error.should.match(/starport/i);
    });

  it('assigns every trait and re-rolls the government details', async function () {
    const government = { code: 4, centralisation: 'stale', authority: 'stale', structure: 'stale' };
    const res = await post(makePlanet({ starPort: 'C', government }));
    res.should.have.status(200);
    for (const trait of TRAITS) res.body.planet.population[trait].should.be.at.least(1);
    res.body.planet.government.centralisation.should.be.oneOf(['C', 'F', 'U']);
    res.body.planet.government.authority.should.be.oneOf(['L', 'E', 'J', 'B']);
    res.body.planet.government.structure.should.have.all.keys(
      'executive',
      'legislative',
      'judicial'
    );
  });

  it('leaves economics as the caller sent them', async function () {
    const economics = { efficiency: 3, tariffs: { regime: 'low', rate: 2 } };
    const res = await post(makePlanet({ starPort: 'C', economics }));
    res.body.planet.economics.should.deep.equal(economics);
  });

  it('gives an unpopulated world 0 for every trait and no government details', async function () {
    // An unpopulated world carries a null concentration rating: nothing ever rolled one.
    const population = { code: 0, concentrationRating: null };
    const res = await post(makePlanet({ starPort: 'X', population, government: { code: 0 } }));
    res.should.have.status(200);
    for (const trait of TRAITS) res.body.planet.population[trait].should.equal(0);
    res.body.planet.government.should.deep.equal({ code: 0 });
  });

  it('still requires a concentration rating for a populated world', async function () {
    const res = await post(makePlanet({ starPort: 'C', population: { code: 7 } }));
    res.should.have.status(400);
    res.body.error.should.match(/concentrationRating/);
  });
});

describe('POST /culture on a balkanised world', function () {
  beforeEach(clearCache);
  afterEach(clearCache);

  const faction = (designation) => ({
    designation,
    population: 9000000,
    government: { code: 4, centralisation: 'F' },
    lawLevel: { code: 5 },
    techLevel: { code: 5 },
  });

  it('writes no government details to the world', async function () {
    const res = await post(makePlanet({ government: { code: 7 }, starPort: 'C' }));
    res.should.have.status(200);
    res.body.planet.government.should.deep.equal({ code: 7 });
  });

  it('rolls the culture of each posted faction and leaves its government alone', async function () {
    const balkanisation = { starportNation: 'I.I', factions: [faction('I'), faction('II')] };
    const res = await post(makePlanet({ government: { code: 7 }, starPort: 'C', balkanisation }));
    res.should.have.status(200);
    for (const { culture, government } of res.body.planet.balkanisation.factions) {
      culture.should.have.all.keys(TRAITS);
      government.centralisation.should.equal('F');
    }
  });

  it('returns 400 for factions it cannot use', async function () {
    const balkanisation = { starportNation: 'IX.I', factions: [faction('I')] };
    const res = await post(makePlanet({ government: { code: 7 }, starPort: 'C', balkanisation }));
    res.should.have.status(400);
  });
});
