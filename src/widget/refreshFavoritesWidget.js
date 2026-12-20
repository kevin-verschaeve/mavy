import React from 'react';
import { actionService } from '../services/actionService';
import { refreshAppShortcuts } from '../services/appShortcuts';

export const FAVORITES_WIDGET_NAME = 'Favorites';

// `widgetInfo` (fourni par la librairie) donne la taille réelle du widget posé,
// pour n'afficher que les lignes qui y tiennent.
// Le composant est chargé à la demande : `react-native-android-widget` exige son
// module natif dès l'import, absent dans Expo Go. Un import en tête de fichier
// ferait planter le démarrage (HomeScreen → quickRecordService → ce fichier).
export async function renderFavorites(widgetInfo) {
  const { FavoritesWidget } = require('./FavoritesWidget');
  const size = { height: widgetInfo?.height, fontScale: widgetInfo?.screenInfo?.fontScale };
  try {
    return <FavoritesWidget favorites={await actionService.getFavorites()} {...size} />;
  } catch (error) {
    console.error('Widget : chargement des favoris impossible', error);
    return <FavoritesWidget favorites={[]} error {...size} />;
  }
}

// Rafraîchit les widgets déjà posés (appelé après un enregistrement ou un changement de favori),
// ainsi que les raccourcis de l'icône de l'app, qui suivent la même liste.
// Sans effet hors Android ou sans build natif (Expo Go) : le module est chargé à la demande.
export async function refreshFavoritesWidget() {
  refreshAppShortcuts();
  try {
    const { requestWidgetUpdate } = require('react-native-android-widget');
    await requestWidgetUpdate({
      widgetName: FAVORITES_WIDGET_NAME,
      renderWidget: renderFavorites,
    });
  } catch (error) {
    // Module natif indisponible : rien à rafraîchir
  }
}
