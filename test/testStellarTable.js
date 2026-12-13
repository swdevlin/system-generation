'use strict';

// WBH 17-19: interpolation between the printed subtype rows of the Star Mass,
// Temperature and Diameter by Class tables.

const chai = require('chai');

const { StellarTable } = require('../stars/StellarTable');
const starMass = require('../stars/starMass');
const starDiameter = require('../stars/starDiameter');
const starTemperature = require('../stars/starTemperature');

chai.should();

// A minimal stand-in for a Star: the three lookups only read these fields.
const stub = (stellarType, stellarClass, subtype) => ({
  stellarType,
  stellarClass,
  subtype,
  isAnomaly: false,
  dataKey: StellarTable.rowKey(stellarType, subtype),
});

describe('StellarTable', function () {
  describe('row selection', function () {
    it('buckets non-M types to the 0 and 5 rows', function () {
      StellarTable.rowKey('G', 0).should.equal('G0');
      StellarTable.rowKey('G', 4).should.equal('G0');
      StellarTable.rowKey('G', 5).should.equal('G5');
      StellarTable.rowKey('G', 9).should.equal('G5');
    });

    // WBH 17: M-type is the only type with a third row, at subtype 9.
    it('gives M-type a third row at subtype 9', function () {
      StellarTable.rowKey('M', 4).should.equal('M0');
      StellarTable.rowKey('M', 5).should.equal('M5');
      StellarTable.rowKey('M', 8).should.equal('M5');
      StellarTable.rowKey('M', 9).should.equal('M9');
    });

    // WBH 17: "by treating a K0 V as a 'G10 V' the math becomes clearer" -- so
    // a row spans 5 subtypes, except M5, whose next row is only 4 away.
    it('spans 5 subtypes per row, except M5 to M9', function () {
      StellarTable.span('G5').should.equal(5);
      StellarTable.span('K5').should.equal(5);
      StellarTable.span('M0').should.equal(5);
      StellarTable.span('M5').should.equal(4);
      chai.expect(StellarTable.span('M9')).to.be.null;
    });

    it('interpolates towards the next row down the table', function () {
      StellarTable.nextRowKey('G5').should.equal('K0');
      StellarTable.nextRowKey('K5').should.equal('M0');
      StellarTable.nextRowKey('M5').should.equal('M9');
      chai.expect(StellarTable.nextRowKey('M9')).to.be.null;
    });
  });

  describe('values printed in the book are returned unchanged', function () {
    it('leaves subtype 0 and 5 rows exactly as the table prints them', function () {
      starMass(stub('G', 'V', 5)).should.equal(0.9);
      starMass(stub('G', 'V', 0)).should.equal(1.1);
      starMass(stub('O', 'Ia', 0)).should.equal(200);
      starDiameter(stub('G', 'V', 5)).should.equal(0.95);
      starTemperature(stub('G', 'V', 0)).should.equal(6000);
    });

    // WBH 19: M9 is the last row of the table, so there is nothing below it.
    it('does not interpolate past the final M9 row', function () {
      starMass(stub('M', 'V', 9)).should.equal(0.08);
      starDiameter(stub('M', 'V', 9)).should.equal(0.1);
      starTemperature(stub('M', 'V', 9)).should.equal(2400);
    });

    // WBH 17-19 mark some type/class combinations '--'.
    it("passes through cells the book marks '--'", function () {
      chai.expect(starMass(stub('M', 'IV', 0))).to.be.null;
      chai.expect(starDiameter(stub('M', 'IV', 0))).to.be.null;
    });
  });

  describe('M-type row spans', function () {
    // M0 -> M5 spans 5 subtypes: mass 0.5 -> 0.16, diameter 0.7 -> 0.2,
    // temperature 3,700K -> 3,000K. An M4 is 4/5 of the way across.
    it('interpolates M4 V across the M0 to M5 span', function () {
      starMass(stub('M', 'V', 4)).should.equal(0.228);
      starDiameter(stub('M', 'V', 4)).should.equal(0.3);
      starTemperature(stub('M', 'V', 4)).should.equal(3140);
    });

    // M5 -> M9 spans only 4 subtypes, so an M7 is halfway, not 2/5 of the way.
    it('interpolates M7 V across the shorter M5 to M9 span', function () {
      starMass(stub('M', 'V', 7)).should.equal(0.12);
      starDiameter(stub('M', 'V', 7)).should.equal(0.15);
      starTemperature(stub('M', 'V', 7)).should.equal(2700);
    });
  });

  describe('interpolation crosses into the next spectral type', function () {
    // WBH 17: the next type's 0 subtype acts as this type's 10.
    // K5 V 0.7 -> M0 V 0.5, so a K7 is 2/5 of the way: 0.62.
    it('interpolates K7 V from the K5 row towards M0', function () {
      starMass(stub('K', 'V', 7)).should.equal(0.62);
      starDiameter(stub('K', 'V', 7)).should.equal(0.76);
      starTemperature(stub('K', 'V', 7)).should.equal(4120);
    });
  });

  describe("falls back when the row below is '--' for that class", function () {
    // B5 VI exists but A0 VI is '--' (WBH 17, 19). B6-B9 VI is reachable,
    // because WBH 16 turns a Class VI type-A result into type B.
    it('holds the B5 VI values for a B7 VI star', function () {
      starMass(stub('B', 'VI', 7)).should.equal(0.4);
      starDiameter(stub('B', 'VI', 7)).should.equal(0.5);
    });

    // K0 IV exists but K5 IV is '--'. WBH 16 caps a K-type Class IV subtype at
    // 4 ("subtract 5 ... any subtype result above 4"), so K1-K4 IV is reachable.
    it('holds the K0 IV values for a K3 IV star', function () {
      starMass(stub('K', 'IV', 3)).should.equal(1.5);
      starDiameter(stub('K', 'IV', 3)).should.equal(6);
    });

    // The temperature table has no '--' entries and no luminosity class, so it
    // still interpolates for these stars.
    it('still interpolates temperature, which has no class column', function () {
      starTemperature(stub('B', 'VI', 7)).should.equal(13000);
      starTemperature(stub('K', 'IV', 3)).should.equal(4720);
    });
  });
});
