import React, { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppBottomSheet } from '@/components/layout/AppBottomSheet';
import { AppButton } from './AppButton';
import { AppIcon } from './AppIcon';
import { AppSearchField } from './AppSearchField';
import { AppText } from './AppText';
import { flexRow, textStart } from '@/constants/layout';
import { controlHeight, radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { useColors } from '@/hooks/useColors';
import { useSurface } from '@/providers/SurfaceContext';
import { haptics } from '@/utils/haptics';

export type PickerOption = {
  label: string;
  value: string;
  subtitle?: string;
  meta?: string;
  icon?: string;
  disabled?: boolean;
};

type Props = {
  label?: string;
  value: string | null;
  options: PickerOption[];
  onChange: (value: string | null) => void;
  placeholder?: string;
  selectedLabel?: string;
  required?: boolean;
  error?: string;
  searchable?: boolean;
  clearable?: boolean;
  loading?: boolean;
  onRetry?: () => void;
  disabled?: boolean;
};

export function AppPicker({
  label,
  value,
  options,
  onChange,
  placeholder,
  selectedLabel,
  required,
  error,
  searchable = options.length > 6,
  clearable = false,
  loading = false,
  onRetry,
  disabled = false,
}: Props) {
  const c = useColors();
  const s = useSurface();
  const { i18n } = useTranslation();
  const lang = i18n.resolvedLanguage ?? i18n.language ?? 'ar';
  const fallbackPlaceholder =
    placeholder ??
    (lang.startsWith('fr') ? 'Sélectionner...' : lang.startsWith('en') ? 'Select...' : 'اختر...');
  const emptyText = lang.startsWith('fr')
    ? 'Aucune option disponible'
    : lang.startsWith('en')
      ? 'No matching options'
      : 'لا توجد خيارات مطابقة';
  const clearText = lang.startsWith('fr') ? 'Effacer' : lang.startsWith('en') ? 'Clear' : 'مسح';
  const clearSelectionText = lang.startsWith('fr')
    ? 'Effacer la sélection'
    : lang.startsWith('en')
      ? 'Clear selection'
      : 'مسح الاختيار';
  const retryText = lang.startsWith('fr') ? 'Réessayer' : lang.startsWith('en') ? 'Retry' : 'إعادة المحاولة';

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const normalizedVal = value ?? '';
  const selected = options.find((opt) => opt.value === normalizedVal);
  const hasRealSelection = Boolean((selected && selected.value !== '') || (normalizedVal !== '' && selectedLabel));
  const resolvedDisplayLabel =
    selected?.label ??
    (normalizedVal !== '' ? selectedLabel ?? normalizedVal : fallbackPlaceholder);

  const filtered = useMemo(() => {
    if (!query.trim()) return options;
    const q = query.trim().toLowerCase();
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        Boolean(opt.subtitle && opt.subtitle.toLowerCase().includes(q)) ||
        Boolean(opt.meta && opt.meta.toLowerCase().includes(q)),
    );
  }, [options, query]);

  const canInlineClear = clearable && !required && normalizedVal !== '' && !disabled;

  return (
    <View style={styles.root}>
      {label ? (
        <View style={styles.labelRow}>
          <AppText style={[styles.label, { color: s.text }]} numberOfLines={1}>
            {label}
          </AppText>
          {required ? (
            <AppText translate={false} style={[styles.required, { color: s.danger }]}>
              *
            </AppText>
          ) : null}
        </View>
      ) : null}

      <View
        style={[
          styles.triggerShell,
          {
            borderColor: error
              ? s.danger
              : open
                ? c.focusRing
                : hasRealSelection
                  ? s.isDark
                    ? c.surfaceNavyAccent
                    : c.softPrimaryBorder
                  : s.inputBorder,
            backgroundColor: disabled ? (s.isDark ? s.pressedBg : c.surfaceMuted) : s.inputBg,
            opacity: disabled ? 0.55 : 1,
          },
          open && { borderWidth: 1.5 },
        ]}
      >
        <Pressable
          onPress={() => {
            haptics.selection();
            setOpen(true);
          }}
          disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel={label ?? fallbackPlaceholder}
          accessibilityState={{ disabled, expanded: open }}
          style={({ pressed }) => [
            styles.triggerMain,
            pressed && !disabled && { opacity: 0.85 },
          ]}
        >
          {selected?.icon ? (
            <AppIcon name={selected.icon} size={17} color={s.iconAccent} />
          ) : null}
          <AppText
            style={[
              styles.triggerText,
              {
                color: selected || normalizedVal !== '' ? s.text : s.inputPlaceholder,
                fontFamily: hasRealSelection ? fonts.bold : fonts.medium,
              },
            ]}
            numberOfLines={1}
          >
            {resolvedDisplayLabel}
          </AppText>
          {loading ? (
            <ActivityIndicator size="small" color={s.iconAccent} />
          ) : (
            <AppIcon name="unfold-more" size={16} color={s.iconMuted} />
          )}
        </Pressable>

        {canInlineClear ? (
          <Pressable
            onPress={() => {
              haptics.selection();
              onChange('');
            }}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={clearText}
            style={({ pressed }) => [
              styles.clearBtn,
              pressed && { backgroundColor: s.pressedBg },
            ]}
          >
            <AppIcon name="close" size={14} color={s.iconMuted} />
          </Pressable>
        ) : null}
      </View>

      {error ? (
        <AppText style={[styles.error, { color: s.danger }]}>{error}</AppText>
      ) : null}

      <AppBottomSheet
        visible={open}
        onClose={() => {
          setOpen(false);
          setQuery('');
        }}
        title={label ?? fallbackPlaceholder}
        subtitle={
          options.length > 0
            ? query.trim()
              ? lang.startsWith('fr')
                ? `${filtered.length} sur ${options.length}`
                : lang.startsWith('en')
                  ? `${filtered.length} of ${options.length}`
                  : `\u2066${filtered.length}\u2069 من \u2066${options.length}\u2069`
              : lang.startsWith('fr')
                ? `${options.length} options`
                : lang.startsWith('en')
                  ? `${options.length} options`
                  : `\u2066${options.length}\u2069 خيارات متاحة`
            : undefined
        }
        size="default"
        scrollable={false}
        footer={
          canInlineClear ? (
            <View style={{ ...flexRow, justifyContent: 'flex-start' }}>
              <AppButton
                title={clearSelectionText}
                variant="secondary"
                size="sm"
                leftIcon="close"
                onPress={() => {
                  haptics.selection();
                  onChange('');
                  setOpen(false);
                  setQuery('');
                }}
              />
            </View>
          ) : undefined
        }
      >
        <View style={styles.sheetBody}>
          {searchable ? (
            <AppSearchField value={query} onChangeText={setQuery} compact />
          ) : null}

          {loading && filtered.length === 0 ? (
            <View style={styles.stateBox}>
              <ActivityIndicator size="small" color={c.accent} />
            </View>
          ) : (
            <FlatList
              data={filtered}
              keyExtractor={(item, idx) => `${item.value}-${idx}`}
              keyboardShouldPersistTaps="handled"
              style={styles.list}
              ListEmptyComponent={
                <View style={styles.stateBox}>
                  <AppIcon name="search-off" size={26} color={c.textCaption} weight="duotone" />
                  <AppText style={[styles.empty, { color: c.textMuted }]}>{emptyText}</AppText>
                  {onRetry ? (
                    <AppButton title={retryText} variant="secondary" size="sm" onPress={onRetry} />
                  ) : null}
                </View>
              }
              renderItem={({ item }) => {
                const isSelected = item.value === normalizedVal;
                const itemDisabled = Boolean(item.disabled);
                return (
                  <Pressable
                    onPress={() => {
                      if (itemDisabled) return;
                      haptics.selection();
                      onChange(item.value);
                      setOpen(false);
                      setQuery('');
                    }}
                    disabled={itemDisabled}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected, disabled: itemDisabled }}
                    style={({ pressed }) => [
                      styles.optionRow,
                      {
                        backgroundColor: isSelected
                          ? c.selectedSurface
                          : pressed
                            ? c.surfaceMuted
                            : 'transparent',
                        borderColor: isSelected ? c.selectedBorder : 'transparent',
                        opacity: itemDisabled ? 0.45 : 1,
                      },
                    ]}
                  >
                    {item.icon ? (
                      <View
                        style={[
                          styles.optionIconWell,
                          {
                            backgroundColor: isSelected ? c.primarySoftStrong : c.surfaceMuted,
                            borderColor: isSelected ? c.selectedBorder : c.borderSubtle,
                          },
                        ]}
                      >
                        <AppIcon
                          name={item.icon}
                          size={16}
                          color={isSelected ? c.accent : c.textMuted}
                          weight={isSelected ? 'fill' : 'regular'}
                        />
                      </View>
                    ) : null}
                    <View style={styles.optionCopy}>
                      <AppText
                        style={[
                          styles.optionText,
                          {
                            color: isSelected ? c.accent : c.text,
                            fontFamily: isSelected ? fonts.bold : fonts.medium,
                          },
                        ]}
                        numberOfLines={2}
                      >
                        {item.label}
                      </AppText>
                      {item.subtitle ? (
                        <AppText
                          style={[styles.optionSubtitle, { color: c.textMuted }]}
                          numberOfLines={1}
                        >
                          {item.subtitle}
                        </AppText>
                      ) : null}
                    </View>
                    {item.meta ? (
                      <AppText numeric style={[styles.optionMeta, { color: c.textMuted }]} numberOfLines={1}>
                        {item.meta}
                      </AppText>
                    ) : null}
                    <View
                      style={[
                        styles.checkCircle,
                        isSelected
                          ? { backgroundColor: c.accent, borderColor: c.accent }
                          : { backgroundColor: 'transparent', borderColor: c.border },
                      ]}
                    >
                      {isSelected ? (
                        <AppIcon name="check" size={12} color={c.onPrimary} weight="bold" />
                      ) : null}
                    </View>
                  </Pressable>
                );
              }}
            />
          )}
        </View>
      </AppBottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: 6,
  },
  labelRow: {
    ...flexRow,
    alignItems: 'center',
    gap: 3,
  },
  label: {
    ...textStart,
    fontSize: typography.controlLabel,
    fontFamily: fonts.bold,
  },
  required: {
    fontSize: typography.controlLabel,
    fontFamily: fonts.bold,
  },
  triggerShell: {
    ...flexRow,
    minHeight: controlHeight.input,
    borderWidth: 1,
    borderRadius: radius.input,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
    gap: spacing.xs,
  },
  triggerMain: {
    ...flexRow,
    flex: 1,
    minWidth: 0,
    minHeight: controlHeight.input - 2,
    alignItems: 'center',
    gap: spacing.sm,
  },
  triggerText: {
    ...textStart,
    flex: 1,
    minWidth: 0,
    fontSize: typography.body,
  },
  clearBtn: {
    width: 28,
    height: 28,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  error: {
    ...textStart,
    fontSize: typography.tiny,
    fontFamily: fonts.medium,
  },
  sheetBody: {
    gap: spacing.sm + 2,
    maxHeight: 400,
  },
  list: {
    flexGrow: 0,
    maxHeight: 336,
  },
  optionRow: {
    ...flexRow,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm + 2,
    minHeight: 46,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.md,
    borderRadius: radius.control,
    borderWidth: 1,
    marginBottom: 4,
  },
  optionIconWell: {
    width: 32,
    height: 32,
    borderRadius: radius.sm + 2,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  optionCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  optionText: {
    ...textStart,
    fontSize: typography.body,
  },
  optionSubtitle: {
    ...textStart,
    fontSize: typography.caption,
    fontFamily: fonts.regular,
  },
  optionMeta: {
    fontSize: typography.caption,
    fontFamily: fonts.bold,
  },
  checkCircle: {
    width: 20,
    height: 20,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  stateBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xxl,
    gap: spacing.sm,
  },
  empty: {
    textAlign: 'center',
    fontSize: typography.small,
    fontFamily: fonts.medium,
  },
});
