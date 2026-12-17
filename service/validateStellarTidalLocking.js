const StellarTidalLockingPolicy = require('../tidalLock/StellarTidalLockingPolicy');

const PROPERTY = StellarTidalLockingPolicy.PROPERTY;

// An absent property inherits from the parent, so only a property that is present and not
// one of the documented values is an error. That makes explicit null, booleans and unknown
// strings all invalid, while omission stays backward compatible.
const stellarTidalLockingError = (obj, path) => {
  if (!obj || typeof obj !== 'object') return null;
  if (!Object.prototype.hasOwnProperty.call(obj, PROPERTY)) return null;
  if (StellarTidalLockingPolicy.isValidMode(obj[PROPERTY])) return null;

  return `${path}.${PROPERTY} must be one of ${StellarTidalLockingPolicy.MODES.join(', ')}`;
};

// The first error across a root object and its named lists of hex definitions, or null.
const stellarTidalLockingErrorIn = (root, lists = {}) => {
  const rootError = stellarTidalLockingError(root, 'subsector');
  if (rootError) return rootError;

  for (const [name, entries] of Object.entries(lists)) {
    if (!Array.isArray(entries)) continue;
    for (let i = 0; i < entries.length; i++) {
      const error = stellarTidalLockingError(entries[i], `${name}[${i}]`);
      if (error) return error;
    }
  }

  return null;
};

module.exports = { stellarTidalLockingError, stellarTidalLockingErrorIn };
