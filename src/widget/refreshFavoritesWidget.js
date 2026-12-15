import React from 'react';
import { actionService } from '../services/actionService';
import { refreshAppShortcuts } from '../services/appShortcuts';
import { FavoritesWidget } from './FavoritesWidget';

export const FAVORITES_WIDGET_NAME = 'Favorites';

export async function renderFavorites() {
  try {
    return <FavoritesWidget favorites={await actionService.getFavorites()} />;
  } catch (error) {
    console.error('Widget : chargement des favoris impossible', error);
    return <FavoritesWidget favorites={[]} error />;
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
