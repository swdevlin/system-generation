// The names of every getter the object itself declares, including those it inherits from
// its own base classes.
//
// The walk stops at Object.prototype, and never reads a getter declared there. Such a
// getter belongs to whatever library installed it rather than to the object being
// serialised: chai.should() defines one, and reading it returns a fresh assertion object
// that carries the same getter, so following it recurses until the stack runs out. The
// cycle guard in toJSON cannot catch that, because every object along the chain is a new
// one. Nothing in this project declares a domain getter on Object.prototype.
function getters(obj) {
  const found = new Set();
  let proto = obj;

  while (proto !== null && proto !== Object.prototype && proto !== Array.prototype) {
    for (const prop of Object.getOwnPropertyNames(proto)) {
      if (prop === 'constructor' || prop === '__proto__') continue;
      const descriptor = Object.getOwnPropertyDescriptor(proto, prop);
      if (descriptor && typeof descriptor.get === 'function') found.add(prop);
    }

    proto = Object.getPrototypeOf(proto);
  }

  return Array.from(found);
}

const DONT_EXPORT = [
  'stars',
  '_mainWorld',
  '_mainWorldHostGG',
  'dataKey',
  // Input only: the values in use are in `economics` and `population`.
  'economicsFromDefinition',
  'cultureFromDefinition',
  'nationMultipliers',
];

const toJSON = (obj, ancestors = new WeakSet()) => {
  if (typeof obj !== 'object' || obj === null) return obj;

  if (ancestors.has(obj)) return null;
  ancestors.add(obj);

  let result;

  if (Array.isArray(obj)) {
    result = obj.map((element) => toJSON(element, ancestors));
  } else {
    const json = {};

    for (const key in obj)
      if (!DONT_EXPORT.includes(key)) if (Object.prototype.hasOwnProperty.call(obj, key)) json[key] = toJSON(obj[key], ancestors);

    for (const key of getters(obj)) if (!DONT_EXPORT.includes(key)) json[key] = toJSON(obj[key], ancestors);

    if (typeof obj.safeJumpTime === 'function') json['safeJumpTime'] = toJSON(obj.safeJumpTime(4), ancestors);

    result = json;
  }

  ancestors.delete(obj);
  return result;
};

module.exports = toJSON;
