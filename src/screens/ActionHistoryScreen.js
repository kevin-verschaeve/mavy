/**
 * Page d'une action : tout ce qui la concerne au même endroit.
 *   – statut du rappel et bouton « Fait » (appui long : choisir la date) ;
 *   – réglages visibles avec leur état : favori, rappel, champs ;
 *   – historique des entrées (balayer une entrée pour la supprimer) ;
 *   – « ··· » pour les opérations rares : renommer, archiver, supprimer.
 */
import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  RefreshControl,
  ActivityIndicator,
  TouchableOpacity,
  Alert,
  Platform,
  Pressable,
  Switch,
  Modal,
  TextInput,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { entryService } from '../services/entryService';
import { actionService } from '../services/actionService';
import { actionFieldService } from '../services/actionFieldService';
import { recordEntry } from '../services/quickRecordService';
import { useActionOperations } from '../hooks/useActionOperations';
import { emitActionsChanged } from '../utils/dataEvents';
import { computeReminder } from '../components/ActionButton';
import { ReminderEditorModal } from '../components/ReminderEditor';
import ActionSheet from '../components/ActionSheet';
import { useToast } from '../components/Toast';
import Loading from '../components/Loading';
import SwipeableRow from '../components/SwipeableRow';
import {
  formatElapsedBetween,
  formatDayCount,
  formatRelativeDate,
  toISODate,
  computeDueDate,
  MS_PER_DAY,
} from '../utils/dateUtils';
import { getEntryRows, parseFieldValues } from '../utils/entryFields';
import Header from '../components/Header';
import { colors, statusColors, spacing, typography, borderRadius, shadows, touchTargets } from '../constants/theme';
import { requestReschedule } from '../services/notificationService';
import { refreshFavoritesWidget } from '../widget/refreshFavoritesWidget';

// Échéance du prochain rappel, qu'il soit périodique (court depuis la dernière
// entrée) ou à date fixe. Retourne null quand aucun rappel n'est configuré.
// Le calcul lui-même vit dans `dateUtils.computeDueDate`, partagé avec les cartes
// (`ActionButton`) et la planification des notifications : cet écran ne fait plus
// que mettre en forme, pour que les trois ne puissent pas diverger.
function computeDueDateInfo(action, lastEntry) {
  if (!action) return null;

  const due = computeDueDate(action, lastEntry?.created_at);
  if (!due) return null;

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const daysUntilDue = Math.round((due.dueDate - today) / MS_PER_DAY);
  const status = daysUntilDue < 0 ? 'overdue' : daysUntilDue <= due.warnDays ? 'warning' : 'ok';

  return { dueDate: due.dueDate, daysUntilDue, status };
}

// Taille d'une page d'historique. Assez grande pour remplir l'écran d'un coup,
// assez petite pour que l'ouverture reste instantanée sur une action tenue
// depuis des années.
const PAGE_SIZE = 30;

export default function ActionHistoryScreen({ route, navigation }) {
  const { actionId, actionName } = route.params;
  const [entries, setEntries] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [actionData, setActionData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedEntry, setSelectedEntry] = useState(null);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [tempDate, setTempDate] = useState(new Date());
  // 'edit' = changer la date d'une entrée, 'record' = enregistrer à une date choisie
  const [pickerMode, setPickerMode] = useState('edit');
  const [fields, setFields] = useState([]);
  const [showMenu, setShowMenu] = useState(false);
  const [showReminder, setShowReminder] = useState(false);
  const [renameValue, setRenameValue] = useState(null);
  const renameInputRef = useRef(null);

  const { showToast } = useToast();
  const { toggleFavorite, archive, restore, requestDelete, deleteModal } = useActionOperations();

  // Rechargement au retour d'un autre écran : ajout d'entrée, champs configurés…
  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', loadData);
    return unsubscribe;
  }, [navigation]);

  // Recharge la première page. Après une modification (date, suppression) les
  // pages suivantes sont invalidées : on repart du début plutôt que de recoller
  // des pages calculées sur un ordre qui a changé.
  const loadData = async () => {
    try {
      const [data, action, total] = await Promise.all([
        entryService.getByAction(actionId, { limit: PAGE_SIZE, offset: 0 }),
        actionService.getById(actionId),
        entryService.countByAction(actionId),
      ]);
      setEntries(data);
      setActionData(action);
      setTotalCount(total);
      // Les champs ne sont utiles qu'aux actions configurables
      if (action?.is_configurable === 1) {
        actionFieldService.getByAction(actionId)
          .then(setFields)
          .catch(() => setFields([]));
      }
      return { entries: data, action };
    } catch (error) {
      console.error('Erreur lors du chargement de l\'historique:', error);
      return null;
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const loadMore = async () => {
    if (loadingMore || refreshing || entries.length >= totalCount) return;

    setLoadingMore(true);
    try {
      const next = await entryService.getByAction(actionId, {
        limit: PAGE_SIZE,
        offset: entries.length,
      });
      // `entries` peut avoir changé entre-temps (suppression, rechargement) :
      // on concatène sur l'état courant et on écarte les doublons éventuels.
      setEntries((current) => {
        const seen = new Set(current.map((entry) => entry.id));
        return [...current, ...next.filter((entry) => !seen.has(entry.id))];
      });
    } catch (error) {
      console.error('Erreur lors du chargement de la page suivante:', error);
    } finally {
      setLoadingMore(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  const handleEditDate = (entry) => {
    setPickerMode('edit');
    setSelectedEntry(entry);
    setTempDate(new Date(entry.created_at));
    setShowDatePicker(true);
  };

  // ── Enregistrer depuis la page ───────────────────────────────────────
  // `date` absente = aujourd'hui (la base applique son défaut `DATE('now')`).
  const handleRecord = async (date = null) => {
    if (!actionData) return;
    if (actionData.is_configurable === 1) {
      navigation.navigate('AddEntry', { action: actionData });
      return;
    }
    try {
      await recordEntry(actionData, date ? toISODate(date) : null, date);
      emitActionsChanged();
      showToast(`"${actionData.name}" enregistré`);
      loadData();
    } catch (error) {
      Alert.alert('Erreur', 'Impossible d\'enregistrer l\'entrée');
    }
  };

  // Appui long sur « Fait » : choisir la date, pour une action faite hier
  const handleRecordLongPress = () => {
    if (actionData?.is_configurable === 1) {
      navigation.navigate('AddEntry', { action: actionData });
      return;
    }
    setPickerMode('record');
    setSelectedEntry(null);
    setTempDate(new Date());
    setShowDatePicker(true);
  };

  // Valide la date choisie, selon l'usage du sélecteur
  const confirmPickedDate = (date) => {
    if (pickerMode === 'record') {
      setShowDatePicker(false);
      handleRecord(date);
    } else {
      confirmDateChange(date);
    }
  };

  // ── Réglages et opérations ───────────────────────────────────────────
  const handleToggleFavorite = () => {
    if (!actionData) return;
    // Bascule optimiste : l'interrupteur répond tout de suite
    setActionData({ ...actionData, is_favorite: actionData.is_favorite === 1 ? 0 : 1 });
    toggleFavorite(actionData, loadData);
  };

  const openRename = () => {
    setRenameValue(actionData?.name ?? actionName);
    setTimeout(() => renameInputRef.current?.focus(), 100);
  };

  const handleRenameConfirm = async () => {
    if (!renameValue?.trim()) {
      Alert.alert('Erreur', 'Le nom ne peut pas être vide');
      return;
    }
    try {
      await actionService.update(actionId, renameValue.trim());
      setRenameValue(null);
      refreshFavoritesWidget();
      emitActionsChanged();
      loadData();
      showToast('Action renommée');
    } catch (error) {
      Alert.alert('Erreur', 'Impossible de renommer l\'action');
    }
  };

  const leavePage = () => {
    if (navigation.canGoBack()) navigation.goBack();
  };

  const isArchived = !!actionData?.archived_at;

  const menuOptions = [
    { label: 'Renommer', icon: 'create-outline', onPress: openRename },
    isArchived
      ? { label: 'Restaurer', icon: 'arrow-undo-outline', onPress: () => restore(actionData, loadData) }
      : { label: 'Archiver', icon: 'archive-outline', onPress: () => archive(actionData, leavePage) },
    {
      label: 'Supprimer…',
      icon: 'trash-outline',
      destructive: true,
      onPress: () => requestDelete(actionData, leavePage),
    },
  ];

  const handleEditFields = (entry) => {
    navigation.navigate('EditEntry', {
      entry,
      actionId,
      actionName
    });
  };

  const handleDateValueChange = (event, selectedDate) => {
    const currentDate = selectedDate || tempDate;

    if (Platform.OS === 'android') {
      setShowDatePicker(false);
      // Android : la fermeture du dialogue sans choix arrive sans date
      if (selectedDate) confirmPickedDate(currentDate);
    } else {
      setTempDate(currentDate);
    }
  };

  const handleDatePickerDismiss = () => {
    setShowDatePicker(false);
    setSelectedEntry(null);
  };

  const confirmDateChange = async (date) => {
    if (!selectedEntry) {
      Alert.alert('Erreur', 'Aucune entrée sélectionnée');
      return;
    }

    try {
      const dateOnly = toISODate(date);
      await entryService.update(selectedEntry.id, dateOnly);
      requestReschedule();
      refreshFavoritesWidget();
      setShowDatePicker(false);
      setSelectedEntry(null);

      // La date modifiée peut faire entrer l'entrée dans la fenêtre d'alerte :
      // on rejoue la consommation du rappel, sur la dernière entrée rechargée
      // (éditer une entrée ancienne ne doit pas consommer à la place de la plus récente).
      const reloaded = await loadData();
      const lastEntry = reloaded?.entries?.[0];
      if (reloaded?.action?.reminder_date && lastEntry?.created_at) {
        const consumed = await actionService.consumeReminderDate(
          reloaded.action,
          lastEntry.created_at
        );
        if (consumed) await loadData();
      }

      showToast('Date modifiée');
    } catch (error) {
      console.error('Erreur modification date:', error);
      Alert.alert('Erreur', 'Impossible de modifier la date');
    }
  };

  const handleDelete = (entry) => {
    Alert.alert(
      'Confirmer la suppression',
      'Supprimer cette entrée ?',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
          onPress: async () => {
            try {
              await entryService.delete(entry.id);
              requestReschedule();
              refreshFavoritesWidget();
              loadData();
              showToast('Entrée supprimée');
            } catch (error) {
              Alert.alert('Erreur', 'Impossible de supprimer l\'entrée');
            }
          },
          style: 'destructive'
        }
      ]
    );
  };

  const formatDisplayDate = (dateString) => {
    const date = new Date(dateString);
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    if (date.toDateString() === today.toDateString()) {
      return "Aujourd'hui";
    } else if (date.toDateString() === yesterday.toDateString()) {
      return 'Hier';
    } else {
      return date.toLocaleDateString('fr-FR', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric'
      });
    }
  };

  const dueDateInfo = computeDueDateInfo(actionData, entries[0]);

  // Carte de statut : où en est l'action, et le bouton pour l'enregistrer
  const renderStatusCard = () => {
    const lastEntry = entries[0];
    let palette = statusColors.neutral;
    let title = lastEntry ? `Fait ${formatRelativeDate(lastEntry.created_at).toLowerCase()}` : 'Jamais fait';
    let subtitle = 'Aucun rappel';

    if (dueDateInfo) {
      const { dueDate, daysUntilDue, status } = dueDateInfo;
      palette = statusColors[status];
      title = daysUntilDue < 0
        ? `En retard de ${formatDayCount(-daysUntilDue)}`
        : daysUntilDue === 0
          ? "À faire aujourd'hui"
          : `Dans ${formatDayCount(daysUntilDue)}`;
      const dueDateStr = dueDate.toLocaleDateString('fr-FR', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });
      subtitle = lastEntry
        ? `Échéance le ${dueDateStr} · ${formatRelativeDate(lastEntry.created_at).toLowerCase()}`
        : `Échéance le ${dueDateStr}`;
    }

    const isUrgent = dueDateInfo && dueDateInfo.status !== 'ok';

    return (
      <View
        style={[
          styles.statusCard,
          isUrgent && { backgroundColor: palette.tint, borderColor: palette.main + '55' },
        ]}
      >
        <View style={styles.statusText}>
          <Text style={[styles.statusTitle, { color: dueDateInfo ? palette.text : colors.textPrimary }]}>
            {title}
          </Text>
          <Text style={styles.statusSubtitle}>{subtitle}</Text>
        </View>
        <TouchableOpacity
          style={[styles.doneButton, { backgroundColor: isUrgent ? palette.main : colors.primary }]}
          onPress={() => handleRecord()}
          onLongPress={handleRecordLongPress}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel={`Enregistrer ${actionData?.name ?? actionName}`}
          accessibilityHint="Appui long pour choisir la date"
        >
          <Ionicons name="checkmark" size={20} color={colors.textInverse} />
          <Text style={styles.doneButtonText}>Fait</Text>
        </TouchableOpacity>
      </View>
    );
  };

  // Réglages visibles : chaque ligne montre son état actuel
  const renderSettings = () => {
    if (!actionData) return null;
    const isFavorite = actionData.is_favorite === 1;
    const isConfigurable = actionData.is_configurable === 1;
    const { everyLabel } = computeReminder(actionData, entries[0]);

    return (
      <View style={styles.settingsGroup}>
        <View style={[styles.settingRow, styles.settingRowBorder]}>
          <Ionicons
            name={isFavorite ? 'star' : 'star-outline'}
            size={20}
            color={isFavorite ? colors.warning : colors.textMuted}
          />
          <Text style={styles.settingLabel}>Favori</Text>
          <Switch
            value={isFavorite}
            onValueChange={handleToggleFavorite}
            trackColor={{ false: colors.warmGray300, true: colors.primary }}
            thumbColor={colors.surface}
            accessibilityLabel="Favori"
          />
        </View>
        <TouchableOpacity
          style={[styles.settingRow, isConfigurable && styles.settingRowBorder]}
          onPress={() => setShowReminder(true)}
          activeOpacity={0.6}
          accessibilityRole="button"
          accessibilityLabel={`Rappel : ${everyLabel || 'aucun'}`}
        >
          <Ionicons name="notifications-outline" size={20} color={colors.primary} />
          <Text style={styles.settingLabel}>Rappel</Text>
          <Text style={styles.settingValue} numberOfLines={1}>{everyLabel || 'Aucun'}</Text>
          <Ionicons name="chevron-forward" size={18} color={colors.warmGray400} />
        </TouchableOpacity>
        {isConfigurable && (
          <TouchableOpacity
            style={styles.settingRow}
            onPress={() => navigation.navigate('ConfigureAction', {
              actionId,
              actionName: actionData.name,
            })}
            activeOpacity={0.6}
            accessibilityRole="button"
          >
            <Ionicons name="options-outline" size={20} color={colors.primary} />
            <Text style={styles.settingLabel}>Champs</Text>
            <Text style={styles.settingValue}>
              {fields.length === 0 ? 'Aucun' : `${fields.length} ${fields.length > 1 ? 'champs' : 'champ'}`}
            </Text>
            <Ionicons name="chevron-forward" size={18} color={colors.warmGray400} />
          </TouchableOpacity>
        )}
      </View>
    );
  };

  const listHeader = (
    <>
      {renderStatusCard()}
      {renderSettings()}
      {totalCount > 0 && (
        <Text style={styles.sectionLabel}>Historique · {totalCount}</Text>
      )}
    </>
  );

  const renderEntry = ({ item, index }) => {
    const isConfigurable = item.is_configurable === 1;
    const nextEntry = index < entries.length - 1 ? entries[index + 1] : null;
    const isLatest = index === 0;
    const fieldRows = getEntryRows(fields, parseFieldValues(item), isLatest);
    // La dernière entrée chargée n'est pas forcément la plus ancienne : tant
    // qu'une page reste à charger, le rail continue de descendre.
    const hasMoreBelow = nextEntry || entries.length < totalCount;

    return (
      <View style={styles.timelineRow}>
        {/* Rail : pastille alignée sur la date, trait qui descend vers l'entrée suivante */}
        <View style={styles.rail}>
          <View style={[styles.railDot, isLatest && styles.railDotLatest]} />
          {hasMoreBelow && <View style={styles.railLine} />}
        </View>

        <View style={styles.timelineContent}>
          <SwipeableRow
            onDelete={() => handleDelete(item)}
            onEdit={isConfigurable ? () => handleEditFields(item) : undefined}
          >
            <TouchableOpacity
              style={styles.entryCard}
              onPress={() => handleEditDate(item)}
              activeOpacity={0.7}
              accessibilityLabel={`Entrée du ${formatDisplayDate(item.created_at)}`}
              accessibilityHint="Modifier la date"
            >
              <Text style={styles.date}>{formatDisplayDate(item.created_at)}</Text>

              {item.notes && <Text style={styles.notes}>{item.notes}</Text>}

              {fieldRows.length > 0 && (
                <View style={styles.fieldsContainer}>
                  {fieldRows.map(({ name, value, pending }) => (
                    <View key={name} style={styles.fieldRow}>
                      <Text style={styles.fieldLabel} numberOfLines={1}>{name}</Text>
                      <Text
                        style={[styles.fieldValue, pending && styles.fieldValuePending]}
                        numberOfLines={1}
                      >
                        {pending ? 'La prochaine fois' : value}
                      </Text>
                    </View>
                  ))}
                </View>
              )}
            </TouchableOpacity>
          </SwipeableRow>

          {nextEntry && (
            <Text style={styles.elapsedText}>
              {formatElapsedBetween(item.created_at, nextEntry.created_at)}
            </Text>
          )}
        </View>
      </View>
    );
  };

  if (loading) {
    return <Loading message="Chargement de l'historique..." />;
  }

  return (
    <View style={styles.container}>
      <Header
        title={actionData?.name ?? actionName}
        subtitle={isArchived ? 'Action archivée' : null}
        onBack={() => navigation.goBack()}
        onMore={actionData ? () => setShowMenu(true) : null}
      />

      <FlatList
        ListHeaderComponent={listHeader}
        data={entries}
        renderItem={renderEntry}
        keyExtractor={(item) => item.id.toString()}
        contentContainerStyle={styles.list}
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[colors.primary]}
            tintColor={colors.primary}
          />
        }
        ListFooterComponent={
          loadingMore ? (
            <ActivityIndicator
              style={styles.footerLoader}
              color={colors.primary}
            />
          ) : null
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Ionicons name="file-tray-outline" size={64} color={colors.textMuted} />
            <Text style={styles.emptyText}>Aucune entrée</Text>
            <Text style={styles.emptySubtext}>
              Touchez « Fait » pour enregistrer la première
            </Text>
          </View>
        }
      />

      {showDatePicker && Platform.OS === 'ios' && (
        <Pressable style={styles.overlay} onPress={() => setShowDatePicker(false)}>
          <View style={styles.datePickerContainer}>
            <View style={styles.datePickerHeader}>
              <TouchableOpacity onPress={() => setShowDatePicker(false)}>
                <Text style={styles.datePickerCancel}>Annuler</Text>
              </TouchableOpacity>
              <Text style={styles.datePickerTitle}>
                {pickerMode === 'record' ? 'Fait le…' : 'Modifier la date'}
              </Text>
              <TouchableOpacity onPress={() => confirmPickedDate(tempDate)}>
                <Text style={styles.datePickerConfirm}>Confirmer</Text>
              </TouchableOpacity>
            </View>
            <DateTimePicker
              value={tempDate}
              mode="date"
              display="spinner"
              onValueChange={handleDateValueChange}
              onDismiss={handleDatePickerDismiss}
            />
          </View>
        </Pressable>
      )}

      {Platform.OS === 'android' && showDatePicker && (
        <DateTimePicker
          value={tempDate}
          mode="date"
          display="default"
          onValueChange={handleDateValueChange}
          onDismiss={handleDatePickerDismiss}
        />
      )}

      <ActionSheet
        visible={showMenu}
        title={actionData?.name}
        options={menuOptions}
        onClose={() => setShowMenu(false)}
      />

      <ReminderEditorModal
        visible={showReminder}
        action={actionData}
        onClose={() => setShowReminder(false)}
        onSaved={() => {
          emitActionsChanged();
          loadData();
        }}
      />

      <Modal
        visible={renameValue !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setRenameValue(null)}
      >
        <Pressable style={styles.centeredOverlay} onPress={() => setRenameValue(null)}>
          <View style={styles.renameCard} onStartShouldSetResponder={() => true}>
            <Text style={styles.renameTitle}>Renommer l'action</Text>
            <TextInput
              ref={renameInputRef}
              style={styles.renameInput}
              value={renameValue ?? ''}
              onChangeText={setRenameValue}
              selectTextOnFocus
              onSubmitEditing={handleRenameConfirm}
              returnKeyType="done"
            />
            <View style={styles.renameButtons}>
              <TouchableOpacity
                style={[styles.renameButton, styles.renameButtonCancel]}
                onPress={() => setRenameValue(null)}
              >
                <Text style={[styles.renameButtonText, { color: colors.textSecondary }]}>Annuler</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.renameButton, styles.renameButtonPrimary]}
                onPress={handleRenameConfirm}
              >
                <Text style={styles.renameButtonText}>Renommer</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Pressable>
      </Modal>

      {deleteModal}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  statusCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.sm,
    paddingVertical: spacing.md + 2,
    paddingLeft: spacing.lg,
    paddingRight: spacing.md,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  statusText: {
    flex: 1,
  },
  statusTitle: {
    fontSize: typography.sizes.md,
    fontWeight: typography.weights.bold,
  },
  statusSubtitle: {
    marginTop: 2,
    fontSize: typography.sizes.sm,
    color: colors.textSecondary,
  },
  doneButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: touchTargets.comfortable,
    paddingHorizontal: spacing.lg,
    borderRadius: touchTargets.comfortable / 2,
  },
  doneButtonText: {
    fontSize: typography.sizes.md,
    fontWeight: typography.weights.bold,
    color: colors.textInverse,
  },
  settingsGroup: {
    marginTop: spacing.md,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 52,
    paddingHorizontal: spacing.md + 2,
  },
  settingRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  settingLabel: {
    flex: 1,
    fontSize: typography.sizes.md,
    fontWeight: typography.weights.semibold,
    color: colors.textPrimary,
  },
  settingValue: {
    flexShrink: 1,
    fontSize: typography.sizes.sm + 1,
    color: colors.textSecondary,
  },
  sectionLabel: {
    marginTop: spacing.xl,
    marginBottom: spacing.sm,
    fontSize: typography.sizes.sm,
    fontWeight: typography.weights.bold,
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  centeredOverlay: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'center',
    padding: spacing.xl,
  },
  renameCard: {
    backgroundColor: colors.surface,
    padding: spacing.xl,
    borderRadius: borderRadius.xl,
    ...shadows.lg,
  },
  renameTitle: {
    fontSize: typography.sizes.lg,
    fontWeight: typography.weights.bold,
    color: colors.textPrimary,
    marginBottom: spacing.lg,
  },
  renameInput: {
    borderWidth: 2,
    borderColor: colors.border,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    fontSize: typography.sizes.md,
    marginBottom: spacing.md,
    backgroundColor: colors.warmGray50,
    color: colors.textPrimary,
  },
  renameButtons: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  renameButton: {
    flex: 1,
    padding: spacing.lg,
    borderRadius: borderRadius.lg,
    alignItems: 'center',
  },
  renameButtonCancel: {
    backgroundColor: colors.warmGray100,
  },
  renameButtonPrimary: {
    backgroundColor: colors.primary,
  },
  renameButtonText: {
    color: colors.textInverse,
    fontSize: typography.sizes.md,
    fontWeight: typography.weights.bold,
  },
  list: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xs,
    paddingBottom: spacing.huge,
  },
  timelineRow: {
    flexDirection: 'row',
  },
  rail: {
    width: 20,
    alignItems: 'center',
  },
  railDot: {
    width: 9,
    height: 9,
    borderRadius: borderRadius.full,
    backgroundColor: colors.warmGray300,
    marginTop: spacing.lg + 2,
  },
  // L'entrée la plus récente porte la couleur primaire pour ancrer le regard en haut
  railDotLatest: {
    width: 13,
    height: 13,
    backgroundColor: colors.primary,
    marginTop: spacing.lg,
  },
  railLine: {
    flex: 1,
    width: 2,
    backgroundColor: colors.warmGray200,
    marginTop: spacing.xs,
  },
  timelineContent: {
    flex: 1,
    paddingLeft: spacing.md,
  },
  entryCard: {
    backgroundColor: colors.surface,
    padding: spacing.lg,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  date: {
    fontSize: typography.sizes.md,
    fontWeight: typography.weights.semibold,
    color: colors.textPrimary,
  },
  notes: {
    fontSize: typography.sizes.sm,
    color: colors.warmGray600,
    marginTop: spacing.sm,
    fontStyle: 'italic',
  },
  fieldsContainer: {
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
  },
  fieldRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
    paddingVertical: spacing.xs,
  },
  fieldLabel: {
    fontSize: typography.sizes.sm,
    fontWeight: typography.weights.medium,
    color: colors.textSecondary,
  },
  fieldValue: {
    fontSize: typography.sizes.md,
    fontWeight: typography.weights.semibold,
    color: colors.textPrimary,
  },
  fieldValuePending: {
    fontSize: typography.sizes.sm,
    fontWeight: typography.weights.regular,
    color: colors.textMuted,
  },
  elapsedText: {
    fontSize: typography.sizes.xs,
    color: colors.textMuted,
    paddingVertical: spacing.sm,
  },
  footerLoader: {
    paddingVertical: spacing.lg,
  },
  emptyContainer: {
    alignItems: 'center',
    paddingTop: spacing.huge,
    paddingHorizontal: spacing.xl,
  },
  emptyText: {
    textAlign: 'center',
    color: colors.textPrimary,
    fontSize: typography.sizes.lg,
    fontWeight: typography.weights.semibold,
    marginBottom: spacing.sm,
  },
  emptySubtext: {
    textAlign: 'center',
    color: colors.textMuted,
    fontSize: typography.sizes.md,
  },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.overlay,
    justifyContent: 'flex-end',
    zIndex: 1000,
  },
  datePickerContainer: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: borderRadius.xxl,
    borderTopRightRadius: borderRadius.xxl,
    ...shadows.lg,
  },
  datePickerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  datePickerTitle: {
    fontSize: typography.sizes.md,
    fontWeight: typography.weights.semibold,
    color: colors.textPrimary,
  },
  datePickerCancel: {
    fontSize: typography.sizes.md,
    color: colors.textMuted,
  },
  datePickerConfirm: {
    fontSize: typography.sizes.md,
    fontWeight: typography.weights.semibold,
    color: colors.primary,
  },
});
