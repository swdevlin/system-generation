'use strict';

const chai = require('chai');
const { ROLL_CACHE, clearCache } = require('../dice');
const CultureGenerator = require('../population/CultureGenerator');
const { assignCulture } = require('../population/assignCulture');

chai.should();

// Every value here is the one that takes no DM for any trait, so a test sees only the DM
// it asks for. Population 6-8 is the exception: it is DM-1 to progressiveness, which has
// no band without a DM above population 5.
const makePlanet = ({
  pop = 7,
  pcr = 5,
  gov = 4,
  law = 5,
  tl = 5,
  starPort = 'C',
  ...traits
} = {}) => ({
  starPort,
  population: {
    code: pop,
    concentrationRating: pcr,
    diversity: 7,
    xenophilia: 7,
    uniqueness: 7,
    symbology: 7,
    cohesion: 7,
    progressiveness: 7,
    expansionism: 7,
    militancy: 7,
    ...traits,
  },
  government: { code: gov },
  lawLevel: { code: law },
  techLevel: { code: tl },
});

// `bands` maps an input to [value, expected DM] pairs covering both edges of each band in
// the book's table. `base` is the DM the default planet takes.
const describeDMs = (trait, page, method, base, bands) => {
  describe(`${trait} DMs (WBH ${page})`, function () {
    it(`is DM${base >= 0 ? '+' : ''}${base} for a world outside every band`, function () {
      CultureGenerator[method](makePlanet()).should.equal(base);
    });

    for (const [input, pairs] of Object.entries(bands))
      for (const [value, dm] of pairs)
        it(`${input} ${value} gives DM${dm >= 0 ? '+' : ''}${dm}`, function () {
          CultureGenerator[method](makePlanet({ [input]: value })).should.equal(base + dm);
        });
  });
};

describe('CultureGenerator', function () {
  beforeEach(clearCache);
  afterEach(clearCache);

  describeDMs('diversity', 181, 'diversityDMs', 0, {
    pop: [
      [1, -2],
      [5, -2],
      [6, 0],
      [8, 0],
      [9, 2],
      [10, 2],
    ],
    gov: [
      [0, 1],
      [2, 1],
      [3, 0],
      [6, 0],
      [7, 4],
      [8, 0],
      [12, 0],
      [13, -4],
      [15, -4],
    ],
    law: [
      [0, 1],
      [4, 1],
      [5, 0],
      [9, 0],
      [10, -1],
    ],
    pcr: [
      [0, 1],
      [3, 1],
      [4, 0],
      [6, 0],
      [7, -2],
      [9, -2],
    ],
  });

  describeDMs('xenophilia', 182, 'xenophiliaDMs', 0, {
    pop: [
      [1, -1],
      [5, -1],
      [6, 0],
      [8, 0],
      [9, 2],
    ],
    gov: [
      [12, 0],
      [13, -2],
      [14, -2],
      [15, 0],
    ],
    law: [
      [9, 0],
      [10, -2],
    ],
    starPort: [
      ['A', 2],
      ['B', 1],
      ['C', 0],
      ['D', -1],
      ['E', -2],
      ['X', -4],
    ],
    diversity: [
      [1, -2],
      [3, -2],
      [4, 0],
      [11, 0],
      [12, 1],
    ],
  });

  describeDMs('uniqueness', 182, 'uniquenessDMs', 0, {
    starPort: [
      ['A', -2],
      ['B', -1],
      ['C', 0],
      ['D', 1],
      ['E', 2],
      ['X', 4],
    ],
    diversity: [
      [1, 2],
      [3, 2],
      [4, 0],
    ],
    xenophilia: [
      [8, 0],
      [9, -1],
      [11, -1],
      [12, -2],
    ],
  });

  describeDMs('symbology', 182, 'symbologyDMs', 0, {
    gov: [
      [12, 0],
      [13, 2],
      [14, 2],
      [15, 0],
    ],
    tl: [
      [0, -3],
      [1, -3],
      [2, -1],
      [3, -1],
      [4, 0],
      [8, 0],
      [9, 2],
      [11, 2],
      [12, 4],
      [15, 4],
    ],
    uniqueness: [
      [8, 0],
      [9, 1],
      [11, 1],
      [12, 3],
    ],
  });

  describeDMs('cohesion', 183, 'cohesionDMs', 0, {
    gov: [
      [2, 0],
      [3, 2],
      [4, 0],
      [5, 1],
      [6, 1],
      [7, 0],
      [8, 0],
      [9, 1],
      [10, 0],
      [12, 2],
      [13, 0],
    ],
    law: [
      [0, -2],
      [2, -2],
      [3, 0],
      [9, 0],
      [10, 2],
    ],
    pcr: [
      [0, -2],
      [3, -2],
      [4, 0],
      [6, 0],
      [7, 2],
      [9, 2],
    ],
    diversity: [
      [1, 4],
      [2, 4],
      [3, 2],
      [5, 2],
      [6, 0],
      [8, 0],
      [9, -2],
      [11, -2],
      [12, -4],
    ],
  });

  describeDMs('progressiveness', 183, 'progressivenessDMs', -1, {
    // Relative to the DM-1 every population 6-8 world takes.
    pop: [
      [5, 1],
      [6, 0],
      [8, 0],
      [9, -1],
    ],
    gov: [
      [4, 0],
      [5, 1],
      [6, 0],
      [10, 0],
      [11, -2],
      [12, 0],
      [13, -6],
      [14, -6],
      [15, 0],
    ],
    law: [
      [8, 0],
      [9, -1],
      [11, -1],
      [12, -4],
    ],
    diversity: [
      [1, -2],
      [3, -2],
      [4, 0],
      [11, 0],
      [12, 1],
    ],
    xenophilia: [
      [1, -1],
      [5, -1],
      [6, 0],
      [8, 0],
      [9, 2],
    ],
    cohesion: [
      [1, 2],
      [5, 2],
      [6, 0],
      [8, 0],
      [9, -2],
      [10, -2],
    ],
  });

  describeDMs('expansionism', 183, 'expansionismDMs', 0, {
    gov: [
      [9, 0],
      [10, 2],
      [11, 0],
      [12, 2],
      [15, 2],
    ],
    diversity: [
      [1, 3],
      [3, 3],
      [4, 0],
      [11, 0],
      [12, -3],
    ],
    xenophilia: [
      [1, 1],
      [5, 1],
      [6, 0],
      [8, 0],
      [9, -2],
    ],
  });

  describeDMs('militancy', 184, 'militancyDMs', 0, {
    gov: [
      [9, 0],
      [10, 3],
      [15, 3],
    ],
    law: [
      [8, 0],
      [9, 1],
      [11, 1],
      [12, 2],
    ],
    xenophilia: [
      [1, 1],
      [5, 1],
      [6, 0],
      [8, 0],
      [9, -2],
    ],
    expansionism: [
      [1, -1],
      [5, -1],
      [6, 0],
      [8, 0],
      [9, 1],
      [11, 1],
      [12, 2],
    ],
  });

  describe('WBH 184-185 Zed Prime', function () {
    it('takes a net DM+5 to diversity as the whole balkanised world, C566776-8 with PCR 3', function () {
      CultureGenerator.diversityDMs(
        makePlanet({ pop: 7, gov: 7, law: 6, tl: 8, pcr: 3 })
      ).should.equal(5);
    });

    it('takes only DM+1, from uniqueness 9, to the symbology of its TL8 oligarchies', function () {
      CultureGenerator.symbologyDMs(
        makePlanet({ gov: 3, law: 6, tl: 8, uniqueness: 9 })
      ).should.equal(1);
    });
  });

  describe('assignCulture', function () {
    const traits = ({ population: p }) => [
      p.diversity,
      p.xenophilia,
      p.uniqueness,
      p.symbology,
      p.cohesion,
      p.progressiveness,
      p.expansionism,
      p.militancy,
    ];

    it('rolls 2D per trait in the order of the book', function () {
      // D 6, X 8, U 7, S 8, C 7, P 9, E 6, M 7 - none of which earns a further DM.
      ROLL_CACHE.push(3, 3, 4, 4, 3, 4, 4, 4, 3, 4, 4, 5, 3, 3, 3, 4);
      const planet = makePlanet();
      assignCulture(planet);
      traits(planet).should.deep.equal([6, 8, 7, 8, 7, 8, 6, 7]);
      ROLL_CACHE.length.should.equal(0);
    });

    it('feeds each trait into the ones rolled after it', function () {
      // Diversity 8 + 4 = 12; xenophilia 8 + 1 = 9; uniqueness 10 - 1 = 9;
      // symbology 7 + 1 = 8; cohesion 9 - 4 = 5; progressiveness 7 - 1 + 1 + 2 + 2 = 11;
      // expansionism 10 - 3 - 2 = 5; militancy 10 - 2 - 1 = 7.
      ROLL_CACHE.push(4, 4, 4, 4, 5, 5, 3, 4, 4, 5, 3, 4, 5, 5, 5, 5);
      const planet = makePlanet({ gov: 7 });
      assignCulture(planet);
      traits(planet).should.deep.equal([12, 9, 9, 8, 5, 11, 5, 7]);
    });

    it('never takes an inhabited world below 1', function () {
      ROLL_CACHE.push(...Array(16).fill(1));
      const planet = makePlanet({ pop: 1, gov: 13, law: 12, pcr: 9, starPort: 'X', tl: 0 });
      assignCulture(planet);
      planet.population.diversity.should.equal(1);
      planet.population.xenophilia.should.equal(1);
      planet.population.progressiveness.should.equal(1);
    });

    it('gives a world with no population 0 for every trait and rolls nothing (WBH 181)', function () {
      ROLL_CACHE.push(6, 6);
      const planet = makePlanet({ pop: 0 });
      assignCulture(planet);
      traits(planet).should.deep.equal([0, 0, 0, 0, 0, 0, 0, 0]);
      ROLL_CACHE.length.should.equal(2);
    });
  });
});
