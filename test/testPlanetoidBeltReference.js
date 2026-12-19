'use strict';

const chai = require('chai');
const chaiHttp = require('chai-http');
const express = require('express');
const { ORBIT_TYPES } = require('../utils');
const subsectorRouter = require('../service/subsector');
const starSystemRouter = require('../service/starSystem');

chai.use(chaiHttp);
chai.should();

const app = express();
app.use(express.json());
app.use((req, res, next) => {
  req.tenantId = 'test';
  req.logger = { info: () => {}, error: () => {} };
  next();
});
app.use('/subsector', subsectorRouter);
app.use('/star_system', starSystemRouter);

const collect = (node, orbitType, found = []) => {
  if (!node || typeof node !== 'object') return found;
  if (node.orbitType === orbitType) found.push(node);
  for (const child of Object.values(node)) collect(child, orbitType, found);
  return found;
};

// A planetoid names its belt by orbit sequence, the way tidalLockTarget names a body,
// rather than carrying the whole belt again.
const checkReferences = (system) => {
  const belts = collect(system.primaryStar, ORBIT_TYPES.PLANETOID_BELT);
  const sequences = belts.map((belt) => belt.orbitSequence);
  new Set(sequences).size.should.equal(sequences.length);

  const planetoids = collect(system.primaryStar, ORBIT_TYPES.PLANETOID_BELT_OBJECT);
  for (const planetoid of planetoids) {
    planetoid.belt.should.be.a('string').and.be.oneOf(sequences);
    planetoid.orbitSequence.startsWith(`${planetoid.belt}.`).should.equal(true);
  }
  return planetoids.length;
};

describe('planetoid belt references', function () {
  this.timeout(10000);

  it('POST /subsector gives each planetoid the orbit sequence of its belt', async function () {
    // The number of planetoids is rolled, so enough hexes are asked for that some have them.
    const systems = [];
    for (let y = 1; y <= 10; y++) systems.push({ x: 1, y, uwp: 'C000644-8' });

    const res = await chai.request(app).post('/subsector').send({ type: 'EMPTY', systems });
    res.should.have.status(200);
    const total = res.body.reduce((count, system) => count + checkReferences(system), 0);
    total.should.be.greaterThan(0);
  });

  it('POST /star_system does the same', async function () {
    let total = 0;
    for (let i = 0; i < 10; i++) {
      const res = await chai
        .request(app)
        .post('/star_system')
        .send({ x: 1, y: 1, uwp: 'C000644-8' });
      res.should.have.status(200);
      total += checkReferences(res.body);
    }
    total.should.be.greaterThan(0);
  });
});
