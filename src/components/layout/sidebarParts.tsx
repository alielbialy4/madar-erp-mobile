import React from 'react';
import { Platform, Pressable, View } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { flexRow, isRtl, textStart } from '@/constants/layout';
import { spacing, radius } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { resolveSidebarIcon } from '@/constants/sidebarIcons';
import type { MobileSidebarMenuItem } from '@/navigation/buildSidebarMenu';
import { isNavItemActive } from '@/navigation/sidebarNavMap';
import type { SidebarNavAction } from '@/navigation/sidebarNavMap';
import { chevronForwardIcon } from '@/utils/rtl';
import { Text } from '@/components/ui/AppText';
import { useColors } from '@/hooks/useColors';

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
    <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.xs }}>
      <Text style={{ ...textStart, fontSize: 10, letterSpacing: 0.5, fontFamily: fonts.bold, color: muted }}>{label}</Text>
    </View>
  );
}

export function SidebarNavItem({
  icon,
  label,
  active,
  branchActive = false,
  nested,
  expandable,
  expanded,
  onPress,
  fg,
  muted,
  border: _border,
  accent,
}: {
  icon: keyof typeof MaterialIcons.glyphMap;
  label: string;
  active: boolean;
  branchActive?: boolean;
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
  const c = useColors();

  const iconBoxBg = active
    ? accent
    : branchActive
      ? c.heroNavy
      : c.surfaceMuted;

  const iconColor = active || branchActive ? c.primaryForeground : muted;

  const labelColor = active ? accent : branchActive ? fg : muted;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active, expanded: expandable ? expanded : undefined }}
      style={(state) => {
        const { pressed } = state;
        const hovered = (state as { hovered?: boolean }).hovered;
        const focused = (state as { focused?: boolean }).focused;
        return [
          {
            ...flexRow,
            alignItems: 'center',
            gap: spacing.sm,
            minHeight: nested ? 40 : 44,
            paddingHorizontal: spacing.md,
            paddingVertical: 6,
            borderRadius: radius.lg,
            marginHorizontal: nested ? 0 : spacing.sm,
            borderWidth: 1,
            borderColor: active
              ? c.primarySoftBorder
              : branchActive
                ? c.borderSubtle
                : focused
                  ? c.ring
                  : 'transparent',
            backgroundColor: active
              ? c.primarySoftMuted
              : branchActive
                ? c.surfaceMuted
                : pressed
                  ? c.surfaceHover
                  : hovered
                    ? c.surfaceMuted
                    : 'transparent',
            ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null),
          },
        ];
      }}
    >
      <View
        style={{
          width: nested ? 26 : 28,
          height: nested ? 26 : 28,
          borderRadius: radius.md,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: iconBoxBg,
        }}
      >
        <MaterialIcons name={icon} size={nested ? 15 : 16} color={iconColor} />
      </View>
      <Text
        style={{
          ...textStart,
          flex: 1,
          fontSize: nested ? typography.small : typography.body,
          fontFamily: active || branchActive ? fonts.bold : fonts.medium,
          fontWeight: active || branchActive ? '700' : '500',
          color: labelColor,
        }}
        numberOfLines={1}
      >
        {label}
      </Text>
      {expandable ? (
        <MaterialIcons
          name={expanded ? 'expand-less' : chevronForwardIcon()}
          size={18}
          color={branchActive ? fg : muted}
        />
      ) : active ? (
        <View
          style={{
            width: 6,
            height: 6,
            borderRadius: 3,
            backgroundColor: accent,
          }}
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
  const c = useColors();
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
      <View style={{ gap: 2 }}>
        <SidebarNavItem
          icon={icon}
          label={item.label}
          active={routeActive}
          branchActive={branchActive}
          expandable
          expanded={isOpen}
          onPress={() => onToggle(menuKey)}
          fg={fg}
          muted={muted}
          border={border}
          accent={accent}
        />
        {isOpen ? (
          <View
            style={{
              gap: 4,
              marginTop: 4,
              marginBottom: 4,
              ...(isRtl
                ? {
                    marginRight: spacing.xl,
                    marginLeft: spacing.sm,
                    paddingRight: spacing.sm,
                    borderRightWidth: 1.5,
                    borderRightColor: branchActive ? c.primarySoftBorder : c.borderSubtle,
                  }
                : {
                    marginLeft: spacing.xl,
                    marginRight: spacing.sm,
                    paddingLeft: spacing.sm,
                    borderLeftWidth: 1.5,
                    borderLeftColor: branchActive ? c.primarySoftBorder : c.borderSubtle,
                  }),
            }}
          >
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
      nested={depth > 0}
      onPress={() => onNavigate(item.nav!)}
      fg={fg}
      muted={muted}
      border={border}
      accent={accent}
    />
  );
}
