'use strict';

// The running worked example from the World Builder's Handbook: the star 'Zed'
// in the Storr sector, narrated across WBH 16-21.
//
// WBH 16: primary star roll of 9 gives a G-type Class V star; a 2D roll of 6 on
// the Star Subtype table (Numeric column) gives subtype 7, making Zed a G7 V.
//
// The book then applies its OPTIONAL 20% variance (a 2D-7 roll) to mass and
// diameter, reaching 0.929 and 0.967. We deliberately do not implement that
// variance, so this test asserts the book's BASE interpolated values instead.

const chai = require('chai');

const Star = require('../stars/star');
const StellarClassification = require('../stars/StellarClassification');
const { ORBIT_TYPES } = require('../utils');

chai.should();

const zed = () => {
  const classification = new StellarClassification();
  classification.stellarType = 'G';
  classification.stellarClass = 'V';
  classification.subtype = 7;
  return new Star(classification, ORBIT_TYPES.PRIMARY);
};

describe("WBH worked example: the star 'Zed' (G7 V)", function () {
  // WBH 17: "Zed, the example type G7 V star, falls between G5 and K0 or a mass
  // range of 0.9 to 0.8 ... a G7 is 2/5 of the difference between the larger and
  // smaller value or .04 less than 0.9, giving it a base mass of 0.86."
  it('interpolates mass to 0.86', function () {
    zed().mass.should.equal(0.86);
  });

  // WBH 17: "The difference between 5,600 and 5,200 is 400, and Zed is 40% of
  // 400K cooler than a G5 V or 5,440K."
  it('interpolates temperature to 5440K', function () {
    zed().temperature.should.equal(5440);
  });

  // WBH 18: "It is again 2/5 of the way between a G5 V diameter of 0.95 and a
  // K0 V diameter of 0.9. This results in a base diameter calculation of 0.93."
  it('interpolates diameter to 0.93', function () {
    zed().diameter.should.equal(0.93);
  });

  // WBH 20: Luminosity = (Diameter)^2 x (Temperature / Sol)^4, Sol = 5772K.
  //
  // The book prints 0.7378 here, but that figure comes from its VARIED diameter
  // of 0.967. With the unvaried base diameter of 0.93 the same formula gives
  // 0.6824, so the expectation is derived from the star's own diameter and
  // temperature rather than copied from the page.
  it('computes luminosity from the base diameter', function () {
    const star = zed();
    const expected = star.diameter ** 2 * (star.temperature / 5772) ** 4;

    expected.should.be.approximately(0.6824, 0.0001);
    star.luminosity.should.be.approximately(expected, 1e-9);
  });

  // WBH 21: Main Sequence Lifespan = 10 / Mass^2.5.
  //
  // The book prints 12.022 Gyr, which again follows from its varied mass of
  // 0.929; at the base mass of 0.86 the same formula gives 14.580 Gyr.
  it('has a main sequence lifespan consistent with its mass', function () {
    const star = zed();
    (10 / star.mass ** 2.5).should.be.approximately(14.58, 0.01);
  });
});
