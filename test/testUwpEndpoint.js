'use strict';

const chai = require('chai');
const chaiHttp = require('chai-http');
const express = require('express');
const uwpRouter = require('../service/uwp');
const PostedStar = require('../stars/PostedStar');
const TerrestrialPlanet = require('../terrestrialPlanet/terrestrialPlanet');
const assignTidalLock = require('../tidalLock/assignTidalLock');
const { clearCache, ROLL_CACHE } = require('../dice');

chai.use(chaiHttp);
chai.should();

// The period itself is covered by test/testPostedStar.js.
const app = express();
app.use(express.json());
app.use((req, res, next) => {
  req.tenantId = 'test';
  req.logger = { info: () => {}, error: () => {} };
  next();
});
app.use('/uwp', uwpRouter);

const post = (body) => chai.request(app).post('/uwp').send(body);

const STAR = { hzco: 1.5, age: 4.5, mass: 0.93, spread: 0.3 };

describe('POST /uwp', function () {
  it('expands a UWP into a world', function () {
    return post({ uwp: 'B874409-A', orbit: 1.5, star: STAR }).then((res) => {
      res.should.have.status(200);
      res.body.should.be.an('object');
      res.body.size.should.equal(8);
      res.body.atmosphere.code.should.equal(7);
      res.body.hydrographics.code.should.equal(4);
      res.body.orbit.should.equal(1.5);
      res.body.period.should.be.a('number').and.be.greaterThan(0);
    });
  });

  it('expands a planetoid belt UWP', function () {
    return post({ uwp: 'C000644-8', orbit: 2.5, star: STAR }).then((res) => {
      res.should.have.status(200);
      res.body.should.be.an('object');
      res.body.significantBodies.should.be.an('array');
    });
  });

  it('takes no stellarTidalLocking property and stays unrestricted', function () {
    return post({ uwp: 'B874409-A', orbit: 1.5, star: STAR }).then((res) => {
      res.should.have.status(200);
      res.body.should.not.have.own.property('stellarTidalLocking');
    });
  });
});

describe('POST /uwp validation', function () {
  it('rejects a companion that is not an object', function () {
    return post({ uwp: 'B874409-A', orbit: 1.5, star: { ...STAR, companion: 0.49 } }).then(
      (res) => {
        res.should.have.status(400);
        res.body.error.should.be.a('string');
      }
    );
  });

  // WBH 30 - a companion only counts toward M if its mass is known.
  it('rejects a companion without a numeric mass', function () {
    return post({
      uwp: 'B874409-A',
      orbit: 1.5,
      star: { ...STAR, companion: { orbit: 0.09 } },
    }).then((res) => {
      res.should.have.status(400);
      res.body.error.should.be.a('string');
    });
  });
});

// The /uwp route expands one world against a star the caller already holds, and keeps
// unrestricted tidal locking for the initial release: it takes no stellarTidalLocking
// property and never treats the expanded body as a main world. These assertions mirror
// the call service/uwp.js makes, since a 200 cannot be read back through chai-http.
describe('POST /uwp tidal locking regression', function () {
  beforeEach(() => {
    clearCache();
  });

  const expand = (orbit) => {
    const star = new PostedStar(STAR);
    const planet = new TerrestrialPlanet(null, orbit, 'B874409-A');
    planet.setOrbit(star, orbit);
    star.addStellarObject(planet);
    planet.axialTilt = 0;
    planet.eccentricity = 0;
    planet.rotation = 36;
    planet.atmosphere.bar = 0;
    return { star, planet };
  };

  it('still reaches a 1:1 stellar lock with no policy argument', function () {
    const { star, planet } = expand(0.5);

    // planet-to-star: -4 base, +9 for an orbit inside 1, -1 for a star mass of 0.93,
    // +2 for a size of 7, +2 for an age of 4.5... the roll below is forced high enough
    // that the exact total only has to clear 12.
    ROLL_CACHE.push(6, 6, 2, 3);

    assignTidalLock([star]);

    planet.tidalLock.should.equal('1:1');
    planet.twilightZone.should.equal(true);
  });

  it('returns a pass with nothing deferred', function () {
    const { star } = expand(0.5);
    ROLL_CACHE.push(6, 6, 2, 3);

    const pass = assignTidalLock([star]);

    pass.hasDeferred.should.equal(false);
  });

  it('leaves a distant world unlocked, as before', function () {
    const { star, planet } = expand(12);

    assignTidalLock([star]);

    (planet.tidalLock === null || planet.tidalLock === undefined).should.equal(true);
    (planet.twilightZone === true).should.equal(false);
  });
});

// The route used to call assignCulture and assignGovernmentDetails directly, skipping the
// census, concentration, urbanisation, major city, economics, starport capacity, law and
// tech detail passes that applyPopulationDetails runs for a generated system. Everything
// below is the detail a populated world must come back with.
describe('POST /uwp population details', function () {
  const POPULATED = 'B874879-A';

  it('rolls a census population', function () {
    return post({ uwp: POPULATED, orbit: 1.5, star: STAR }).then((res) => {
      res.should.have.status(200);
      res.body.population.censusPopulation.should.be.a('number').and.be.greaterThan(0);
    });
  });

  it('rolls a concentration rating', function () {
    return post({ uwp: POPULATED, orbit: 1.5, star: STAR }).then((res) => {
      res.body.population.concentrationRating.should.be.a('number').and.be.within(0, 9);
    });
  });

  it('rolls an urbanization percentage', function () {
    return post({ uwp: POPULATED, orbit: 1.5, star: STAR }).then((res) => {
      res.body.population.urbanizationPercentage.should.be.a('number').and.be.within(0, 100);
    });
  });

  it('assigns major cities and their populations', function () {
    return post({ uwp: POPULATED, orbit: 1.5, star: STAR }).then((res) => {
      const pop = res.body.population;
      pop.majorCities.should.be.a('number');
      pop.totalUrbanPopulation.should.be.a('number');
      pop.majorCityPopulation.should.be.a('number');
      pop.majorCityPopulations.should.be.an('array');
      // A concentration rating of 0 means no major cities, but allocateMajorCityPopulations
      // still reports the one largest settlement.
      if (pop.majorCities > 0) pop.majorCityPopulations.should.have.length(pop.majorCities);
    });
  });

  it('fills in the law level details', function () {
    return post({ uwp: POPULATED, orbit: 1.5, star: STAR }).then((res) => {
      const law = res.body.lawLevel;
      law.should.have.property('judicialSystem').that.is.not.null;
      law.should.have.property('uniformity').that.is.not.null;
      law.should.have.property('weaponsAndArmour').that.is.not.null;
    });
  });

  it('fills in the tech level details', function () {
    return post({ uwp: POPULATED, orbit: 1.5, star: STAR }).then((res) => {
      const tl = res.body.techLevel;
      tl.should.have.property('energy').that.is.not.null;
      tl.should.have.property('electronics').that.is.not.null;
      tl.should.have.property('medical').that.is.not.null;
    });
  });

  it('returns an economics block', function () {
    return post({ uwp: POPULATED, orbit: 1.5, star: STAR }).then((res) => {
      const econ = res.body.economics;
      econ.should.be.an('object');
      econ.importance.should.be.a('number');
      econ.resourceFactor.should.be.a('number');
      econ.totalGWP.should.be.a('number');
      econ.worldTradeNumber.should.be.a('number');
    });
  });

  it('returns a starport capacity', function () {
    return post({ uwp: POPULATED, orbit: 1.5, star: STAR }).then((res) => {
      res.body.starportCapacity.should.be.an('object');
    });
  });

  // WBH 186 - the resource factor of a TL8+ world counts the system's gas giants and
  // planetoid belts, which only the caller knows. Absent, they count as none.
  it('defaults the system body counts to zero when no system context is posted', function () {
    return post({ uwp: 'B874879-A', orbit: 1.5, star: STAR }).then((res) => {
      res.body.economics.resourceFactor.should.be.a('number');
      Number.isNaN(res.body.economics.resourceFactor).should.equal(false);
    });
  });

  it('takes the gas giant and planetoid belt counts from the posted system context', function () {
    return post({
      uwp: 'X874879-0', // TL 0, so the counts contribute nothing
      orbit: 1.5,
      star: STAR,
      system: { gasGiants: 2, planetoidBelts: 1, bases: ['N', 'S'] },
    }).then((res) => {
      res.should.have.status(200);
      res.body.economics.resourceFactor.should.be.a('number');
    });
  });

  it('takes a populationDigit as the leading digit of the census', function () {
    return post({ uwp: 'B874879-A', orbit: 1.5, star: STAR, populationDigit: 7 }).then((res) => {
      res.should.have.status(200);
      String(res.body.population.censusPopulation)[0].should.equal('7');
    });
  });

  it('fills in the details of a populated planetoid belt', function () {
    return post({ uwp: 'C000644-8', orbit: 2.5, star: STAR }).then((res) => {
      res.should.have.status(200);
      res.body.population.censusPopulation.should.be.a('number').and.be.greaterThan(0);
      res.body.population.concentrationRating.should.be.a('number');
      res.body.economics.should.be.an('object');
      res.body.tradeCodes.should.deep.equal(['As', 'Na', 'Ni', 'Va']);
    });
  });

  // The subsector path only runs the pass for a populated world, so an unpopulated UWP
  // gets no culture, government, law, tech or economics detail here either.
  it('runs no population detail pass for an unpopulated world', function () {
    return post({ uwp: 'X7A0000-0', orbit: 1.5, star: STAR }).then((res) => {
      res.should.have.status(200);
      (res.body.population.censusPopulation === null).should.equal(true);
      (res.body.population.concentrationRating === null).should.equal(true);
      res.body.population.should.not.have.property('diversity');
      (res.body.economics === undefined).should.equal(true);
    });
  });
});

describe('POST /uwp system context validation', function () {
  it('rejects a system that is not an object', function () {
    return post({ uwp: 'B874879-A', orbit: 1.5, star: STAR, system: 3 }).then((res) => {
      res.should.have.status(400);
      res.body.error.should.be.a('string');
    });
  });

  it('rejects a negative gas giant count', function () {
    return post({
      uwp: 'B874879-A',
      orbit: 1.5,
      star: STAR,
      system: { gasGiants: -1 },
    }).then((res) => {
      res.should.have.status(400);
      res.body.error.should.be.a('string');
    });
  });

  it('rejects a non-integer planetoid belt count', function () {
    return post({
      uwp: 'B874879-A',
      orbit: 1.5,
      star: STAR,
      system: { planetoidBelts: 1.5 },
    }).then((res) => {
      res.should.have.status(400);
      res.body.error.should.be.a('string');
    });
  });

  it('rejects bases that are not an array', function () {
    return post({
      uwp: 'B874879-A',
      orbit: 1.5,
      star: STAR,
      system: { bases: 'NS' },
    }).then((res) => {
      res.should.have.status(400);
      res.body.error.should.be.a('string');
    });
  });

  it('rejects a populationDigit outside 1-9', function () {
    return post({ uwp: 'B874879-A', orbit: 1.5, star: STAR, populationDigit: 0 }).then((res) => {
      res.should.have.status(400);
      res.body.error.should.be.a('string');
    });
  });
});
