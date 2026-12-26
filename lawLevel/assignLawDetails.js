const { d6, twoD6, d3} = require('../dice');

// WBH 165 - 2D3-4, the variance of each subcategory from the overall law level
const subcategoryVariance = () => d3() + d3() - 4;

// WBH 165 - "Results of less than zero are treated as 0"
const subcategoryLevel = (level) => Math.max(0, level);

// WBH 164
function systemOfJustice(planet) {
  let roll = twoD6();

  if (planet.techLevel.code === 0) roll += 4;
  else if (planet.techLevel.code <= 2) roll += 2;

  if (planet.government.code === 13 || planet.government.code === 14) roll += 4;
  else {
    if ([1, 8, 9, 10, 11, 12, 15].includes(planet.government.code)) roll -= 2;
    // "This DM does not apply to Government D or E"
    if (planet.lawLevel.code >= 10) roll -= 4;
  }

  if (planet.government.authority === 'J') roll -= 2;

  if (roll <= 5) planet.lawLevel.judicialSystem = 'I';
  else if (roll <= 8) planet.lawLevel.judicialSystem = 'A';
  else planet.lawLevel.judicialSystem = 'T';

  if (planet.lawLevel.judicialSystem !== 'I')
    if (twoD6() + planet.lawLevel.code >= 12)
      planet.lawLevel.econometricInfractionsAdministrative = true;
}

// WBH 164
const uniformityOfLaw = (planet) => {
  const { centralisation } = planet.government;

  if (centralisation === 'C') {
    planet.lawLevel.uniformity = 'T';
    return;
  }

  let roll = d6();

  if (centralisation === 'F') {
    planet.lawLevel.uniformity = roll <= 5 ? 'T' : 'P';
    return;
  }

  if (planet.government.code === 3 || planet.government.code === 5 || planet.government.code >= 10)
    roll -= 1;
  else if (planet.government.code === 2)
    roll += 1;

  if (roll <= 2)
    planet.lawLevel.uniformity = 'P';
  else if (roll === 3)
    planet.lawLevel.uniformity = 'T';
  else
    planet.lawLevel.uniformity = 'U';
}

// WBH 165
const presumptionOfInnocence = (planet) => {
  let roll = twoD6();
  if (planet.lawLevel.judicialSystem === 'A')
    roll += 2;
  roll -= planet.lawLevel.code;

  planet.lawLevel.presumedInnocence = roll >= 0;
}

// WBH 165
const deathPenalty = (planet) => {
  let roll = twoD6();
  if (planet.government.code === 0)
    roll -= 4;
  if (planet.lawLevel.code >= 9)
    roll += 4;

  planet.lawLevel.deathPenalty = roll >= 8;
};

// WBH 165
const weaponsAndArmour = (planet) => {
  let roll = planet.lawLevel.code + subcategoryVariance();
  if (planet.population.concentrationRating <= 3)
    roll -= 1;
  else if (planet.population.concentrationRating >= 8)
    roll += 1;

  planet.lawLevel.weaponsAndArmour = subcategoryLevel(roll);
};

// WBH 165
const economicLaw = (planet) => {
  let roll = planet.lawLevel.code + subcategoryVariance();

  switch (planet.government.code) {
    case 0: roll -= 2; break;
    case 1: roll += 2; break;
    case 2: roll -= 1; break;
    case 9: roll += 1; break;
  }

  planet.lawLevel.economicLaw = subcategoryLevel(roll);
};

// WBH 166
const criminalLaw = (planet) => {
  let roll = planet.lawLevel.code + subcategoryVariance();

  if (planet.lawLevel.judicialSystem === 'I')
    roll += 1;

  planet.lawLevel.criminalLaw = subcategoryLevel(roll);
};

// WBH 166
const privateLaw = (planet) => {
  let roll = planet.lawLevel.code + subcategoryVariance();
  switch (planet.government.code) {
    case 3:
    case 5:
    case 12:
      roll -=1;
      break;
  }
  planet.lawLevel.privateLaw = subcategoryLevel(roll);
};

// WBH 167
const personalRights = (planet) => {
  let roll = planet.lawLevel.code + subcategoryVariance();
  switch (planet.government.code) {
    case 0: roll -= 1; break;
    case 1: roll += 2; break;
    case 2: roll -= 1; break;
  }

  planet.lawLevel.personalRights = subcategoryLevel(roll);
};

// WBH 163
const assignLawDetails = (planet) => {
  systemOfJustice(planet);
  uniformityOfLaw(planet);
  presumptionOfInnocence(planet);
  deathPenalty(planet);

  weaponsAndArmour(planet);
  economicLaw(planet);
  criminalLaw(planet);
  privateLaw(planet);
  personalRights(planet);
};

module.exports = { assignLawDetails };
