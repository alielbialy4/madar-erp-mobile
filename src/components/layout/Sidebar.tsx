import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Animated,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppIcon } from '@/components/ui/AppIcon';
import { drawerShellLtr, isRtl, sidebarAreaRtl } from '@/constants/layout';
import { RtlModalRoot } from '@/components/layout/RtlModalRoot';
import { slideInX } from '@/utils/animations';
import { useColors } from '@/hooks/useColors';
import { radius } from '@/constants/spacing';
import { elevation } from '@/constants/elevation';
import {
  drawerWidthForScreen,
  SIDEBAR_BORDER,
  SIDEBAR_FOOTER_BTN_BG,
} from '@/constants/sidebarLayout';
import { SidebarPanel } from './SidebarPanel';
import type { SidebarNavAction } from '@/navigation/sidebarNavMap';
import { drawerClosedTranslateX } from '@/utils/rtl';
import { useTranslation } from 'react-i18next';

type Props = {
  visible: boolean;
  onClose: () => void;
  activeRoute?: string;
  onNavigate: (action: SidebarNavAction) => void;
  onOpenCommandPalette?: () => void;
};

export function Sidebar({
  visible,
  onClose,
  activeRoute,
  onNavigate,
  onOpenCommandPalette,
}: Props) {
  const c = useColors();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const drawerWidth = drawerWidthForScreen(screenWidth);
  const closedX = isRtl ? drawerClosedTranslateX(drawerWidth) : -drawerWidth;
  const [slideX] = useState(() => new Animated.Value(closedX));
  const drawerLeft = isRtl ? screenWidth - drawerWidth : 0;
  const panelElevation = useMemo(() => elevation(c, 'lg'), [c]);
  const drawerCornerStyle = isRtl
    ? { borderTopLeftRadius: radius.xl, borderBottomLeftRadius: radius.xl }
    : { borderTopRightRadius: radius.xl, borderBottomRightRadius: radius.xl };

  useEffect(() => {
    if (visible) {
      slideInX(slideX, closedX);
    } else {
      slideX.setValue(closedX);
    }
  }, [visible, slideX, closedX]);

  useEffect(() => {
    if (!visible || Platform.OS !== 'web' || typeof document === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, [visible, onClose]);

  const handleNavigate = useCallback(
    (action: SidebarNavAction) => {
      onClose();
      onNavigate(action);
    },
    [onClose, onNavigate],
  );

  const handleOpenCommandPalette = useCallback(() => {
    onClose();
    onOpenCommandPalette?.();
  }, [onClose, onOpenCommandPalette]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <RtlModalRoot style={drawerShellLtr}>
        <Pressable style={[styles.backdrop, { backgroundColor: c.overlay }]} onPress={onClose} />
        <Animated.View
          style={{
            position: 'absolute',
            top: 0,
            left: drawerLeft,
            bottom: 0,
            width: drawerWidth,
            paddingTop: insets.top,
            paddingBottom: insets.bottom,
            transform: [{ translateX: slideX }],
            backgroundColor: c.sidebar,
            ...drawerCornerStyle,
            ...panelElevation,
          }}
        >
          <View
            style={{
              flex: 1,
              overflow: 'hidden',
              ...drawerCornerStyle,
              ...sidebarAreaRtl,
              backgroundColor: c.sidebar,
            }}
          >
            <SidebarPanel
              activeRoute={activeRoute}
              onNavigate={handleNavigate}
              onOpenCommandPalette={onOpenCommandPalette ? handleOpenCommandPalette : undefined}
              expandActiveGroups={visible}
              headerRight={
                <Pressable
                  onPress={onClose}
                  accessibilityRole="button"
                  accessibilityLabel={t('Close')}
                  style={[
                    styles.closeBtn,
                    { backgroundColor: SIDEBAR_FOOTER_BTN_BG, borderColor: SIDEBAR_BORDER },
                  ]}
                  hitSlop={8}
                >
                  <AppIcon name="close" size={17} color={c.sidebarForeground} />
                </Pressable>
              }
            />
          </View>
        </Animated.View>
      </RtlModalRoot>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
});
