import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppIcon } from '@/components/ui/AppIcon';
import { flexRow, textStart } from '@/constants/layout';
import { spacing, radius } from '@/constants/spacing';
import { fonts } from '@/constants/fonts';
import { resolveSidebarIcon } from '@/constants/sidebarIcons';
import type { MobileSidebarMenuItem } from '@/navigation/buildSidebarMenu';
import { isNavItemActive } from '@/navigation/sidebarNavMap';
import type { SidebarNavAction } from '@/navigation/sidebarNavMap';
import { chevronForwardIcon } from '@/utils/rtl';
import { Text } from '@/components/ui/AppText';
import {
  SIDEBAR_BORDER,
  SIDEBAR_ICON_ACTIVE_BG,
  SIDEBAR_ITEM_ACTIVE_BG,
  SIDEBAR_ITEM_PRESSED_BG,
} from '@/constants/sidebarLayout';

export function getMenuKey(item: MobileSidebarMenuItem, index: number): string {
  if (item.type === 'section') return `section:${item.label}:${index}`;
  return item.id ?? `item:${item.label}:${index}`;
}

export function hasActiveDescendant(item: MobileSidebarMenuItem, activeRoute?: string): boolean {
  if (isNavItemActive(item, activeRoute)) return true;
  return Boolean(item.subItems?.some((sub) => hasActiveDescendant(sub, activeRoute)));
}

export function SidebarSectionHeader({ label, muted }: { label: string; muted: string; border: string }) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={[styles.sectionText, { color: muted }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

export function SidebarNavItem({
  icon,
  label,
  active,
  showIndicator = false,
  nested,
  expandable,
  expanded,
  onPress,
  fg,
  muted,
  border: _border,
  accent,
}: {
  icon: string;
  label: string;
  active: boolean;
  showIndicator?: boolean;
  nested?: boolean;
  expandable?: boolean;
  expanded?: boolean;
  onPress: () => void;
  fg: string;
  muted: string;
  border: string;
  accent: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active, expanded: expandable ? expanded : undefined }}
      style={({ pressed }) => [
        styles.item,
        nested ? styles.itemNested : undefined,
        active ? styles.itemActive : undefined,
        pressed && !active ? styles.itemPressed : undefined,
      ]}
    >
      {showIndicator ? (
        <View
          pointerEvents="none"
          style={[styles.indicator, { backgroundColor: accent }]}
        />
      ) : null}
      <View
        style={[
          styles.iconSlot,
          nested ? styles.iconSlotNested : undefined,
          active && !nested ? { backgroundColor: SIDEBAR_ICON_ACTIVE_BG } : undefined,
        ]}
      >
        <AppIcon
          name={icon}
          size={nested ? 15 : 18}
          color={active ? (nested ? accent : fg) : muted}
          weight={active ? 'fill' : 'regular'}
        />
      </View>
      <Text
        style={[
          styles.itemLabel,
          nested ? styles.itemLabelNested : undefined,
          {
            fontFamily: active ? fonts.bold : fonts.medium,
            color: active ? fg : muted,
          },
        ]}
        numberOfLines={1}
      >
        {label}
      </Text>
      {expandable ? (
        <AppIcon
          name={expanded ? 'expand-more' : chevronForwardIcon()}
          size={15}
          color={active ? fg : muted}
        />
      ) : null}
    </Pressable>
  );
}

export function SidebarTree({
  item,
  index,
  depth,
  activeRoute,
  openMenus,
  onToggle,
  onNavigate,
  fg,
  muted,
  border,
  accent,
}: {
  item: MobileSidebarMenuItem;
  index: number;
  depth: number;
  activeRoute?: string;
  openMenus: Record<string, boolean>;
  onToggle: (key: string) => void;
  onNavigate: (action: SidebarNavAction) => void;
  fg: string;
  muted: string;
  border: string;
  accent: string;
}) {
  const menuKey = getMenuKey(item, index);

  if (item.type === 'section') {
    return <SidebarSectionHeader label={item.label} muted={muted} border={border} />;
  }

  const icon = resolveSidebarIcon(item.icon);
  const routeActive = isNavItemActive(item, activeRoute);
  const branchActive = hasActiveDescendant(item, activeRoute);
  const hasChildren = Boolean(item.subItems?.length);
  const isOpen = Boolean(openMenus[menuKey]);

  if (hasChildren) {
    return (
      <View style={styles.groupBlock}>
        <SidebarNavItem
          icon={icon}
          label={item.label}
          active={branchActive}
          showIndicator={false}
          expandable
          expanded={isOpen}
          onPress={() => onToggle(menuKey)}
          fg={fg}
          muted={muted}
          border={border}
          accent={accent}
        />
        {isOpen ? (
          <View style={styles.subList}>
            {item.subItems!.map((sub, idx) => (
              <SidebarTree
                key={`${menuKey}-sub-${idx}`}
                item={sub}
                index={idx}
                depth={depth + 1}
                activeRoute={activeRoute}
                openMenus={openMenus}
                onToggle={onToggle}
                onNavigate={onNavigate}
                fg={fg}
                muted={muted}
                border={border}
                accent={accent}
              />
            ))}
          </View>
        ) : null}
      </View>
    );
  }

  if (!item.nav) return null;
  return (
    <SidebarNavItem
      icon={icon}
      label={item.label}
      active={routeActive}
      showIndicator={routeActive}
      nested={depth > 0}
      onPress={() => onNavigate(item.nav!)}
      fg={fg}
      muted={muted}
      border={border}
      accent={accent}
    />
  );
}

const styles = StyleSheet.create({
  sectionHeader: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg - 2,
    paddingBottom: 6,
  },
  sectionText: {
    ...textStart,
    fontSize: 10.5,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    fontFamily: fonts.bold,
  },
  groupBlock: {
    marginBottom: 1,
  },
  subList: {
    marginStart: spacing.lg + 6,
    marginEnd: spacing.sm,
    paddingStart: spacing.xs,
    borderStartWidth: 1,
    borderStartColor: SIDEBAR_BORDER,
    marginTop: 2,
    marginBottom: 4,
    gap: 1,
  },
  item: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.sm + 2,
    minHeight: 38,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.md,
    marginHorizontal: spacing.sm + 2,
    marginVertical: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  itemNested: {
    marginHorizontal: 0,
    minHeight: 34,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 5,
    gap: spacing.sm,
  },
  itemActive: {
    backgroundColor: SIDEBAR_ITEM_ACTIVE_BG,
  },
  itemPressed: {
    backgroundColor: SIDEBAR_ITEM_PRESSED_BG,
  },
  indicator: {
    position: 'absolute',
    top: 7,
    bottom: 7,
    start: 0,
    width: 3,
    borderRadius: 2,
  },
  iconSlot: {
    width: 26,
    height: 26,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  iconSlotNested: {
    width: 20,
    height: 20,
  },
  itemLabel: {
    ...textStart,
    flex: 1,
    fontSize: 13.5,
    lineHeight: 18,
  },
  itemLabelNested: {
    fontSize: 12.5,
    lineHeight: 17,
  },
});
