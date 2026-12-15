import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useToast } from './Toast';
import { actionService } from '../services/actionService';
import { requestReschedule } from '../services/notificationService';
import { toISODate, parseISODate, DEFAULT_WARN_DAYS } from '../utils/dateUtils';
import { colors, spacing, typography, borderRadius, touchTargets, shadows } from '../constants/theme';

/**
 * Réglage du rappel d'une action : le sélecteur (utilisé aussi par le
 * formulaire de création d'action) et la modale d'édition d'un rappel existant.
 */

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

export function getFinalIntervalDays(reminderDays, customDays) {
  if (reminderDays === null) return null;
  if (reminderDays === 'custom') return parseInt(customDays) || null;
  return reminderDays;
}

function formatFullDate(date) {
  return date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
}

export function ReminderPicker({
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


/**
 * Modale d'édition du rappel d'une action existante.
 * `onSaved` est appelé après l'enregistrement, pour recharger l'écran.
 */
export function ReminderEditorModal({ visible, action, onClose, onSaved }) {
  const { showToast } = useToast();
  const [mode, setMode] = useState('none');
  const [days, setDays] = useState(null);
  const [customDays, setCustomDays] = useState('');
  const [warnDays, setWarnDays] = useState(DEFAULT_WARN_DAYS);
  const [fixedDate, setFixedDate] = useState(null);
  const [showDatePicker, setShowDatePicker] = useState(false);

  // Repart de l'état enregistré à chaque ouverture
  useEffect(() => {
    if (!visible || !action) return;
    const presetDayValues = INTERVAL_PRESETS.map(p => p.days).filter(d => d !== 'custom');
    const existingDays = action.reminder_interval_days ? Number(action.reminder_interval_days) : null;
    const isPreset = existingDays !== null && presetDayValues.includes(existingDays);

    if (action.reminder_date) {
      setMode('fixed');
      setFixedDate(parseISODate(action.reminder_date));
      setDays(null);
      setCustomDays('');
    } else if (existingDays !== null) {
      setMode('periodic');
      setFixedDate(null);
      setDays(isPreset ? existingDays : 'custom');
      setCustomDays(isPreset ? '' : String(existingDays));
    } else {
      setMode('none');
      setFixedDate(null);
      setDays(null);
      setCustomDays('');
    }
    setWarnDays(action.reminder_warn_days ? Number(action.reminder_warn_days) : DEFAULT_WARN_DAYS);
    setShowDatePicker(false);
  }, [visible, action]);

  const handleSave = async () => {
    if (mode === 'fixed' && !fixedDate) {
      Alert.alert('Erreur', 'Veuillez choisir une date de rappel');
      return;
    }

    const finalIntervalDays = mode === 'periodic' ? getFinalIntervalDays(days, customDays) : null;
    const finalDate = mode === 'fixed' ? toISODate(fixedDate) : null;
    const finalWarnDays = (finalIntervalDays || finalDate) ? warnDays : null;

    try {
      await actionService.updateReminder(action.id, finalIntervalDays, finalWarnDays, finalDate);
      requestReschedule();
      onClose();
      onSaved?.();
      showToast?.(finalIntervalDays || finalDate ? 'Rappel configuré' : 'Rappel supprimé');
    } catch (error) {
      Alert.alert('Erreur', 'Impossible de configurer le rappel');
    }
  };

  const handleDateChange = (event, selectedDate) => {
    if (Platform.OS === 'android') setShowDatePicker(false);
    if (selectedDate) setFixedDate(selectedDate);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.overlay} onPress={onClose}>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.card} onStartShouldSetResponder={() => true}>
            <Text style={styles.cardTitle}>Rappel</Text>
            <Text style={styles.cardSubtitle} numberOfLines={1}>{action?.name}</Text>

            <ReminderPicker
              mode={mode}
              onModeChange={setMode}
              intervalDays={days}
              onIntervalChange={setDays}
              customDays={customDays}
              onCustomDaysChange={setCustomDays}
              warnDays={warnDays}
              onWarnDaysChange={setWarnDays}
              fixedDate={fixedDate}
              onFixedDatePress={() => setShowDatePicker(true)}
            />

            {/* iOS : sélecteur intégré à la carte, pour ne pas empiler deux modales */}
            {showDatePicker && Platform.OS === 'ios' && (
              <View style={styles.inlinePicker}>
                <DateTimePicker
                  value={fixedDate || new Date()}
                  mode="date"
                  display="spinner"
                  onValueChange={handleDateChange}
                />
                <TouchableOpacity onPress={() => setShowDatePicker(false)} style={styles.inlinePickerDone}>
                  <Text style={styles.inlinePickerDoneText}>OK</Text>
                </TouchableOpacity>
              </View>
            )}

            <View style={styles.buttons}>
              <TouchableOpacity style={[styles.button, styles.buttonCancel]} onPress={onClose}>
                <Text style={[styles.buttonText, { color: colors.textSecondary }]}>Annuler</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.button, styles.buttonPrimary]} onPress={handleSave}>
                <Text style={styles.buttonText}>Enregistrer</Text>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </Pressable>

      {showDatePicker && Platform.OS === 'android' && (
        <DateTimePicker
          value={fixedDate || new Date()}
          mode="date"
          display="default"
          onValueChange={handleDateChange}
          onDismiss={() => setShowDatePicker(false)}
        />
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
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
  overlay: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'center',
  },
  scroll: {
    flexGrow: 0,
  },
  scrollContent: {
    padding: spacing.xl,
  },
  card: {
    backgroundColor: colors.surface,
    padding: spacing.xl,
    borderRadius: borderRadius.xl,
    ...shadows.lg,
  },
  cardTitle: {
    fontSize: typography.sizes.xl,
    fontWeight: typography.weights.heavy,
    color: colors.textPrimary,
  },
  cardSubtitle: {
    marginTop: 2,
    marginBottom: spacing.md,
    fontSize: typography.sizes.sm,
    color: colors.textSecondary,
  },
  inlinePicker: {
    marginBottom: spacing.md,
  },
  inlinePickerDone: {
    alignSelf: 'flex-end',
    paddingHorizontal: spacing.md,
    minHeight: touchTargets.minimum,
    justifyContent: 'center',
  },
  inlinePickerDoneText: {
    fontSize: typography.sizes.md,
    fontWeight: typography.weights.semibold,
    color: colors.primary,
  },
  buttons: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm,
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
  buttonPrimary: {
    backgroundColor: colors.primary,
  },
  buttonText: {
    color: colors.textInverse,
    fontSize: typography.sizes.md,
    fontWeight: typography.weights.bold,
  },
});
