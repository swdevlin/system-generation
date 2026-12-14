// Book 3 - Referee Handbook 20-21, adapted. The System Density Index is rolled 3D-3, plus
// 1D-1 for every natural 6 (those extra dice do not cascade), giving a probable 8-11 and a
// ceiling of 30.
//
// In Book 3 the index is a discretionary budget the Referee spends across separate 1D
// presence checks on that book's Specific Bodies table, and it belongs to its QUICK system
// generation - an alternative to full generation, explicitly not a modifier to it.
//
// This project adapts it instead into a flat DM on the World Builder's Handbook quantity
// rolls for gas giants, planetoid belts and terrestrial planets. The bands below are this
// project's own; neither book has such a table. See README.md.
//
// The index only ever arrives from a caller's hex definition, so a randomly generated
// system passes undefined here and takes no DM.
const densityIndexDM = (densityIndex) => {
  if (!densityIndex)
    return 0;
  if (densityIndex >= 19)
    return 2;
  else if (densityIndex >= 16)
    return 1;
  else if (densityIndex >= 7 && densityIndex <= 9)
    return -1;
  else if (densityIndex >= 4 && densityIndex <= 6)
    return -2;
  else
    return 0;
}


module.exports = densityIndexDM;
