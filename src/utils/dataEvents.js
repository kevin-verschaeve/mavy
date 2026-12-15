/**
 * Signal « les actions ont changé », pour les modifications faites hors de
 * l'écran qui les affiche : un « Annuler » d'archivage touché après avoir
 * quitté la page de l'action doit quand même rafraîchir la liste.
 */
const listeners = new Set();

export function onActionsChanged(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function emitActionsChanged() {
  listeners.forEach((listener) => {
    try {
      listener();
    } catch (error) {
      console.error('Erreur dans un abonné aux changements d\'actions:', error);
    }
  });
}
