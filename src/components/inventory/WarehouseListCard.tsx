import { AppBadge, AppIcon } from '@/components/ui';
import { EntityRow } from '@/components/madar';
import { useColors } from '@/hooks/useColors';
import { useLocaleStore } from '@/store/localeStore';
import { createCategoryStyles } from '@/components/categories/categoryStyles';
import { numberText } from '@/utils/format';
import { flexRow, textStart, appWritingDirection } from '@/constants/layout';
import type { Warehouse } from '@/types/api';
import { Text } from '@/components/ui/AppText';
import { spacing, radius } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import React, { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

type CardVariant = 'compact' | 'grid';

type Props = {
  warehouse: Warehouse;
  canManage: boolean;
  onPress: () => void;
  onEdit?: () => void;
  variant?: CardVariant;
};

export function WarehouseListCard({ warehouse, canManage, onPress, onEdit, variant = 'compact' }: Props) {
  const c = useColors();
  const language = useLocaleStore((s) => s.language);
  const styles = useMemo(() => createCategoryStyles(c), [c]);
  const extra = useMemo(() => createExtraStyles(c), [c]);
  const isActive = warehouse.status !== 'inactive';
  const productCount = Number(warehouse.products_count ?? 0);
  const handleLongPress = canManage && onEdit ? onEdit : undefined;
  const activeLabel =
    language === 'fr' ? (isActive ? 'Actif' : 'Inactif') : language === 'en' ? (isActive ? 'Active' : 'Inactive') : (isActive ? 'نشط' : 'غير نشط');
  const itemsLabel =
    language === 'fr'
      ? `${numberText(productCount)} ${productCount === 1 ? 'article' : 'articles'}`
      : language === 'en'
        ? `${numberText(productCount)} ${productCount === 1 ? 'item' : 'items'}`
        : `${numberText(productCount)} صنف`;

  if (variant === 'grid') {
    return (
      <View style={[styles.categoryCard, extra.gridCard]}>
        <Pressable
          onPress={onPress}
          onLongPress={handleLongPress}
          style={({ pressed }) => [extra.gridPressable, pressed && { opacity: 0.92 }]}
        >
          <View style={extra.gridIconWrap}>
            <AppIcon name="warehouse" size={28} color={c.accent} weight="duotone" />
          </View>
          <Text style={extra.gridTitle} numberOfLines={2}>
            {warehouse.name}
          </Text>
          <View style={extra.gridFooter}>
            <AppBadge label={activeLabel} tone={isActive ? 'success' : 'warning'} dot />
            <Text translate={false} style={extra.gridQty}>{itemsLabel}</Text>
          </View>
        </Pressable>
      </View>
    );
  }

  const branchLabel = warehouse.branch?.name
    ? language === 'ar' && !warehouse.branch.name.trim().startsWith('فرع')
      ? `فرع ${warehouse.branch.name.trim()}`
      : warehouse.branch.name.trim()
    : language === 'fr'
      ? 'Sans succursale'
      : language === 'en'
        ? 'Unassigned branch'
        : 'غير مرتبط بفرع';
  const codeLabel = warehouse.code
    ? language === 'fr'
      ? `Code ${warehouse.code}`
      : language === 'en'
        ? `Code ${warehouse.code}`
        : `كود ${warehouse.code}`
    : language === 'fr'
      ? 'Sans code'
      : language === 'en'
        ? 'No code'
        : 'بدون كود';

  return (
    <EntityRow
      primary={warehouse.name}
      secondary={[codeLabel, warehouse.location].filter(Boolean).join(' · ')}
      meta={[branchLabel, productCount > 0 ? itemsLabel : null].filter(Boolean).join(' · ')}
      badgeLabel={activeLabel}
      badgeTone={isActive ? 'success' : 'warning'}
      fallback={<AppIcon name="warehouse" size={18} color={c.accent} weight="duotone" />}
      onPress={onPress}
      onLongPress={handleLongPress}
    />
  );
}

function createExtraStyles(c: ReturnType<typeof useColors>) {
  return StyleSheet.create({
    titleRow: { ...flexRow, alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
    compactPressable: { paddingBottom: spacing.sm },
    gridCard: { flex: 1, marginBottom: 0 },
    gridPressable: { padding: spacing.md, gap: spacing.sm, flex: 1 },
    gridIconWrap: {
      width: '100%',
      height: 96,
      borderRadius: radius.lg,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: c.surfaceMuted,
    },
    gridTitle: {
      ...textStart,
      fontSize: typography.small,
      fontFamily: fonts.bold,
      fontWeight: '700',
      color: c.text,
      minHeight: 36,
    },
    gridFooter: {
      ...flexRow,
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.xs,
    },
    gridQty: {
      fontSize: typography.tiny,
      fontFamily: fonts.medium,
      color: c.textMuted,
      writingDirection: appWritingDirection,
    },
  });
}
