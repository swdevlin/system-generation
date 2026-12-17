'use strict';

const chai = require('chai');
const toJSON = require('../utils/toJSON');
const generateStarSystem = require('../solarSystems/generateStarSystem');

chai.should();

class Base {
  get inherited() {
    return 'from base';
  }
}

class Thing extends Base {
  constructor() {
    super();
    this.name = 'thing';
  }

  get derived() {
    return 'from derived';
  }

  method() {
    return 'not serialised';
  }
}

describe('toJSON', function () {
  it('serialises own enumerable data properties', function () {
    toJSON({ a: 1, b: 'two', c: null }).should.deep.equal({ a: 1, b: 'two', c: null });
  });

  it('serialises getters from the class and its base classes', function () {
    const json = toJSON(new Thing());
    json.name.should.equal('thing');
    json.derived.should.equal('from derived');
    json.inherited.should.equal('from base');
    json.should.not.have.own.property('method');
    json.should.not.have.own.property('constructor');
  });

  it('serialises nested objects and arrays', function () {
    toJSON({ list: [{ a: 1 }, { a: 2 }], nested: { deep: { value: 3 } } }).should.deep.equal({
      list: [{ a: 1 }, { a: 2 }],
      nested: { deep: { value: 3 } },
    });
  });

  it('leaves primitives alone', function () {
    (toJSON(5) === 5).should.equal(true);
    (toJSON('text') === 'text').should.equal(true);
    (toJSON(null) === null).should.equal(true);
    (toJSON(undefined) === undefined).should.equal(true);
  });

  it('drops the keys that must not be exported', function () {
    const json = toJSON({
      stars: [1],
      _mainWorld: {},
      _mainWorldHostGG: {},
      dataKey: 'k',
      keep: 1,
    });
    json.should.deep.equal({ keep: 1 });
  });

  it('breaks a reference cycle instead of recursing', function () {
    const a = { name: 'a' };
    a.self = a;
    toJSON(a).should.deep.equal({ name: 'a', self: null });
  });

  it('calls safeJumpTime when the object offers one', function () {
    const json = toJSON({ safeJumpTime: () => ({ hours: 12 }) });
    json.safeJumpTime.should.deep.equal({ hours: 12 });
  });

  // A getter on Object.prototype belongs to whatever library put it there, not to the
  // object being serialised. chai.should() installs one, and reading it hands back a fresh
  // assertion object carrying the same getter, so following it never terminates - the
  // WeakSet of ancestors cannot catch it because every object in the chain is a new one.
  describe('getters added to Object.prototype', function () {
    const PROPERTY = 'toJSONProbe';

    before(function () {
      Object.defineProperty(Object.prototype, PROPERTY, {
        get() {
          return { probed: true };
        },
        configurable: true,
        enumerable: false,
      });
    });

    after(function () {
      delete Object.prototype[PROPERTY];
    });

    it('are left out of a plain object', function () {
      toJSON({ a: 1 }).should.deep.equal({ a: 1 });
    });

    it('are left out of a class instance', function () {
      toJSON(new Thing()).should.not.have.own.property(PROPERTY);
    });

    it('are left out of a nested object', function () {
      toJSON({ inner: { a: 1 } }).should.deep.equal({ inner: { a: 1 } });
    });
  });

  it("does not follow chai's own should getter", function () {
    // chai.should() is active for this whole file, so this is the real regression: before
    // the prototype walk stopped at Object.prototype, any object at all overflowed here.
    toJSON({ a: 1 }).should.deep.equal({ a: 1 });
    toJSON([{ a: 1 }]).should.deep.equal([{ a: 1 }]);
  });

  it('serialises a whole generated system', function () {
    this.timeout(10000);
    const system = generateStarSystem({ uwp: 'B874409-A' });
    const json = toJSON(system);

    json.should.be.an('object');
    json.should.not.have.own.property('stars');
    json.should.not.have.own.property('_mainWorld');
    json.primaryStar.should.be.an('object');
    JSON.stringify(json).should.be.a('string');
  });
});
