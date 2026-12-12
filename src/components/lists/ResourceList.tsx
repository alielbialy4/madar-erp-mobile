import React, { useMemo } from 'react';
import { FlatList, ListRenderItem, RefreshControl, StyleSheet, View, ViewStyle, useWindowDimensions } from 'react-native';
import { useColors } from '@/hooks/useColors';
import type { AppColors } from '@/constants/colors';
import { radius, spacing } from '@/constants/spacing';
import { getProductLayoutTier, isProductTablet } from '@/constants/productLayout';
import { useListLayoutInset } from '@/components/layout/listLayoutContext';
import { useTabBarBottomInset } from '@/hooks/useTabBarBottomInset';
import { AppEmptyState, AppErrorState, AppLoadingState } from '@/components/feedback';

type Props<T> = {
  data: T[];
  loading?: boolean;
  error?: string | null;
  refreshing?: boolean;
  onRefresh?: () => void;
  onEndReached?: () => void;
  renderItem: ListRenderItem<T>;
  keyExtractor: (item: T, index: number) => string;
  emptyTitle?: string;
  emptyMessage?: string;
  emptyCtaLabel?: string;
  onEmptyCta?: () => void;
  noPadding?: boolean;
  numColumns?: number;
  columnWrapperStyle?: ViewStyle;
  itemGap?: number;
  header?: React.ReactNode;
  footer?: React.ReactNode;
};

export function ResourceList<T>({
  data,
  loading,
  error,
  refreshing,
  onRefresh,
  onEndReached,
  renderItem,
  keyExtractor,
  emptyTitle,
  emptyMessage,
  emptyCtaLabel,
  onEmptyCta,
  noPadding,
  numColumns,
  columnWrapperStyle,
  itemGap,
  header,
  footer,
}: Props<T>) {
  const tabBarInset = useTabBarBottomInset(spacing.lg);
  const c = useColors();
  const { width } = useWindowDimensions();
  const tablet = isProductTablet(getProductLayoutTier(width));
  const insetProvided = useListLayoutInset();
  const styles = useMemo(() => createStyles(c, tablet, insetProvided), [c, tablet, insetProvided]);
  const contentStyle = useMemo(
    () => [
      styles.content,
      { paddingBottom: tabBarInset + (tablet ? spacing.lg : 76) },
      noPadding ? styles.noPadding : undefined,
    ],
    [noPadding, tabBarInset, tablet, styles],
  );

  if (loading && data.length === 0) return <AppLoadingState variant="skeleton" skeletonRows={8} />;
  if (error && data.length === 0) return <AppErrorState message={error} onRetry={onRefresh} />;

  return (
    <FlatList
      data={data}
      numColumns={numColumns}
      columnWrapperStyle={numColumns && numColumns > 1 ? columnWrapperStyle : undefined}
      keyExtractor={keyExtractor}
      renderItem={renderItem}
      style={styles.list}
      contentContainerStyle={contentStyle}
      ItemSeparatorComponent={() => <View style={itemGap ? { height: itemGap } : styles.gap} />}
      refreshControl={
        onRefresh ? (
          <RefreshControl refreshing={Boolean(refreshing)} onRefresh={onRefresh} tintColor={c.accent} />
        ) : undefined
      }
      onEndReached={onEndReached}
      onEndReachedThreshold={0.4}
      ListHeaderComponent={header ? <View style={{ marginBottom: spacing.sm }}>{header}</View> : undefined}
      ListFooterComponent={footer ? <View style={{ marginTop: spacing.sm }}>{footer}</View> : undefined}
      ListEmptyComponent={
        <View style={styles.emptyCard}>
          <AppEmptyState title={emptyTitle} message={emptyMessage} ctaLabel={emptyCtaLabel} onCtaPress={onEmptyCta} />
        </View>
      }
    />
  );
}

function createStyles(c: AppColors, tablet: boolean, insetProvided: boolean) {
  return StyleSheet.create({
    list: {
      flex: 1,
    },
    content: {
      width: '100%',
      maxWidth: insetProvided ? undefined : 1280,
      alignSelf: 'center',
      paddingHorizontal: insetProvided ? 0 : tablet ? spacing.xxl : spacing.lg,
      paddingTop: spacing.xs,
      flexGrow: 1,
    },
    noPadding: {
      paddingHorizontal: 0,
      paddingTop: 0,
    },
    gap: {
      height: 0,
    },
    emptyCard: {
      backgroundColor: c.surface,
      borderRadius: radius.card,
      borderWidth: 1,
      borderColor: c.borderSubtle,
      paddingVertical: spacing.xl,
      marginTop: spacing.xs,
    },
  });
}
