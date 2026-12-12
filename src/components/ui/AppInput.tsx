import React, { useState } from 'react';
import { I18nManager, Platform, StyleSheet, TextInputProps, View } from 'react-native';
import type MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { flexRow, textStart } from '@/constants/layout';
import { useColors } from '@/hooks/useColors';
import { useSurface } from '@/providers/SurfaceContext';
import { controlHeight, radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { AppText } from './AppText';
import { AppTextInput } from './AppTextInput';
import { AppIcon } from './AppIcon';
import { useTu } from '@/i18n/useTu';
import { useLocaleStore } from '@/store/localeStore';
import { isRtlLanguage } from '@/i18n/locale';

type Props = TextInputProps & {
  label?: string;
  error?: string;
  helperText?: string;
  required?: boolean;
  prefixIcon?: keyof typeof MaterialIcons.glyphMap | string;
  suffix?: React.ReactNode;
  numeric?: boolean;
};

export function AppInput({
  label,
  error,
  helperText,
  required,
  style,
  textAlign,
  prefixIcon,
  suffix,
  numeric,
  placeholder,
  onFocus,
  onBlur,
  ...props
}: Props) {
  const c = useColors();
  const s = useSurface();
  const tx = useTu();
  const language = useLocaleStore((s) => s.language);
  const rtl = Platform.OS === 'web' ? isRtlLanguage(language) : I18nManager.isRTL;
  const [focused, setFocused] = useState(false);
  const resolvedPlaceholder = typeof placeholder === 'string' ? tx(placeholder) : placeholder;
  const isDecimalPad =
    numeric ||
    props.keyboardType === 'decimal-pad' ||
    props.keyboardType === 'numeric' ||
    props.keyboardType === 'number-pad';

  const startPad = prefixIcon ? spacing.xxl + spacing.md + 2 : spacing.md + 2;
  const endPad = suffix ? spacing.huge + spacing.md : spacing.md + 2;
  const directionalPadding =
    Platform.OS === 'web'
      ? rtl
        ? { paddingRight: startPad, paddingLeft: endPad }
        : { paddingLeft: startPad, paddingRight: endPad }
      : { paddingStart: startPad, paddingEnd: endPad };
  const prefixPos =
    Platform.OS === 'web'
      ? rtl
        ? { right: spacing.md + 2 }
        : { left: spacing.md + 2 }
      : { start: spacing.md + 2 };
  const suffixPos =
    Platform.OS === 'web'
      ? rtl
        ? { left: spacing.sm + 2 }
        : { right: spacing.sm + 2 }
      : { end: spacing.sm + 2 };
  const resolvedAlign =
    textAlign ??
    (isDecimalPad
      ? Platform.OS === 'web'
        ? rtl
          ? 'left'
          : 'right'
        : rtl
          ? 'right'
          : 'left'
      : rtl
        ? 'right'
        : 'left');

  return (
    <View style={styles.container}>
      {label ? (
        <View style={styles.labelRow}>
          <AppText style={[styles.label, { color: s.text }]}>{label}</AppText>
          {required ? (
            <AppText style={[styles.required, { color: s.danger }]} translate={false}>
              *
            </AppText>
          ) : null}
        </View>
      ) : null}

      <View
        style={[
          styles.fieldShell,
          focused && !error && {
            backgroundColor: s.isDark ? c.surfaceNavyElevated : c.selectedSurface,
            borderColor: s.isDark ? c.surfaceNavyAccent : c.selectedSurface,
          },
          error ? { backgroundColor: s.softDangerBg, borderColor: s.softDangerBg } : undefined,
        ]}
      >
        <View style={styles.inputWrap}>
          {prefixIcon ? (
            <View pointerEvents="none" style={[styles.prefixWrap, prefixPos]}>
              <AppIcon
                name={String(prefixIcon)}
                size={18}
                color={error ? s.danger : focused ? s.iconAccent : s.iconMuted}
              />
            </View>
          ) : null}
          <AppTextInput
            numeric={isDecimalPad}
            placeholder={resolvedPlaceholder}
            placeholderTextColor={s.inputPlaceholder}
            textAlign={resolvedAlign}
            onFocus={(e) => {
              setFocused(true);
              onFocus?.(e);
            }}
            onBlur={(e) => {
              setFocused(false);
              onBlur?.(e);
            }}
            style={[
              {
                minHeight: controlHeight.input,
                borderWidth: focused || Boolean(error) ? 1.5 : 1,
                borderColor: error ? s.danger : focused ? c.focusRing : s.inputBorder,
                borderRadius: radius.input,
                paddingVertical: spacing.sm + 2,
                ...directionalPadding,
                color: s.text,
                backgroundColor:
                  props.editable === false
                    ? s.isDark
                      ? s.pressedBg
                      : c.surfaceSecondary
                    : s.inputBg,
                fontSize: typography.body,
                fontFamily: isDecimalPad ? fonts.numericMedium : fonts.medium,
                fontVariant: isDecimalPad ? ['tabular-nums'] : undefined,
                writingDirection: isDecimalPad ? 'ltr' : rtl ? 'rtl' : 'ltr',
                textAlign: resolvedAlign,
              },
              props.multiline && { minHeight: 92, paddingTop: spacing.md, textAlignVertical: 'top' },
              props.editable === false && { opacity: 0.76 },
              style,
            ]}
            {...props}
          />
          {suffix ? <View style={[styles.suffixWrap, suffixPos]}>{suffix}</View> : null}
        </View>
      </View>

      {error ? (
        <View style={styles.feedbackRow}>
          <AppIcon name="warning" size={14} color={s.danger} weight="fill" />
          <AppText style={[styles.errorText, { color: s.danger }]}>{error}</AppText>
        </View>
      ) : helperText ? (
        <AppText style={[styles.helperText, { color: s.textMuted }]}>{helperText}</AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 6,
  },
  labelRow: {
    ...flexRow,
    alignItems: 'center',
    gap: 4,
  },
  label: {
    ...textStart,
    fontSize: typography.fieldLabel,
    lineHeight: 19,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  required: {
    fontSize: typography.fieldLabel,
    fontFamily: fonts.bold,
    fontWeight: '700',
  },
  fieldShell: {
    borderRadius: radius.input + 2,
    padding: 2,
    margin: -2,
    borderWidth: 0,
  },
  inputWrap: {
    position: 'relative',
    justifyContent: 'center',
  },
  prefixWrap: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    justifyContent: 'center',
    zIndex: 1,
  },
  suffixWrap: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    justifyContent: 'center',
    zIndex: 1,
  },
  feedbackRow: {
    ...flexRow,
    alignItems: 'center',
    gap: 5,
  },
  errorText: {
    ...textStart,
    flex: 1,
    fontSize: typography.helper,
    lineHeight: 17,
    fontFamily: fonts.medium,
  },
  helperText: {
    ...textStart,
    fontSize: typography.helper,
    lineHeight: 17,
    fontFamily: fonts.regular,
  },
});
