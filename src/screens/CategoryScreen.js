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
import SwipeableActionCard from '../components/SwipeableActionCard';
import { ReminderPicker, getFinalIntervalDays } from '../components/ReminderEditor';
import { useActionOperations } from '../hooks/useActionOperations';
import Header from '../components/Header';
import { useToast } from '../components/Toast';
import Loading from '../components/Loading';
import SearchBar from '../components/SearchBar';
import { toISODate } from '../utils/dateUtils';
import { onActionsChanged } from '../utils/dataEvents';
import { colors, gradients, spacing, typography, borderRadius, touchTargets, shadows } from '../constants/theme';
import { recordEntry as recordQuickEntry } from '../services/quickRecordService';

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
  // 'new' = rappel du formulaire de création, 'entry' = date d'une entrée
  // antidatée, null = fermé
  const [datePickerTarget, setDatePickerTarget] = useState(null);
  const [entryDateAction, setEntryDateAction] = useState(null);
  const [entryDate, setEntryDate] = useState(new Date());
  // Fonction de fermeture de la carte balayée ouverte : une seule à la fois
  const closeOpenCard = useRef(null);

  const { showToast } = useToast();
  const { toggleFavorite, archive, requestDelete, deleteModal } = useActionOperations();

  useEffect(() => {
    loadActions();
  }, []);

  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => {
      loadActions();
    });
    return unsubscribe;
  }, [navigation]);

  // Favori, archivage (et son « Annuler »), suppression : d'ici ou d'ailleurs
  useEffect(() => onActionsChanged(loadActions), []);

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

  // Une carte qui s'ouvre referme la précédente
  const handleCardOpen = (close) => {
    if (closeOpenCard.current && closeOpenCard.current !== close) closeOpenCard.current();
    closeOpenCard.current = close;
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

  const handleOutsidePress = () => {
    if (showAddForm) {
      setShowAddForm(false);
    }
  };

  // Balayage : vers la droite = favori, vers la gauche = archiver / supprimer.
  // Le reste (renommer, rappel, champs) vit sur la page de l'action.
  const renderAction = ({ item }) => (
    <SwipeableActionCard
      isFavorite={item.is_favorite === 1}
      onToggleFavorite={() => toggleFavorite(item)}
      onArchive={() => archive(item)}
      onDelete={() => requestDelete(item)}
      onOpen={handleCardOpen}
    >
      <ActionButton
        action={item}
        lastEntry={lastEntries[item.id]}
        onPress={() => handleActionPress(item)}
        onRecordLongPress={() => handleRecordLongPress(item)}
        onHistoryPress={() => handleHistoryPress(item)}
      />
    </SwipeableActionCard>
  );

  // Le même picker sert deux usages : rappel du formulaire de création et date
  // d'une entrée antidatée.
  const datePickerValue = (datePickerTarget === 'new' ? newFixedDate : entryDate) || new Date();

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

      <Pressable style={styles.listContainer} onPress={handleOutsidePress}>
        <SectionList
          sections={sections}
          renderItem={renderAction}
          keyExtractor={(item) => item.id.toString()}
          stickySectionHeadersEnabled={false}
          onScrollBeginDrag={() => closeOpenCard.current?.()}
          ListFooterComponent={sortedActions.length > 0 ? (
            <Text style={styles.gestureHint}>
              Glissez une action vers la droite pour la mettre en favori,
              vers la gauche pour l'archiver ou la supprimer.
            </Text>
          ) : null}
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

      {deleteModal}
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
  gestureHint: {
    marginTop: spacing.lg,
    marginHorizontal: spacing.xxl,
    fontSize: typography.sizes.xs + 1,
    lineHeight: 18,
    color: colors.textMuted,
    textAlign: 'center',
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
