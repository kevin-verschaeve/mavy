import { View, Text, StyleSheet, TouchableOpacity, StatusBar } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, typography, borderRadius, touchTargets } from '../constants/theme';

/**
 * Unified Header component for all screens.
 *
 * Design « Clair & calme » : en-tête clair fondu dans le fond de l'écran.
 * Ligne du haut : « Mavy » ou « Retour », badge DEV à droite.
 * Ligne du titre : grand titre à gauche, boutons ronds à droite.
 *
 * Props:
 *   title        (string)   – main title text
 *   subtitle     (string)   – small label above title; null = no subtitle row
 *   count        (number)   – count shown next to the title; null = none
 *   meta         (node)     – optional line under the title (ex. « 5 actions · 1 en retard »)
 *   onBack       (function) – back button handler; null = no back button
 *   onAdd        (function) – add button handler; null = no add button
 *   addOpen      (boolean)  – show × instead of + in the add button
 *   extended     (boolean)  – HomeScreen: larger title, Archives / À propos buttons
 *   onInfo       (function) – « À propos » button (extended only)
 *   onArchives   (function) – « Archives » button (extended only)
 *   onMore       (function) – « ··· » button for secondary options
 */
export default function Header({
  title,
  subtitle = null,
  count = null,
  meta = null,
  onBack = null,
  onAdd = null,
  addOpen = false,
  extended = false,
  onInfo = null,
  onArchives = null,
  onMore = null,
}) {
  const DevBadge = () => __DEV__ ? (
    <View style={styles.devBadge}>
      <Text style={styles.devBadgeText}>DEV</Text>
    </View>
  ) : null;

  const AddButton = () => {
    if (!onAdd) return null;
    return (
      <TouchableOpacity
        style={styles.addButton}
        onPress={onAdd}
        activeOpacity={0.8}
        accessibilityLabel={addOpen ? 'Fermer' : 'Ajouter'}
        accessibilityRole="button"
      >
        <Ionicons name={addOpen ? 'close' : 'add'} size={26} color={colors.textInverse} />
      </TouchableOpacity>
    );
  };

  const RoundButton = ({ icon, onPress, label }) => (
    <TouchableOpacity
      style={styles.roundButton}
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityLabel={label}
      accessibilityRole="button"
    >
      <Ionicons name={icon} size={20} color={colors.textSecondary} />
    </TouchableOpacity>
  );

  // Même structure sur tous les écrans :
  //   1. ligne du haut : « Mavy » (accueil) ou « ‹ Retour », badge DEV à droite ;
  //   2. ligne du titre : titre à gauche, boutons d'action à droite ;
  //   3. éventuelle ligne de résumé (meta).
  const hasActions = onArchives || onInfo || onMore || onAdd;

  return (
    <>
      <StatusBar barStyle="dark-content" backgroundColor={colors.background} />
      <View style={styles.container}>
        <View style={styles.topRow}>
          {onBack ? (
            <TouchableOpacity
              style={styles.backButton}
              onPress={onBack}
              accessibilityLabel="Retour"
              accessibilityRole="button"
            >
              <Ionicons name="chevron-back" size={24} color={colors.primary} />
              <Text style={styles.backText}>Retour</Text>
            </TouchableOpacity>
          ) : (
            <Text style={styles.appLabel}>Mavy</Text>
          )}
          <DevBadge />
        </View>

        {subtitle && (
          <Text style={styles.subtitle} numberOfLines={1}>{subtitle}</Text>
        )}

        <View style={styles.titleRow}>
          <Text
            style={[styles.title, extended && styles.titleLarge]}
            numberOfLines={extended ? 1 : 2}
            adjustsFontSizeToFit={extended}
            minimumFontScale={0.75}
          >
            {title}
            {count !== null && <Text style={styles.count}>  {count}</Text>}
          </Text>
          {hasActions && (
            <View style={styles.actions}>
              {extended && onArchives && <RoundButton icon="archive-outline" onPress={onArchives} label="Archives" />}
              {extended && onInfo && <RoundButton icon="information-circle-outline" onPress={onInfo} label="À propos" />}
              {onMore && <RoundButton icon="ellipsis-horizontal" onPress={onMore} label="Plus d'options" />}
              <AddButton />
            </View>
          )}
        </View>

        {meta && (typeof meta === 'string'
          ? <Text style={styles.meta}>{meta}</Text>
          : meta)}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingTop: spacing.huge - spacing.sm,
    paddingBottom: spacing.sm,
    paddingHorizontal: spacing.xl,
    backgroundColor: colors.background,
  },

  // ── Ligne du haut ────────────────────────────────────────────────────
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: touchTargets.minimum,
  },
  appLabel: {
    fontSize: typography.sizes.md,
    fontWeight: typography.weights.bold,
    color: colors.textSecondary,
    letterSpacing: 0.3,
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: touchTargets.minimum,
    marginLeft: -spacing.sm,
    paddingRight: spacing.md,
  },
  backText: {
    fontSize: typography.sizes.md,
    fontWeight: typography.weights.semibold,
    color: colors.primary,
  },

  // ── Ligne du titre ───────────────────────────────────────────────────
  subtitle: {
    fontSize: typography.sizes.sm,
    fontWeight: typography.weights.semibold,
    color: colors.textSecondary,
    marginBottom: 2,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  title: {
    flex: 1,
    fontSize: 28,
    fontWeight: typography.weights.heavy,
    letterSpacing: -0.5,
    color: colors.textPrimary,
  },
  titleLarge: {
    fontSize: typography.sizes.xxxl,
  },
  count: {
    fontWeight: typography.weights.semibold,
    color: colors.textMuted,
  },
  meta: {
    marginTop: 2,
    fontSize: typography.sizes.sm,
    color: colors.textSecondary,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  roundButton: {
    width: touchTargets.minimum,
    height: touchTargets.minimum,
    borderRadius: touchTargets.minimum / 2,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    justifyContent: 'center',
    alignItems: 'center',
  },
  addButton: {
    width: touchTargets.minimum,
    height: touchTargets.minimum,
    borderRadius: touchTargets.minimum / 2,
    backgroundColor: colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },

  // ── Badge dev ────────────────────────────────────────────────────────
  devBadge: {
    backgroundColor: colors.success,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: borderRadius.sm,
  },
  devBadgeText: {
    fontSize: typography.sizes.xs,
    fontWeight: typography.weights.bold,
    color: colors.textInverse,
    letterSpacing: 1,
  },
});
