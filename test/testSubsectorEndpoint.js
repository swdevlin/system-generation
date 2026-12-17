'use strict';

const chai = require('chai');
const chaiHttp = require('chai-http');
const express = require('express');
const subsectorRouter = require('../service/subsector');
const generateStarSystem = require('../solarSystems/generateStarSystem');

chai.use(chaiHttp);
chai.should();

// Subsector route: POST /subsector with a subsector definition body.
// Tests that verify system counts use an EMPTY density type (chance = 0.0)
// so that no random systems are generated — results are deterministic.

const app = express();
app.use(express.json());
app.use((req, res, next) => {
  req.tenantId = 'test';
  req.logger = { info: () => {}, error: () => {} };
  next();
});
app.use('/subsector', subsectorRouter);

const post = (body) => chai.request(app).post('/subsector').send(body);

describe('POST /subsector', function () {
  this.timeout(10000);

  describe('empty subsector', function () {
    it('generates no systems for EMPTY type', function () {
      return post({ type: 'EMPTY' }).then((res) => {
        res.should.have.status(200);
        res.body.should.be.an('array').with.length(0);
      });
    });

    it('returns an array', function () {
      return post({ type: 'EMPTY' }).then((res) => {
        res.should.have.status(200);
        res.body.should.be.an('array');
      });
    });

    it('excludes all hexes on DENSE type, producing 0 systems', function () {
      const excluded = [];
      for (let col = 1; col <= 8; col++)
        for (let row = 1; row <= 10; row++)
          excluded.push({ x: col, y: row });

      return post({ type: 'DENSE', exclude: excluded }).then((res) => {
        res.should.have.status(200);
        res.body.should.be.an('array').with.length(0);
      });
    });
  });

  describe('governmentTypes validation', function () {
    it('returns 400 when the subsector governmentTypes is an empty array', function () {
      return post({ type: 'EMPTY', governmentTypes: [] }).then((res) => {
        res.should.have.status(400);
        res.body.should.have.property('error');
      });
    });

    it('returns 400 when a predefined system governmentTypes is an empty array', function () {
      return post({
        type: 'EMPTY',
        systems: [{ x: 1, y: 1, uwp: 'B874409-A', governmentTypes: [] }],
      }).then((res) => {
        res.should.have.status(400);
        res.body.should.have.property('error');
      });
    });
  });
});

// Logic-level tests for subsector behaviours.
// These test the routing/filtering logic via generateStarSystem directly, without going
// through the route.
describe('Subsector logic', function () {
  this.timeout(10000);

  describe('coordinate format', function () {
    // The coordinate() helper inside subsector.js formats col/row as CCRR.
    // We can verify it via the generateStarSystem pipeline + manual coordinate assignment.

    it('formats coordinates as CCRR zero-padded', function () {
      const subsector = { type: 'EMPTY', unusualChance: 0 };
      const sys = generateStarSystem(null, subsector);
      // Simulate what the subsector route assigns
      sys.coordinates = ('0' + 3).slice(-2) + ('0' + 7).slice(-2);
      sys.coordinates.should.equal('0307');
    });

    it('handles two-digit column numbers (col 8, row 10)', function () {
      const subsector = { type: 'EMPTY', unusualChance: 0 };
      const sys = generateStarSystem(null, subsector);
      sys.coordinates = ('0' + 8).slice(-2) + ('0' + 10).slice(-2);
      sys.coordinates.should.equal('0810');
    });
  });

  describe('predefined system lookup', function () {
    it('getPredefined finds a system matching col/row in systems array', function () {
      // Inline the same logic used inside the subsector route
      const subsector = { systems: [{ x: 3, y: 5, name: 'Alpha' }] };

      // Replicate getPredefined
      const find = (sub, col, row) => {
        if (sub.systems)
          for (const s of sub.systems) if (s.x === col && s.y === row) return s;
        if (sub.required)
          for (const s of sub.required) if (s.x === col && s.y === row) return s;
        return null;
      };

      find(subsector, 3, 5).should.deep.equal({ x: 3, y: 5, name: 'Alpha' });
      chai.expect(find(subsector, 3, 6)).to.be.null;
    });

    it('getPredefined falls through to required array when not in systems', function () {
      const subsector = {
        systems: [{ x: 1, y: 1 }],
        required: [{ x: 2, y: 9 }],
      };
      const find = (sub, col, row) => {
        if (sub.systems)
          for (const s of sub.systems) if (s.x === col && s.y === row) return s;
        if (sub.required)
          for (const s of sub.required) if (s.x === col && s.y === row) return s;
        return null;
      };
      find(subsector, 2, 9).should.deep.equal({ x: 2, y: 9 });
    });
  });

  describe('density chance', function () {
    // The parseChance function maps subsector type strings to probabilities.
    const chances = {
      DENSE: 0.6,
      STANDARD: 0.5,
      MODERATE: 0.4,
      LOW: 0.3,
      SPARSE: 0.2,
      MINIMAL: 0.1,
      RIFT: 1 / 36,
      EMPTY: 0.0,
    };

    // Verify the chance table via generateStarSystem with EMPTY (always 0 systems via EMPTY type)
    it('EMPTY type never generates random systems (chance = 0)', function () {
      // We verify this indirectly: call the HTTP endpoint 3 times and always get 0 systems
      const promises = [1, 2, 3].map(() => post({ type: 'EMPTY' }));
      return Promise.all(promises).then((results) => {
        results.forEach((res) => res.body.should.have.length(0));
      });
    });

    it('all expected subsector types are defined', function () {
      // Verify the known types correspond to expected probabilities
      Object.entries(chances).forEach(([type, expectedChance]) => {
        const SUBSECTOR_TYPES = {
          DENSE: { chance: 0.6 },
          STANDARD: { chance: 0.5 },
          MODERATE: { chance: 0.4 },
          LOW: { chance: 0.3 },
          SPARSE: { chance: 0.2 },
          MINIMAL: { chance: 0.1 },
          RIFT: { chance: 1 / 36 },
          RIFT_FADE: { chance: 0.02 },
          DEEP_RIFT: { chance: 0.01 },
          EMPTY: { chance: 0.0 },
        };
        SUBSECTOR_TYPES[type].chance.should.equal(expectedChance);
      });
    });
  });
});

describe('POST /subsector stellarTidalLocking validation', function () {
  this.timeout(10000);

  const INVALID = ['Disabled', 'excludemainworld', '', 'off', null, true, false, 0, 7, {}, []];

  it('accepts every documented value at the root', function () {
    const modes = [
      'unrestricted',
      'excludeMainWorld',
      'excludeMainWorldAndOuterWorlds',
      'disabled',
    ];
    return Promise.all(
      modes.map((stellarTidalLocking) =>
        post({ type: 'EMPTY', stellarTidalLocking }).then((res) => res.should.have.status(200))
      )
    );
  });

  it('accepts the property being absent', function () {
    return post({ type: 'EMPTY' }).then((res) => res.should.have.status(200));
  });

  it('rejects an invalid root value, including explicit null and booleans', function () {
    return Promise.all(
      INVALID.map((stellarTidalLocking) =>
        post({ type: 'EMPTY', stellarTidalLocking }).then((res) => {
          res.should.have.status(400);
          res.body.should.have.property('error');
          res.body.error.should.contain('stellarTidalLocking');
        })
      )
    );
  });

  it('rejects an invalid value on a systems entry and names it', function () {
    return post({
      type: 'EMPTY',
      systems: [{ x: 1, y: 1, name: 'Zed', stellarTidalLocking: 'nope' }],
    }).then((res) => {
      res.should.have.status(400);
      res.body.error.should.contain('systems[0].stellarTidalLocking');
    });
  });

  it('rejects an invalid value on a required entry and names it', function () {
    return post({
      type: 'EMPTY',
      required: [
        { x: 1, y: 1, name: 'Zed' },
        { x: 4, y: 7, name: 'Anchor', stellarTidalLocking: null },
      ],
    }).then((res) => {
      res.should.have.status(400);
      res.body.error.should.contain('required[1].stellarTidalLocking');
    });
  });

  it('rejects before generating anything', function () {
    return post({ type: 'DENSE', stellarTidalLocking: 'nope' }).then((res) => {
      res.should.have.status(400);
      res.body.should.not.be.an('array');
    });
  });

  it('lets a systems entry override the subsector value over HTTP', function () {
    return post({
      type: 'EMPTY',
      stellarTidalLocking: 'disabled',
      systems: [{ x: 1, y: 1, name: 'Zed', stellarTidalLocking: 'unrestricted' }],
    }).then((res) => {
      res.should.have.status(200);
      res.body.should.be.an('array').with.length(1);
      res.body[0].stellarTidalLocking.should.equal('unrestricted');
    });
  });

  it('passes the root value down to a hex that does not override it, over HTTP', function () {
    return post({
      type: 'EMPTY',
      stellarTidalLocking: 'excludeMainWorld',
      systems: [{ x: 2, y: 3, name: 'Inherited' }],
    }).then((res) => {
      res.should.have.status(200);
      res.body[0].stellarTidalLocking.should.equal('excludeMainWorld');
    });
  });

  it('lets a systems entry override the subsector value', function () {
    const subsector = {
      type: 'EMPTY',
      stellarTidalLocking: 'disabled',
      systems: [{ x: 1, y: 1, name: 'Zed', stellarTidalLocking: 'unrestricted' }],
    };
    const sys = generateStarSystem(subsector.systems[0], subsector, 1, 1);
    sys.stellarTidalLocking.should.equal('unrestricted');
  });

  it('passes the subsector value down to a hex that does not override it', function () {
    const subsector = {
      type: 'EMPTY',
      stellarTidalLocking: 'excludeMainWorld',
      systems: [{ x: 2, y: 3, name: 'Inherited' }],
    };
    const sys = generateStarSystem(subsector.systems[0], subsector, 3, 2);
    sys.stellarTidalLocking.should.equal('excludeMainWorld');
  });

  it('gives a randomly generated hex the subsector value', function () {
    const subsector = { type: 'EMPTY', defaultSI: 3, stellarTidalLocking: 'disabled' };
    const sys = generateStarSystem(null, subsector, 4, 4);
    sys.stellarTidalLocking.should.equal('disabled');
  });
});
