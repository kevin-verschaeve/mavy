/**
 * Champs d'une entrée, dont ceux « à remplir la prochaine fois » (`fill_on_next`) :
 * leur valeur n'est connue qu'à l'enregistrement suivant (les kilomètres parcourus
 * avec un plein se lisent au plein d'après), mais elle appartient à l'entrée précédente.
 */

export const isFilledNextTime = (field) => Number(field.fill_on_next) === 1;

/** Valeurs d'une entrée, toujours sous forme d'objet (vide si absentes ou illisibles). */
export function parseFieldValues(entry) {
  if (!entry?.field_values) return {};
  try {
    return JSON.parse(entry.field_values) || {};
  } catch (error) {
    console.error('Erreur parsing field_values:', error);
    return {};
  }
}

/** Extrait de `values` les seules valeurs des champs donnés. */
export function pickFieldValues(fields, values) {
  return Object.fromEntries(
    fields.map(({ field_name: name }) => [name, values[name] ?? ''])
  );
}

/**
 * Lignes à afficher pour une entrée, dans l'ordre configuré des champs. Les valeurs
 * de champs renommés ou supprimés depuis restent visibles, à la suite.
 * @param {object[]} fields - Les champs de l'action
 * @param {object} values - Les valeurs de l'entrée
 * @param {boolean} isLatest - Seule la dernière entrée attend encore ses valeurs
 * @returns {{name: string, value: string, pending: boolean}[]}
 */
export function getEntryRows(fields, values, isLatest) {
  const rows = [];
  const known = new Set();
  for (const field of fields) {
    const name = field.field_name;
    known.add(name);
    const pending = isLatest && isFilledNextTime(field) && !values[name];
    if (pending || name in values) rows.push({ name, value: values[name] ?? '', pending });
  }
  for (const [name, value] of Object.entries(values)) {
    if (!known.has(name)) rows.push({ name, value, pending: false });
  }
  return rows;
}
