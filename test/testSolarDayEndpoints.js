'use strict';

const chai = require('chai');
const chaiHttp = require('chai-http');
const express = require('express');
const starSystemRouter = require('../service/starSystem');
const subsectorRouter = require('../service/subsector');
const uwpRouter = require('../service/uwp');
const SolarDayGenerator = require('../solarDay/SolarDayGenerator');

chai.use(chaiHttp);
chai.should();
const expect = chai.expect;

const app = express();
app.use(express.json());
app.use((req, res, next) => {
  req.tenantId = 'test';
  req.logger = { info: () => {}, error: () => {} };
  next();
});
app.use('/star_system', starSystemRouter);
app.use('/subsector', subsectorRouter);
app.use('/uwp', uwpRouter);

const TYPES = new Set([
  SolarDayGenerator.NORMAL,
  SolarDayGenerator.PERMANENT,
  SolarDayGenerator.NO_ROTATION,
  SolarDayGenerator.NO_STAR,
]);

// Every body in a serialised system, moons included, paired with the planet it orbits.
// Stars are walked through but never counted: only the bodies that orbit them have a
// rotation, and only they carry a solar day.
const COMPANION = 4;
const ROTATING = new Set([10, 11]); // ORBIT_TYPES GAS_GIANT and TERRESTRIAL

const bodiesOf = (star, found = []) => {
  for (const body of star.stellarObjects ?? []) {
    if (body.orbitType > COMPANION) {
      found.push({ body, parent: null });
      for (const moon of body.moons ?? []) found.push({ body: moon, parent: body });
    }
    bodiesOf(body, found);
  }
  return found;
};

const checkBodies = (star) => {
  const bodies = bodiesOf(star);
  bodies.length.should.be.greaterThan(0);

  for (const { body, parent } of bodies) {
    body.should.have.property('solarDay');
    body.should.have.property('solarDayType');
    TYPES.has(body.solarDayType).should.equal(true);

    if (body.solarDay !== null) {
      body.solarDay.should.be.a('number');
      Number.isFinite(body.solarDay).should.equal(true);
      body.solarDay.should.be.greaterThan(0);
      body.solarDayType.should.equal(SolarDayGenerator.NORMAL);
    }

    // A rotation always yields either a length or a reason there is none.
    const year = (parent ? parent.period : body.period) ?? null;
    if (typeof body.rotation === 'number' && body.rotation > 0 && year) {
      body.solarDayType.should.not.equal(SolarDayGenerator.NO_ROTATION);
      body.solarDayType.should.not.equal(SolarDayGenerator.NO_STAR);
    }

    // The fields the Rails app already reads are untouched. A rotating body keeps its
    // sidereal rotation and its period; only a 1:1 lock carries a siderealDay.
    if (ROTATING.has(body.orbitType) || parent) {
      body.rotation.should.be.a('number');
      body.period.should.be.a('number');
      body.should.have.property('tidalLock');
      if (body.tidalLock === '1:1') body.siderealDay.should.equal(body.rotation);
    }
  }

  return bodies;
};

describe('solar day on POST /star_system', function () {
  this.timeout(20000);

  it('gives every body a solarDay and a solarDayType', function () {
    return chai
      .request(app)
      .post('/star_system')
      .send({ uwp: 'B874409-A' })
      .then((res) => {
        res.should.have.status(200);
        checkBodies(res.body.primaryStar);
      });
  });

  it('reports a permanent day for a world locked 1:1 to its star', function () {
    // A system generated with the stellar lock disabled can never report permanent; one
    // generated without the option can, so the pairing proves the field tracks the lock.
    let locked = 0;
    let checked = 0;

    const sweep = (definition) =>
      chai
        .request(app)
        .post('/star_system')
        .send(definition)
        .then((res) => {
          res.should.have.status(200);
          for (const { body } of bodiesOf(res.body.primaryStar)) {
            if (body.tidalLock !== '1:1' || !body.twilightZone) continue;
            locked += 1;
            expect(body.solarDay).to.equal(null);
            body.solarDayType.should.equal(SolarDayGenerator.PERMANENT);
          }
          checked += 1;
        });

    let chain = Promise.resolve();
    for (let i = 0; i < 25; i++) chain = chain.then(() => sweep({ subsector: { defaultSI: 3 } }));
    return chain.then(() => {
      checked.should.equal(25);
      locked.should.be.greaterThan(0);
    });
  });

  it('gives a moon locked 1:1 to its planet a finite solar day', function () {
    let moonLocks = 0;

    const sweep = () =>
      chai
        .request(app)
        .post('/star_system')
        .send({ subsector: { defaultSI: 3 } })
        .then((res) => {
          res.should.have.status(200);
          for (const { body, parent } of bodiesOf(res.body.primaryStar)) {
            if (!parent || body.tidalLock !== '1:1') continue;
            moonLocks += 1;
            body.solarDayType.should.equal(SolarDayGenerator.NORMAL);
            body.solarDay.should.be.a('number');
            Number.isFinite(body.solarDay).should.equal(true);
          }
        });

    let chain = Promise.resolve();
    for (let i = 0; i < 25; i++) chain = chain.then(sweep);
    return chain.then(() => moonLocks.should.be.greaterThan(0));
  });
});

describe('solar day on POST /subsector', function () {
  this.timeout(30000);

  it('gives every body in every hex a solarDay and a solarDayType', function () {
    return chai
      .request(app)
      .post('/subsector')
      .send({
        type: 'EMPTY',
        defaultSI: 3,
        systems: [
          { x: 1, y: 1, name: 'Solar Day One' },
          { x: 4, y: 7, name: 'Solar Day Two' },
        ],
      })
      .then((res) => {
        res.should.have.status(200);
        res.body.should.be.an('array').with.length(2);
        for (const system of res.body) checkBodies(system.primaryStar);
      });
  });
});

describe('solar day on POST /uwp', function () {
  this.timeout(10000);

  const star = { hzco: 4, age: 4.5, mass: 1.0, spread: 0.5 };

  it('gives the expanded world and its moons a solarDay', function () {
    return chai
      .request(app)
      .post('/uwp')
      .send({ uwp: 'B874409-A', orbit: 4, star })
      .then((res) => {
        res.should.have.status(200);
        res.body.should.have.property('solarDay');
        TYPES.has(res.body.solarDayType).should.equal(true);
        for (const moon of res.body.moons ?? []) {
          moon.should.have.property('solarDay');
          TYPES.has(moon.solarDayType).should.equal(true);
        }
      });
  });

  it('gives a planetoid belt and its significant bodies the fields', function () {
    // How many significant bodies a belt holds is rolled, so a single belt can come back
    // with none; several are posted to be sure some are checked.
    let objects = 0;

    const sweep = () =>
      chai
        .request(app)
        .post('/uwp')
        .send({ uwp: 'C000400-9', orbit: 3, star })
        .then((res) => {
          res.should.have.status(200);
          res.body.should.have.property('solarDay');
          res.body.solarDayType.should.equal(SolarDayGenerator.NO_ROTATION);

          for (const object of res.body.significantBodies ?? []) {
            objects += 1;
            // WBH 103 - a significant planetoid is a small body with a rotation of its own.
            object.rotation.should.be.a('number');
            object.rotation.should.be.greaterThan(0);
            object.solarDayType.should.equal(SolarDayGenerator.NORMAL);
            object.solarDay.should.be.greaterThan(0);
          }
        });

    let chain = Promise.resolve();
    for (let i = 0; i < 10; i++) chain = chain.then(sweep);
    return chain.then(() => objects.should.be.greaterThan(0));
  });
});
