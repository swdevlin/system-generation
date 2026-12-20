'use strict';

const { d6, fluxRoll, randomInt } = require('../dice');

// Splits a population between factions or nations. WBH 155 and 157 leave the method to the
// Referee and point to the one for major cities (WBH 153), which is used here.
class PopulationShareAllocator {
  // The book wants at least two chunks of a whole percent for every share, on top of the 1% each
  // starts with. 33 is the most that fit in 100%.
  static MAX_CHUNKED_SHARES = 33;

  // Returns `count` whole numbers, largest first, that add up to `total`. None is below 1.
  static split(total, count, concentrationRating) {
    if (count === 1) return [total];

    const weights = this.weights(count, concentrationRating);
    const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
    const spare = total - count;
    const shares = weights
      .map((weight) => 1 + Math.floor(spare * (weight / totalWeight)))
      .sort((a, b) => b - a);

    shares[0] += total - shares.reduce((sum, share) => sum + share, 0);
    return shares;
  }

  static weights(count, concentrationRating) {
    if (count <= 3) return this.proportionalWeights(count);
    if (count <= this.MAX_CHUNKED_SHARES) return this.chunkedWeights(count, concentrationRating);
    return this.rolledWeights(count);
  }

  // WBH 153, Case 3: each takes (1D+3) x 10% +/- variance of what is left, and the first takes
  // the remainder.
  static proportionalWeights(count) {
    const weights = [];
    let remaining = 100;
    for (let i = 0; i < count; i++) {
      const weight = Math.max(1, (remaining * ((d6() + 3) * 10 + fluxRoll())) / 100);
      weights.push(weight);
      remaining = Math.max(0, remaining - weight);
    }
    weights[0] += remaining;
    return weights;
  }

  // WBH 153, Case 4: 1% each, then the rest in chunks no larger than the concentration rating,
  // 1D at a time.
  static chunkedWeights(count, concentrationRating) {
    const pool = 100 - count;
    const chunkSize = Math.max(1, Math.min(concentrationRating, Math.floor(pool / (2 * count))));
    const percentages = Array(count).fill(1);
    let chunks = Math.floor(pool / chunkSize);
    let i = 0;
    for (; chunks > 0; i = (i + 1) % count) {
      const taken = Math.min(chunks, d6());
      percentages[i] += taken * chunkSize;
      chunks -= taken;
    }
    percentages[i] += pool % chunkSize;

    // Step 11 - a little variance, so that equal percentages are not identical populations.
    return percentages.map((percentage) => percentage * 1000 + randomInt(0, 50));
  }

  // Too many for whole percentages: 1D each, with variance.
  static rolledWeights(count) {
    return Array.from({ length: count }, () => d6() * 100 + randomInt(-50, 50));
  }

  // Gives every major city to a nation, weighted by population. A city goes to a nation with the
  // people to fill it, or failing that to the one with the most left.
  static assignMajorCities(nations, cityPopulations) {
    const remaining = new Map(nations.map((nation) => [nation, nation.population]));
    const largestFirst = (cityPopulations ?? [])
      .map((population, index) => ({ population, index }))
      .sort((a, b) => b.population - a.population);

    for (const { population, index } of largestFirst) {
      const candidates = nations.filter((nation) => remaining.get(nation) >= population);
      const nation = candidates.length
        ? this.pickWeighted(candidates, (candidate) => candidate.population)
        : nations.reduce((a, b) => (remaining.get(b) > remaining.get(a) ? b : a));
      nation.majorCityIndexes.push(index);
      remaining.set(nation, remaining.get(nation) - population);
    }
  }

  static pickWeighted(items, weightOf) {
    const total = items.reduce((sum, item) => sum + weightOf(item), 0);
    let pick = randomInt(1, total);
    for (const item of items) {
      pick -= weightOf(item);
      if (pick <= 0) return item;
    }
    return items[items.length - 1];
  }
}

module.exports = PopulationShareAllocator;
