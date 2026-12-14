'use strict';

const chai = require('chai');
const chaiHttp = require('chai-http');
const express = require('express');
const uwpRouter = require('../service/uwp');

chai.use(chaiHttp);
chai.should();

// Only the 400 paths are exercised here. A 200 serialises the world through toJSON, which
// walks prototype-chain getters and so recurses forever once chai.should() has put its own
// getter on Object.prototype. The period itself is covered by test/testPostedStar.js.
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
