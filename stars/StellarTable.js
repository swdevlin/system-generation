'use strict';

// WBH 17-19: the Star Mass and Temperature by Class and Star Diameter by Class
// tables list values only for the numeric 0 and 5 subtypes (plus 9 for M-type).
//
// WBH 17: "This table lists the values for numeric 0 and 5 (and 9 for M-type)
// subtypes, but masses between these entries can be extrapolated or estimated."
//
// The worked example on WBH 17-18 shows how: a G7 falls between the G5 and K0
// rows, and "by treating a K0 V as a 'G10 V' the math becomes clearer" -- a G7
// is 2/5 of the way from the G5 row to the K0 row. This class applies that
// linear interpolation to any of the three by-class tables.
class StellarTable {
  // WBH 17-19: the table rows, in the order the book prints them (hottest to
  // coolest). Interpolation always runs from a row to the row below it.
  static ROW_ORDER = [
    'O0',
    'O5',
    'B0',
    'B5',
    'A0',
    'A5',
    'F0',
    'F5',
    'G0',
    'G5',
    'K0',
    'K5',
    'M0',
    'M5',
    'M9',
  ];

  // name: for diagnostics. rows: the book table. byClass: false for the flat
  // temperature table, which has one value per row rather than one per class.
  // precision: decimal places the interpolated result is rounded to.
  constructor(name, rows, { byClass = true, precision = 4 } = {}) {
    this.name = name;
    this.rows = rows;
    this.byClass = byClass;
    this.precision = precision;
  }

  // WBH 17: M-type is the only type with a third row, at subtype 9.
  static rowKey(stellarType, subtype) {
    if (subtype === null || subtype === undefined || subtype === '') return stellarType;

    if (stellarType === 'M') {
      if (subtype < 5) return 'M0';
      if (subtype < 9) return 'M5';
      return 'M9';
    }

    return subtype < 5 ? `${stellarType}0` : `${stellarType}5`;
  }

  static rowSubtype(rowKey) {
    return Number(rowKey.slice(-1));
  }

  // The row this one interpolates towards, or null at the end of the table.
  static nextRowKey(rowKey) {
    const i = StellarTable.ROW_ORDER.indexOf(rowKey);
    if (i < 0 || i === StellarTable.ROW_ORDER.length - 1) return null;
    return StellarTable.ROW_ORDER[i + 1];
  }

  // How many subtypes lie between this row and the next. Normally 5, because
  // the next type's 0 subtype is treated as this type's 10 (WBH 17). M5 is the
  // exception: the row below it is M9, only 4 subtypes away.
  static span(rowKey) {
    if (rowKey === 'M9') return null;
    if (rowKey === 'M5') return 4;
    return 5;
  }

  cell(rowKey, stellarClass) {
    const row = this.rows[rowKey];
    if (row === undefined) return undefined;
    return this.byClass ? row[stellarClass] : row;
  }

  round(value) {
    const factor = 10 ** this.precision;
    return Math.round(value * factor) / factor;
  }

  valueFor(stellarType, subtype, stellarClass) {
    const rowKey = StellarTable.rowKey(stellarType, subtype);
    const base = this.cell(rowKey, stellarClass);

    // A null cell is a combination the book marks '--' (e.g. M0 IV). Pass it
    // through untouched so callers see exactly what they see today.
    if (base === null || base === undefined) return base;

    const nextKey = StellarTable.nextRowKey(rowKey);
    if (nextKey === null) return this.round(base);

    const fraction = (subtype - StellarTable.rowSubtype(rowKey)) / StellarTable.span(rowKey);
    if (fraction === 0) return this.round(base);

    // The row below has no value for this class, so there is nothing to
    // interpolate towards -- e.g. B5 VI -> A0 VI, or K0 IV -> K5 IV, both of
    // which are reachable subtypes. Fall back to the row's own value.
    const next = this.cell(nextKey, stellarClass);
    if (next === null || next === undefined) return this.round(base);

    return this.round(base + fraction * (next - base));
  }
}

module.exports = { StellarTable };
