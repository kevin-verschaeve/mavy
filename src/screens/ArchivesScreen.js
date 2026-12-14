/**
 * Écran « Archives » : catégories et actions archivées, consultables et restaurables.
 *
 * Une action d'une catégorie archivée n'apparaît pas ici en propre : elle se
 * consulte en ouvrant sa catégorie, et revient avec elle à la restauration.
 */
import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SectionList,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Header from '../components/Header';
import Loading from '../components/Loading';
import { useToast } from '../components/Toast';
import { categoryService } from '../services/categoryService';
import { actionService } from '../services/actionService';
import { requestReschedule } from '../services/notificationService';
import { refreshFavoritesWidget } from '../widget/refreshFavoritesWidget';
import { formatShortDate } from '../utils/dateUtils';
import { colors, spacing, typography, borderRadius, touchTargets, shadows } from '../constants/theme';

function plural(count, singular, pluralForm) {
  const n = Number(count) || 0;
  return `${n} ${n > 1 ? pluralForm : singular}`;
}

export default function ArchivesScreen({ navigation }) {
  const [categories, setCategories] = useState([]);
  const [actions, setActions] = useState([]);
  const [loading, setLoading] = useState(true);
  const { showToast } = useToast();

  const load = useCallback(async () => {
    try {
      const [archivedCategories, archivedActions] = await Promise.all([
        categoryService.getArchived(),
        actionService.getArchived(),
      ]);
      setCategories(archivedCategories);
      setActions(archivedActions);
    } catch (error) {
      Alert.alert('Erreur', 'Impossible de charger les archives');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', load);
    return unsubscribe;
  }, [navigation, load]);

  // Restaurer réactive rappels, favoris et widget : on replanifie et on rafraîchit.
  const restore = async (service, item, label) => {
    try {
      await service.restore(item.id);
      requestReschedule();
      refreshFavoritesWidget();
      showToast(`${label} restaurée`);
      load();
    } catch (error) {
      Alert.alert('Erreur', 'Impossible de restaurer');
    }
  };

  const openCategory = (category) => {
    navigation.navigate('Category', {
      categoryId: category.id,
      categoryName: category.name,
      archived: true,
    });
  };

  const openAction = (action) => {
    navigation.navigate('ActionHistory', {
      actionId: action.id,
      actionName: action.name,
    });
  };

  const renderRow = ({ item, section }) => {
    const isCategory = section.key === 'categories';
    const icon = isCategory
      ? item.icon || 'folder-outline'
      : item.category_icon || 'checkmark-circle-outline';
    const archivedOn = item.archived_at ? `archivée le ${formatShortDate(item.archived_at)}` : 'archivée';
    const details = isCategory
      ? `${plural(item.action_count, 'action', 'actions')} · ${archivedOn}`
      : `${item.category_name} · ${plural(item.entry_count, 'entrée', 'entrées')} · ${archivedOn}`;

    return (
      <TouchableOpacity
        style={styles.row}
        onPress={() => (isCategory ? openCategory(item) : openAction(item))}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityHint={isCategory ? 'Ouvre la catégorie' : "Ouvre l'historique"}
      >
        <View style={styles.rowIcon}>
          <Ionicons name={icon} size={22} color={colors.textSecondary} />
        </View>
        <View style={styles.rowText}>
          <Text style={styles.rowTitle} numberOfLines={1}>{item.name}</Text>
          <Text style={styles.rowDetails} numberOfLines={1}>{details}</Text>
        </View>
        <TouchableOpacity
          style={styles.restoreButton}
          onPress={() => (isCategory
            ? restore(categoryService, item, 'Catégorie')
            : restore(actionService, item, 'Action'))}
          accessibilityRole="button"
          accessibilityLabel={`Restaurer ${item.name}`}
        >
          <Ionicons name="arrow-undo-outline" size={18} color={colors.primary} />
          <Text style={styles.restoreButtonText}>Restaurer</Text>
        </TouchableOpacity>
      </TouchableOpacity>
    );
  };

  if (loading) {
    return <Loading message="Chargement des archives..." />;
  }

  const sections = [
    { key: 'categories', title: 'Catégories', data: categories },
    { key: 'actions', title: 'Actions', data: actions },
  ].filter((section) => section.data.length > 0);

  return (
    <View style={styles.container}>
      <Header
        title="Archives"
        count={categories.length + actions.length}
        onBack={() => navigation.goBack()}
      />
      <SectionList
        sections={sections}
        keyExtractor={(item, index) => `${item.id}-${index}`}
        renderItem={renderRow}
        renderSectionHeader={({ section }) => (
          <Text style={styles.sectionTitle}>{section.title}</Text>
        )}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Ionicons name="archive-outline" size={64} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>Aucune archive</Text>
            <Text style={styles.emptyText}>
              Archivez une catégorie ou une action depuis son menu (appui long) :
              elle disparaît de l'accueil et des rappels, mais son historique est conservé.
            </Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  list: {
    padding: spacing.lg,
  },
  sectionTitle: {
    fontSize: typography.sizes.sm,
    fontWeight: typography.weights.bold,
    color: colors.textSecondary,
    textTransform: 'uppercase',
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    marginBottom: spacing.sm,
    ...shadows.sm,
  },
  rowIcon: {
    width: 40,
    height: 40,
    borderRadius: borderRadius.md,
    backgroundColor: colors.backgroundSecondary,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing.md,
  },
  rowText: {
    flex: 1,
  },
  rowTitle: {
    fontSize: typography.sizes.md,
    fontWeight: typography.weights.semibold,
    color: colors.textPrimary,
  },
  rowDetails: {
    marginTop: 2,
    fontSize: typography.sizes.xs,
    color: colors.textMuted,
  },
  restoreButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: touchTargets.minimum,
    paddingHorizontal: spacing.sm,
    marginLeft: spacing.sm,
  },
  restoreButtonText: {
    fontSize: typography.sizes.sm,
    fontWeight: typography.weights.semibold,
    color: colors.primary,
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: spacing.huge,
    paddingHorizontal: spacing.xl,
  },
  emptyTitle: {
    marginTop: spacing.md,
    fontSize: typography.sizes.xl,
    fontWeight: typography.weights.semibold,
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  emptyText: {
    fontSize: typography.sizes.md,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 22,
  },
});
