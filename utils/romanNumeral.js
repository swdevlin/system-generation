'use strict';

const NUMERALS = [
  [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'],
  [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'],
  [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
];

const romanNumeral = (number) => {
  let remaining = number;
  let numeral = '';
  for (const [value, symbol] of NUMERALS)
    while (remaining >= value) {
      numeral += symbol;
      remaining -= value;
    }
  return numeral;
};

module.exports = romanNumeral;
