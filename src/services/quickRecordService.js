import { entryService } from './entryService';
import { actionService } from './actionService';
import { requestReschedule } from './notificationService';
import { refreshFavoritesWidget } from '../widget/refreshFavoritesWidget';

// Enregistre une entrée pour une action, avec les effets de bord communs à tous
// les points d'entrée (catégorie, favoris, widget) : consommation du rappel à
// date fixe et replanification des notifications.
// `date` absente = aujourd'hui (la base applique son défaut `DATE('now')`).
// Le rappel se consomme sur la date saisie : antidater une action doit l'éteindre
// selon la date réelle de réalisation.
// `previousEntry` : valeurs complétant l'entrée précédente (voir `entryService.create`).
export async function recordEntry(action, dateOnly = null, date = null, fieldValues = null, previousEntry = null) {
  const entryId = await entryService.create(action.id, '', fieldValues, dateOnly, previousEntry);
  await actionService.consumeReminderDate(action, date || new Date());
  requestReschedule();
  refreshFavoritesWidget();
  return entryId;
}
