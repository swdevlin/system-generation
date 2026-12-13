const predefinedClassification = require('./predefinedClassification');
const Star = require('./star');
const CompanionStarGenerator = require('./CompanionStarGenerator');

const starFromDefinition = (definition, orbitType, unusualChance) => {
  const classification = predefinedClassification(definition);
  const star = new Star(classification, orbitType);
  star.name = definition.name;
  if (definition.companion)
    new CompanionStarGenerator({ unusualChance }).generate(star, definition.companion);

  return star;
};

module.exports = starFromDefinition;
