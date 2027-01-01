/**
 * Steps that bring records of an older backup up to date: UPGRADES[n] turns a
 * record of format version n into version n + 1. Missing fields that have a
 * default are filled in afterwards, so a step is only needed for other changes.
 *
 * Example: { 1: (collection, record) => (collection === 'lessons' ? {...} : record) }
 * Records hold database types: numbers are Int32 or Double objects.
 */
export const UPGRADES = Object.freeze({});

export function upgradeRecord(collection, record, { from, to, upgrades }) {
  let current = record;
  for (let version = from; version < to; version += 1) {
    current = upgrades[version]?.(collection, current) ?? current;
  }
  return current;
}
