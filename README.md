# System Generator

This project automates building solar systems using
[Mongoose Publishing's](https://www.mongoosepublishing.com/)
[World Builder's Handbook](https://www.mongoosepublishing.com/products/world-builders-handbook).

This project was created to support a
[Deepnight Revelation](https://www.mongoosepublishing.com/products/deepnight-revelation-core-set) 
campaign. While it skews towards an exploration campaign, it can
be used to generate system details in charted space.

# Changes from book

Orbits for planetoid belt significant objects use the handbook's formula (page 74),

`belt orbit# + (2D-7) * belt span / 8`

but it can occasionally place them on the other side of planets, or too close to
the star. When it does, the calculation is done again.

Trojan orbits for anomalous planets are determined after all other planets
are generated. The system randomly selects an existing planet and places
the trojan planet in the same orbit. 

The Multiple Stars Presence DM is taken from the star actually being rolled
for, not from the system primary. The book says the chance of a star occupying
any position "is only modified by the properties of the primary star", but a
companion's presence is more sensibly governed by the star it orbits. This also
matches the book's own typing rules, where a companion's direct parent is
explicitly treated as "the primary".

The gas giant existence check uses the handbook's alternative 1D method, with a
gas giant present on a 2+, rather than the default 2D check that makes them
absent on 10+. The book offers both and asks the Referee to pick one and stick
with it.

The gas giant sizing DM for a System Spread below 0.1 is read from the spread of
the star the gas giant actually orbits, not from a single system-wide figure.
The two are the same for the primary; for a secondary the book defaults its
spread to the system value but allows it to be recalculated, so the orbited
star's own spread is the closer reading.

The System Density Index is not a World Builder's Handbook rule at all. It comes
from Book 3 - Referee Handbook (pages 8 and 20-21), where it is rolled as 3D-3
plus 1D-1 per natural 6, and is then a discretionary budget the Referee spends
across separate 1D presence checks in that book's *quick* system generation -
an alternative to full generation, not a modifier to it. This project adapts it
into a flat DM on the handbook's gas giant, planetoid belt and terrestrial
planet quantity rolls, with band boundaries of its own (see
`utils/densityIndexDM.js`). It applies only when a caller supplies
`densityIndex` on a hex definition; randomly generated systems take no density
DM.

Empty orbits are never allocated to the orbit slot nearest the habitable zone
centre, as long as another slot is available to empty instead. The book places
empty orbits without saying which slot they take, but it also defines the
baseline number as "the sequence number of the planetary object closest to the
HZCO" and builds the system's whole spread from that orbit. Letting the random
empty orbit consume that slot leaves the habitable zone vacant and makes the
baseline orbit meaningless, so the slot is held back from the draw.

A Sibling of an M-type star clamps at subtype 9 rather than carrying into a
cooler type. The book says to carry past subtype 9 into the next cooler type,
but M is the coolest fusing type, so there is no defined target - carrying on
would produce a white dwarf, which is a post-stellar object rather than a
cooler step on the same sequence.

Hydrographics follows the World Builder's Handbook (pages 99-100) with three
readings worth stating:
- The book refines a code into a percentage by "adding a d10 roll to the lowest
  value of the range", but also gives Hydrographics 0 as `-4 + d10` and
  Hydrographics A as `96 + d10`. Read with a d10 numbered 1-10 those three rules
  contradict the book's own Hydrographics Ranges table by one percent. They are
  read here as a d10 numbered 0-9, which reproduces the printed table exactly
  and still weights the extremes toward 0% and 100% as the book intends.
- The hot (DM-2) and boiling (DM-6) hydrographics DMs are decided from the
  world's computed mean temperature against the Habitable Zones Regions bands
  on page 48 (hot from 304K, boiling above 353K), rather than from the book's
  provisional temperature range proxied from the world's habitable zone
  position. A body generated before its temperature is known - a planetoid belt
  object, or a world on the first pass of `POST /uwp` - takes no temperature DM.
  The DMs are skipped for very dense (D) and panthalassic (F7) atmospheres as
  the book directs, and a world flagged `runawayGreenhouse` counts as boiling
  (page 81).
- Where the book's optional exotic liquids rule leaves a world's surface liquid
  to the Referee, the generator picks one weighted by the relative abundance
  column of the Possible Exotic Liquids table (page 102), restricted to liquids
  viable between their melting and boiling points at the world's mean
  temperature. Water is preferred whenever it is viable and the atmosphere is
  below code A. Once the final mean temperature is known, a world whose liquid
  has boiled away and has no viable replacement drops to Hydrographics 0; a
  world defined by a UWP keeps the hydrographics its author stated. The table
  is extended past the book's fifteen entries with molten metals, molten
  sulphur and magma for very hot worlds, which the book mentions but does not
  tabulate.

A main world's tech level is the book's 1D + DMs (page 172), capped at 16 unless a
maximum is given. Giving both a minimum and a maximum asks for a band instead: the
roll is spread over all of it, whatever the DMs.

Starport docking capacity (highport/downport total capacity, internal bay
capacity, shipyard build capability) follows the World Builder's Handbook
formulas, with these readings where the book leaves the result up to the Referee
or contradicts itself:
- When a world has a highport, its downport capacity defaults to 1D x 10% of
  the highport's capacity, rather than the book's alternative of manually
  splitting the capacity between the two.
- Class C shipyard build capacity divides by 100,000. The formula on page 199 prints
  15,000, but both worked examples on page 200 use 100,000, and 15,000 would let a
  class C yard outbuild a class B one.
- A starport with no population is never better than class E. The book says "usually".
- Corsair bases are never rolled, because the book ties them to how well the region is
  patrolled. One that is supplied (`C`) does not count toward importance, and a supplied
  X-boat waystation (`W`) adds one.
- The frontier DMs to starport class and to expected traffic are the Referee's and are
  not applied.

Synchronous rotation relative to a star is a referee option. WBH 105-107 lets any
world fall into a 1:1 resonance with the star it orbits, which turns it into a
twilight zone world. The optional `stellarTidalLocking` property can forbid that
one outcome, so that imported world data predating the detailed tidal locking
rules is not rewritten into something its author never intended. Four values:

| Value | Behaviour |
| --- | --- |
| `unrestricted` | the book's behaviour, and the default |
| `excludeMainWorld` | the main world cannot lock 1:1 to its star |
| `excludeMainWorldAndOuterWorlds` | no 1:1 stellar lock at or beyond the main world's stellar orbit, within its orbital family |
| `disabled` | no 1:1 stellar lock anywhere in the system |

Only the planet-to-star 1:1 resonance is affected. The 3:2 resonance, day
stretching, slow prograde and retrograde rotation, moon-to-planet locks,
planet-to-moon locks and surface tidal effects are all left exactly as the book
has them. A refused lock applies none of its consequences: no synchronous
rotation, no sidereal day, no axial tilt reduction, no eccentricity reroll and no
twilight zone, and the body keeps the rotation the rest of generation gave it.
The suppression is recorded in the body's build log.

Refusing a result forces one further deviation from WBH 106, which says that only
the case with the highest DM is rolled. When the policy refuses the result that
case produced, the other cases are not lost with it: any tied case already rolled
is tried next in rank order, and if every result that tier produced is refused,
the next DM tier down is rolled. Without this, forbidding a lock would silently
forbid the lunar lock that would otherwise have competed with it. An unrestricted
system never leaves its first tier, so it rolls exactly what the book asks for.

The table is never rerolled to dodge a forbidden result, and no forbidden result
is remapped to another one: an automatic lock on DM +10 or more would make the
first impossible, and the second would pile every would-be 1:1 onto the 3:2 row.
A refused case simply produces no tidal effect.

Solar day is computed as WBH 103-104 has it, with one presentation choice. The
book derives the sunrise-to-sunrise day from the sidereal rotation and the year:

`Solar Days in a local year = Year(hours) / Sidereal Day(hours) - 1`

`Solar Day (hours) = Year(hours) / Solar Days in a local year`

and treats the sidereal day of a world whose axial tilt exceeds 90 degrees as a
negative number, so that a world spinning against its orbit gets a shorter solar
day than its rotation and a world that cannot keep up with its orbit gets a
negative one - its star rises in the west. This project publishes the absolute
value in `solarDay`, because the field is read as a length; the book itself only
ever uses "the absolute value of the solar day" (WBH 113), and the sign is
recoverable from the axial tilt and the period. A world in a 1:1 lock to its
star has no solar day at all (WBH 107), reported as `solarDay: null` with
`solarDayType: "permanent"` rather than as an infinity.

Spin direction is read from the axial tilt, which is the book's own definition:
"Retrograde rotation is any rotation between 90 and 180 degrees" (WBH 104). The
`retrograde` flag on a planet (WBH 39) or a moon (WBH 55) marks a backwards
*orbit*, not a backwards spin, and does not enter the calculation - the handbook
does the same, computing its Zed Prime example with a positive sidereal day even
though that moon orbits its gas giant retrograde.

A moon is measured against its parent planet's year, not against its own orbit
around the planet, which is what the book does for Zed Prime: "since the sun is
the source of heat, not its gas giant primary, the length of the gas giant's year
is considered instead". A moon locked 1:1 to its planet therefore has a finite
solar day - the synodic month - and not a permanent one.

Balkanised worlds follow the World Builder's Handbook (pages 156-193), with these readings:
- A faction that rolls Government 7 is rolled again. The book has it split into D3+1 more
  factions, which can repeat without end; here its nations are its internal divisions.
- Every nation is generated, and the multipliers the book offers for a 5 or 6 are always
  applied. A faction never has more nations than people.
- The nations of a faction share its government, law and culture. Page 156 allows this, and the
  Zed Prime example does it.
- Populations are shared out by the method for major cities, as page 157 suggests. It cannot
  serve more than 33 nations, so a larger faction weights each by 1D with some variance.
- The starport is in the largest nation of one faction, picked by population and by how likely its
  government was to roll the world's law level, which is how page 171 argues for Zed Prime.
- Page 179 says population DMs to military tech levels are specific to nations, but the example
  uses the world's population code for all of a nation's tech levels. The example is followed.
- Relationships are rolled between factions and not between nations.

Economics follows the World Builder's Handbook (pages 186-193), with these readings:
- The inequality rating is limited to 0-100. The book defines 0 as everyone having
  an equal share and 100 as one person having everything, and says no society is
  likely to reach either, but gives no cap. The formula can pass both ends on an
  extreme world, and a rating over 100 would make the development score negative.
- A world whose resource depletion takes it below 2 counts as 2, and the gas giants
  and planetoid belts are then added only at TL8+, the level at which the book makes
  them available. A planetoid belt main world does not count itself among them.
- A `varying` tariff carries no rate, because the book rolls 1D x 1D% separately for
  each type of trade good.
- The tariff DM for interstellar polity policy (DM-6 in the Third Imperium) is left to
  the Referee and is not applied.

### Far Future Enterprises license

The Traveller game in all forms is owned by Far Future Enterprises. Copyright 1977 - 2023 Far Future Enterprises.
Traveller is a registered trademark of Far Future Enterprises. Far Future permits websites and fanzines for this game,
provided it contains this notice, that Far Future is notified, and subject to a withdrawal of permission on 90 days notice.
