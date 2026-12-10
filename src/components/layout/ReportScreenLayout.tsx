import React, { useMemo } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppScreen } from './AppScreen';
import { ModuleHeader } from './ModuleHeader';
import { elevation } from '@/constants/elevation';
import { radius, spacing } from '@/constants/spacing';
import { useColors } from '@/hooks/useColors';
import { useOptionalGoBack } from '@/hooks/useOptionalGoBack';
import { getProductLayoutTier, isProductTablet, productContentMaxWidth } from '@/constants/productLayout';

type Props = {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  children: React.ReactNode;
  filters?: React.ReactNode;
  exportActions?: React.ReactNode;
  headerRight?: React.ReactNode;
};

export function ReportScreenLayout({
  title,
  subtitle,
  onBack,
  children,
  filters,
  exportActions,
  headerRight,
}: Props) {
  const c = useColors();
  const { i18n } = useTranslation();
  const { width } = useWindowDimensions();
  const tier = getProductLayoutTier(width);
  const tablet = isProductTablet(tier);
  const defaultBack = useOptionalGoBack();
  const resolvedBack = onBack ?? defaultBack;
  const lang = i18n.resolvedLanguage ?? i18n.language ?? 'ar';
  const eyebrow = lang.startsWith('fr') ? 'Rapports' : lang.startsWith('en') ? 'Reports' : 'التقارير';

  const styles = useMemo(
    () =>
      StyleSheet.create({
        frame: {
          width: '100%',
          maxWidth: productContentMaxWidth(tier),
          alignSelf: 'center',
          gap: spacing.lg,
          paddingHorizontal: tablet ? spacing.xxl : spacing.lg,
          paddingTop: spacing.md,
          paddingBottom: spacing.xxxl,
        },
        filterCard: {
          padding: spacing.md,
          borderRadius: radius.card,
          borderWidth: 1,
          borderColor: c.borderSubtle,
          backgroundColor: c.surface,
        },
        content: {
          gap: spacing.lg,
        },
      }),
    [c.borderSubtle, c.surface, tablet, tier],
  );

  return (
    <AppScreen title={title} noHeader scroll contentStyle={{ padding: 0, maxWidth: undefined }}>
      <View style={styles.frame}>
        <ModuleHeader
          eyebrow={eyebrow}
          title={title}
          subtitle={subtitle}
          compact
          onBack={resolvedBack}
          headerRight={headerRight}
          actions={exportActions}
        />
        {filters ? <View style={[styles.filterCard, elevation(c, 'sm')]}>{filters}</View> : null}
        <View style={styles.content}>{children}</View>
      </View>
    </AppScreen>
  );
}
