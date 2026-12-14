import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { ModuleHeader, type ModuleHeaderStat } from '@/components/layout/ModuleHeader';
import { AppText } from '@/components/ui/AppText';
import { useColors } from '@/hooks/useColors';
import { fonts } from '@/constants/fonts';
import { flexRow } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';

type Props = {
  totalCount: number;
  lowStockCount: number;
  outOfStockCount: number;
  promoCount: number;
  isLoading?: boolean;
  onRefresh: () => void;
  canManage: boolean;
  onAdd?: () => void;
  onReorder?: () => void;
  onCategories?: () => void;
  categoryHint?: string | null;
  eyebrow?: string;
  title?: string;
  subtitle?: string;
  addLabel?: string;
  statLabels?: {
    total?: string;
    low?: string;
    out?: string;
    promo?: string;
    metaSuffix?: string;
  };
  compact?: boolean;
  statsOnly?: boolean;
  showActions?: boolean;
};

export function ProductsHero({
  totalCount,
  lowStockCount,
  outOfStockCount,
  promoCount,
  isLoading,
  onRefresh,
  canManage,
  onAdd,
  onReorder,
  onCategories,
  categoryHint,
  eyebrow = 'الكتالوج',
  title = 'المنتجات',
  subtitle,
  addLabel = 'منتج جديد',
  statLabels,
  compact,
  statsOnly = false,
  showActions = false,
}: Props) {
  const c = useColors();

  const resolvedSubtitle =
    subtitle ??
    (categoryHint
      ? `عرض منتجات تصنيف «${categoryHint}» — الأسعار والمخزون حسب الفرع الحالي.`
      : 'إدارة الأسعار والباركود والمخزون والترتيب في نقطة البيع');

  const stats: ModuleHeaderStat[] = [
    { label: statLabels?.total ?? 'محمّل', value: totalCount, tone: 'default' },
    { label: statLabels?.low ?? 'منخفض', value: lowStockCount, tone: 'warning' },
    { label: statLabels?.out ?? 'نفد', value: outOfStockCount, tone: 'danger' },
    { label: statLabels?.promo ?? 'عروض', value: promoCount, tone: 'success' },
  ];

  const hasActions = Boolean(onCategories || (canManage && onReorder) || (canManage && onAdd));
  const actionButtons =
    hasActions && (!statsOnly || showActions) ? (
      <View style={styles.actionsRow}>
        {onCategories ? (
          <Pressable
            onPress={onCategories}
            style={({ pressed }) => [styles.glassBtn, pressed && styles.pressed]}
          >
            <MaterialIcons name="category" size={15} color={c.iceSilver} />
            <AppText style={[styles.glassBtnText, { color: '#FFFFFF' }]} numberOfLines={1}>
              التصنيفات
            </AppText>
          </Pressable>
        ) : null}

        {canManage && onReorder ? (
          <Pressable
            onPress={onReorder}
            style={({ pressed }) => [styles.glassBtn, pressed && styles.pressed]}
          >
            <MaterialIcons name="swap-vert" size={16} color={c.iceSilver} />
            <AppText style={[styles.glassBtnText, { color: '#FFFFFF' }]} numberOfLines={1}>
              ترتيب POS
            </AppText>
          </Pressable>
        ) : null}

        {canManage && onAdd ? (
          <Pressable
            onPress={onAdd}
            style={({ pressed }) => [
              styles.primaryBtn,
              { backgroundColor: c.brandAccent },
              pressed && styles.pressed,
            ]}
          >
            <MaterialIcons name="add" size={16} color="#FFFFFF" />
            <AppText style={styles.primaryBtnText} numberOfLines={1}>
              {addLabel}
            </AppText>
          </Pressable>
        ) : null}
      </View>
    ) : null;

  return (
    <ModuleHeader
      eyebrow={eyebrow}
      title={title}
      subtitle={resolvedSubtitle}
      stats={stats}
      actions={actionButtons}
      onRefresh={onRefresh}
      refreshing={isLoading}
      compact={compact}
    />
  );
}

const styles = StyleSheet.create({
  actionsRow: {
    ...flexRow,
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.xs + 2,
    width: '100%',
  },
  glassBtn: {
    ...flexRow,
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: radius.md,
    backgroundColor: 'rgba(255, 255, 255, 0.10)',
    borderWidth: 1,
    borderColor: 'rgba(214, 226, 245, 0.22)',
  },
  glassBtnText: {
    fontFamily: fonts.bold,
    fontSize: 12.5,
  },
  primaryBtn: {
    ...flexRow,
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.md,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontFamily: fonts.bold,
    fontSize: 12.5,
  },
  pressed: {
    opacity: 0.82,
  },
});
