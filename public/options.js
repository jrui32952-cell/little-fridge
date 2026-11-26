export const FOOD_TYPES = ['Puree', 'Cereal', 'Snack', 'Other'];
export const LOCATIONS = ['Fridge', 'Freezer', 'Cupboard'];
export const UNITS = ['pouch', 'jar', 'pack', 'container', 'cube'];
export const TYPE_LABELS = { Puree: 'Purée', Cereal: 'Cereal', Snack: 'Snack', Other: 'Other' };
export function quantityLabel(quantity, unit) {
  const count = Number(quantity);
  if (!UNITS.includes(unit)) return `${quantity} · unit not recorded`;
  const plural = { pouch: 'pouches', jar: 'jars', pack: 'packs', container: 'containers', cube: 'cubes' };
  return `${quantity} ${count === 1 ? unit : plural[unit]}`;
}
