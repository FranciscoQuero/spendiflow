import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  TextInput,
  Alert,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Card } from '../components/Card';
import { FormScrollView } from '../components/FormScrollView';
import { useStore } from '../store/useStore';
import { useTheme } from '../theme/useTheme';
import { colors, Theme } from '../theme/colors';
import { t } from '../locales/i18n';
import { RootStackParamList } from '../navigation/types';
import { Category, Subcategory } from '../types';
import { BACK_ICON } from '../utils/platformUI';

type RouteProps = RouteProp<RootStackParamList, 'EditCategories'>;

// Paleta fija (idéntica en claro/oscuro) para las categorías nuevas: el color
// se guarda en los datos, así que no puede depender del tema activo.
const NEW_CATEGORY_COLORS = [
  colors.categoryColors.casa,
  colors.categoryColors.comida,
  colors.categoryColors.suscripciones,
  colors.categoryColors.ocio,
  colors.categoryColors.viajes,
  colors.categoryColors.otros,
  colors.expense,
  colors.income,
  colors.warning,
];

export const EditCategoriesScreen: React.FC = () => {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);

  const navigation = useNavigation();
  const route = useRoute<RouteProps>();
  const { type } = route.params;

  const categories = useStore((state) => state.categories);
  const deleteCategory = useStore((state) => state.deleteCategory);
  const addCategory = useStore((state) => state.addCategory);
  const updateCategory = useStore((state) => state.updateCategory);
  const addSubcategory = useStore((state) => state.addSubcategory);
  const updateSubcategory = useStore((state) => state.updateSubcategory);
  const deleteSubcategory = useStore((state) => state.deleteSubcategory);
  const settings = useStore((state) => state.settings);

  const [expandedCategory, setExpandedCategory] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryNameEn, setNewCategoryNameEn] = useState('');
  const [addingSubcategoryTo, setAddingSubcategoryTo] = useState<string | null>(null);
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [editingSubcategory, setEditingSubcategory] = useState<{
    categoryId: string;
    subcategoryId: string;
  } | null>(null);

  const filteredCategories = categories.filter((c) => c.type === type);
  const isExpense = type === 'expense';

  const handleDeleteCategory = (category: Category) => {
    // Siempre debe quedar al menos una categoría de cada tipo (gasto/ingreso).
    if (filteredCategories.length <= 1) {
      Alert.alert(t('common.error'), t('settings.cannotDeleteLastCategory'));
      return;
    }
    Alert.alert(
      t('common.delete'),
      t('settings.deleteCategoryConfirm', {
        name: settings.language === 'es' ? category.name : category.nameEn,
      }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: () => {
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
            deleteCategory(category.id);
          },
        },
      ]
    );
  };

  const handleDeleteSubcategory = (categoryId: string, sub: Subcategory) => {
    Alert.alert(
      t('common.delete'),
      t('settings.deleteCategoryConfirm', {
        name: settings.language === 'es' ? sub.name : sub.nameEn,
      }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: () => {
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
            deleteSubcategory(categoryId, sub.id);
          },
        },
      ]
    );
  };

  const resetModalState = () => {
    setShowAddModal(false);
    setAddingSubcategoryTo(null);
    setEditingCategoryId(null);
    setEditingSubcategory(null);
    setNewCategoryName('');
    setNewCategoryNameEn('');
  };

  const handleOpenAddCategory = () => {
    setNewCategoryName('');
    setNewCategoryNameEn('');
    setShowAddModal(true);
  };

  const handleOpenAddSubcategory = (categoryId: string) => {
    setNewCategoryName('');
    setNewCategoryNameEn('');
    setAddingSubcategoryTo(categoryId);
  };

  const handleOpenEditCategory = (category: Category) => {
    setNewCategoryName(category.name);
    setNewCategoryNameEn(category.nameEn);
    setEditingCategoryId(category.id);
  };

  const handleOpenEditSubcategory = (categoryId: string, sub: Subcategory) => {
    setNewCategoryName(sub.name);
    setNewCategoryNameEn(sub.nameEn);
    setEditingSubcategory({ categoryId, subcategoryId: sub.id });
  };

  const handleSaveModal = () => {
    // Basta con uno de los dos nombres: el otro se usa como respaldo.
    const trimmedEs = newCategoryName.trim();
    const trimmedEn = newCategoryNameEn.trim();
    if (!trimmedEs && !trimmedEn) {
      Alert.alert(t('common.error'), t('common.pleaseEnterName'));
      return;
    }

    const name = trimmedEs || trimmedEn;
    const nameEn = trimmedEn || trimmedEs;

    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    if (editingCategoryId) {
      updateCategory(editingCategoryId, { name, nameEn });
    } else if (editingSubcategory) {
      updateSubcategory(editingSubcategory.categoryId, editingSubcategory.subcategoryId, {
        name,
        nameEn,
      });
    } else if (addingSubcategoryTo) {
      addSubcategory(addingSubcategoryTo, name, nameEn);
    } else {
      addCategory({
        name,
        nameEn,
        color: pickNewCategoryColor(),
        icon: 'ellipse',
        type,
      });
    }

    resetModalState();
  };

  /** Primer color de la paleta que no use ya otra categoría del mismo tipo. */
  const pickNewCategoryColor = (): string => {
    const used = new Set(filteredCategories.map((c) => c.color.toLowerCase()));
    return (
      NEW_CATEGORY_COLORS.find((c) => !used.has(c.toLowerCase())) ??
      NEW_CATEGORY_COLORS[filteredCategories.length % NEW_CATEGORY_COLORS.length]
    );
  };

  const getCategoryName = (cat: Category) =>
    settings.language === 'es' ? cat.name : cat.nameEn;

  const modalVisible =
    showAddModal ||
    addingSubcategoryTo !== null ||
    editingCategoryId !== null ||
    editingSubcategory !== null;

  const modalTitle = editingCategoryId
    ? t('settings.editCategory')
    : editingSubcategory
    ? t('settings.editSubcategory')
    : addingSubcategoryTo
    ? t('settings.addSubcategory')
    : t('settings.addCategory');

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable
          onPress={() => navigation.goBack()}
          style={styles.backButton}
          accessibilityRole="button"
          accessibilityLabel={t('common.back')}
          hitSlop={4}
        >
          <Ionicons name={BACK_ICON} size={BACK_ICON === 'chevron-back' ? 28 : 24} color={theme.text} />
        </Pressable>
        <Text style={styles.headerTitle}>
          {isExpense
            ? t('settings.expenseCategories')
            : t('settings.incomeCategories')}
        </Text>
        <Pressable
          onPress={handleOpenAddCategory}
          style={styles.backButton}
          accessibilityRole="button"
          accessibilityLabel={t('settings.addCategory')}
          hitSlop={4}
        >
          <Ionicons name="add" size={28} color={theme.primary} />
        </Pressable>
      </View>

      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
      >
        {filteredCategories.map((category) => (
          <Card key={category.id} style={styles.categoryCard}>
            <Pressable
              style={styles.categoryHeader}
              onPress={() =>
                setExpandedCategory(
                  expandedCategory === category.id ? null : category.id
                )
              }
              accessibilityRole="button"
              accessibilityState={{ expanded: expandedCategory === category.id }}
            >
              <View style={styles.categoryLeft}>
                <View
                  style={[styles.colorDot, { backgroundColor: category.color }]}
                />
                <Text style={styles.categoryName}>{getCategoryName(category)}</Text>
              </View>
              <View style={styles.categoryRight}>
                <Pressable
                  onPress={() => handleOpenEditCategory(category)}
                  hitSlop={12}
                  accessibilityRole="button"
                  accessibilityLabel={`${t('common.edit')} ${getCategoryName(category)}`}
                >
                  <Ionicons name="pencil-outline" size={20} color={theme.textSecondary} />
                </Pressable>
                <Pressable
                  onPress={() => handleDeleteCategory(category)}
                  hitSlop={12}
                  accessibilityRole="button"
                  accessibilityLabel={`${t('common.delete')} ${getCategoryName(category)}`}
                >
                  <Ionicons name="trash-outline" size={20} color={theme.expense} />
                </Pressable>
                <Ionicons
                  name={
                    expandedCategory === category.id
                      ? 'chevron-up'
                      : 'chevron-down'
                  }
                  size={20}
                  color={theme.textSecondary}
                />
              </View>
            </Pressable>

            {expandedCategory === category.id && (
              <View style={styles.subcategoryList}>
                {category.subcategories.map((sub) => (
                  <View key={sub.id} style={styles.subcategoryRow}>
                    <Text style={styles.subcategoryName}>
                      {settings.language === 'es' ? sub.name : sub.nameEn}
                    </Text>
                    <View style={styles.subcategoryActions}>
                      <Pressable
                        onPress={() => handleOpenEditSubcategory(category.id, sub)}
                        hitSlop={13}
                        accessibilityRole="button"
                        accessibilityLabel={`${t('common.edit')} ${
                          settings.language === 'es' ? sub.name : sub.nameEn
                        }`}
                      >
                        <Ionicons
                          name="pencil-outline"
                          size={18}
                          color={theme.textSecondary}
                        />
                      </Pressable>
                      <Pressable
                        onPress={() => handleDeleteSubcategory(category.id, sub)}
                        hitSlop={12}
                        accessibilityRole="button"
                        accessibilityLabel={`${t('common.delete')} ${
                          settings.language === 'es' ? sub.name : sub.nameEn
                        }`}
                      >
                        <Ionicons
                          name="close-circle"
                          size={20}
                          color={theme.textSecondary}
                        />
                      </Pressable>
                    </View>
                  </View>
                ))}
                <Pressable
                  style={styles.addSubcategoryButton}
                  onPress={() => handleOpenAddSubcategory(category.id)}
                  accessibilityRole="button"
                >
                  <Ionicons name="add" size={20} color={theme.primary} />
                  <Text style={styles.addSubcategoryText}>
                    {t('settings.addSubcategory')}
                  </Text>
                </Pressable>
              </View>
            )}
          </Card>
        ))}
      </ScrollView>

      {/* Add/Edit Category or Subcategory Modal */}
      <Modal
        visible={modalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={resetModalState}
      >
        <SafeAreaView style={styles.modalContainer}>
          <FormScrollView>
            <View style={styles.modalHeader}>
              <Pressable onPress={resetModalState} accessibilityRole="button" hitSlop={12}>
                <Text style={styles.cancelText}>{t('common.cancel')}</Text>
              </Pressable>
              <Text style={styles.modalTitle}>{modalTitle}</Text>
              <Pressable onPress={handleSaveModal} accessibilityRole="button" hitSlop={12}>
                <Text style={styles.saveText}>{t('common.save')}</Text>
              </Pressable>
            </View>

            <ScrollView
              contentContainerStyle={styles.modalContent}
              keyboardShouldPersistTaps="handled"
            >
              <Text style={styles.inputLabel}>{t('settings.nameSpanish')}</Text>
              <TextInput
                style={styles.input}
                value={newCategoryName}
                onChangeText={setNewCategoryName}
                placeholder={t('settings.categoryNamePlaceholderEs')}
                placeholderTextColor={theme.textSecondary}
                autoFocus
              />

              <Text style={styles.inputLabel}>{t('settings.nameEnglish')}</Text>
              <TextInput
                style={styles.input}
                value={newCategoryNameEn}
                onChangeText={setNewCategoryNameEn}
                placeholder={t('settings.categoryNamePlaceholderEn')}
                placeholderTextColor={theme.textSecondary}
              />
            </ScrollView>
          </FormScrollView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
};

const makeStyles = (theme: Theme) => StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: theme.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
  },
  backButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: theme.text,
  },
  container: {
    flex: 1,
  },
  content: {
    padding: 20,
  },
  categoryCard: {
    marginBottom: 12,
    padding: 0,
    overflow: 'hidden',
  },
  categoryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
  },
  categoryLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  colorDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  categoryName: {
    fontSize: 16,
    fontWeight: '600',
    color: theme.text,
  },
  categoryRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  subcategoryList: {
    borderTopWidth: 1,
    borderTopColor: theme.border,
    paddingVertical: 8,
  },
  subcategoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginLeft: 24,
  },
  subcategoryName: {
    fontSize: 15,
    color: theme.text,
  },
  subcategoryActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  addSubcategoryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginLeft: 24,
  },
  addSubcategoryText: {
    fontSize: 14,
    color: theme.primary,
    fontWeight: '500',
  },
  modalContainer: {
    flex: 1,
    backgroundColor: theme.background,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
  },
  cancelText: {
    fontSize: 16,
    color: theme.textSecondary,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: theme.text,
  },
  saveText: {
    fontSize: 16,
    color: theme.primary,
    fontWeight: '600',
  },
  modalContent: {
    padding: 20,
    paddingBottom: 32,
  },
  inputLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: theme.textSecondary,
    marginBottom: 8,
    marginTop: 16,
    textTransform: 'uppercase',
  },
  input: {
    backgroundColor: theme.card,
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    color: theme.text,
    borderWidth: 1,
    borderColor: theme.border,
  },
});
