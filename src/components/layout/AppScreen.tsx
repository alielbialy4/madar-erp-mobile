import React, { PropsWithChildren, RefObject } from 'react';
import { KeyboardAvoidingView, Platform, RefreshControl, ScrollView, StyleSheet, View, ViewStyle, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { APP_HEADER_HEIGHT, OFFLINE_BANNER_HEIGHT } from '@/constants/layout';
import { useColors } from '@/hooks/useColors';
import { spacing } from '@/constants/spacing';
import { getProductLayoutTier, isProductTablet } from '@/constants/productLayout';
import { useKeyboardHeight } from '@/hooks/useKeyboardHeight';
import { useTabBarBottomInset } from '@/hooks/useTabBarBottomInset';
import { useOptionalGoBack } from '@/hooks/useOptionalGoBack';
import { useNetworkStore } from '@/store/networkStore';
import { AppHeader } from './AppHeader';
import { OfflineBanner } from './OfflineBanner';

type Props = PropsWithChildren<{
  title: string;
  subtitle?: string;
  onBack?: () => void;
  scroll?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  contentStyle?: ViewStyle;
  headerRight?: React.ReactNode;
  noHeader?: boolean;
  safeEdges?: ('top' | 'bottom' | 'left' | 'right')[];
  scrollRef?: RefObject<ScrollView | null>;
}>;

export function AppScreen({
  title,
  subtitle,
  onBack,
  scroll = true,
  refreshing,
  onRefresh,
  children,
  contentStyle,
  headerRight,
  noHeader,
  safeEdges,
  scrollRef,
}: Props) {
  const c = useColors();
  const { width } = useWindowDimensions();
  const tablet = isProductTablet(getProductLayoutTier(width));
  const tabBarInset = useTabBarBottomInset(spacing.md);
  const keyboardHeight = useKeyboardHeight();
  const isOnline = useNetworkStore((state) => state.isOnline);
  const defaultBack = useOptionalGoBack();
  const handleBack = onBack ?? defaultBack;
  const showHeader = !noHeader;
  const edges = safeEdges ?? ['left', 'right'];

  const keyboardVerticalOffset =
    Platform.OS === 'ios'
      ? (showHeader ? APP_HEADER_HEIGHT : 0) + (isOnline ? 0 : OFFLINE_BANNER_HEIGHT)
      : 0;
  const keyboardExtraPadding = keyboardHeight > 0 ? spacing.xl : 0;
  const scrollPaddingBottom = tabBarInset + keyboardExtraPadding;
  const horizontalGutter = tablet ? spacing.xxl : spacing.lg;

  const content = (
    <View
      style={[
        scroll
          ? {
              flex: 1,
              width: '100%',
              maxWidth: 1280,
              alignSelf: 'center',
              paddingHorizontal: horizontalGutter,
              paddingTop: spacing.lg,
              paddingBottom: spacing.md,
              gap: spacing.lg,
            }
          : {
              flex: 1,
              width: '100%',
              maxWidth: 1280,
              alignSelf: 'center',
              padding: horizontalGutter,
              gap: spacing.md,
            },
        contentStyle,
      ]}
    >
      {children}
    </View>
  );

  return (
    <View style={[styles.root, { backgroundColor: c.background }]}>
      <SafeAreaView style={styles.safeArea} edges={edges}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.select({ ios: 'padding', android: undefined })}
          keyboardVerticalOffset={keyboardVerticalOffset}
        >
          {showHeader ? (
            <AppHeader title={title} subtitle={subtitle} onBack={handleBack} right={headerRight} />
          ) : null}
          <OfflineBanner />
          {scroll ? (
            <ScrollView
              ref={scrollRef}
              style={{ flex: 1 }}
              contentContainerStyle={{ flexGrow: 1, width: '100%', paddingBottom: scrollPaddingBottom }}
              refreshControl={
                onRefresh ? (
                  <RefreshControl
                    refreshing={Boolean(refreshing)}
                    onRefresh={onRefresh}
                    tintColor={c.accent}
                    colors={[c.accent]}
                  />
                ) : undefined
              }
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              showsVerticalScrollIndicator={false}
            >
              {content}
            </ScrollView>
          ) : (
            content
          )}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
});
