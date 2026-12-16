import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useTranslation } from 'react-i18next';
import { flexRow, textStart } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { HEADER_CHROME } from '@/constants/headerChrome';
import { elevation } from '@/constants/elevation';
import { useColors } from '@/hooks/useColors';
import { useBranchStore } from '@/store/branchStore';
import { useAuthStore } from '@/store/authStore';
import { canUseGlobalView } from '@/utils/permissions';
import { normalizeApiError } from '@/utils/errors';
import { useToast } from '@/components/feedback';
import { AppBottomSheet } from '@/components/layout/AppBottomSheet';
import { AppTextInput } from '@/components/ui/AppTextInput';
import { AppText } from '@/components/ui/AppText';
import type { Branch } from '@/types/api';

export function getBranchDisplayLabel(
  viewMode: 'global' | 'branch',
  activeBranch: Branch | null,
  allBranchesLabel = 'كل الفروع',
): string {
  if (viewMode === 'global') return allBranchesLabel;
  if (!activeBranch) return allBranchesLabel;
  return activeBranch.name;
}

function canSwitchBranches(
  branches: Branch[],
  viewMode: 'global' | 'branch',
  user: ReturnType<typeof useAuthStore.getState>['user'],
): boolean {
  return (
    branches.length > 1 ||
    canUseGlobalView(user) ||
    (branches.length >= 1 && viewMode === 'global')
  );
}

type BranchRowProps = {
  icon: 'public' | 'store';
  title: string;
  subtitle?: string;
  code?: string | null;
  activeBadge?: string;
  secondaryBadge?: string;
  selected: boolean;
  disabled: boolean;
  onPress: () => void;
};

function BranchRow({
  icon,
  title,
  subtitle,
  code,
  activeBadge,
  secondaryBadge,
  selected,
  disabled,
  onPress,
}: BranchRowProps) {
  const c = useColors();

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.sheetRow,
        {
          backgroundColor: selected
            ? c.primarySoftMuted
            : pressed
              ? c.surfaceMuted
              : c.surface,
          borderColor: selected ? c.accent : pressed ? c.borderStrong : c.border,
          borderWidth: selected ? 1.5 : 1,
          opacity: disabled ? 0.55 : 1,
        },
        selected ? elevation(c, 'sm') : null,
      ]}
      accessibilityRole="button"
      accessibilityState={{ selected, disabled }}
    >
      <View
        style={[
          styles.sheetIconWell,
          {
            backgroundColor: selected ? c.primarySoftStrong : c.surfaceMuted,
            borderColor: selected ? c.primarySoftBorder : c.borderSubtle,
          },
        ]}
      >
        <MaterialIcons
          name={icon}
          size={HEADER_CHROME.sheetIconSize + 1}
          color={selected ? c.accent : c.heroNavy}
        />
      </View>

      <View style={styles.sheetCopy}>
        <View style={styles.sheetTitleRow}>
          <AppText style={[styles.sheetTitle, { color: c.text }]} numberOfLines={1}>
            {title}
          </AppText>
          {secondaryBadge ? (
            <View
              style={[
                styles.metaBadge,
                {
                  backgroundColor: c.softInfo,
                  borderColor: c.softInfoBorder,
                },
              ]}
            >
              <AppText style={[styles.metaBadgeText, { color: c.heroNavy }]}>{secondaryBadge}</AppText>
            </View>
          ) : null}
          {selected && activeBadge ? (
            <View
              style={[
                styles.metaBadge,
                {
                  backgroundColor: c.accentSoft,
                  borderColor: c.accentBorder,
                },
              ]}
            >
              <AppText style={[styles.metaBadgeText, { color: c.accent }]}>{activeBadge}</AppText>
            </View>
          ) : null}
        </View>

        {code ? (
          <View style={styles.sheetMetaRow}>
            <View
              style={[
                styles.sheetCodePill,
                {
                  backgroundColor: selected ? c.surface : c.surfaceMuted,
                  borderColor: selected ? c.primarySoftBorder : c.borderSubtle,
                },
              ]}
            >
              <AppText style={[styles.sheetCodeText, { color: c.textMuted }]} numberOfLines={1}>
                {code}
              </AppText>
            </View>
          </View>
        ) : subtitle ? (
          <AppText style={[styles.sheetSubtitle, { color: c.textMuted }]} numberOfLines={2}>
            {subtitle}
          </AppText>
        ) : null}
      </View>

      <View
        style={[
          styles.radioCircle,
          selected
            ? { backgroundColor: c.accent, borderColor: c.accent }
            : { backgroundColor: c.surface, borderColor: c.borderStrong },
        ]}
      >
        {selected ? <MaterialIcons name="check" size={14} color={c.primaryForeground} /> : null}
      </View>
    </Pressable>
  );
}

type BranchSwitcherProps = {
  density?: 'icon' | 'pill';
  availableWidth?: number;
  maxPillWidth?: number;
};

export function BranchSwitcher({
  density = 'pill',
  availableWidth,
  maxPillWidth,
}: BranchSwitcherProps) {
  const { t } = useTranslation();
  const c = useColors();
  const toast = useToast();
  const { width: windowWidth } = useWindowDimensions();
  const width = availableWidth ?? windowWidth;
  /** Match web sm+: two-line pill from tablet widths up; compact single-line pill on phones. */
  const showSubtitle = density === 'pill' && width >= 600;
  const isPhonePill = density === 'pill' && width < 600;
  const iconOnly = density === 'icon';
  const phonePillMaxWidth = width < 460
    ? Math.min(175, Math.max(125, Math.round(width * 0.41)))
    : Math.min(180, Math.max(120, Math.round(width * 0.31)));
  const effectiveTabletMaxWidth =
    maxPillWidth ?? (width < 1040 ? 185 : HEADER_CHROME.pillMaxWidth);
  const pillWidth =
    density === 'pill' && !isPhonePill
      ? Math.min(effectiveTabletMaxWidth, Math.max(140, Math.round(width * 0.19)))
      : undefined;

  const user = useAuthStore((s) => s.user);
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const branches = useBranchStore((s) => s.branches);
  const viewMode = useBranchStore((s) => s.viewMode);
  const branchLoading = useBranchStore((s) => s.loading);
  const switchBranch = useBranchStore((s) => s.switchBranch);

  const [open, setOpen] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [search, setSearch] = useState('');

  const multi = canSwitchBranches(branches, viewMode, user);
  const branchName = getBranchDisplayLabel(viewMode, activeBranch, t('All Branches'));
  const branchCode = viewMode === 'branch' ? activeBranch?.code?.trim() || null : null;
  const iconName = viewMode === 'global' ? 'public' : 'store';
  const subtitle =
    viewMode === 'global'
      ? t('Global View')
      : multi
        ? t('Switch branch')
        : t('header.currentBranch');

  const isGlobal = viewMode === 'global';
  const busy = branchLoading || switching;
  const a11yLabel = `${branchName}${branchCode ? ` (${branchCode})` : ''} — ${subtitle}`;
  /** Web: nested icon tile only on the full pill; icon-only control has a flat glyph. */
  const wellTransparent = iconOnly;

  const filteredBranches = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return branches;
    return branches.filter((b) => {
      const name = b.name?.toLowerCase() ?? '';
      const code = b.code?.toLowerCase() ?? '';
      return name.includes(q) || code.includes(q);
    });
  }, [branches, search]);

  const handleClose = useCallback(() => {
    if (switching) return;
    setOpen(false);
    setSearch('');
  }, [switching]);

  const handleSelect = useCallback(
    async (branchId: string | null) => {
      if (switching) return;
      setSwitching(true);
      try {
        await switchBranch(branchId);
        toast.success(branchId ? 'تم تحديث الفرع' : 'تم التحويل إلى العرض العام');
        setOpen(false);
        setSearch('');
      } catch (err) {
        toast.error(normalizeApiError(err).message);
      } finally {
        setSwitching(false);
      }
    },
    [switchBranch, switching, toast],
  );

  const iconWell = (
    <View
      style={[
        styles.pillIconWell,
        iconOnly && styles.iconOnlyWell,
        wellTransparent
          ? { backgroundColor: 'transparent', borderColor: 'transparent' }
          : {
              backgroundColor: isGlobal ? c.surfaceMuted : c.primarySoftStrong,
              borderColor: isGlobal ? c.borderSubtle : c.primarySoftBorder,
            },
      ]}
    >
      {busy ? (
        <ActivityIndicator size="small" color={c.icon} />
      ) : (
        <MaterialIcons
          name={iconName}
          size={iconOnly ? HEADER_CHROME.actionIconSize : HEADER_CHROME.pillIconSize}
          color={
            wellTransparent
              ? c.icon
              : isGlobal
                ? c.textMuted
                : c.primarySoftForeground
          }
        />
      )}
    </View>
  );

  const pillBody = iconOnly ? (
    iconWell
  ) : (
    <>
      {iconWell}
      <View style={styles.pillCopy}>
        <View style={styles.pillTitleRow}>
          <AppText style={[styles.pillTitle, { color: c.text }]} numberOfLines={1}>
            {branchName}
          </AppText>
          {branchCode && !isPhonePill ? (
            <View style={[styles.codeChip, { backgroundColor: c.surfaceMuted, borderColor: c.borderSubtle }]}>
              <AppText style={[styles.codeChipText, { color: c.textMuted }]} numberOfLines={1}>
                {branchCode}
              </AppText>
            </View>
          ) : null}
        </View>
        {showSubtitle ? (
          <AppText style={[styles.pillSubtitle, { color: c.textMuted }]} numberOfLines={1}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {multi && !busy ? (
        <MaterialIcons
          name={open ? 'expand-less' : 'expand-more'}
          size={16}
          color={c.textCaption}
        />
      ) : null}
    </>
  );

  const pillStyle = [
    iconOnly ? styles.iconPill : styles.pill,
    !iconOnly && pillWidth
      ? { width: pillWidth, maxWidth: '100%' as const }
      : !iconOnly
        ? { maxWidth: phonePillMaxWidth, flexShrink: 1 }
        : null,
    !iconOnly && showSubtitle ? styles.pillTwoLine : styles.pillSingleLine,
    {
      backgroundColor: isGlobal ? c.primarySoftMuted : c.surface,
      borderColor: open ? c.primarySoftBorder : c.borderSubtle,
      opacity: branchLoading ? 0.75 : 1,
      zIndex: 1,
    },
    elevation(c, 'sm'),
  ];

  return (
    <>
      {multi ? (
        <Pressable
          onPress={() => setOpen(true)}
          disabled={busy}
          style={({ pressed }) => [
            ...pillStyle,
            pressed && { backgroundColor: isGlobal ? c.surfaceMuted : c.primarySoftMuted },
          ]}
          accessibilityRole="button"
          accessibilityLabel={a11yLabel}
        >
          {pillBody}
        </Pressable>
      ) : (
        <View style={pillStyle} accessibilityLabel={a11yLabel}>
          {pillBody}
        </View>
      )}

      <AppBottomSheet
        visible={open}
        onClose={handleClose}
        size="default"
        dismissable={!switching}
        bottomPadding={Platform.OS === 'web' ? spacing.lg : undefined}
        headerContent={
          <View style={[styles.sheetHeader, { borderBottomColor: c.borderSubtle }]}>
            <View
              style={[
                styles.sheetHeaderBadge,
                {
                  backgroundColor: c.heroNavy,
                  borderColor: c.elevatedNavy,
                },
              ]}
            >
              <MaterialIcons
                name={isGlobal ? 'public' : 'storefront'}
                size={21}
                color={c.primaryForeground}
              />
            </View>
            <View style={styles.sheetHeaderCopy}>
              <AppText style={[styles.sheetHeaderTitle, { color: c.text }]} numberOfLines={1}>
                {t('Switch branch')}
              </AppText>
              <AppText style={[styles.sheetHeaderSubtitle, { color: c.textMuted }]} numberOfLines={1}>
                {t('header.branchSwitcherSubtitle')}
              </AppText>
            </View>
            <Pressable
              onPress={handleClose}
              disabled={switching}
              accessibilityRole="button"
              accessibilityLabel={t('Close') || 'Close'}
              style={({ pressed }) => [
                styles.sheetCloseBtn,
                {
                  backgroundColor: pressed ? c.borderSubtle : c.surfaceMuted,
                  borderColor: c.borderSubtle,
                  opacity: switching ? 0.5 : 1,
                },
              ]}
            >
              <MaterialIcons name="close" size={18} color={c.textMuted} />
            </Pressable>
          </View>
        }
      >
        <View style={styles.sheetBody}>
          {branches.length > 4 ? (
            <View style={[styles.searchBox, { borderColor: c.border, backgroundColor: c.surfaceMuted }]}>
              <MaterialIcons name="search" size={18} color={c.textMuted} />
              <AppTextInput
                value={search}
                onChangeText={setSearch}
                placeholder={t('header.branchSearch')}
                placeholderTextColor={c.textCaption}
                style={[styles.searchInput, { color: c.text }]}
                editable={!switching}
              />
              {search.length > 0 ? (
                <Pressable
                  onPress={() => setSearch('')}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Clear"
                >
                  <MaterialIcons name="close" size={16} color={c.textCaption} />
                </Pressable>
              ) : null}
            </View>
          ) : null}

          {canUseGlobalView(user) ? (
            <View style={styles.sectionBlock}>
              <View style={styles.sectionHeaderRow}>
                <AppText style={[styles.sectionLabel, { color: c.textMuted }]}>{t('header.scope')}</AppText>
                <View style={[styles.sectionChip, { backgroundColor: c.surfaceMuted, borderColor: c.borderSubtle }]}>
                  <AppText style={[styles.sectionChipText, { color: c.textCaption }]}>
                    {t('Global View')}
                  </AppText>
                </View>
              </View>
              <BranchRow
                icon="public"
                title={t('All Branches')}
                subtitle={t('header.globalViewHint')}
                activeBadge={t('header.activeBranchBadge')}
                selected={viewMode === 'global'}
                disabled={switching}
                onPress={() => void handleSelect(null)}
              />
            </View>
          ) : null}

          {branches.length > 0 ? (
            <View style={styles.sectionBlock}>
              <View style={styles.sectionHeaderRow}>
                <AppText style={[styles.sectionLabel, { color: c.textMuted }]}>{t('header.branches')}</AppText>
                <View style={[styles.sectionChip, { backgroundColor: c.surfaceMuted, borderColor: c.borderSubtle }]}>
                  <AppText style={[styles.sectionChipText, { color: c.textMuted }]}>
                    {filteredBranches.length}
                  </AppText>
                </View>
              </View>
              {filteredBranches.length === 0 ? (
                <View style={[styles.emptyCard, { backgroundColor: c.surfaceMuted, borderColor: c.borderSubtle }]}>
                  <MaterialIcons name="store" size={20} color={c.textCaption} />
                  <AppText style={[styles.emptyText, { color: c.textMuted }]}>{t('header.noBranches')}</AppText>
                </View>
              ) : (
                <View style={styles.branchesStack}>
                  {filteredBranches.map((b) => (
                    <BranchRow
                      key={String(b.id)}
                      icon="store"
                      title={b.name}
                      code={b.code?.trim() || null}
                      activeBadge={t('header.activeBranchBadge')}
                      secondaryBadge={b.is_main ? t('header.mainBranchBadge') : undefined}
                      selected={activeBranch?.id === b.id && viewMode === 'branch'}
                      disabled={switching}
                      onPress={() => void handleSelect(String(b.id))}
                    />
                  ))}
                </View>
              )}
            </View>
          ) : (
            <View style={[styles.emptyCard, { backgroundColor: c.surfaceMuted, borderColor: c.borderSubtle }]}>
              <MaterialIcons name="store" size={20} color={c.textCaption} />
              <AppText style={[styles.emptyText, { color: c.textMuted }]}>{t('header.noBranches')}</AppText>
            </View>
          )}

          {switching ? (
            <View style={[styles.switchingRow, { backgroundColor: c.surfaceMuted, borderColor: c.borderSubtle }]}>
              <ActivityIndicator size="small" color={c.accent} />
              <AppText style={[styles.switchingText, { color: c.textMuted }]}>
                {t('header.branchSwitching')}
              </AppText>
            </View>
          ) : null}
        </View>
      </AppBottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  pill: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: HEADER_CHROME.pillPaddingX,
    borderRadius: HEADER_CHROME.pillRadius,
    borderWidth: StyleSheet.hairlineWidth,
    maxWidth: HEADER_CHROME.pillMaxWidth,
    overflow: 'hidden',
  },
  pillSingleLine: {
    height: HEADER_CHROME.pillHeight,
    minHeight: HEADER_CHROME.pillHeight,
    maxHeight: HEADER_CHROME.pillHeight,
    paddingVertical: 0,
  },
  pillTwoLine: {
    minHeight: HEADER_CHROME.pillHeight,
    maxHeight: 44,
    paddingVertical: HEADER_CHROME.pillPaddingY,
  },
  iconPill: {
    width: HEADER_CHROME.iconOnlySize,
    height: HEADER_CHROME.iconOnlySize,
    borderRadius: HEADER_CHROME.actionRadius,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    overflow: 'hidden',
  },
  pillIconWell: {
    width: HEADER_CHROME.pillIconWell,
    height: HEADER_CHROME.pillIconWell,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  iconOnlyWell: {
    width: HEADER_CHROME.actionIconSize + 2,
    height: HEADER_CHROME.actionIconSize + 2,
    borderWidth: 0,
  },
  pillCopy: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
    gap: 1,
  },
  pillTitleRow: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.xs,
    minWidth: 0,
  },
  pillTitle: {
    ...textStart,
    flexShrink: 1,
    fontSize: typography.small,
    lineHeight: 16,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  codeChip: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.sm,
    paddingHorizontal: 6,
    paddingVertical: 1,
    flexShrink: 0,
  },
  codeChipText: {
    fontSize: HEADER_CHROME.pillCodeFontSize,
    lineHeight: 12,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  pillSubtitle: {
    ...textStart,
    fontSize: typography.caption,
    lineHeight: 13,
    fontFamily: fonts.regular,
  },
  sheetHeader: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.md,
    paddingBottom: spacing.md,
    marginBottom: spacing.sm,
    borderBottomWidth: 1,
  },
  sheetHeaderBadge: {
    width: 44,
    height: 44,
    borderRadius: radius.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  sheetHeaderCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  sheetHeaderTitle: {
    ...textStart,
    fontSize: typography.sectionTitle,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  sheetHeaderSubtitle: {
    ...textStart,
    fontSize: typography.small,
    fontFamily: fonts.medium,
  },
  sheetCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  sheetBody: {
    gap: spacing.md,
    paddingTop: spacing.xs,
    paddingBottom: spacing.sm,
  },
  sectionBlock: {
    gap: spacing.sm,
  },
  sectionHeaderRow: {
    ...flexRow,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  sectionChip: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  sectionChipText: {
    fontSize: 11,
    fontFamily: fonts.bold,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  branchesStack: {
    gap: spacing.sm,
  },
  sheetRow: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm + 4,
    paddingHorizontal: spacing.md,
    borderRadius: radius.xl,
  },
  sheetIconWell: {
    width: 42,
    height: 42,
    borderRadius: radius.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  sheetCopy: { flex: 1, minWidth: 0, gap: 4 },
  sheetTitleRow: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.xs + 2,
    minWidth: 0,
  },
  sheetTitle: {
    ...textStart,
    flexShrink: 1,
    fontSize: typography.body,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  metaBadge: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.pill,
    paddingHorizontal: 7,
    paddingVertical: 2,
    flexShrink: 0,
  },
  metaBadgeText: {
    fontSize: 10,
    lineHeight: 13,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  sheetMetaRow: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.xs,
  },
  sheetCodePill: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.sm,
    paddingHorizontal: 7,
    paddingVertical: 2,
    alignSelf: 'flex-start',
  },
  sheetCodeText: {
    fontSize: 11,
    lineHeight: 14,
    fontFamily: fonts.bold,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  sheetSubtitle: {
    ...textStart,
    fontSize: typography.caption,
    lineHeight: 17,
    fontFamily: fonts.regular,
  },
  radioCircle: {
    width: 22,
    height: 22,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  searchBox: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radius.xl,
    borderWidth: 1,
  },
  searchInput: {
    flex: 1,
    fontSize: typography.body,
    fontFamily: fonts.medium,
    paddingVertical: spacing.xs,
  },
  sectionLabel: {
    ...textStart,
    fontSize: typography.caption,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  emptyCard: {
    ...flexRow,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.xl,
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.md,
  },
  emptyText: {
    ...textStart,
    fontSize: typography.body,
    fontFamily: fonts.medium,
  },
  switchingRow: {
    ...flexRow,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
  },
  switchingText: {
    fontSize: typography.caption,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
});
