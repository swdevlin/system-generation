'use strict';

const chai = require('chai');
chai.should();

const Populated = require('../solarSystems/populated');

describe('Populated', function () {
  describe('no spec', function () {
    it('returns null zone when constructed with undefined', function () {
      const p = new Populated(undefined);
      (p.getAllegiance(0, 0) === null).should.be.true;
    });

    it('returns null zone when constructed with null', function () {
      const p = new Populated(null);
      (p.getAllegiance(0, 0) === null).should.be.true;
    });

    it('returns null zone when constructed with false', function () {
      const p = new Populated(false);
      (p.getAllegiance(0, 0) === null).should.be.true;
    });
  });

  describe('boolean true', function () {
    it('returns a zone with all defaults', function () {
      const zone = new Populated(true).getAllegiance(0, 0);
      // No tech level limit, so the roll and its DMs are used as they are.
      (zone.minTechLevel === null).should.be.true;
      (zone.maxTechLevel === null).should.be.true;
      zone.minLawLevel.should.equal(0);
      zone.maxLawLevel.should.equal(16);
      zone.minPopulationCode.should.equal(0);
      zone.maxPopulationCode.should.equal(15);
      zone.populationDM.should.equal(0);
      (zone.allegiance === null).should.be.true;
    });
  });

  describe('empty object', function () {
    it('returns a zone with all defaults', function () {
      const zone = new Populated({}).getAllegiance(0, 0);
      // No tech level limit, so the roll and its DMs are used as they are.
      (zone.minTechLevel === null).should.be.true;
      (zone.maxTechLevel === null).should.be.true;
      zone.minLawLevel.should.equal(0);
      zone.maxLawLevel.should.equal(16);
      zone.minPopulationCode.should.equal(0);
      zone.maxPopulationCode.should.equal(15);
      zone.populationDM.should.equal(0);
      (zone.allegiance === null).should.be.true;
    });
  });

  describe('partial spec (no type)', function () {
    it('uses provided minTechLevel and defaults the rest', function () {
      const zone = new Populated({ minTechLevel: 5 }).getAllegiance(0, 0);
      zone.minTechLevel.should.equal(5);
      (zone.maxTechLevel === null).should.be.true;
    });

    it('keeps an explicit tech level limit of 0', function () {
      const zone = new Populated({ minTechLevel: 0, maxTechLevel: 0 }).getAllegiance(0, 0);
      zone.minTechLevel.should.equal(0);
      zone.maxTechLevel.should.equal(0);
    });

    it('uses provided maxTechLevel', function () {
      const zone = new Populated({ maxTechLevel: 12 }).getAllegiance(0, 0);
      zone.maxTechLevel.should.equal(12);
    });

    it('uses provided population code range', function () {
      const zone = new Populated({ minPopulationCode: 3, maxPopulationCode: 8 }).getAllegiance(0, 0);
      zone.minPopulationCode.should.equal(3);
      zone.maxPopulationCode.should.equal(8);
    });

    it('uses provided minLawLevel and defaults the rest', function () {
      const zone = new Populated({ minLawLevel: 3 }).getAllegiance(0, 0);
      zone.minLawLevel.should.equal(3);
      zone.maxLawLevel.should.equal(16);
    });

    it('uses provided maxLawLevel', function () {
      const zone = new Populated({ maxLawLevel: 9 }).getAllegiance(0, 0);
      zone.maxLawLevel.should.equal(9);
    });

    it('uses provided populationDM', function () {
      const zone = new Populated({ populationDM: 2 }).getAllegiance(0, 0);
      zone.populationDM.should.equal(2);
    });

    it('uses provided allegiance', function () {
      const zone = new Populated({ allegiance: 'ImSy' }).getAllegiance(0, 0);
      zone.allegiance.should.equal('ImSy');
    });

    it('applies all provided fields together', function () {
      const zone = new Populated({
        minTechLevel: 5,
        maxTechLevel: 12,
        minLawLevel: 2,
        maxLawLevel: 8,
        minPopulationCode: 3,
        maxPopulationCode: 9,
        populationDM: 1,
        allegiance: 'ImSy',
      }).getAllegiance(0, 0);
      zone.minTechLevel.should.equal(5);
      zone.maxTechLevel.should.equal(12);
      zone.minLawLevel.should.equal(2);
      zone.maxLawLevel.should.equal(8);
      zone.minPopulationCode.should.equal(3);
      zone.maxPopulationCode.should.equal(9);
      zone.populationDM.should.equal(1);
      zone.allegiance.should.equal('ImSy');
    });
  });
});
