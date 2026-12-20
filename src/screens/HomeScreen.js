import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Alert,
  Pressable,
  Modal,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { categoryService } from '../services/categoryService';
import { actionService } from '../services/actionService';
import { recordEntry } from '../services/quickRecordService';
import { requestReschedule } from '../services/notificationService';
import { refreshFavoritesWidget } from '../widget/refreshFavoritesWidget';
import { refreshAppShortcuts } from '../services/appShortcuts';
import { useToast } from '../components/Toast';
import { onActionsChanged } from '../utils/dataEvents';
import Loading from '../components/Loading';
import SearchBar from '../components/SearchBar';
import Input from '../components/Input';
import GradientButton from '../components/GradientButton';
import IconPicker from '../components/IconPicker';
import ActionSheet from '../components/ActionSheet';
import Header from '../components/Header';
import {
  colors,
  categoryColors,
  spacing,
  typography,
  borderRadius,
  shadows,
  touchTargets,
} from '../constants/theme';

export default function HomeScreen({ navigation }) {
  const [categories, setCategories] = useState([]);
  const [favorites, setFavorites] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryIcon, setNewCategoryIcon] = useState(null);
  const [showIconPickerForAdd, setShowIconPickerForAdd] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryToEdit, setCategoryToEdit] = useState(null);
  const [editName, setEditName] = useState('');
  const [editIcon, setEditIcon] = useState(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showIconPickerForEdit, setShowIconPickerForEdit] = useState(false);
  const [menuCategory, setMenuCategory] = useState(null);
  const editNameRef = useRef(null);

  const { showToast } = useToast();

  useEffect(() => {
    loadCategories();
  }, []);

  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => {
      loadCategories();
    });
    return unsubscribe;
  }, [navigation]);

  // Un favori ajouté ou une action archivée ailleurs change les pastilles
  useEffect(() => onActionsChanged(loadCategories), []);

  const loadCategories = async () => {
    try {
      setLoadError(null);
      const data = await categoryService.getAll();
      setCategories(data);
      // Les favoris sont secondaires : leur échec (ex. migration non appliquée)
      // ne doit pas empêcher d'afficher les catégories.
      // Au passage, les raccourcis de l'icône sont recalés sur les favoris
      // (première ouverture après installation, favoris modifiés ailleurs).
      actionService.getFavorites().then((list) => {
        setFavorites(list);
        refreshAppShortcuts(list);
      }).catch((error) => {
        console.error('Erreur lors du chargement des favoris:', error);
        setFavorites([]);
      });
    } catch (error) {
      // On journalise et on affiche la vraie cause : cela permet de distinguer
      // une config manquante, une table absente (migrations non appliquées) ou
      // un problème réseau, plutôt qu'un message générique.
      console.error('Erreur lors du chargement des catégories:', error);
      const message = error?.message || 'Erreur inconnue';
      setLoadError(message);
      Alert.alert('Impossible de charger les catégories', message);
    } finally {
      setLoading(false);
    }
  };

  const handleRetry = () => {
    setLoading(true);
    loadCategories();
  };

  const filteredCategories = useMemo(() => {
    if (!searchQuery.trim()) return categories;
    const query = searchQuery.toLowerCase();
    return categories.filter(cat =>
      cat.name.toLowerCase().includes(query)
    );
  }, [categories, searchQuery]);

  const handleFavoritePress = async (action) => {
    if (action.is_configurable === 1) {
      navigation.navigate('AddEntry', { action });
      return;
    }
    try {
      await recordEntry(action);
      showToast(`"${action.name}" enregistré`);
      loadCategories();
    } catch (error) {
      Alert.alert('Erreur', 'Impossible d\'enregistrer l\'entrée');
    }
  };

  // Appui long sur un favori : ouvrir sa catégorie.
  const handleFavoriteLongPress = (action) => {
    navigation.navigate('Category', {
      categoryId: action.category_id,
      categoryName: action.category_name
    });
  };

  // Favoris en pastilles horizontales : un tap enregistre, sans quitter l'accueil.
  const renderFavorites = () => {
    if (favorites.length === 0 || searchQuery.trim()) return null;
    return (
      <View>
        <Text style={styles.sectionLabel}>Favoris</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.favoritesRow}
        >
          {favorites.map((action) => (
            <TouchableOpacity
              key={action.id}
              style={styles.favoriteChip}
              onPress={() => handleFavoritePress(action)}
              onLongPress={() => handleFavoriteLongPress(action)}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel={`Enregistrer ${action.name}`}
              accessibilityHint="Appui long pour ouvrir la catégorie"
            >
              <Ionicons name="checkmark" size={18} color={colors.primary} />
              <Text style={styles.favoriteName} numberOfLines={1}>{action.name}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>
    );
  };

  const handleAddCategory = async () => {
    if (!newCategoryName.trim()) {
      Alert.alert('Erreur', 'Veuillez entrer un nom de catégorie');
      return;
    }

    try {
      await categoryService.create(newCategoryName.trim(), newCategoryIcon);
      setNewCategoryName('');
      setNewCategoryIcon(null);
      setShowAddForm(false);
      loadCategories();
      showToast('Catégorie créée');
    } catch (error) {
      Alert.alert('Erreur', 'Impossible de créer la catégorie');
    }
  };

  const handleEditCategory = (category) => {
    setCategoryToEdit(category);
    setEditName(category.name);
    setEditIcon(category.icon || null);
    setShowEditModal(true);
    setTimeout(() => editNameRef.current?.focus(), 100);
  };

  const handleEditConfirm = async () => {
    if (!editName.trim()) {
      Alert.alert('Erreur', 'Le nom ne peut pas être vide');
      return;
    }
    try {
      await categoryService.update(categoryToEdit.id, editName.trim(), editIcon);
      setShowEditModal(false);
      setCategoryToEdit(null);
      loadCategories();
      showToast('Catégorie modifiée');
    } catch (error) {
      Alert.alert('Erreur', 'Impossible de modifier la catégorie');
    }
  };

  const handleEditCancel = () => {
    setShowEditModal(false);
    setCategoryToEdit(null);
  };

  // Archiver est réversible : pas de confirmation, la restauration se fait
  // depuis l'écran « Archives ». Ses actions quittent rappels, favoris et widget.
  const handleArchiveCategory = async (category) => {
    try {
      await categoryService.archive(category.id);
      requestReschedule();
      refreshFavoritesWidget();
      loadCategories();
      showToast(`"${category.name}" archivée`);
    } catch (error) {
      Alert.alert('Erreur', 'Impossible d\'archiver la catégorie');
    }
  };

  const handleDeleteCategory = (category) => {
    Alert.alert(
      'Confirmer la suppression',
      `Supprimer "${category.name}" et toutes ses actions ?`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
          onPress: async () => {
            try {
              await categoryService.delete(category.id);
              requestReschedule();
              refreshFavoritesWidget();
              loadCategories();
              showToast('Catégorie supprimée');
            } catch (error) {
              Alert.alert('Erreur', 'Impossible de supprimer la catégorie');
            }
          },
          style: 'destructive'
        }
      ]
    );
  };

  const handleOutsidePress = () => {
    if (showAddForm) {
      setShowAddForm(false);
    }
  };

  const getCategoryColor = (index) => {
    return categoryColors[index % categoryColors.length];
  };

  const menuOptions = useMemo(() => {
    if (!menuCategory) return [];
    return [
      { label: 'Modifier', icon: 'create-outline', onPress: () => handleEditCategory(menuCategory) },
      { label: 'Archiver', icon: 'archive-outline', onPress: () => handleArchiveCategory(menuCategory) },
      {
        label: 'Supprimer',
        icon: 'trash-outline',
        destructive: true,
        onPress: () => handleDeleteCategory(menuCategory),
      },
    ];
  }, [menuCategory]);

  const renderCategory = ({ item, index }) => {
    const accentColor = item.color || getCategoryColor(index);
    const isFirst = index === 0;
    const isLast = index === filteredCategories.length - 1;

    return (
      <TouchableOpacity
        style={[
          styles.categoryRow,
          isFirst && styles.categoryRowFirst,
          isLast && styles.categoryRowLast,
        ]}
        onPress={() => navigation.navigate('Category', {
          categoryId: item.id,
          categoryName: item.name,
          colorIndex: index
        })}
        onLongPress={() => setMenuCategory(item)}
        activeOpacity={0.6}
        accessibilityRole="button"
        accessibilityHint="Appui long pour plus d'options"
      >
        <View style={[styles.categoryIconContainer, { backgroundColor: accentColor + '1f' }]}>
          {item.icon
            ? <Ionicons name={item.icon} size={20} color={accentColor} />
            : <Text style={[styles.categoryInitial, { color: accentColor }]}>
                {item.name.trim().charAt(0).toUpperCase()}
              </Text>}
        </View>
        <Text style={styles.categoryName} numberOfLines={1}>{item.name}</Text>
        <Ionicons name="chevron-forward" size={18} color={colors.warmGray400} />
      </TouchableOpacity>
    );
  };

  if (loading) {
    return <Loading message="Chargement des catégories..." />;
  }

  if (loadError && categories.length === 0) {
    return (
      <View style={styles.errorContainer}>
        <Ionicons name="cloud-offline-outline" size={56} color={colors.textMuted} />
        <Text style={styles.errorTitle}>Impossible de charger les catégories</Text>
        <Text style={styles.errorMessage}>{loadError}</Text>
        <TouchableOpacity style={styles.retryButton} onPress={handleRetry}>
          <Ionicons name="refresh" size={18} color={colors.textInverse} />
          <Text style={styles.retryButtonText}>Réessayer</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Header
        title="Catégories"
        onAdd={() => setShowAddForm(!showAddForm)}
        addOpen={showAddForm}
        extended
        onInfo={() => navigation.navigate('About')}
        onArchives={() => navigation.navigate('Archives')}
      />

      {/* Contenu principal */}
      <View style={styles.content}>
        <SearchBar
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Rechercher une catégorie..."
        />

        {showAddForm && (
          <Pressable style={styles.overlay} onPress={() => { setShowAddForm(false); setNewCategoryIcon(null); }}>
            <View style={styles.addForm} onStartShouldSetResponder={() => true}>
              <Text style={styles.addFormTitle}>Nouvelle catégorie</Text>
              <Input
                placeholder="Nom de la catégorie (ex: Voiture)"
                value={newCategoryName}
                onChangeText={setNewCategoryName}
                autoFocus
              />
              <TouchableOpacity
                style={styles.iconPickerButton}
                onPress={() => setShowIconPickerForAdd(true)}
              >
                {newCategoryIcon
                  ? <Ionicons name={newCategoryIcon} size={20} color={colors.primary} />
                  : <Ionicons name="image-outline" size={20} color={colors.textMuted} />
                }
                <Text style={[styles.iconPickerButtonText, newCategoryIcon && styles.iconPickerButtonTextActive]}>
                  {newCategoryIcon ? 'Icône sélectionnée' : 'Choisir une icône (optionnel)'}
                </Text>
                <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
              </TouchableOpacity>
              <View style={styles.addFormButtons}>
                <TouchableOpacity
                  style={styles.cancelButton}
                  onPress={() => { setShowAddForm(false); setNewCategoryIcon(null); }}
                >
                  <Text style={styles.cancelButtonText}>Annuler</Text>
                </TouchableOpacity>
                <View style={styles.buttonSpacer} />
                <GradientButton
                  title="Créer"
                  onPress={handleAddCategory}
                  style={styles.createButton}
                />
              </View>
            </View>
          </Pressable>
        )}

        <Pressable style={styles.listContainer} onPress={handleOutsidePress}>
          <FlatList
            data={filteredCategories}
            renderItem={renderCategory}
            keyExtractor={(item) => item.id.toString()}
            contentContainerStyle={styles.list}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            ListHeaderComponent={
              <>
                {renderFavorites()}
                {filteredCategories.length > 0 && (
                  <Text style={styles.sectionLabel}>
                    {searchQuery.trim() ? 'Résultats' : 'Toutes'} · {filteredCategories.length}
                  </Text>
                )}
              </>
            }
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <Ionicons name="folder-open-outline" size={64} color={colors.textMuted} />
                <Text style={styles.emptyTitle}>
                  {searchQuery ? 'Aucun résultat' : 'Aucune catégorie'}
                </Text>
                <Text style={styles.emptyText}>
                  {searchQuery
                    ? 'Essayez avec d\'autres termes'
                    : 'Créez votre première catégorie pour commencer à tracker !'}
                </Text>
              </View>
            }
          />
        </Pressable>
      </View>

      <Modal
        visible={showEditModal}
        transparent
        animationType="fade"
        onRequestClose={handleEditCancel}
      >
        <Pressable style={styles.centeredOverlay} onPress={handleEditCancel}>
          <View style={styles.editModal} onStartShouldSetResponder={() => true}>
            <Text style={styles.addFormTitle}>Modifier la catégorie</Text>
            <TextInput
              ref={editNameRef}
              style={styles.editInput}
              value={editName}
              onChangeText={setEditName}
              placeholder="Nom de la catégorie"
              placeholderTextColor={colors.textMuted}
              selectTextOnFocus
              onSubmitEditing={handleEditConfirm}
              returnKeyType="done"
            />
            <TouchableOpacity
              style={styles.iconPickerButton}
              onPress={() => setShowIconPickerForEdit(true)}
            >
              {editIcon
                ? <Ionicons name={editIcon} size={20} color={colors.primary} />
                : <Ionicons name="image-outline" size={20} color={colors.textMuted} />
              }
              <Text style={[styles.iconPickerButtonText, editIcon && styles.iconPickerButtonTextActive]}>
                {editIcon ? 'Icône sélectionnée' : 'Choisir une icône (optionnel)'}
              </Text>
              <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
            </TouchableOpacity>
            <View style={styles.addFormButtons}>
              <TouchableOpacity style={styles.cancelButton} onPress={handleEditCancel}>
                <Text style={styles.cancelButtonText}>Annuler</Text>
              </TouchableOpacity>
              <View style={styles.buttonSpacer} />
              <GradientButton title="Enregistrer" onPress={handleEditConfirm} style={styles.createButton} />
            </View>
          </View>
        </Pressable>
      </Modal>

      <IconPicker
        visible={showIconPickerForAdd}
        selected={newCategoryIcon}
        onSelect={setNewCategoryIcon}
        onClose={() => setShowIconPickerForAdd(false)}
      />
      <IconPicker
        visible={showIconPickerForEdit}
        selected={editIcon}
        onSelect={setEditIcon}
        onClose={() => setShowIconPickerForEdit(false)}
      />

      <ActionSheet
        visible={!!menuCategory}
        title={menuCategory?.name}
        subtitle="Que voulez-vous faire ?"
        options={menuOptions}
        onClose={() => setMenuCategory(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xl,
    backgroundColor: colors.background,
  },
  errorTitle: {
    marginTop: spacing.lg,
    fontSize: typography.sizes.lg,
    fontWeight: '700',
    color: colors.textPrimary,
    textAlign: 'center',
  },
  errorMessage: {
    marginTop: spacing.sm,
    fontSize: typography.sizes.sm,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  retryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.xl,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xl,
    borderRadius: borderRadius.md,
    backgroundColor: colors.primary,
  },
  retryButtonText: {
    marginLeft: spacing.sm,
    fontSize: typography.sizes.md,
    fontWeight: '600',
    color: colors.textInverse,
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
  content: {
    flex: 1,
  },
  listContainer: {
    flex: 1,
  },
  addForm: {
    backgroundColor: colors.surface,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
    padding: spacing.xl,
    borderRadius: borderRadius.xl,
    ...shadows.lg,
  },
  addFormTitle: {
    fontSize: typography.sizes.lg,
    fontWeight: typography.weights.bold,
    color: colors.textPrimary,
    marginBottom: spacing.lg,
  },
  addFormButtons: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  cancelButton: {
    flex: 1,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  cancelButtonText: {
    fontSize: typography.sizes.md,
    color: colors.textSecondary,
    fontWeight: typography.weights.medium,
  },
  buttonSpacer: {
    width: spacing.md,
  },
  createButton: {
    flex: 1,
  },
  list: {
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.huge,
  },
  sectionLabel: {
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
    fontSize: typography.sizes.sm,
    fontWeight: typography.weights.bold,
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  favoritesRow: {
    gap: spacing.sm,
    paddingRight: spacing.xl,
  },
  favoriteChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: touchTargets.minimum,
    paddingHorizontal: spacing.md + 2,
    borderRadius: borderRadius.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    maxWidth: 220,
  },
  favoriteName: {
    flexShrink: 1,
    fontSize: typography.sizes.sm + 1,
    fontWeight: typography.weights.semibold,
    color: colors.textPrimary,
  },
  categoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md + 2,
    minHeight: 60,
    paddingHorizontal: spacing.md + 2,
    backgroundColor: colors.surface,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.border,
    borderBottomColor: colors.borderLight,
  },
  categoryRowFirst: {
    borderTopWidth: 1,
    borderTopLeftRadius: borderRadius.lg,
    borderTopRightRadius: borderRadius.lg,
  },
  categoryRowLast: {
    borderBottomColor: colors.border,
    borderBottomLeftRadius: borderRadius.lg,
    borderBottomRightRadius: borderRadius.lg,
  },
  categoryIconContainer: {
    width: 36,
    height: 36,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  categoryInitial: {
    fontSize: typography.sizes.md,
    fontWeight: typography.weights.heavy,
  },
  centeredOverlay: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xl,
  },
  editModal: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.xl,
    padding: spacing.xl,
    width: '100%',
    ...shadows.xl,
  },
  editInput: {
    borderWidth: 2,
    borderColor: colors.border,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    fontSize: typography.sizes.md,
    backgroundColor: colors.warmGray50,
    color: colors.textPrimary,
    marginBottom: spacing.md,
  },
  iconPickerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderWidth: 2,
    borderColor: colors.border,
    borderRadius: borderRadius.lg,
    backgroundColor: colors.warmGray50,
    marginBottom: spacing.lg,
  },
  iconPickerButtonText: {
    flex: 1,
    fontSize: typography.sizes.md,
    color: colors.textMuted,
  },
  iconPickerButtonTextActive: {
    color: colors.primary,
    fontWeight: typography.weights.medium,
  },
  categoryName: {
    flex: 1,
    fontSize: typography.sizes.md + 1,
    fontWeight: typography.weights.semibold,
    color: colors.textPrimary,
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: spacing.huge,
    paddingHorizontal: spacing.xl,
  },
  emptyTitle: {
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
