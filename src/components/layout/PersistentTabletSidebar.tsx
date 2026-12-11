import React from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppIcon } from '@/components/ui/AppIcon';
import { isRtl, sidebarAreaRtl } from '@/constants/layout';
import { radius } from '@/constants/spacing';
import {
  SIDEBAR_BORDER,
  SIDEBAR_FOOTER_BTN_BG,
  SIDEBAR_ITEM_PRESSED_BG,
  SIDEBAR_WIDTH,
} from '@/constants/sidebarLayout';
import { useColors } from '@/hooks/useColors';
import { SidebarPanel } from './SidebarPanel';
import type { SidebarNavAction } from '@/navigation/sidebarNavMap';

type Props = {
  activeRoute?: string;
  onNavigate: (action: SidebarNavAction) => void;
  onOpenCommandPalette?: () => void;
  onCollapseToRail?: () => void;
};

export function PersistentTabletSidebar({
  activeRoute,
  onNavigate,
  onOpenCommandPalette,
  onCollapseToRail,
}: Props) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { i18n } = useTranslation();

  if (width < 1080) return null;

  const lang = i18n.resolvedLanguage ?? i18n.language ?? 'ar';
  const collapseLabel = lang.startsWith('fr')
    ? 'Réduire en rail'
    : lang.startsWith('en')
      ? 'Collapse to rail'
      : 'طي القائمة إلى شريط مصغر';

  return (
    <View
      style={{
        ...sidebarAreaRtl,
        width: SIDEBAR_WIDTH,
        backgroundColor: c.sidebar,
        ...(isRtl
          ? { borderLeftWidth: 1, borderLeftColor: SIDEBAR_BORDER }
          : { borderRightWidth: 1, borderRightColor: SIDEBAR_BORDER }),
        paddingTop: insets.top,
        paddingBottom: insets.bottom,
      }}
    >
      <SidebarPanel
        activeRoute={activeRoute}
        onNavigate={onNavigate}
        onOpenCommandPalette={onOpenCommandPalette}
        expandActiveGroups
        headerRight={
          onCollapseToRail ? (
            <Pressable
              onPress={onCollapseToRail}
              accessibilityRole="button"
              accessibilityLabel={collapseLabel}
              hitSlop={6}
              style={({ pressed }) => [
                styles.collapseBtn,
                {
                  backgroundColor: pressed ? SIDEBAR_ITEM_PRESSED_BG : SIDEBAR_FOOTER_BTN_BG,
                  borderColor: SIDEBAR_BORDER,
                },
              ]}
            >
              <AppIcon name="sidebar" size={16} color={c.sidebarForeground} />
            </Pressable>
          ) : undefined
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  collapseBtn: {
    width: 32,
    height: 32,
    borderRadius: radius.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
});
