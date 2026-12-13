'use strict';

// The running worked example from the World Builder's Handbook: the star 'Zed'
// in the Storr sector, narrated across WBH 16-30.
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
const SolarSystem = require('../solarSystems/solarSystem');
const { ORBIT_TYPES, orbitToAU } = require('../utils');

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

// WBH 25-30: Zed turns out to be a quintuple system. The book settles on a primary with a
// companion (Aa/Ab), a Near star (B) and a Far star with its own companion (Ca/Cb):
//
//   Star            Orbit#   AU       Orbits around   Period
//   Primary (Aa)    0        -        -               -
//   Companion (Ab)  0.09     0.036    Aa              1.849 d
//   Near (B)        6.1      5.68     Aab             8.793 y
//   Far (Ca)        12.1     338.7    AabB            3,673 y
//   Far comp. (Cb)  0.21     0.084    Ca              8.892 d
//
// The typing rolls on WBH 30 make Ab a G8 V sibling, B a K8 V lesser and Ca a random M0 V.
describe("WBH worked example: Zed's other stars", function () {
  // WBH 30 types the companion off the primary and the Near and Far stars off it too, so
  // the whole system is assembled around the one G7 V primary.
  const zedSystem = () => {
    const star = (stellarType, stellarClass, subtype, orbitType) =>
      new Star({ stellarType, stellarClass, subtype }, orbitType);

    const solarSystem = new SolarSystem('Zed');
    const aa = zed();
    solarSystem.addPrimary(aa);

    const ab = star('G', 'V', 8, ORBIT_TYPES.COMPANION);
    ab.orbit = 0.09;
    aa.companion = ab;

    const b = star('K', 'V', 8, ORBIT_TYPES.NEAR);
    b.orbit = 6.1;
    solarSystem.addStar(b);

    const ca = star('M', 'V', 0, ORBIT_TYPES.FAR);
    ca.orbit = 12.1;
    solarSystem.addStar(ca);

    return { aa, ab, b, ca };
  };

  // WBH 26-27, fractional Orbit# to AU conversion.
  it('converts the stellar Orbit#s to the AU values the book prints', function () {
    orbitToAU(6.1).should.be.approximately(5.68, 0.005);
    orbitToAU(12.1).should.be.approximately(338.7, 0.05);
    orbitToAU(0.09).should.be.approximately(0.036, 0.0005);
    orbitToAU(0.21).should.be.approximately(0.084, 0.0005);
  });

  // WBH 30: "when, for example, Zed's third star orbits the primary and its companion, the
  // mass of both the primary and companion is considered as M and the third star is m."
  it('sums the primary and its companion, plus the Near star itself, for B', function () {
    const { aa, ab, b } = zedSystem();
    const expected = Math.sqrt(orbitToAU(b.orbit) ** 3 / (aa.mass + ab.mass + b.mass));

    (b.period / 365.25).should.be.approximately(expected, 1e-9);
  });

  // The Far star's 'orbits around' column is AabB, so the Near star counts toward M too.
  it('adds the Near star to M for the Far star', function () {
    const { aa, ab, b, ca } = zedSystem();
    const expected = Math.sqrt(orbitToAU(ca.orbit) ** 3 / (aa.mass + ab.mass + b.mass + ca.mass));

    (ca.period / 365.25).should.be.approximately(expected, 1e-9);
  });

  // Working the book's printed periods back through the formula gives M+m = 2.370 for the
  // Near star and 2.880 for the Far star. The 0.510 between them is the Far star's own
  // mass, which confirms both that m is included and that B counts toward the Far star's M.
  //
  // It also settles what m does NOT include: WBH 31 gives the Far star's own companion (Cb)
  // a mass of 0.49, so had m covered Ca and Cb together the gap would be near 1.00 rather
  // than 0.51. A star's companion counts toward M only for the stars outside it.
  it("matches the mass totals implied by the book's printed periods", function () {
    const { aa, ab, b, ca } = zedSystem();

    const bookNear = 5.68 ** 3 / 8.793 ** 2;
    const bookFar = 338.7 ** 3 / 3673 ** 2;
    bookNear.should.be.approximately(2.37, 0.005);
    bookFar.should.be.approximately(2.88, 0.005);
    (bookFar - bookNear).should.be.approximately(0.51, 0.005);

    // Our own totals sit about 4% lower across the board because this project does not
    // apply the book's optional 20% mass variance (see the primary's tests above). What
    // must match is the composition: the same difference of one Far star mass.
    const ourNear = aa.mass + ab.mass + b.mass;
    const ourFar = aa.mass + ab.mass + b.mass + ca.mass;
    (ourFar - ourNear).should.be.approximately(ca.mass, 1e-9);

    (ourNear / bookNear).should.be.within(0.95, 1.0);
    (ourFar / bookFar).should.be.within(0.95, 1.0);
  });
});
