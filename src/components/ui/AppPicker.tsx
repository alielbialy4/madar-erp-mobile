import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useTranslation } from 'react-i18next';
import { AppBottomSheet } from '@/components/layout/AppBottomSheet';
import { AppSearchField } from './AppSearchField';
import { AppText } from './AppText';
import { flexRow, textStart } from '@/constants/layout';
import { controlHeight, radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { useColors } from '@/hooks/useColors';

export type PickerOption = { label: string; value: string };

type Props = {
  label?: string;
  value: string | null;
  options: PickerOption[];
  onChange: (value: string | null) => void;
  placeholder?: string;
  required?: boolean;
  error?: string;
  searchable?: boolean;
  disabled?: boolean;
};

export function AppPicker({
  label,
  value,
  options,
  onChange,
  placeholder,
  required,
  error,
  searchable = options.length > 6,
  disabled = false,
}: Props) {
  const c = useColors();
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

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const selected = options.find((opt) => opt.value === (value ?? ''));
  const hasRealSelection = Boolean(selected && selected.value !== '');
  const filtered = useMemo(() => {
    if (!query.trim()) return options;
    const q = query.trim().toLowerCase();
    return options.filter((opt) => opt.label.toLowerCase().includes(q));
  }, [options, query]);

  return (
    <View style={styles.root}>
      {label ? (
        <View style={styles.labelRow}>
          <AppText style={[styles.label, { color: c.text }]} numberOfLines={1}>
            {label}
          </AppText>
          {required ? (
            <AppText translate={false} style={[styles.required, { color: c.danger }]}>
              *
            </AppText>
          ) : null}
        </View>
      ) : null}
      <Pressable
        onPress={() => setOpen(true)}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={label ?? fallbackPlaceholder}
        accessibilityState={{ disabled, expanded: open }}
        style={({ pressed }) => [
          styles.trigger,
          {
            borderColor: error ? c.danger : open ? c.ring : hasRealSelection ? c.softPrimaryBorder : c.border,
            backgroundColor: disabled ? c.surfaceMuted : pressed ? c.surfaceHover : c.surface,
            opacity: disabled ? 0.55 : 1,
          },
        ]}
      >
        <AppText
          style={[
            styles.triggerText,
            {
              color: selected ? c.text : c.textCaption,
              fontFamily: hasRealSelection ? fonts.bold : fonts.medium,
            },
          ]}
          numberOfLines={1}
        >
          {selected?.label ?? fallbackPlaceholder}
        </AppText>
        <MaterialIcons name="unfold-more" size={18} color={c.textMuted} />
      </Pressable>
      {error ? (
        <AppText style={[styles.error, { color: c.danger }]}>{error}</AppText>
      ) : null}

      <AppBottomSheet
        visible={open}
        onClose={() => {
          setOpen(false);
          setQuery('');
        }}
        title={label ?? fallbackPlaceholder}
        size="default"
        scrollable={false}
      >
        <View style={styles.sheetBody}>
          {searchable ? (
            <AppSearchField value={query} onChangeText={setQuery} compact />
          ) : null}
          <FlatList
            data={filtered}
            keyExtractor={(item, idx) => `${item.value}-${idx}`}
            keyboardShouldPersistTaps="handled"
            style={styles.list}
            ListEmptyComponent={
              <AppText style={[styles.empty, { color: c.textMuted }]}>{emptyText}</AppText>
            }
            renderItem={({ item }) => {
              const isSelected = item.value === (value ?? '');
              return (
                <Pressable
                  onPress={() => {
                    onChange(item.value);
                    setOpen(false);
                    setQuery('');
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  style={({ pressed }) => [
                    styles.optionRow,
                    {
                      backgroundColor: isSelected
                        ? c.softPrimary
                        : pressed
                          ? c.surfaceMuted
                          : 'transparent',
                      borderColor: isSelected ? c.softPrimaryBorder : 'transparent',
                    },
                  ]}
                >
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
                  {isSelected ? (
                    <MaterialIcons name="check" size={18} color={c.accent} />
                  ) : null}
                </Pressable>
              );
            }}
          />
        </View>
      </AppBottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: 5,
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
  trigger: {
    ...flexRow,
    minHeight: controlHeight.input,
    borderWidth: 1,
    borderRadius: radius.input,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    alignItems: 'center',
    gap: spacing.xs + 2,
  },
  triggerText: {
    ...textStart,
    flex: 1,
    minWidth: 0,
    fontSize: typography.body,
  },
  error: {
    ...textStart,
    fontSize: typography.tiny,
    fontFamily: fonts.medium,
  },
  sheetBody: {
    gap: spacing.sm + 2,
    maxHeight: 380,
  },
  list: {
    flexGrow: 0,
    maxHeight: 320,
  },
  optionRow: {
    ...flexRow,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingVertical: spacing.sm + 3,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    marginBottom: 2,
  },
  optionText: {
    ...textStart,
    flex: 1,
    fontSize: typography.body,
  },
  empty: {
    textAlign: 'center',
    paddingVertical: spacing.xl,
    fontSize: typography.small,
    fontFamily: fonts.medium,
  },
});
