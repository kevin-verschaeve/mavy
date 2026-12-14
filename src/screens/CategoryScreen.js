import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SectionList,
  TextInput,
  TouchableOpacity,
  Alert,
  Pressable,
  Modal,
  ScrollView,
  Platform
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { actionService } from '../services/actionService';
import { entryService } from '../services/entryService';
import ActionButton, { computeReminder } from '../components/ActionButton';
import ActionSheet from '../components/ActionSheet';
import Header from '../components/Header';
import { useToast } from '../components/Toast';
import Loading from '../components/Loading';
import SearchBar from '../components/SearchBar';
import { toISODate, parseISODate, DEFAULT_WARN_DAYS } from '../utils/dateUtils';
import { colors, gradients, spacing, typography, borderRadius, touchTargets, shadows } from '../constants/theme';
import { requestReschedule } from '../services/notificationService';
import { recordEntry as recordQuickEntry } from '../services/quickRecordService';
import { refreshFavoritesWidget } from '../widget/refreshFavoritesWidget';

const INTERVAL_PRESETS = [
  { label: '1 mois', days: 30 },
  { label: '3 mois', days: 90 },
  { label: '6 mois', days: 180 },
  { label: '1 an', days: 365 },
  { label: 'Autre', days: 'custom' },
];

const WARN_PRESETS = [
  { label: '1 sem.', days: 7 },
  { label: '2 sem.', days: 14 },
  { label: '1 mois', days: 30 },
  { label: '2 mois', days: 60 },
];

const REMINDER_MODES = [
  { key: 'none', label: 'Aucun' },
  { key: 'periodic', label: 'Périodique' },
  { key: 'fixed', label: 'Date fixe' },
];

function getFinalIntervalDays(reminderDays, customDays) {
  if (reminderDays === null) return null;
  if (reminderDays === 'custom') return parseInt(customDays) || null;
  return reminderDays;
}

function formatFullDate(date) {
  return date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
}

function ReminderPicker({
  mode,
  onModeChange,
  intervalDays,
  onIntervalChange,
  customDays,
  onCustomDaysChange,
  warnDays,
  onWarnDaysChange,
  fixedDate,
  onFixedDatePress,
}) {
  return (
    <View style={styles.reminderSection}>
      <Text style={styles.reminderSectionTitle}>Rappel (optionnel)</Text>

      <View style={styles.presetRow}>
        {REMINDER_MODES.map((m) => (
          <TouchableOpacity
            key={m.key}
            style={[styles.presetChip, mode === m.key && styles.presetChipSelected]}
            onPress={() => onModeChange(m.key)}
          >
            <Text style={[styles.presetChipText, mode === m.key && styles.presetChipTextSelected]}>
              {m.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {mode === 'periodic' && (
        <>
          <Text style={styles.warnLabel}>Tous les :</Text>
          <View style={styles.presetRow}>
            {INTERVAL_PRESETS.map((preset) => (
              <TouchableOpacity
                key={String(preset.days)}
                style={[styles.presetChip, intervalDays === preset.days && styles.presetChipSelected]}
                onPress={() => onIntervalChange(preset.days)}
              >
                <Text style={[styles.presetChipText, intervalDays === preset.days && styles.presetChipTextSelected]}>
                  {preset.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {intervalDays === 'custom' && (
            <View style={styles.customInputRow}>
              <TextInput
                style={[styles.input, styles.customInput]}
                placeholder="Nombre de jours"
                placeholderTextColor={colors.textMuted}
                keyboardType="numeric"
                value={customDays}
                onChangeText={onCustomDaysChange}
              />
              <Text style={styles.customInputUnit}>jours</Text>
            </View>
          )}
        </>
      )}

      {mode === 'fixed' && (
        <TouchableOpacity style={styles.datePickerButton} onPress={onFixedDatePress}>
          <Ionicons name="calendar-outline" size={20} color={colors.primary} />
          <Text style={styles.datePickerButtonText}>
            {fixedDate ? formatFullDate(fixedDate) : 'Choisir une date'}
          </Text>
        </TouchableOpacity>
      )}

      {mode !== 'none' && (
        <>
          <Text style={styles.warnLabel}>Prévenir avant :</Text>
          <View style={styles.presetRow}>
            {WARN_PRESETS.map((preset) => (
              <TouchableOpacity
                key={preset.days}
                style={[styles.presetChip, warnDays === preset.days && styles.presetChipSelected]}
                onPress={() => onWarnDaysChange(preset.days)}
              >
                <Text style={[styles.presetChipText, warnDays === preset.days && styles.presetChipTextSelected]}>
                  {preset.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </>
      )}
    </View>
  );
}

export default function CategoryScreen({ route, navigation }) {
  // `archived` : catégorie ouverte depuis l'écran « Archives », pour consultation
  const { categoryId, categoryName, archived = false } = route.params;
  const [actions, setActions] = useState([]);
  const [lastEntries, setLastEntries] = useState({});
  const [showAddForm, setShowAddForm] = useState(false);
  const [newActionName, setNewActionName] = useState('');
  const [isConfigurable, setIsConfigurable] = useState(false);
  const [newReminderMode, setNewReminderMode] = useState('none');
  const [newReminderDays, setNewReminderDays] = useState(null);
  const [newWarnDays, setNewWarnDays] = useState(30);
  const [newCustomDays, setNewCustomDays] = useState('');
  const [newFixedDate, setNewFixedDate] = useState(null);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [renamingAction, setRenamingAction] = useState(null);
  const [renameValue, setRenameValue] = useState('');
  const [reminderAction, setReminderAction] = useState(null);
  const [reminderMode, setReminderMode] = useState('none');
  const [reminderDays, setReminderDays] = useState(null);
  const [reminderWarnDays, setReminderWarnDays] = useState(30);
  const [reminderCustomDays, setReminderCustomDays] = useState('');
  const [reminderFixedDate, setReminderFixedDate] = useState(null);
  const [menuAction, setMenuAction] = useState(null);
  // { action, entryCount } : action à supprimer qui a des entrées
  const [deletingAction, setDeletingAction] = useState(null);
  // 'new' = formulaire de création, 'edit' = modal de rappel,
  // 'entry' = date d'une entrée antidatée, null = fermé
  const [datePickerTarget, setDatePickerTarget] = useState(null);
  const [entryDateAction, setEntryDateAction] = useState(null);
  const [entryDate, setEntryDate] = useState(new Date());
  const renameInputRef = useRef(null);

  const { showToast } = useToast();

  useEffect(() => {
    loadActions();
  }, []);

  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => {
      loadActions();
    });
    return unsubscribe;
  }, [navigation]);

  const loadActions = async () => {
    try {
      // Les deux requêtes sont indépendantes : en parallèle, le chargement coûte
      // une latence réseau au lieu de deux.
      const [data, entries] = await Promise.all([
        actionService.getByCategory(categoryId),
        entryService.getLastEntriesByCategory(categoryId),
      ]);
      setActions(data);
      setLastEntries(entries);
    } catch (error) {
      Alert.alert('Erreur', 'Impossible de charger les actions');
    } finally {
      setLoading(false);
    }
  };

  const filteredActions = useMemo(() => {
    if (!searchQuery.trim()) return actions;
    const query = searchQuery.toLowerCase();
    return actions.filter(action =>
      action.name.toLowerCase().includes(query)
    );
  }, [actions, searchQuery]);

  // Les plus urgentes remontent en tête de liste. Tri stable : à urgence égale,
  // l'ordre renvoyé par la base est préservé.
  const sortedActions = useMemo(() => {
    const rank = { overdue: 0, warning: 1, ok: 2 };
    return filteredActions
      .map((action, index) => ({ action, index }))
      .sort((a, b) => {
        const rankA = rank[computeReminder(a.action, lastEntries[a.action.id]).status] ?? 3;
        const rankB = rank[computeReminder(b.action, lastEntries[b.action.id]).status] ?? 3;
        return rankA - rankB || a.index - b.index;
      })
      .map(({ action }) => action);
  }, [filteredActions, lastEntries]);

  // Statut de chaque action, calculé une fois pour le découpage en sections
  // et le résumé de l'en-tête.
  const statusById = useMemo(() => {
    const map = {};
    for (const action of actions) {
      map[action.id] = computeReminder(action, lastEntries[action.id]).status;
    }
    return map;
  }, [actions, lastEntries]);

  const isUrgent = (action) => {
    const status = statusById[action.id];
    return status === 'overdue' || status === 'warning';
  };

  // « À faire » (en retard ou bientôt) puis « À jour ». Sans action urgente,
  // une seule section sans titre : la liste reste simple.
  const sections = useMemo(() => {
    const urgent = sortedActions.filter(isUrgent);
    const calm = sortedActions.filter((a) => !isUrgent(a));
    // Liste vide : aucune section, pour que ListEmptyComponent s'affiche
    if (urgent.length === 0) return calm.length ? [{ key: 'all', title: null, data: calm }] : [];
    return [
      { key: 'urgent', title: 'À faire', urgent: true, data: urgent },
      { key: 'calm', title: 'À jour', data: calm },
    ].filter((section) => section.data.length > 0);
  }, [sortedActions, statusById]);

  const overdueCount = actions.filter((a) => statusById[a.id] === 'overdue').length;
  const headerMeta = (
    <Text style={styles.headerMeta}>
      {actions.length} {actions.length > 1 ? 'actions' : 'action'}
      {overdueCount > 0 && (
        <Text style={styles.headerMetaAlert}> · {overdueCount} en retard</Text>
      )}
    </Text>
  );

  const resetAddForm = () => {
    setNewActionName('');
    setIsConfigurable(false);
    setNewReminderMode('none');
    setNewReminderDays(null);
    setNewWarnDays(30);
    setNewCustomDays('');
    setNewFixedDate(null);
  };

  const handleAddAction = async () => {
    if (!newActionName.trim()) {
      Alert.alert('Erreur', 'Veuillez entrer un nom d\'action');
      return;
    }

    if (newReminderMode === 'fixed' && !newFixedDate) {
      Alert.alert('Erreur', 'Veuillez choisir une date de rappel');
      return;
    }

    const finalIntervalDays = newReminderMode === 'periodic'
      ? getFinalIntervalDays(newReminderDays, newCustomDays)
      : null;
    const finalDate = newReminderMode === 'fixed' ? toISODate(newFixedDate) : null;
    const finalWarnDays = (finalIntervalDays || finalDate) ? newWarnDays : null;

    try {
      const actionId = await actionService.create(
        categoryId,
        newActionName.trim(),
        isConfigurable,
        finalIntervalDays,
        finalWarnDays,
        finalDate
      );
      const actionName = newActionName.trim();
      resetAddForm();
      setShowAddForm(false);

      if (isConfigurable) {
        navigation.navigate('ConfigureAction', { actionId, actionName });
      }

      loadActions();
      showToast('Action créée');
    } catch (error) {
      Alert.alert('Erreur', 'Impossible de créer l\'action');
    }
  };

  // `date` absente = aujourd'hui (la base applique son défaut `DATE('now')`).
  const recordEntry = async (action, date = null) => {
    const dateOnly = date ? toISODate(date) : null;
    try {
      await recordQuickEntry(action, dateOnly, date);
      showToast(`"${action.name}" enregistré`);
      loadActions();
    } catch (error) {
      Alert.alert('Erreur', 'Impossible d\'enregistrer l\'entrée');
    }
  };

  const handleActionPress = (action) => {
    if (action.is_configurable === 1) {
      navigation.navigate('AddEntry', { action });
      return;
    }
    recordEntry(action);
  };

  // Appui long sur le bouton ✓ : choisir la date plutôt que d'enregistrer
  // aujourd'hui puis aller la corriger dans l'historique.
  const handleRecordLongPress = (action) => {
    if (action.is_configurable === 1) {
      navigation.navigate('AddEntry', { action });
      return;
    }
    setEntryDateAction(action);
    setEntryDate(new Date());
    setDatePickerTarget('entry');
  };

  const handleHistoryPress = (action) => {
    navigation.navigate('ActionHistory', {
      actionId: action.id,
      actionName: action.name
    });
  };

  const handleConfigureAction = (action) => {
    navigation.navigate('ConfigureAction', {
      actionId: action.id,
      actionName: action.name
    });
  };

  const menuOptions = useMemo(() => {
    if (!menuAction) return [];

    const options = [
      { label: 'Renommer', icon: 'create-outline', onPress: () => handleRenameAction(menuAction) },
      { label: 'Rappel', icon: 'notifications-outline', onPress: () => handleOpenReminderModal(menuAction) },
      {
        label: menuAction.is_favorite === 1 ? 'Retirer des favoris' : 'Ajouter aux favoris',
        icon: menuAction.is_favorite === 1 ? 'star' : 'star-outline',
        onPress: () => handleToggleFavorite(menuAction),
      },
    ];

    if (menuAction.is_configurable === 1) {
      options.push({
        label: 'Configurer les champs',
        icon: 'options-outline',
        onPress: () => handleConfigureAction(menuAction),
      });
    }

    options.push({
      label: 'Archiver',
      icon: 'archive-outline',
      onPress: () => handleArchiveAction(menuAction),
    });

    options.push({
      label: 'Supprimer',
      icon: 'trash-outline',
      destructive: true,
      onPress: () => handleDeleteAction(menuAction),
    });

    return options;
  }, [menuAction]);

  const handleToggleFavorite = async (action) => {
    const makeFavorite = action.is_favorite !== 1;
    try {
      await actionService.setFavorite(action.id, makeFavorite);
      refreshFavoritesWidget();
      showToast(makeFavorite ? `"${action.name}" ajouté aux favoris` : `"${action.name}" retiré des favoris`);
      loadActions();
    } catch (error) {
      Alert.alert('Erreur', 'Impossible de modifier les favoris');
    }
  };

  // Archiver est réversible : pas de confirmation, la restauration se fait
  // depuis l'écran « Archives ». L'historique est conservé.
  const handleArchiveAction = async (action) => {
    try {
      await actionService.archive(action.id);
      requestReschedule();
      refreshFavoritesWidget();
      loadActions();
      showToast(`"${action.name}" archivée`);
    } catch (error) {
      Alert.alert('Erreur', 'Impossible d\'archiver l\'action');
    }
  };

  const handleRenameAction = (action) => {
    setRenameValue(action.name);
    setRenamingAction(action);
    setTimeout(() => renameInputRef.current?.focus(), 100);
  };

  const handleRenameConfirm = async () => {
    if (!renameValue.trim()) {
      Alert.alert('Erreur', 'Le nom ne peut pas être vide');
      return;
    }
    try {
      await actionService.update(renamingAction.id, renameValue.trim());
      setRenamingAction(null);
      loadActions();
      showToast('Action renommée');
    } catch (error) {
      Alert.alert('Erreur', 'Impossible de renommer l\'action');
    }
  };

  const handleOpenReminderModal = (action) => {
    const presetDayValues = INTERVAL_PRESETS.map(p => p.days).filter(d => d !== 'custom');
    const existingDays = action.reminder_interval_days ? Number(action.reminder_interval_days) : null;
    const isPreset = existingDays !== null && presetDayValues.includes(existingDays);

    setReminderAction(action);

    if (action.reminder_date) {
      setReminderMode('fixed');
      setReminderFixedDate(parseISODate(action.reminder_date));
      setReminderDays(null);
      setReminderCustomDays('');
    } else if (existingDays !== null) {
      setReminderMode('periodic');
      setReminderFixedDate(null);
      setReminderDays(isPreset ? existingDays : 'custom');
      setReminderCustomDays(isPreset ? '' : String(existingDays));
    } else {
      setReminderMode('none');
      setReminderFixedDate(null);
      setReminderDays(null);
      setReminderCustomDays('');
    }

    setReminderWarnDays(action.reminder_warn_days ? Number(action.reminder_warn_days) : DEFAULT_WARN_DAYS);
  };

  const handleSaveReminder = async () => {
    if (reminderMode === 'fixed' && !reminderFixedDate) {
      Alert.alert('Erreur', 'Veuillez choisir une date de rappel');
      return;
    }

    const finalIntervalDays = reminderMode === 'periodic'
      ? getFinalIntervalDays(reminderDays, reminderCustomDays)
      : null;
    const finalDate = reminderMode === 'fixed' ? toISODate(reminderFixedDate) : null;
    const finalWarnDays = (finalIntervalDays || finalDate) ? reminderWarnDays : null;

    try {
      await actionService.updateReminder(reminderAction.id, finalIntervalDays, finalWarnDays, finalDate);
      requestReschedule();
      setReminderAction(null);
      loadActions();
      showToast(finalIntervalDays || finalDate ? 'Rappel configuré' : 'Rappel supprimé');
    } catch (error) {
      Alert.alert('Erreur', 'Impossible de configurer le rappel');
    }
  };

  const handleDateValueChange = (event, selectedDate) => {
    const target = datePickerTarget;
    if (Platform.OS === 'android') {
      setDatePickerTarget(null);
    }
    if (!selectedDate) return;
    if (target === 'new') {
      setNewFixedDate(selectedDate);
    } else if (target === 'entry') {
      setEntryDate(selectedDate);
      // Android n'a pas d'étape de confirmation : la sélection vaut validation
      if (Platform.OS === 'android') {
        confirmEntryDate(selectedDate);
      }
    } else {
      setReminderFixedDate(selectedDate);
    }
  };

  const confirmEntryDate = (date) => {
    const action = entryDateAction;
    setDatePickerTarget(null);
    setEntryDateAction(null);
    if (action) recordEntry(action, date);
  };

  const handleDatePickerDismiss = () => {
    setDatePickerTarget(null);
    setEntryDateAction(null);
  };

  const deleteAction = async (action) => {
    try {
      await actionService.delete(action.id);
      requestReschedule();
      loadActions();
      showToast('Action supprimée');
    } catch (error) {
      Alert.alert('Erreur', 'Impossible de supprimer l\'action');
    }
  };

  // Sans entrée, une simple confirmation suffit. Avec des entrées, on affiche
  // une modale plus appuyée : leur perte est définitive.
  const handleDeleteAction = async (action) => {
    let entryCount;
    try {
      entryCount = await entryService.countByAction(action.id);
    } catch (error) {
      Alert.alert('Erreur', 'Impossible de vérifier les entrées de l\'action');
      return;
    }

    if (entryCount > 0) {
      setDeletingAction({ action, entryCount });
      return;
    }

    Alert.alert(
      'Confirmer la suppression',
      `Supprimer "${action.name}" ?`,
      [
        { text: 'Annuler', style: 'cancel' },
        { text: 'Supprimer', onPress: () => deleteAction(action), style: 'destructive' }
      ]
    );
  };

  const handleConfirmDeleteWithEntries = () => {
    const action = deletingAction?.action;
    setDeletingAction(null);
    if (action) deleteAction(action);
  };

  const handleOutsidePress = () => {
    if (showAddForm) {
      setShowAddForm(false);
    }
  };

  const renderAction = ({ item }) => (
    <ActionButton
      action={item}
      lastEntry={lastEntries[item.id]}
      onPress={() => handleActionPress(item)}
      onRecordLongPress={() => handleRecordLongPress(item)}
      onHistoryPress={() => handleHistoryPress(item)}
      onLongPress={() => setMenuAction(item)}
    />
  );

  // Le même picker sert trois usages : rappel du formulaire de création, rappel
  // de la modal d'édition, et date d'une entrée antidatée.
  const datePickerValue = (datePickerTarget === 'new'
    ? newFixedDate
    : datePickerTarget === 'entry'
      ? entryDate
      : reminderFixedDate) || new Date();

  if (loading) {
    return <Loading message="Chargement des actions..." />;
  }

  return (
    <View style={styles.container}>
      <Header
        title={categoryName}
        subtitle={archived ? 'Catégorie archivée' : null}
        meta={headerMeta}
        onBack={() => navigation.goBack()}
        onAdd={() => setShowAddForm(!showAddForm)}
        addOpen={showAddForm}
      />

      <SearchBar
        value={searchQuery}
        onChangeText={setSearchQuery}
        placeholder="Rechercher une action..."
      />

      {showAddForm && (
        <Pressable style={styles.overlay} onPress={() => { setShowAddForm(false); resetAddForm(); }}>
          <ScrollView
            style={styles.addFormScroll}
            contentContainerStyle={styles.addFormScrollContent}
            onStartShouldSetResponder={() => true}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.addForm} onStartShouldSetResponder={() => true}>
              <Text style={styles.formTitle}>Nouvelle action</Text>
              <TextInput
                style={styles.input}
                placeholder="Nom de l'action (ex: Révision voiture)"
                placeholderTextColor={colors.textMuted}
                value={newActionName}
                onChangeText={setNewActionName}
                autoFocus
              />
              <TouchableOpacity
                style={styles.checkboxContainer}
                onPress={() => setIsConfigurable(!isConfigurable)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: isConfigurable }}
              >
                <View style={[styles.checkbox, isConfigurable && styles.checkboxChecked]}>
                  {isConfigurable && <Text style={styles.checkmark}>✓</Text>}
                </View>
                <Text style={styles.checkboxLabel}>Configurable (avec champs personnalisés)</Text>
              </TouchableOpacity>

              <ReminderPicker
                mode={newReminderMode}
                onModeChange={setNewReminderMode}
                intervalDays={newReminderDays}
                onIntervalChange={setNewReminderDays}
                customDays={newCustomDays}
                onCustomDaysChange={setNewCustomDays}
                warnDays={newWarnDays}
                onWarnDaysChange={setNewWarnDays}
                fixedDate={newFixedDate}
                onFixedDatePress={() => setDatePickerTarget('new')}
              />

              <TouchableOpacity style={styles.submitButton} onPress={handleAddAction}>
                <LinearGradient colors={gradients.primary} style={styles.submitButtonGradient}>
                  <Text style={styles.submitButtonText}>Créer</Text>
                </LinearGradient>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </Pressable>
      )}

      {/* Modal renommer */}
      <Modal
        visible={!!renamingAction}
        transparent
        animationType="fade"
        onRequestClose={() => setRenamingAction(null)}
      >
        <Pressable style={styles.centeredOverlay} onPress={() => setRenamingAction(null)}>
          <View style={[styles.addForm, { marginHorizontal: 0, width: '100%' }]} onStartShouldSetResponder={() => true}>
            <Text style={styles.formTitle}>Renommer l'action</Text>
            <TextInput
              ref={renameInputRef}
              style={styles.input}
              value={renameValue}
              onChangeText={setRenameValue}
              selectTextOnFocus
              onSubmitEditing={handleRenameConfirm}
              returnKeyType="done"
            />
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <TouchableOpacity
                style={[styles.submitButton, { flex: 1, backgroundColor: colors.warmGray100 }]}
                onPress={() => setRenamingAction(null)}
              >
                <View style={[styles.submitButtonGradient, { backgroundColor: colors.warmGray200 }]}>
                  <Text style={[styles.submitButtonText, { color: colors.textSecondary }]}>Annuler</Text>
                </View>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.submitButton, { flex: 1 }]} onPress={handleRenameConfirm}>
                <LinearGradient colors={gradients.primary} style={styles.submitButtonGradient}>
                  <Text style={styles.submitButtonText}>Renommer</Text>
                </LinearGradient>
              </TouchableOpacity>
            </View>
          </View>
        </Pressable>
      </Modal>

      {/* Modal rappel */}
      <Modal
        visible={!!reminderAction}
        transparent
        animationType="fade"
        onRequestClose={() => setReminderAction(null)}
      >
        <Pressable style={styles.centeredOverlay} onPress={() => setReminderAction(null)}>
          <View style={[styles.addForm, { marginHorizontal: 0, width: '100%' }]} onStartShouldSetResponder={() => true}>
            <Text style={styles.formTitle}>Rappel — {reminderAction?.name}</Text>

            <ReminderPicker
              mode={reminderMode}
              onModeChange={setReminderMode}
              intervalDays={reminderDays}
              onIntervalChange={setReminderDays}
              customDays={reminderCustomDays}
              onCustomDaysChange={setReminderCustomDays}
              warnDays={reminderWarnDays}
              onWarnDaysChange={setReminderWarnDays}
              fixedDate={reminderFixedDate}
              onFixedDatePress={() => setDatePickerTarget('edit')}
            />

            <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm }}>
              <TouchableOpacity
                style={[styles.submitButton, { flex: 1 }]}
                onPress={() => setReminderAction(null)}
              >
                <View style={[styles.submitButtonGradient, { backgroundColor: colors.warmGray200 }]}>
                  <Text style={[styles.submitButtonText, { color: colors.textSecondary }]}>Annuler</Text>
                </View>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.submitButton, { flex: 1 }]} onPress={handleSaveReminder}>
                <LinearGradient colors={gradients.primary} style={styles.submitButtonGradient}>
                  <Text style={styles.submitButtonText}>Enregistrer</Text>
                </LinearGradient>
              </TouchableOpacity>
            </View>
          </View>
        </Pressable>
      </Modal>

      {/* Modal suppression d'une action qui a des entrées */}
      <Modal
        visible={!!deletingAction}
        transparent
        animationType="fade"
        onRequestClose={() => setDeletingAction(null)}
      >
        <Pressable style={styles.centeredOverlay} onPress={() => setDeletingAction(null)}>
          <View style={[styles.addForm, styles.dangerModal]} onStartShouldSetResponder={() => true}>
            <View style={styles.dangerIconWrapper}>
              <Ionicons name="warning" size={32} color={colors.dangerDark} />
            </View>
            <Text style={styles.dangerTitle}>Supprimer « {deletingAction?.action.name} » ?</Text>
            <View style={styles.dangerNotice}>
              <Text style={styles.dangerNoticeText}>
                Cette action contient{' '}
                <Text style={styles.dangerNoticeStrong}>
                  {deletingAction?.entryCount} {deletingAction?.entryCount > 1 ? 'entrées' : 'entrée'}
                </Text>
                . {deletingAction?.entryCount > 1 ? 'Elles seront toutes supprimées' : 'Elle sera supprimée'} avec l'action.
              </Text>
              <Text style={[styles.dangerNoticeText, styles.dangerNoticeStrong, { marginTop: spacing.sm }]}>
                Cette opération est irréversible.
              </Text>
            </View>
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <TouchableOpacity
                style={[styles.submitButton, { flex: 1 }]}
                onPress={() => setDeletingAction(null)}
                accessibilityRole="button"
              >
                <View style={[styles.submitButtonGradient, { backgroundColor: colors.warmGray200 }]}>
                  <Text style={[styles.submitButtonText, { color: colors.textSecondary }]}>Annuler</Text>
                </View>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.submitButton, { flex: 1 }]}
                onPress={handleConfirmDeleteWithEntries}
                accessibilityRole="button"
                accessibilityLabel="Supprimer l'action et toutes ses entrées"
              >
                <View style={[styles.submitButtonGradient, { backgroundColor: colors.dangerDark }]}>
                  <Text style={styles.submitButtonText}>Tout supprimer</Text>
                </View>
              </TouchableOpacity>
            </View>
          </View>
        </Pressable>
      </Modal>

      <Pressable style={styles.listContainer} onPress={handleOutsidePress}>
        <SectionList
          sections={sections}
          renderItem={renderAction}
          keyExtractor={(item) => item.id.toString()}
          stickySectionHeadersEnabled={false}
          renderSectionHeader={({ section }) => section.title ? (
            <Text style={[styles.sectionTitle, section.urgent && styles.sectionTitleUrgent]}>
              {section.title}
            </Text>
          ) : null}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Ionicons name="list-outline" size={64} color={colors.textMuted} />
              <Text style={styles.emptyText}>
                {searchQuery
                  ? 'Aucune action trouvée'
                  : 'Aucune action dans cette catégorie'}
              </Text>
              <Text style={styles.emptySubtext}>
                {searchQuery
                  ? 'Essayez avec d\'autres termes'
                  : 'Appuyez sur + pour en créer une'}
              </Text>
            </View>
          }
        />
      </Pressable>

      {datePickerTarget && Platform.OS === 'ios' && (
        <Modal visible transparent animationType="fade" onRequestClose={handleDatePickerDismiss}>
          <Pressable style={styles.centeredOverlay} onPress={handleDatePickerDismiss}>
            <View style={styles.datePickerContainer} onStartShouldSetResponder={() => true}>
              <View style={styles.datePickerHeader}>
                <TouchableOpacity onPress={handleDatePickerDismiss}>
                  <Text style={styles.datePickerCancel}>Annuler</Text>
                </TouchableOpacity>
                <Text style={styles.datePickerTitle}>
                  {datePickerTarget === 'entry' ? "Date de l'entrée" : 'Date du rappel'}
                </Text>
                <TouchableOpacity
                  onPress={() => datePickerTarget === 'entry'
                    ? confirmEntryDate(entryDate)
                    : setDatePickerTarget(null)}
                >
                  <Text style={styles.datePickerConfirm}>Confirmer</Text>
                </TouchableOpacity>
              </View>
              <DateTimePicker
                value={datePickerValue}
                mode="date"
                display="spinner"
                onValueChange={handleDateValueChange}
                onDismiss={handleDatePickerDismiss}
              />
            </View>
          </Pressable>
        </Modal>
      )}

      {datePickerTarget && Platform.OS === 'android' && (
        <DateTimePicker
          value={datePickerValue}
          mode="date"
          display="default"
          onValueChange={handleDateValueChange}
          onDismiss={handleDatePickerDismiss}
        />
      )}

      <ActionSheet
        visible={!!menuAction}
        title={menuAction?.name}
        subtitle="Que voulez-vous faire ?"
        options={menuOptions}
        onClose={() => setMenuAction(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  listContainer: {
    flex: 1,
  },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.overlay,
    justifyContent: 'flex-start',
    paddingTop: spacing.huge + spacing.xxl,
    zIndex: 1000,
  },
  addFormScroll: {
    flexGrow: 0,
  },
  addFormScrollContent: {
    paddingBottom: spacing.lg,
  },
  centeredOverlay: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xl,
  },
  addForm: {
    backgroundColor: colors.surface,
    padding: spacing.xl,
    marginHorizontal: spacing.lg,
    borderRadius: borderRadius.xl,
    ...shadows.lg,
  },
  dangerModal: {
    marginHorizontal: 0,
    width: '100%',
    alignItems: 'stretch',
  },
  dangerIconWrapper: {
    alignSelf: 'center',
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.dangerLight,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  dangerTitle: {
    fontSize: typography.sizes.lg,
    fontWeight: typography.weights.bold,
    color: colors.textPrimary,
    textAlign: 'center',
    marginBottom: spacing.md,
  },
  dangerNotice: {
    backgroundColor: colors.dangerLight,
    borderLeftWidth: 4,
    borderLeftColor: colors.dangerDark,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    marginBottom: spacing.lg,
  },
  dangerNoticeText: {
    fontSize: typography.sizes.md,
    color: colors.textPrimary,
  },
  dangerNoticeStrong: {
    fontWeight: typography.weights.bold,
    color: colors.dangerDark,
  },
  formTitle: {
    fontSize: typography.sizes.lg,
    fontWeight: typography.weights.bold,
    color: colors.textPrimary,
    marginBottom: spacing.lg,
  },
  input: {
    borderWidth: 2,
    borderColor: colors.border,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    fontSize: typography.sizes.md,
    marginBottom: spacing.md,
    backgroundColor: colors.warmGray50,
    color: colors.textPrimary,
  },
  checkboxContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.lg,
    minHeight: touchTargets.minimum,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderWidth: 2,
    borderColor: colors.warmGray300,
    borderRadius: borderRadius.sm,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing.sm,
  },
  checkboxChecked: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  checkmark: {
    color: colors.textInverse,
    fontSize: typography.sizes.md,
    fontWeight: typography.weights.bold,
  },
  checkboxLabel: {
    fontSize: typography.sizes.md,
    color: colors.textSecondary,
    flex: 1,
  },
  submitButton: {
    borderRadius: borderRadius.lg,
    overflow: 'hidden',
    ...shadows.primary,
  },
  submitButtonGradient: {
    padding: spacing.lg,
    alignItems: 'center',
  },
  submitButtonText: {
    color: colors.textInverse,
    fontSize: typography.sizes.md,
    fontWeight: typography.weights.bold,
  },
  list: {
    paddingTop: spacing.xs,
    paddingBottom: spacing.huge,
  },
  headerMeta: {
    marginTop: 2,
    fontSize: typography.sizes.sm,
    color: colors.textSecondary,
  },
  headerMetaAlert: {
    color: colors.dangerDark,
    fontWeight: typography.weights.semibold,
  },
  sectionTitle: {
    marginTop: spacing.lg,
    marginBottom: spacing.xs,
    marginHorizontal: spacing.xl,
    fontSize: typography.sizes.sm,
    fontWeight: typography.weights.bold,
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  sectionTitleUrgent: {
    color: colors.dangerDark,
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
  // Reminder picker styles
  reminderSection: {
    marginBottom: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
  },
  reminderSectionTitle: {
    fontSize: typography.sizes.sm,
    fontWeight: typography.weights.semibold,
    color: colors.textSecondary,
    marginBottom: spacing.sm,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginBottom: spacing.sm,
  },
  presetChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.full,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.warmGray50,
  },
  presetChipSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  presetChipText: {
    fontSize: typography.sizes.sm,
    color: colors.textSecondary,
    fontWeight: typography.weights.medium,
  },
  presetChipTextSelected: {
    color: colors.textInverse,
    fontWeight: typography.weights.semibold,
  },
  customInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  customInput: {
    flex: 1,
    marginBottom: 0,
  },
  customInputUnit: {
    fontSize: typography.sizes.md,
    color: colors.textSecondary,
  },
  warnLabel: {
    fontSize: typography.sizes.sm,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
    fontWeight: typography.weights.medium,
  },
  datePickerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 2,
    borderColor: colors.border,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    marginBottom: spacing.sm,
    backgroundColor: colors.warmGray50,
    minHeight: touchTargets.minimum,
  },
  datePickerButtonText: {
    fontSize: typography.sizes.md,
    color: colors.textPrimary,
  },
  datePickerContainer: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.xxl,
    width: '100%',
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
