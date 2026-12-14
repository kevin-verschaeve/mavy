import React from 'react';
import { TouchableOpacity, Text, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  formatRelativeDate,
  formatDayCount,
  formatShortDate,
  computeDueDate,
  MS_PER_DAY,
} from '../utils/dateUtils';
import { colors, statusColors, spacing, typography, borderRadius, touchTargets } from '../constants/theme';

function statusFromDaysUntilDue(daysUntilDue, warnDays) {
  if (daysUntilDue < 0) return 'overdue';
  if (daysUntilDue <= warnDays) return 'warning';
  return 'ok';
}

function formatDueLabel(daysUntilDue) {
  if (daysUntilDue < 0) return `En retard de ${formatDayCount(-daysUntilDue)}`;
  if (daysUntilDue === 0) return "À faire aujourd'hui";
  return `Dans ${formatDayCount(daysUntilDue)}`;
}

// Retourne { status, dueLabel, everyLabel } :
//   status    – 'overdue' | 'warning' | 'ok' | null (null = aucun rappel configuré)
//   dueLabel  – l'échéance ("Dans 3 semaines"), null si non calculable
//   everyLabel– la périodicité ("Tous les 3 mois") ou la date fixe, null si aucun rappel
export function computeReminder(action, lastEntry) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  // `computeDueDate` porte le calcul d'échéance, partagé avec la planification
  // des notifications : les cartes et les rappels doivent dire la même chose.
  const due = computeDueDate(action, lastEntry?.created_at);

  if (action.reminder_date) {
    // Rappel à date fixe consommé : plus rien à afficher
    if (!due) return { status: null, dueLabel: null, everyLabel: null };

    const daysUntilDue = Math.round((due.dueDate - today) / MS_PER_DAY);
    return {
      status: statusFromDaysUntilDue(daysUntilDue, due.warnDays),
      dueLabel: formatDueLabel(daysUntilDue),
      everyLabel: formatShortDate(due.dueDate),
    };
  }

  if (!action.reminder_interval_days) {
    return { status: null, dueLabel: null, everyLabel: null };
  }

  const everyLabel = `Tous les ${formatDayCount(Number(action.reminder_interval_days))}`;

  // Sans entrée, la périodicité est connue mais l'échéance ne l'est pas
  if (!due) {
    return { status: 'ok', dueLabel: null, everyLabel };
  }

  const daysUntilDue = Math.round((due.dueDate - today) / MS_PER_DAY);
  return {
    status: statusFromDaysUntilDue(daysUntilDue, due.warnDays),
    dueLabel: formatDueLabel(daysUntilDue),
    everyLabel,
  };
}

export default function ActionButton({ action, onPress, onRecordLongPress, onHistoryPress, onLongPress, lastEntry }) {
  const { status, dueLabel, everyLabel } = computeReminder(action, lastEntry);
  const palette = statusColors[status] || statusColors.neutral;
  const isConfigurable = action.is_configurable === 1;
  // Le bouton se colore seulement quand il y a quelque chose à faire
  const isUrgent = status === 'overdue' || status === 'warning';
  const lastLabel = formatRelativeDate(lastEntry?.created_at);

  return (
    <View style={styles.card}>
      {/* Zone principale : ouvre l'historique */}
      <TouchableOpacity
        style={styles.body}
        onPress={onHistoryPress}
        onLongPress={onLongPress}
        activeOpacity={0.6}
        accessibilityLabel={`${action.name}, ${lastLabel}${dueLabel ? `, ${dueLabel}` : ''}`}
        accessibilityRole="button"
        accessibilityHint="Ouvre l'historique. Appui long pour plus d'options"
      >
        <View style={styles.titleRow}>
          <Text style={styles.actionName} numberOfLines={1}>{action.name}</Text>
          {action.is_favorite === 1 && (
            <Ionicons name="star" size={14} color={colors.warning} />
          )}
          {isConfigurable && (
            <Ionicons name="options-outline" size={16} color={colors.textMuted} />
          )}
        </View>

        <View style={styles.metaRow}>
          {/* Pastille : la couleur porte l'urgence */}
          <View style={[styles.dot, { backgroundColor: palette.main }]} />
          {dueLabel && (
            <Text style={[styles.dueText, { color: palette.text }]} numberOfLines={1}>
              {dueLabel}
              <Text style={styles.metaText}> · </Text>
            </Text>
          )}
          <Text style={styles.metaText} numberOfLines={1}>{lastLabel}</Text>
        </View>

        {everyLabel && (
          <Text style={styles.everyText} numberOfLines={1}>{everyLabel}</Text>
        )}
      </TouchableOpacity>

      {/* Action principale : enregistrer une entrée.
          Appui long : choisir la date, pour une action faite hier. */}
      <TouchableOpacity
        style={[
          styles.recordButton,
          isUrgent
            ? { borderColor: palette.main, backgroundColor: palette.tint }
            : styles.recordButtonCalm,
        ]}
        onPress={onPress}
        onLongPress={onRecordLongPress}
        activeOpacity={0.7}
        accessibilityLabel={`Enregistrer ${action.name}`}
        accessibilityRole="button"
        accessibilityHint="Appui long pour choisir la date"
      >
        <Ionicons
          name="checkmark"
          size={24}
          color={isUrgent ? palette.text : colors.warmGray700}
        />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    marginHorizontal: spacing.xl,
    marginVertical: spacing.xs,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingRight: spacing.md,
  },
  body: {
    flex: 1,
    paddingVertical: spacing.md + 2,
    paddingLeft: spacing.lg,
    paddingRight: spacing.sm,
    justifyContent: 'center',
    minHeight: touchTargets.xlarge + spacing.sm,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  actionName: {
    color: colors.textPrimary,
    fontSize: typography.sizes.md + 1,
    fontWeight: typography.weights.semibold,
    flexShrink: 1,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 6,
  },
  dueText: {
    fontSize: typography.sizes.sm,
    fontWeight: typography.weights.semibold,
    flexShrink: 0,
  },
  metaText: {
    color: colors.textMuted,
    fontSize: typography.sizes.sm,
    fontWeight: typography.weights.regular,
    flexShrink: 1,
  },
  everyText: {
    marginTop: 2,
    marginLeft: 14,
    color: colors.textMuted,
    fontSize: typography.sizes.xs + 1,
  },
  recordButton: {
    width: touchTargets.comfortable,
    height: touchTargets.comfortable,
    borderRadius: touchTargets.comfortable / 2,
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  recordButtonCalm: {
    borderColor: colors.border,
    backgroundColor: colors.warmGray50,
  },
});
