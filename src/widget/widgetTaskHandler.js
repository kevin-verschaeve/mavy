import { actionService } from '../services/actionService';
import { recordEntry } from '../services/quickRecordService';
import { FAVORITES_WIDGET_NAME, renderFavorites } from './refreshFavoritesWidget';

// Exécuté en tâche de fond (JS headless) par la librairie à chaque événement du widget.
export async function widgetTaskHandler({ widgetInfo, widgetAction, clickAction, clickActionData, renderWidget }) {
  if (widgetInfo.widgetName !== FAVORITES_WIDGET_NAME) return;

  if (widgetAction === 'WIDGET_CLICK' && clickAction === 'RECORD_FAVORITE') {
    try {
      const action = await actionService.getById(clickActionData.actionId);
      if (action) await recordEntry(action);
    } catch (error) {
      console.error('Widget : enregistrement impossible', error);
    }
  }

  if (widgetAction !== 'WIDGET_DELETED') {
    renderWidget(await renderFavorites());
  }
}
