'use strict';

const chai = require('chai');
const chaiHttp = require('chai-http');
const express = require('express');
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
app.use('/star_system', starSystemRouter);

const post = (body) => chai.request(app).post('/star_system').send(body);

describe('POST /star_system', function () {
  this.timeout(10000);

  it('returns 400 when governmentTypes on the definition is an empty array', function () {
    return post({ uwp: 'B874409-A', governmentTypes: [] }).then((res) => {
      res.should.have.status(400);
      res.body.should.have.property('error');
    });
  });

  it('returns 400 when governmentTypes on the subsector is an empty array', function () {
    return post({ uwp: 'B874409-A', subsector: { governmentTypes: [] } }).then((res) => {
      res.should.have.status(400);
      res.body.should.have.property('error');
    });
  });
});
describe('POST /star_system stellarTidalLocking validation', function () {
  this.timeout(10000);

  it('accepts a valid top-level value and echoes it', function () {
    return post({ uwp: 'B874409-A', stellarTidalLocking: 'excludeMainWorldAndOuterWorlds' }).then(
      (res) => {
        res.should.have.status(200);
        res.body.stellarTidalLocking.should.equal('excludeMainWorldAndOuterWorlds');
      }
    );
  });

  it('accepts a valid value on the subsector context', function () {
    return post({ uwp: 'B874409-A', subsector: { stellarTidalLocking: 'disabled' } }).then((res) => {
      res.should.have.status(200);
      res.body.stellarTidalLocking.should.equal('disabled');
    });
  });

  it('prefers the definition value over the subsector context', function () {
    return post({
      uwp: 'B874409-A',
      stellarTidalLocking: 'unrestricted',
      subsector: { stellarTidalLocking: 'disabled' },
    }).then((res) => {
      res.should.have.status(200);
      res.body.stellarTidalLocking.should.equal('unrestricted');
    });
  });

  it('reports unrestricted when the property is absent', function () {
    return post({ uwp: 'B874409-A' }).then((res) => {
      res.should.have.status(200);
      res.body.stellarTidalLocking.should.equal('unrestricted');
    });
  });

  it('returns 400 for an invalid top-level value', function () {
    return post({ uwp: 'B874409-A', stellarTidalLocking: 'nope' }).then((res) => {
      res.should.have.status(400);
      res.body.error.should.contain('body.stellarTidalLocking');
    });
  });

  it('returns 400 for an explicit null', function () {
    return post({ uwp: 'B874409-A', stellarTidalLocking: null }).then((res) => {
      res.should.have.status(400);
      res.body.error.should.contain('stellarTidalLocking');
    });
  });

  it('returns 400 for a boolean', function () {
    return post({ uwp: 'B874409-A', stellarTidalLocking: true }).then((res) => {
      res.should.have.status(400);
      res.body.error.should.contain('stellarTidalLocking');
    });
  });

  it('returns 400 for an invalid value on the subsector context', function () {
    return post({ uwp: 'B874409-A', subsector: { stellarTidalLocking: false } }).then((res) => {
      res.should.have.status(400);
      res.body.error.should.contain('subsector.stellarTidalLocking');
    });
  });

  it('names every accepted value in the error', function () {
    return post({ uwp: 'B874409-A', stellarTidalLocking: 'nope' }).then((res) => {
      for (const mode of [
        'unrestricted',
        'excludeMainWorld',
        'excludeMainWorldAndOuterWorlds',
        'disabled',
      ])
        res.body.error.should.contain(mode);
    });
  });
});
