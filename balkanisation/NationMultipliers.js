'use strict';

// WBH 156 - which of the optional multipliers for the number of nations in a faction the referee
// uses. Both are off unless the request turns them on, since they can give hundreds of nations.
class NationMultipliers {
  static FIVE_HEADER = 'x-nation-multiplier-five';
  static SIX_HEADER = 'x-nation-multiplier-six';

  static NONE = Object.freeze({ onFive: false, onSix: false });

  static fromHeaders(headers) {
    return {
      onFive: headers[this.FIVE_HEADER] === 'true',
      onSix: headers[this.SIX_HEADER] === 'true',
    };
  }
}

module.exports = NationMultipliers;
