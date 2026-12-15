import { actionService } from './actionService';
import { getMaxCount, setShortcuts } from '../../modules/app-shortcuts';

// Raccourcis de l'icône de l'app (appui long sur Android) : un par favori.
// Le lien ne transporte que l'identifiant, l'action est relue au moment du tap.
const SHORTCUT_PREFIX = 'mavy://shortcut/';

// Android en recommande 4 ; certains lanceurs n'en affichent pas davantage.
const MAX_SHORTCUTS = 4;

export function isShortcutUrl(url) {
  return typeof url === 'string' && url.startsWith(SHORTCUT_PREFIX);
}

export function getShortcutActionId(url) {
  const id = Number(url.slice(SHORTCUT_PREFIX.length).split(/[/?#]/)[0]);
  return Number.isInteger(id) && id > 0 ? id : null;
}

let lastSignature = null;

// Aligne les raccourcis sur les favoris. Les appels sont limités par Android
// quand l'app est en arrière-plan (widget) : on n'écrit que si la liste change.
export async function refreshAppShortcuts(favorites = null) {
  try {
    const max = Math.min(MAX_SHORTCUTS, getMaxCount() || MAX_SHORTCUTS);
    const list = favorites ?? (await actionService.getFavorites());
    const items = list.slice(0, max).map((action) => ({
      id: `action-${action.id}`,
      title: String(action.name),
      uri: `${SHORTCUT_PREFIX}${action.id}`,
    }));
    const signature = JSON.stringify(items);
    if (signature === lastSignature) return;
    if (setShortcuts(items)) lastSignature = signature;
  } catch (error) {
    console.error('Raccourcis de l\'app : mise à jour impossible', error);
  }
}
