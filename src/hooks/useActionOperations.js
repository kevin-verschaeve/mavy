import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert, Modal, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { actionService } from '../services/actionService';
import { entryService } from '../services/entryService';
import { requestReschedule } from '../services/notificationService';
import { refreshFavoritesWidget } from '../widget/refreshFavoritesWidget';
import { useToast } from '../components/Toast';
import { emitActionsChanged } from '../utils/dataEvents';
import { colors, spacing, typography, borderRadius, shadows } from '../constants/theme';

/**
 * Opérations sur une action partagées par la liste d'une catégorie (gestes de
 * balayage) et la page de l'action : favori, archivage annulable, suppression.
 *
 * `deleteModal` est à rendre par l'écran appelant : c'est la confirmation
 * appuyée affichée quand l'action a des entrées.
 *
 * Chaque modification émet `emitActionsChanged` : les écrans abonnés
 * (catégorie, accueil) se rechargent, même quand ce n'est pas eux qui l'ont faite.
 */
export function useActionOperations() {
  const { showToast } = useToast();
  // { action, entryCount, onDeleted } : action à supprimer qui a des entrées
  const [deleting, setDeleting] = useState(null);

  const toggleFavorite = async (action, onDone) => {
    const makeFavorite = action.is_favorite !== 1;
    try {
      await actionService.setFavorite(action.id, makeFavorite);
      refreshFavoritesWidget();
      emitActionsChanged();
      showToast(makeFavorite ? `"${action.name}" ajouté aux favoris` : `"${action.name}" retiré des favoris`);
      onDone?.(makeFavorite);
    } catch (error) {
      Alert.alert('Erreur', 'Impossible de modifier les favoris');
    }
  };

  // Archiver est réversible : pas de confirmation, mais un « Annuler » dans le
  // message de confirmation. L'historique est conservé.
  const archive = async (action, onArchived) => {
    try {
      await actionService.archive(action.id);
      requestReschedule();
      refreshFavoritesWidget();
      emitActionsChanged();
      onArchived?.();
      showToast(`"${action.name}" archivée`, 'success', {
        actionLabel: 'Annuler',
        onAction: async () => {
          try {
            await actionService.restore(action.id);
            requestReschedule();
            refreshFavoritesWidget();
            emitActionsChanged();
            showToast(`"${action.name}" restaurée`);
          } catch (error) {
            Alert.alert('Erreur', 'Impossible de restaurer l\'action');
          }
        },
      });
    } catch (error) {
      Alert.alert('Erreur', 'Impossible d\'archiver l\'action');
    }
  };

  const restore = async (action, onDone) => {
    try {
      await actionService.restore(action.id);
      requestReschedule();
      refreshFavoritesWidget();
      emitActionsChanged();
      showToast(`"${action.name}" restaurée`);
      onDone?.();
    } catch (error) {
      Alert.alert('Erreur', 'Impossible de restaurer l\'action');
    }
  };

  const doDelete = async (action, onDeleted) => {
    try {
      await actionService.delete(action.id);
      requestReschedule();
      refreshFavoritesWidget();
      emitActionsChanged();
      showToast('Action supprimée');
      onDeleted?.();
    } catch (error) {
      Alert.alert('Erreur', 'Impossible de supprimer l\'action');
    }
  };

  // Sans entrée, une simple confirmation suffit. Avec des entrées, on affiche
  // une modale plus appuyée : leur perte est définitive.
  const requestDelete = async (action, onDeleted) => {
    let entryCount;
    try {
      entryCount = await entryService.countByAction(action.id);
    } catch (error) {
      Alert.alert('Erreur', 'Impossible de vérifier les entrées de l\'action');
      return;
    }

    if (entryCount > 0) {
      setDeleting({ action, entryCount, onDeleted });
      return;
    }

    Alert.alert(
      'Confirmer la suppression',
      `Supprimer "${action.name}" ?`,
      [
        { text: 'Annuler', style: 'cancel' },
        { text: 'Supprimer', onPress: () => doDelete(action, onDeleted), style: 'destructive' },
      ]
    );
  };

  const confirmDeleteWithEntries = () => {
    const pending = deleting;
    setDeleting(null);
    if (pending) doDelete(pending.action, pending.onDeleted);
  };

  const deleteModal = (
    <Modal
      visible={!!deleting}
      transparent
      animationType="fade"
      onRequestClose={() => setDeleting(null)}
    >
      <Pressable style={styles.overlay} onPress={() => setDeleting(null)}>
        <View style={styles.modal} onStartShouldSetResponder={() => true}>
          <View style={styles.iconWrapper}>
            <Ionicons name="warning" size={32} color={colors.dangerDark} />
          </View>
          <Text style={styles.title}>Supprimer « {deleting?.action.name} » ?</Text>
          <View style={styles.notice}>
            <Text style={styles.noticeText}>
              Cette action contient{' '}
              <Text style={styles.noticeStrong}>
                {deleting?.entryCount} {deleting?.entryCount > 1 ? 'entrées' : 'entrée'}
              </Text>
              . {deleting?.entryCount > 1 ? 'Elles seront toutes supprimées' : 'Elle sera supprimée'} avec l'action.
            </Text>
            <Text style={[styles.noticeText, styles.noticeStrong, { marginTop: spacing.sm }]}>
              Cette opération est irréversible. Pour la retirer sans rien perdre, archivez-la.
            </Text>
          </View>
          <View style={styles.buttons}>
            <TouchableOpacity
              style={[styles.button, styles.buttonCancel]}
              onPress={() => setDeleting(null)}
              accessibilityRole="button"
            >
              <Text style={[styles.buttonText, { color: colors.textSecondary }]}>Annuler</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.button, styles.buttonDanger]}
              onPress={confirmDeleteWithEntries}
              accessibilityRole="button"
              accessibilityLabel="Supprimer l'action et toutes ses entrées"
            >
              <Text style={styles.buttonText}>Tout supprimer</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Pressable>
    </Modal>
  );

  return { toggleFavorite, archive, restore, requestDelete, deleteModal };
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xl,
  },
  modal: {
    width: '100%',
    backgroundColor: colors.surface,
    padding: spacing.xl,
    borderRadius: borderRadius.xl,
    ...shadows.lg,
  },
  iconWrapper: {
    alignSelf: 'center',
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.dangerLight,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  title: {
    fontSize: typography.sizes.lg,
    fontWeight: typography.weights.bold,
    color: colors.textPrimary,
    textAlign: 'center',
    marginBottom: spacing.md,
  },
  notice: {
    backgroundColor: colors.dangerLight,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    marginBottom: spacing.lg,
  },
  noticeText: {
    fontSize: typography.sizes.md,
    color: colors.textPrimary,
  },
  noticeStrong: {
    fontWeight: typography.weights.bold,
    color: colors.dangerDark,
  },
  buttons: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  button: {
    flex: 1,
    padding: spacing.lg,
    borderRadius: borderRadius.lg,
    alignItems: 'center',
  },
  buttonCancel: {
    backgroundColor: colors.warmGray100,
  },
  buttonDanger: {
    backgroundColor: colors.dangerDark,
  },
  buttonText: {
    color: colors.textInverse,
    fontSize: typography.sizes.md,
    fontWeight: typography.weights.bold,
  },
});
