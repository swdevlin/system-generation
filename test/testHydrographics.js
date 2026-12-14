'use strict';

const chai = require('chai');
const Hydrographics = require('../hydrographics/Hydrographics');
const SurfaceDistribution = require('../hydrographics/SurfaceDistribution');
const HydrographicsGenerator = require('../hydrographics/HydrographicsGenerator');
const SurfaceLiquidGenerator = require('../hydrographics/ExoticLiquidsGenerator');
const TerrestrialPlanet = require('../terrestrialPlanet/terrestrialPlanet');
const PlanetoidBelt = require('../planetoidBelts/planetoidBelt');

chai.should();

function makePlanet(overrides = {}) {
  return {
    size: 7,
    meanTemperature: 288,
    atmosphere: { code: 6, bar: 1, subtype: null },
    hydrographics: new Hydrographics(),
    ...overrides,
  };
}

describe('Hydrographics', function () {
  it('starts dry and unrolled', function () {
    const h = new Hydrographics();
    chai.expect(h.code).to.be.null;
    chai.expect(h.percentage).to.be.null;
    chai.expect(h.distribution).to.be.null;
    chai.expect(h.geography).to.be.null;
    h.liquid.should.equal('');
    chai.expect(h.previousLiquid).to.be.null;
  });

  it('builds a dry world', function () {
    const h = Hydrographics.dry();
    h.code.should.equal(0);
    h.percentage.should.equal(0);
    chai.expect(h.distribution).to.be.null;
    chai.expect(h.geography).to.be.null;
  });

  it('dries an existing world out', function () {
    const h = new Hydrographics(7);
    h.percentage = 70;
    h.distribution = SurfaceDistribution.forRoll(5);
    h.geography = Hydrographics.OCEAN;
    h.dryOut();
    h.code.should.equal(0);
    h.percentage.should.equal(0);
    chai.expect(h.distribution).to.be.null;
    chai.expect(h.geography).to.be.null;
  });

  it('clears the surface liquid when it dries out', function () {
    const h = new Hydrographics(7);
    h.percentage = 70;
    h.liquid = 'Water';
    h.dryOut();
    h.liquid.should.equal('');
  });

  it('adopts a plain object supplied by a caller', function () {
    const h = Hydrographics.from({ code: 7, percentage: 70, liquid: 'Water' });
    h.should.be.an.instanceOf(Hydrographics);
    h.code.should.equal(7);
    h.percentage.should.equal(70);
    h.liquid.should.equal('Water');
    chai.expect(h.geography).to.be.null;
  });

  it('returns an instance it is already given', function () {
    const h = new Hydrographics(3);
    Hydrographics.from(h).should.equal(h);
  });

  it('is the shape a terrestrial planet and a planetoid belt start with', function () {
    new TerrestrialPlanet(7, 3.3).hydrographics.should.be.an.instanceOf(Hydrographics);
    const belt = new PlanetoidBelt(3.3);
    belt.hydrographics.should.be.an.instanceOf(Hydrographics);
    belt.hydrographics.code.should.equal(0);
    belt.hydrographics.percentage.should.equal(0);
  });

  it('carries the UWP hydrographics code of a planet built from one', function () {
    const planet = new TerrestrialPlanet(null, 3.3, 'A765543-9');
    planet.hydrographics.should.be.an.instanceOf(Hydrographics);
    planet.hydrographics.code.should.equal(5);
  });
});

describe('SurfaceDistribution', function () {
  it('describes each row of the WBH 100 table', function () {
    SurfaceDistribution.forRoll(0).description.should.equal('Extremely Dispersed');
    SurfaceDistribution.forRoll(0).effect.should.equal(
      'Many minor and small bodies: no major bodies'
    );
    SurfaceDistribution.forRoll(5).description.should.equal('Mixed');
    SurfaceDistribution.forRoll(5).effect.should.equal(
      'Mix of major and minor bodies: roughly 40-60% of body coverage is major'
    );
    SurfaceDistribution.forRoll(10).description.should.equal('Extremely Concentrated');
    SurfaceDistribution.forRoll(10).effect.should.equal(
      'Single very large major body: 95% or more of body coverage is in one body'
    );
  });

  it('covers every 2D-2 result', function () {
    for (let roll = 0; roll <= 10; roll++) {
      const row = SurfaceDistribution.forRoll(roll);
      row.should.be.an.instanceOf(SurfaceDistribution);
      row.roll.should.equal(roll);
    }
  });

  it('has nothing outside the table', function () {
    chai.expect(SurfaceDistribution.forRoll(11)).to.be.null;
    chai.expect(SurfaceDistribution.forRoll(-1)).to.be.null;
  });

  it('adopts a plain object supplied by a caller', function () {
    const row = SurfaceDistribution.from({ roll: 3, description: 'Scattered', effect: 'supplied' });
    row.should.be.an.instanceOf(SurfaceDistribution);
    row.roll.should.equal(3);
    row.description.should.equal('Scattered');
    row.effect.should.equal('supplied');
  });
});

describe('HydrographicsGenerator objects', function () {
  it('returns a Hydrographics for a rolled world', function () {
    const h = new HydrographicsGenerator().generate(null, makePlanet());
    h.should.be.an.instanceOf(Hydrographics);
  });

  it('returns a Hydrographics for a dry world', function () {
    const h = new HydrographicsGenerator().generate(null, makePlanet({ size: 1 }));
    h.should.be.an.instanceOf(Hydrographics);
    h.code.should.equal(0);
  });

  it('returns a Hydrographics when the caller supplied a plain object', function () {
    const h = new HydrographicsGenerator().generate(
      null,
      makePlanet({ hydrographics: { code: 7, percentage: 70 } })
    );
    h.should.be.an.instanceOf(Hydrographics);
    h.code.should.equal(7);
    h.percentage.should.equal(70);
  });

  it('rolls a SurfaceDistribution', function () {
    for (let i = 0; i < 200; i++) {
      const h = new HydrographicsGenerator().generate(null, makePlanet());
      if (h.code === 0) continue;
      h.distribution.should.be.an.instanceOf(SurfaceDistribution);
    }
  });

  it('adopts a distribution supplied as a plain object', function () {
    const h = new HydrographicsGenerator().generate(
      null,
      makePlanet({
        hydrographics: {
          code: 7,
          distribution: { roll: 3, description: 'Scattered', effect: 'x' },
        },
      })
    );
    h.distribution.should.be.an.instanceOf(SurfaceDistribution);
    h.distribution.roll.should.equal(3);
    h.distribution.effect.should.equal('x');
  });

  it('dries the world out through the object when the liquid boils away', function () {
    const planet = makePlanet({ meanTemperature: 4000 });
    planet.hydrographics = Hydrographics.from({
      code: 7,
      percentage: 70,
      liquid: 'Water',
      distribution: SurfaceDistribution.forRoll(5),
      geography: Hydrographics.OCEAN,
    });
    const h = new SurfaceLiquidGenerator().reconcile(planet);
    h.code.should.equal(0);
    h.percentage.should.equal(0);
    chai.expect(h.distribution).to.be.null;
    chai.expect(h.geography).to.be.null;
  });

  it('names no surface liquid once the world has boiled dry', function () {
    const planet = makePlanet({ meanTemperature: 4000 });
    planet.hydrographics = Hydrographics.from({
      code: 7,
      percentage: 70,
      liquid: 'Water',
      distribution: SurfaceDistribution.forRoll(5),
      geography: Hydrographics.OCEAN,
    });
    const h = new SurfaceLiquidGenerator().reconcile(planet);
    h.liquid.should.equal('');
    h.previousLiquid.should.equal('Water');
  });
});
