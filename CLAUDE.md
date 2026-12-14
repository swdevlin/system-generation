# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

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
3. Assigns social characteristics - `population/`, `government/`, `lawLevel/`,
   `techLevel/`, `economics/`, `starportCapacity/`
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
  `HydrographicsGenerator` - the generator-class
  pattern the System Flexibility section below asks for; follow these when adding one

### Output
JSON response bodies only, serialised through `utils/toJSON.js`. The service writes nothing
to disk except the Winston logs in `logs/`.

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
| `/uwp` | POST | `{ uwp, orbit, star }` - expands a UWP string into a full world |
| `/social_characteristics` | POST | `{ system, population, government, lawLevel, techLevel, mainWorldCriteria, allowCaptiveGovernment, starport }` |
| `/culture` | POST | `{ planet }` - needs `planet.population` and `planet.government` |
| `/starport` | POST | `{ starPort, populationCode, censusPopulation, importance, efficiency, infrastructure, techLevel, industrial }` |

Routers validate up front and return `400` with `{ error }` on bad input. Follow that
pattern for new routes rather than letting a domain exception escape.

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

## Environment Variables (.env)

- `ICE_CAP_FREEZE_OFFSET` - Kelvin below the surface liquid's melting point where ice caps
  begin (default 10). Read in `climate/IceCapGenerator.js`, which falls back to the default
  when the variable is absent or unparseable. This is the only variable the code reads.

## Algorithm Notes

Changes from World Builder's Handbook (documented in README.md - keep the two in step):
- Belt orbit calculation modified to prevent placing objects on wrong side of planets
- Trojan orbit assignment happens after all other planet generation
- The Multiple Stars Presence DM comes from the star being rolled for, not the system
  primary, so a companion's chance follows the star it actually orbits
- A Sibling of an M-type star clamps at subtype 9 instead of carrying into a cooler type,
  because M is the coolest fusing type and the book names no target
- Starport docking capacity takes two simplifications where the book leaves the result to
  the Referee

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
