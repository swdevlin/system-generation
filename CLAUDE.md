# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This repository is one of four that make up My Traveller Universe. Read `~/projects/traveller.md` before planning a change: it describes the contracts between them and what to change where. Update it when a contract changes.

This is a Traveller RPG solar system generator that applies the rules from Mongoose
Publishing's World Builder's Handbook. Originally built for the Deepnight Revelation
campaign.

**It is a stateless web service, not a CLI.** Every generator is reached over HTTP, takes
JSON in and returns JSON out. There is no file output, no sector-level batch job and no
database. Callers hold the state: to flesh out a system a client POSTs the JSON it already
has and gets an enriched copy back.

## Commands

```bash
# Run tests
npm test

# Run tests with coverage
npm run coverage

# Lint / format
npm run lint
npm run lint:fix
npm run format
npm run format:check

# Run the service (listens on 0.0.0.0:3007)
npm start

# Container, blue/green on the external `kamal` network
docker compose --profile blue up -d --build    # host 127.0.0.1:3008 -> 3007
docker compose --profile green up -d --build   # host 127.0.0.1:3009 -> 3007
```

## Architecture

### Entry Point
`generator-service.js` is the only entry point. It wires up the Express app: a JSON body
parser (10mb limit), a Winston logger written to `logs/`, Morgan request logging, a
`x-tenant-id` header read into `req.tenantId`, and one router per generator mounted from
`service/`. `GET /health` backs the container healthcheck.

Each file in `service/` is a thin Express router: it validates the request, calls into the
domain code and serialises the result with `utils/toJSON.js`. Keep rule logic out of these
routers and in the domain directories below.

### Generation Pipeline
The widest-grained route is `POST /subsector`, which builds one 8x10 hex subsector. There
is no sector-level loop: a client that wants a whole sector calls this route per subsector.

`service/subsector.js` walks cols 1-8 and rows 1-10, decides occupancy from the subsector
`type` chance, and calls `solarSystems/generateStarSystem.js` for each occupied hex. That
in turn:
1. Rolls or loads the stars - `solarSystems/assignStars.js` for a generated system,
   `loadStarsFromDefinition.js` when the hex is predefined
   - `stars/` - Stellar objects (primary, secondaries, companions)
2. Fills the orbits
   - `gasGiants/` - Gas giants
   - `planetoidBelts/` - Asteroid belts
   - `terrestrialPlanet/` - Terrestrial worlds
   - `moons/assignMoons.js` - Moons
   - `atmosphere/assignAtmosphere.js` - Atmospheric composition
   - `climate/`, `hydrographics/`, `tidalLock/` - Surface conditions
   - `solarDay/SolarDayGenerator.js` - the WBH 103 sunrise-to-sunrise day, derived from
     the rotation and the period after the tidal lock stage
3. Assigns social characteristics - `population/`, `government/`, `lawLevel/`,
   `techLevel/`, `economics/`, `starportCapacity/`, and `balkanisation/` on a Government 7
   world
   - `utils/` - Habitability, resources, biodiversity calculations

### Key Classes
- `SolarSystem` - Orchestrates all bodies, orbit assignment, moon distribution
- `Star` / `StellarClassification` - Stellar object generation
- `OrbitHost` - base class of anything bodies orbit; owns `addStellarObject` and the one
  copy of the WBH 30 period formula. `PostedStar` extends it for routes handed a star as
  plain JSON (`POST /uwp`), so those get the same periods a generated system does
- `TerrestrialPlanet` - Worlds with atmosphere, population, tech level
- `GasGiant` / `PlanetoidBelt` - Other orbital bodies
- `CompanionStarGenerator`, `StarAgeGenerator`, `MainWorldSelector`,
  `HydrographicsGenerator`, `SolarDayGenerator`, `CultureGenerator`,
  `EconomicsGenerator`, `StarportGenerator` - the generator-class pattern the System
  Flexibility section below asks for; follow these when adding one

### Output
JSON response bodies only, serialised through `utils/toJSON.js`. The service writes nothing
to disk except the Winston logs in `logs/`.

References between bodies are serialised as orbit sequence strings, never as a copy of the
body: `tidalLockTarget` on any body, and `belt` on a planetoid belt object, are resolved at
the end of `generateStarSystem`. `POST /uwp` assigns no orbit sequences; it nests the objects
in the belt's `significantBodies` and leaves their `belt` as `null`.

`SolarSystem` still carries `systemMap()` (an SVG schematic) and `travelGrid()` (an HTML
table), but no route returns them; the calls that wrote them to disk are commented out in
`service/subsector.js`. `travellerMap/` is likewise unreachable. Treat all of this as dead
code - do not assume it works, and prefer adding a route over reviving the file writers.

### Database
None. The service is stateless and holds nothing between requests.

### REST API Routes

| Route | Method | Input |
| --- | --- | --- |
| `/health` | GET | - |
| `/gas_giant` | GET | `?size=GS\|GM\|GL` (default `GM`) |
| `/planetoid_belt` | GET | - |
| `/star` | GET | `?stellarType=&subtype=&stellarClass=` - one star's physical data |
| `/star_system` | POST | `{ subsector, ...definition }` - one hex |
| `/subsector` | POST | a subsector definition (see below) |
| `/orbit_mechanics` | POST | `{ primaryStar }` - recomputes orbital positions in place |
| `/uwp` | POST | `{ uwp, orbit, star, system?, populationDigit? }` - expands a UWP string into a full world |
| `/social_characteristics` | POST | `{ system, population, government, lawLevel, techLevel, mainWorldCriteria, allowCaptiveGovernment, starport }` |
| `/culture` | POST | `{ planet }` - re-rolls culture and government details (see below) |
| `/factions` | POST | `{ planet, allowCaptiveGovernment? }` - shares out a balkanised world (see below) |
| `/starport` | POST | `{ starPort, populationCode, censusPopulation, importance, efficiency, infrastructure, techLevel, industrial, worldTradeNumber? }` |

Routers validate up front and return `400` with `{ error }` on bad input. Follow that
pattern for new routes rather than letting a domain exception escape.

## POST /uwp

Expands one UWP string into a full world against a star the caller already holds. A
populated world (`population.code > 0`) goes through the same
`population/applyPopulationDetails.js` pass a generated system does - census, concentration
rating, urbanisation, major cities, culture, government details, economics, starport
capacity, law details and tech level details - so the body comes back complete. An
unpopulated world gets its physical data and trade codes and nothing social, exactly as
`SolarSystem.assignPopulationDetails` skips it.

```jsonc
{
  "uwp": "B874879-A",
  "orbit": 1.5,
  "star": { "hzco": 1.5, "age": 4.5, "mass": 0.93, "spread": 0.3 },

  // Optional. WBH 186 counts the whole system's gas giants and planetoid belts toward a
  // TL8+ world's resource factor, and two or more bases toward its importance, and none of
  // that is derivable from one body. Omitted fields count as none - a caller that knows
  // its system should send them. See solarSystems/PostedSystem.js.
  "system": { "gasGiants": 2, "planetoidBelts": 1, "bases": ["N", "S"] },

  // Optional, 1-9. The leading digit of censusPopulation, for a caller re-expanding a
  // world it already has a head count for. Rolled when absent.
  "populationDigit": 7
}
```

For a planetoid belt UWP, `system.planetoidBelts` is still the count for the whole system:
the belt being expanded is taken off it when the resource factor is worked out.

`system.gasGiants` and `system.planetoidBelts` must be non-negative integers and
`system.bases` an array, or the route returns `400`. `POST /uwp` still takes no
`stellarTidalLocking` and stays unrestricted.

## Economics

`economics/EconomicsGenerator.js` owns WBH 186-193 and is the only writer of
`planet.economics`. It starts from the world's `resourceRating` and reads the culture traits
and the census, so it runs after all three. `SolarSystem.assignPopulationDetails` takes the
main world first because WBH 193 caps every other world's importance at the main world's.

`POST /social_characteristics` reads the optional `gasGiants`, `planetoidBelts` and `bases`
of its posted `system` under the same rules as `POST /uwp`: absent counts as none, a bad
value is a `400`.

`tariffs` is `{ regime, rate }`. A `foreign_polity` or `class_goods` tariff also has
`rateRegime`, the row its second roll landed on. `rate` is `null` for `free_trade` and for
`varying`, which the book rolls per trade good. The economic profile string is left for the
client to build.

## Starports

`starPort` is the field every world carries and the only one domain code may read.
`POST /social_characteristics` also writes a lowercase `starport` copy for API clients.

`starport/StarportGenerator.js` rolls the class and the bases (WBH 193-194);
`starportCapacity/StarportCapacityGenerator.js` works out `starportCapacity` (WBH 197-199),
after economics. A main world's starport is rolled before its tech level, which takes a DM
from it. A native population is the other way round, so its tech level is computed with
`starportPending` to keep the placeholder class X of a new planet out of the DMs.

Bases are codes on the system: `N` naval, `S` scout, `M` military, and from a caller only `C`
corsair and `W` waystation. `generateStarSystem` rolls them for every populated main world
unless the definition gives `bases`.

In `starportCapacity`, `trafficImportance` is the importance adjusted for traffic, the figure
the book's starport profile ends with, and `expectedWeeklyTraffic` is the ships per week it
gives. `internalBayCapacity` is the highport's and `downportBayCapacity` the downport's.

## Tech Level Limits

`populated.minTechLevel` / `maxTechLevel` and the `techLevel` of `/social_characteristics` go
to `TechLevelGenerator.computeTechLevel`. With neither or only one, the tech level is the
book's 1D + DMs (WBH 172) held to that limit, and to 16 when there is no maximum. With both,
the roll is stretched over the whole band and the DMs no longer decide where it falls. So an
unset limit has to stay `null`: filling in a default range cancels every DM. The environment
minimum wins over any maximum.

## Native and Settler Populations

A world built from a UWP has settlers, even when a native sophont also arose there. A
population this service generates on a world with a native sophont is the natives.
`TechLevelGenerator.isNativePopulation` is the one test for it; do not read `nativeSophont`
for this, because that only says a species evolved there.

Natives are adapted to their homeworld (WBH 148): no survival minimum on any tech level, no
tech level DMs for size, atmosphere or hydrographics, and no environment DM to the population
concentration rating. Their population is 2D3+4 (WBH 147) where settlers roll 2D-2;
`population/PopulationGenerator.js` owns both.

## POST /culture

Re-rolls the eight WBH 181-184 cultural traits of a world the caller already holds, and
returns the whole `planet`. It needs `population.code`, `government.code`, `lawLevel.code`,
`techLevel.code`, `starPort` and, for a populated world, `population.concentrationRating`.
`starport` is accepted as an alias of `starPort`; sending both with different values is a
`400`, as is an unknown class.

Two effects a caller has to know about:
- It also **re-rolls the government details** - `government.centralisation`, `authority` and
  `structure` are overwritten. This is deliberate.
- It does **not** recompute economics. `economics.efficiency` (progressiveness,
  expansionism) and `economics.tariffs` (xenophilia) read culture, so values the caller
  already holds still reflect the old traits.

A world with `population.code` 0 gets 0 for every trait (WBH 181) and its government is left
alone. The traits are plain numbers; the `DXUS-CPEM` profile string is left for the client to
build. The rules live in `population/CultureGenerator.js`.

A Government 7 world has no government details to re-roll. If `planet.balkanisation` is posted,
the cultures of its factions are rolled as well.

## Balkanisation

The number of nations in a faction is 1D. The book's two optional multipliers (WBH 156) are off
unless the request carries `x-nation-multiplier-five: true` or `x-nation-multiplier-six: true`.
`balkanisation/NationMultipliers.js` reads them, and every route that can make a balkanised world
passes them on as `nationMultipliers`.

`balkanisation/BalkanisationGenerator.js` owns WBH 156-193 for a populated world with Government
7, and is the only writer of `planet.balkanisation`. Every other world has `null` there.

- A **faction** is a bloc with one government, law level and culture. A **nation** belongs to one
  and has its own population, common tech levels, major cities and GWP. With the multipliers a world
  can have hundreds of nations, so a nation holds nothing it shares with its faction.
- `starportNation` hosts the starport. The world's law level, law details, tech levels and culture
  are that nation's, and the world's `government` has no `centralisation`, `authority` or
  `structure`. `worldDiversity` is the diversity rolled before the host's replaced it.
- The world's `perCapitaGWP` and `inequalityRating` are averages weighted by population. The
  resource units, WTN and tariffs stay world-wide.
- The stages run between the world's own passes in `population/applyPopulationDetails.js`,
  because economics needs the law and tech levels of each faction.
- `FactionWorldView` lets the ordinary social rules run on a faction or nation. It sets
  `isBalkanised`, which those rules read for the DMs the book adds on a Government 7 world. Its
  population code is the world's, except for culture.

`POST /factions` does this for a world the caller already holds, and returns only
`{ balkanisation }`. It takes what the world has as the starport host's and changes nothing on
it. It needs `size`, `starPort`, the codes of `atmosphere`, `hydrographics`, `population`,
`government` (7), `lawLevel` and `techLevel`, and `population.concentrationRating` and
`censusPopulation`. `population.majorCityPopulations` lets it place the cities. Without
`resourceFactor`, `infrastructure` and `efficiency` in `economics`, the factions get no economics.

## Subsector Definition Format

Posted as the JSON body of `POST /subsector`. There are no definition files in the repo -
the caller owns them.

```jsonc
{
  "type": "MODERATE",   // DENSE/STANDARD/MODERATE/LOW/SPARSE/MINIMAL/
                        // RIFT/RIFT_FADE/DEEP_RIFT/EMPTY - sets the per-hex chance
  "defaultSI": 3,       // default survey index
  "unusualChance": 10,  // percent chance of unusual/special stars

  // Hex-level overrides. `systems` is exclusive: if present, ONLY those hexes are
  // generated. `required` always generates, alongside the usual random hexes.
  "systems":  [{ "x": 1, "y": 1, "name": "Zed", "primary": { "type": "G7", "class": "V" } }],
  "required": [{ "x": 4, "y": 7, "name": "Anchor" }],
  "exclude":  [{ "x": 2, "y": 3 }],
  // A hex definition may also carry "densityIndex" (Book 3's System Density Index), which
  // DMs the gas giant, planetoid belt and terrestrial planet quantity rolls. It is
  // hex-level only - randomly generated hexes take no density DM. See
  // utils/densityIndexDM.js.

  "populated": { },            // allegiance seeding, see solarSystems/populated.js
  "governmentTypes": [],       // must not be an empty array - rejected with 400
  "stellarTidalLocking": "unrestricted",  // unrestricted (default) / excludeMainWorld /
                                          // excludeMainWorldAndOuterWorlds / disabled
  "realisticStarDistribution": false,
  "sophontCheck": "standard",
  "maxNativeSophontTechLevel": 15,
  "nativeTech": true,
  "allowCaptiveGovernment": true,
  "limitedMainWorldEccentricity": false
}
```

A hex definition may pin the stars: `primary`, and under it `companion`, `close`, `near`
and `far`, each optionally with its own `companion`. Anything not pinned is rolled. See
`solarSystems/loadStarsFromDefinition.js`.

Gas giants are built by `gasGiants/GasGiantGenerator.js`, which owns the WBH 55 sizing
table: the 1D size category, then the diameter and mass rolls for that category. Both
`POST /subsector` and `GET /gas_giant` go through it, so the formulas live in one place.

A pinned star's `type` is the type letter and subtype digit in one string (`"G7"`, `"M0"`),
with `class` separate; `class: "giant"` rolls a giant class instead of naming one, and
defaults to `V`. Anomalies take a bare code as the whole `type` and no class or subtype:
`D`, `BD`, `BH`, `PSR`, `NS`, `SC`, `AN`, `NB`, `PS`. See `stars/predefinedClassification.js`.

### Pinned economics and culture

Any world a hex definition names - `counts.mainWorld`, its own or a star's `mainWorld`, an entry in
`bodies`, or an entry in a body's `moons` - may carry `economics` and `culture` next to its
`uwp`:

```jsonc
{
  "uwp": "A646930-D",
  "populationDigit": 8,
  "economics": { "importance": 5, "efficiency": 1, "tariffs": { "regime": "high", "rate": 35 } },
  "culture": { "diversity": 4, "cohesion": 12 }
}
```

- `economics` takes any value `EconomicsGenerator` writes, and `culture` any of
  `CultureGenerator.TRAITS`. Each is optional, and what is left out is rolled as usual.
- A pinned value is used as it stands and later values are worked out from it. Nothing is
  worked backwards, so pinned values can disagree with each other. A pinned importance is not
  held to the main world's.
- A tariff `regime` without a `rate` has the rate rolled. `free_trade` and `varying` take none.
- An unpopulated world ignores both.

`StellarObject.setSocialDefinition` holds the input until the social pass, and `toJSON` does
not export it. `service/validateSocialDefinition.js` returns a `400` for a bad value or an
unknown name. All values are the World Builder's Handbook's: converting from another edition,
such as the T5 extensions, is the caller's job. `POST /uwp` and `POST /social_characteristics`
do not take them.

## Stellar Tidal Locking

`stellarTidalLocking` is an optional referee option that forbids a world falling into a
1:1 resonance with the star it orbits. It is accepted at the root of `POST /subsector`, on
each entry of its `systems` and `required` lists, and on both the definition and the
optional `subsector` context of `POST /star_system`. `POST /uwp` does not take it and stays
unrestricted.

| Value | Behaviour |
| --- | --- |
| `unrestricted` | standard WBH behaviour; the default |
| `excludeMainWorld` | the main world cannot lock 1:1 to its star |
| `excludeMainWorldAndOuterWorlds` | no 1:1 stellar lock at or beyond the main world's stellar orbit, within its orbital family |
| `disabled` | no 1:1 stellar lock anywhere in the system |

Individual system value over subsector value over `unrestricted`. Omission inherits; an
explicit `unrestricted` overrides a restrictive parent. The spelling is exact camelCase -
anything else, including explicit `null` and booleans, is rejected with `400` before
anything is generated. Nothing is derived from star type, survey index, UWP or trade codes.

Only the planet-to-star 1:1 resonance is restricted. 3:2 resonance, day stretch, slow
prograde and retrograde rotation, moon-to-planet locks and planet-to-moon locks are
untouched, as are planetoid belts, which the tidal rules already skip. See README.md for
the two deviations from WBH this introduces.

The code lives in `tidalLock/StellarTidalLockingPolicy.js` (the modes, the precedence and
the main world boundary), `tidalLock/TidalLockPass.js` and
`solarSystems/StellarTidalLockingStage.js` (which runs the tidal, climate, biomass,
resource and habitability passes together). The exclude* modes need the main world, which
is only chosen after the habitability and resource ratings exist, so a system that has not
pinned one holds its stellar 1:1 results back until the stage can judge them - with the
rolls already made, never rolled again. Nothing the main world selector reads is touched by
tidal locking, so the world a restricted system picks is the one an unrestricted run would
pick.

## Solar Day

`rotation` is the sidereal day; `solarDay` is the sunrise-to-sunrise day WBH 103-104
derives from it and the orbital period. Both are hours. Every terrestrial planet, moon,
gas giant, planetoid belt and belt object carries `solarDay` and `solarDayType`. Only the
belt region itself has no rotation to measure - WBH 103's Basic Rotation Rate covers the
significant planetoids inside it, as a "small body (Size 0 or S)".

| `solarDayType` | `solarDay` | Meaning |
| --- | --- | --- |
| `normal` | hours, float | a finite day, full precision, always positive |
| `permanent` | `null` | WBH 107: a 1:1 lock to the star has no defined solar day |
| `no-rotation` | `null` | no rotation was computed - the planetoid belt region itself |
| `no-star` | `null` | a rotation but no orbital period to measure it against |

`solarDay/SolarDayGenerator.js` is the only writer. It is derived output: it rolls no
dice and changes no rotation, period or tidal lock. `solarSystem.assignSolarDays()` runs
it over a whole system, after the tidal lock stage - the last pass that can change a
rotation - and before `resolveTidalLockTargets()`, which replaces the live
`tidalLockTarget` references with orbit sequence strings. `POST /uwp` calls
`applyToStar(starProxy)` for the same reason. `POST /orbit_mechanics` writes only orbit
positions, so it leaves the caller's values alone.

A body is measured against its own orbital period; a moon against its PARENT PLANET's
period, as the book does for Zed Prime. "The star" is whichever star holds the body in
`stellarObjects` - the same one the climate and temperature passes use - so a body of a
secondary is measured against that secondary, and a body of a star with a companion
against the pair, whose mass is already folded into the period by WBH 30.

Spin direction is taken from the axial tilt exceeding 90 degrees (WBH 104) together with
the `retrograde` tidal drag result, which flips the tilt past 90 itself. The `retrograde`
field on a planet or moon is a backwards ORBIT, not a backwards spin, and is deliberately
not read - the book computes Zed Prime, a retrograde moon, with a positive sidereal day.

## Environment Variables (.env)

- `ICE_CAP_FREEZE_OFFSET` - Kelvin below the surface liquid's melting point where ice caps
  begin (default 10). Read in `climate/IceCapGenerator.js`, which falls back to the default
  when the variable is absent or unparseable. This is the only variable the code reads.

## Algorithm Notes

Changes from World Builder's Handbook (documented in README.md - keep the two in step):
- A belt object's orbit (WBH 74) is rolled again when it would pass a neighbouring orbit or
  reach the star
- Trojan orbit assignment happens after all other planet generation
- The Multiple Stars Presence DM comes from the star being rolled for, not the system
  primary, so a companion's chance follows the star it actually orbits
- A Sibling of an M-type star clamps at subtype 9 instead of carrying into a cooler type,
  because M is the coolest fusing type and the book names no target
- Starport class, bases and capacity take several readings where the book leaves the result
  to the Referee or contradicts itself, including a class C shipyard divisor of 100,000
- `solarDay` publishes the absolute value of WBH 104's solar day, which the book lets go
  negative; a 1:1 stellar lock reports `null` rather than an infinity. See the Solar Day
  section below
- The optional `stellarTidalLocking` policy can forbid a 1:1 planet-to-star resonance, and
  when it refuses the winning case the remaining cases are still tried instead of being
  lost with it - a deliberate extension of the WBH 106 highest-DM rule. See the Stellar
  Tidal Locking section above.
- The inequality rating is limited to 0-100, where the book gives no cap

Comments in the rule code cite the handbook page they implement (`// WBH 27`). Keep that
up when touching generators - it is how a rule gets checked against the book later.

## JavaScript style preferences

- Prefer **classes** over plain objects / factory functions for domain models and generators.
- Use `class` with clear instance methods (e.g., `generate()`, `applyDM()`, `textDump()`), and keep state on `this`.
- Prefer `static` methods/constants on classes instead of standalone helper constants when they belong to the type.
- Use `extends` for shared behaviour (base classes), and keep helpers as pure functions only when they are genuinely generic.
- Export classes directly (`module.exports = { Planet, Atmosphere, GasMixTable }`).
- When unsure, choose a class-based design.
- Avoid exporting bags of functions unless they are stateless utilities.
- Put classes in their own files.
- Use `const` for all constants.
- Use `let` for mutable variables.
- Use `camelCase` for variable names.
- Use `PascalCase` for class names.
- Use `camelCase` for function names.

Example:

```js
class GasMixTable {
  constructor(name, key) {
    this.name = name;
    this.key = key;
  }

  roll(planet) {
    // ...
  }
}

module.exports = { GasMixTable };
```


##  System Flexibility

- Eventually, different Traveller rulesets will be supported. Where it makes sense, don't have the object generate itself. Instead, have a generator class that creates the object. For example GasGiantGenerator or GasGiantCreator or some such.
