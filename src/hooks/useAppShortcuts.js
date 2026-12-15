/**
 * Traite les raccourcis de l'icône de l'app (appui long, Android) : un favori
 * simple s'enregistre aussitôt, un favori à champs ouvre l'ajout d'entrée.
 *
 * Deux chemins à couvrir, comme pour les notifications : l'app était déjà
 * lancée (événement `url`), ou elle a été démarrée par le raccourci (lien initial).
 */
import { useEffect } from 'react';
import { Linking } from 'react-native';
import { actionService } from '../services/actionService';
import { recordEntry } from '../services/quickRecordService';
import { getShortcutActionId, isShortcutUrl } from '../services/appShortcuts';
import { isLaunchedFromHistory } from '../../modules/app-shortcuts';
import { emitActionsChanged } from '../utils/dataEvents';
import { useToast } from '../components/Toast';

export function useAppShortcuts(navigationRef, isReady) {
  const { showToast } = useToast();

  useEffect(() => {
    if (!isReady) return;

    let cancelled = false;

    const handleUrl = async (url) => {
      if (!isShortcutUrl(url)) return;
      const actionId = getShortcutActionId(url);
      try {
        const action = actionId && (await actionService.getById(actionId));
        if (cancelled) return;
        if (!action || action.archived_at) {
          showToast('Cette action n\'existe plus', 'error');
          return;
        }
        if (action.is_configurable === 1) {
          navigationRef.current?.navigate('AddEntry', { action });
          return;
        }
        await recordEntry(action);
        emitActionsChanged();
        showToast(`"${action.name}" enregistré`);
      } catch (error) {
        console.error('Raccourci : enregistrement impossible', error);
        showToast('Impossible d\'enregistrer l\'entrée', 'error');
      }
    };

    // Relancée depuis les apps récentes, l'app reçoit à nouveau le lien
    // d'origine : on l'ignore pour ne pas enregistrer deux fois.
    Linking.getInitialURL()
      .then((url) => {
        if (!cancelled && url && !isLaunchedFromHistory()) handleUrl(url);
      })
      .catch(() => {});

    const subscription = Linking.addEventListener('url', ({ url }) => handleUrl(url));

    return () => {
      cancelled = true;
      subscription.remove();
    };
  }, [navigationRef, isReady, showToast]);
}
