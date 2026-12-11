import React, { useState } from 'react';
import { Pressable, StyleSheet, TextInputProps, View } from 'react-native';
import type MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useTranslation } from 'react-i18next';
import { flexRow, inputTextAlign, textStart } from '@/constants/layout';
import { useColors } from '@/hooks/useColors';
import { controlHeight, radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { AppText } from './AppText';
import { AppTextInput } from './AppTextInput';
import { AppIcon } from './AppIcon';

type Props = Omit<TextInputProps, 'secureTextEntry'> & {
  label?: string;
  error?: string;
  required?: boolean;
  prefixIcon?: keyof typeof MaterialIcons.glyphMap | string;
};

export function AppPasswordInput({
  label,
  error,
  required,
  prefixIcon,
  style,
  textAlign,
  onFocus,
  onBlur,
  ...props
}: Props) {
  const c = useColors();
  const { i18n } = useTranslation();
  const [focused, setFocused] = useState(false);
  const [visible, setVisible] = useState(false);
  const lang = i18n.resolvedLanguage ?? i18n.language ?? 'ar';
  const toggleLabel = lang.startsWith('fr')
    ? visible
      ? 'Masquer le mot de passe'
      : 'Afficher le mot de passe'
    : lang.startsWith('en')
      ? visible
        ? 'Hide password'
        : 'Show password'
      : visible
        ? 'إخفاء كلمة المرور'
        : 'إظهار كلمة المرور';

  return (
    <View style={{ gap: 6 }}>
      {label ? (
        <View style={{ ...flexRow, alignItems: 'center', gap: 4 }}>
          <AppText style={{ ...textStart, color: c.text, fontSize: typography.fieldLabel, lineHeight: 19, fontFamily: fonts.bold }}>
            {label}
          </AppText>
          {required ? (
            <AppText style={{ color: c.danger, fontSize: typography.fieldLabel, fontFamily: fonts.bold }} translate={false}>
              *
            </AppText>
          ) : null}
        </View>
      ) : null}

      <View
        style={[
          styles.fieldShell,
          focused && !error && { backgroundColor: c.selectedSurface },
          error ? { backgroundColor: c.softDanger } : undefined,
        ]}
      >
        <View style={{ position: 'relative', justifyContent: 'center' }}>
          {prefixIcon ? (
            <View
              pointerEvents="none"
              style={{ position: 'absolute', start: spacing.md + 2, top: 0, bottom: 0, justifyContent: 'center', zIndex: 1 }}
            >
              <AppIcon name={String(prefixIcon)} size={18} color={error ? c.danger : focused ? c.accent : c.textCaption} />
            </View>
          ) : null}
          <AppTextInput
            placeholderTextColor={c.placeholder}
            textAlign={textAlign ?? inputTextAlign}
            secureTextEntry={!visible}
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
                borderColor: error ? c.danger : focused ? c.focusRing : c.border,
                borderRadius: radius.input,
                paddingHorizontal: spacing.md + 2,
                paddingVertical: spacing.sm + 2,
                paddingStart: prefixIcon ? spacing.xxl + spacing.md + 2 : spacing.md + 2,
                paddingEnd: spacing.huge + spacing.sm,
                color: c.text,
                backgroundColor: props.editable === false ? c.surfaceSecondary : c.surface,
                fontSize: typography.body,
                fontFamily: fonts.medium,
                ...textStart,
              },
              props.editable === false && { opacity: 0.76 },
              style,
            ]}
            {...props}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={toggleLabel}
            onPress={() => setVisible((v) => !v)}
            hitSlop={8}
            style={styles.eyeButton}
          >
            <AppIcon
              name={visible ? 'eyeOff' : 'eye'}
              size={19}
              color={focused ? c.accent : c.textMuted}
            />
          </Pressable>
        </View>
      </View>

      {error ? (
        <View style={{ ...flexRow, alignItems: 'center', gap: 5 }}>
          <AppIcon name="warning" size={14} color={c.danger} weight="fill" />
          <AppText style={{ ...textStart, flex: 1, color: c.danger, fontSize: typography.helper, fontFamily: fonts.medium }}>
            {error}
          </AppText>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fieldShell: {
    borderRadius: radius.input + 2,
    padding: 2,
    margin: -2,
  },
  eyeButton: {
    position: 'absolute',
    end: spacing.xs + 2,
    top: 0,
    bottom: 0,
    width: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
