import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { AppText } from '@/components/ui/AppText';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppSwitch } from '@/components/ui/AppSwitch';
import { useColors } from '@/hooks/useColors';
import { fonts } from '@/constants/fonts';
import { flexRow, textStart } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';

export type SettingsTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'accent';

function resolveTone(c: ReturnType<typeof useColors>, tone: SettingsTone = 'neutral') {
  switch (tone) {
    case 'success':
      return { fg: c.success, bg: c.softSuccess, border: c.softSuccessBorder };
    case 'warning':
      return { fg: c.warning, bg: c.softWarning, border: c.softWarningBorder };
    case 'danger':
      return { fg: c.danger, bg: c.softDanger, border: c.softDangerBorder };
    case 'info':
      return { fg: c.info, bg: c.softInfo, border: c.softInfoBorder };
    case 'accent':
      return { fg: c.brandAccent, bg: c.accentSoft, border: c.accentBorder };
    default:
      return { fg: c.textMuted, bg: c.surfaceMuted, border: c.borderSubtle };
  }
}

export function SettingsSection({
  title,
  description,
  icon,
  badge,
  badgeTone = 'neutral',
  children,
}: {
  title: string;
  description?: string;
  icon?: keyof typeof MaterialIcons.glyphMap;
  badge?: string;
  badgeTone?: SettingsTone;
  children: React.ReactNode;
}) {
  const c = useColors();
  const tone = resolveTone(c, badgeTone);

  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <View style={styles.sectionTitleRow}>
          {icon ? (
            <View style={[styles.sectionIconBox, { backgroundColor: c.softPrimary }]}>
              <MaterialIcons name={icon} size={16} color={c.primary} />
            </View>
          ) : null}
          <AppText style={[styles.sectionTitle, { color: c.text }]}>{title}</AppText>
        </View>
        {badge ? (
          <View style={[styles.pill, { backgroundColor: tone.bg, borderColor: tone.border }]}>
            <AppText style={[styles.pillText, { color: tone.fg }]}>{badge}</AppText>
          </View>
        ) : null}
      </View>
      {description ? (
        <AppText style={[styles.sectionDesc, { color: c.textMuted }]}>{description}</AppText>
      ) : null}
      <View
        style={[
          styles.sectionCard,
          { backgroundColor: c.surface, borderColor: c.border },
        ]}
      >
        {children}
      </View>
    </View>
  );
}

export function SettingsNavigationRow({
  title,
  subtitle,
  icon,
  iconTone = 'neutral',
  statusLabel,
  statusTone = 'neutral',
  onPress,
  disabled,
  showDivider = true,
}: {
  title: string;
  subtitle?: string;
  icon?: keyof typeof MaterialIcons.glyphMap;
  iconTone?: SettingsTone;
  statusLabel?: string;
  statusTone?: SettingsTone;
  onPress: () => void;
  disabled?: boolean;
  showDivider?: boolean;
}) {
  const c = useColors();
  const iTone = resolveTone(c, iconTone);
  const sTone = resolveTone(c, statusTone);

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: Boolean(disabled) }}
      style={({ pressed }) => [
        styles.row,
        showDivider && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.borderSubtle },
        { opacity: disabled ? 0.5 : pressed ? 0.78 : 1 },
      ]}
    >
      {icon ? (
        <View style={[styles.rowIcon, { backgroundColor: iTone.bg }]}>
          <MaterialIcons name={icon} size={20} color={iTone.fg} />
        </View>
      ) : null}
      <View style={styles.rowBody}>
        <AppText style={[styles.rowTitle, { color: c.text }]} numberOfLines={2}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText style={[styles.rowSubtitle, { color: c.textMuted }]} numberOfLines={2}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {statusLabel ? (
        <View style={[styles.pill, { backgroundColor: sTone.bg, borderColor: sTone.border }]}>
          <AppText style={[styles.pillText, { color: sTone.fg }]} numberOfLines={1}>
            {statusLabel}
          </AppText>
        </View>
      ) : null}
      <AppIcon name="caret-right" size={16} color={c.textCaption} />
    </Pressable>
  );
}

export function SettingsValueRow({
  label,
  value,
  hint,
  tone = 'neutral',
  showDivider = true,
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: SettingsTone;
  showDivider?: boolean;
}) {
  const c = useColors();
  const t = resolveTone(c, tone);

  return (
    <View
      style={[
        styles.row,
        showDivider && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.borderSubtle },
      ]}
    >
      <View style={styles.rowBody}>
        <AppText style={[styles.rowTitle, { color: c.text }]}>{label}</AppText>
        {hint ? (
          <AppText style={[styles.rowSubtitle, { color: c.textMuted }]}>{hint}</AppText>
        ) : null}
      </View>
      <AppText
        style={[
          styles.valueText,
          { color: tone === 'neutral' ? c.text : t.fg },
        ]}
        numberOfLines={2}
      >
        {value}
      </AppText>
    </View>
  );
}

export function SettingsToggleRow({
  title,
  subtitle,
  value,
  onValueChange,
  disabled,
  statusLabel,
  statusTone = 'neutral',
  showDivider = true,
}: {
  title: string;
  subtitle?: string;
  value: boolean;
  onValueChange: (next: boolean) => void;
  disabled?: boolean;
  statusLabel?: string;
  statusTone?: SettingsTone;
  showDivider?: boolean;
}) {
  const c = useColors();
  const sTone = resolveTone(c, statusTone);

  return (
    <View
      style={[
        styles.row,
        showDivider && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.borderSubtle },
        { opacity: disabled ? 0.55 : 1 },
      ]}
    >
      <View style={styles.rowBody}>
        <View style={styles.toggleTitleRow}>
          <AppText style={[styles.rowTitle, { color: c.text }]}>{title}</AppText>
          {statusLabel ? (
            <View style={[styles.pill, { backgroundColor: sTone.bg, borderColor: sTone.border }]}>
              <AppText style={[styles.pillText, { color: sTone.fg }]}>{statusLabel}</AppText>
            </View>
          ) : null}
        </View>
        {subtitle ? (
          <AppText style={[styles.rowSubtitle, { color: c.textMuted }]}>{subtitle}</AppText>
        ) : null}
      </View>
      <AppSwitch
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        accessibilityLabel={title}
        trackColor={{ false: c.borderStrong, true: c.brandAccent }}
        thumbColor="#FFFFFF"
      />
    </View>
  );
}

export function SettingsStatusBanner({
  title,
  message,
  tone = 'warning',
  actionLabel,
  onAction,
}: {
  title: string;
  message: string;
  tone?: SettingsTone;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const c = useColors();
  const t = resolveTone(c, tone);
  const iconName: keyof typeof MaterialIcons.glyphMap =
    tone === 'danger' ? 'error-outline'
      : tone === 'success' ? 'check-circle-outline'
        : tone === 'info' ? 'info-outline'
          : 'warning-amber';

  return (
    <View
      style={[
        styles.banner,
        {
          backgroundColor: t.bg,
          borderColor: t.border,
          borderStartWidth: 3.5,
          borderStartColor: t.fg,
        },
      ]}
    >
      <View style={styles.bannerHeader}>
        <MaterialIcons name={iconName} size={18} color={t.fg} />
        <AppText style={[styles.bannerTitle, { color: c.text }]}>{title}</AppText>
      </View>
      <AppText style={[styles.bannerMsg, { color: c.textMuted }]}>{message}</AppText>
      {actionLabel && onAction ? (
        <Pressable
          onPress={onAction}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.bannerBtn,
            { backgroundColor: c.surface, borderColor: t.border, opacity: pressed ? 0.8 : 1 },
          ]}
        >
          <AppText style={[styles.bannerBtnText, { color: t.fg }]}>{actionLabel}</AppText>
          <AppIcon name="caret-right" size={14} color={t.fg} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: spacing.xs + 2,
  },
  sectionHeader: {
    ...flexRow,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingHorizontal: 2,
  },
  sectionTitleRow: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.xs + 2,
    flex: 1,
  },
  sectionIconBox: {
    width: 28,
    height: 28,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionTitle: {
    fontFamily: fonts.bold,
    fontSize: 14.5,
    ...textStart,
  },
  sectionDesc: {
    fontFamily: fonts.regular,
    fontSize: 12,
    lineHeight: 17,
    paddingHorizontal: 2,
    ...textStart,
  },
  sectionCard: {
    borderRadius: radius.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  row: {
    ...flexRow,
    alignItems: 'center',
    minHeight: 54,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    gap: spacing.sm + 2,
  },
  rowIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  rowBody: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  toggleTitleRow: {
    ...flexRow,
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs + 2,
  },
  rowTitle: {
    fontFamily: fonts.bold,
    fontSize: 13.5,
    lineHeight: 19,
    ...textStart,
  },
  rowSubtitle: {
    fontFamily: fonts.regular,
    fontSize: 12,
    lineHeight: 17,
    ...textStart,
  },
  valueText: {
    fontFamily: fonts.bold,
    fontSize: 12.5,
    maxWidth: '48%',
    textAlign: 'left',
  },
  pill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: radius.pill,
    borderWidth: 1,
    flexShrink: 0,
  },
  pillText: {
    fontFamily: fonts.bold,
    fontSize: 11,
  },
  banner: {
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.md,
    gap: spacing.xs + 2,
  },
  bannerHeader: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.xs + 2,
  },
  bannerTitle: {
    fontFamily: fonts.bold,
    fontSize: 13.5,
    flex: 1,
    ...textStart,
  },
  bannerMsg: {
    fontFamily: fonts.regular,
    fontSize: 12.5,
    lineHeight: 18,
    ...textStart,
  },
  bannerBtn: {
    ...flexRow,
    alignSelf: 'flex-start',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: radius.md,
    borderWidth: 1,
    marginTop: 2,
  },
  bannerBtnText: {
    fontFamily: fonts.bold,
    fontSize: 12,
  },
});
