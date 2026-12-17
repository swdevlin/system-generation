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
