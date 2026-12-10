import React, { useState } from 'react';
import { Pressable, TextInputProps, View } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useTranslation } from 'react-i18next';
import { flexRow, inputTextAlign, textStart } from '@/constants/layout';
import { useColors } from '@/hooks/useColors';
import { controlHeight, radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { AppText } from './AppText';
import { AppTextInput } from './AppTextInput';

type Props = Omit<TextInputProps, 'secureTextEntry'> & {
  label?: string;
  error?: string;
  required?: boolean;
  prefixIcon?: keyof typeof MaterialIcons.glyphMap;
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
    <View style={{ gap: 5 }}>
      {label ? (
        <View style={{ ...flexRow, alignItems: 'center', gap: 3 }}>
          <AppText style={{ ...textStart, color: c.text, fontSize: typography.controlLabel, fontFamily: fonts.bold }}>
            {label}
          </AppText>
          {required ? (
            <AppText style={{ color: c.danger, fontSize: typography.controlLabel, fontFamily: fonts.bold }} translate={false}>
              *
            </AppText>
          ) : null}
        </View>
      ) : null}
      <View style={{ position: 'relative' }}>
        {prefixIcon ? (
          <View
            pointerEvents="none"
            style={{ position: 'absolute', start: spacing.md, top: 0, bottom: 0, justifyContent: 'center', zIndex: 1 }}
          >
            <MaterialIcons name={prefixIcon} size={18} color={focused ? c.accent : c.textCaption} />
          </View>
        ) : null}
        <AppTextInput
          placeholderTextColor={c.textCaption}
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
              borderWidth: focused ? 1.5 : 1,
              borderColor: error ? c.danger : focused ? c.ring : c.border,
              borderRadius: radius.input,
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.sm,
              paddingStart: prefixIcon ? spacing.xxl + spacing.md : spacing.md,
              paddingEnd: spacing.xxl + spacing.md,
              color: c.text,
              backgroundColor: c.surface,
              fontSize: typography.body,
              fontFamily: fonts.medium,
              ...textStart,
            },
            props.editable === false && { backgroundColor: c.surfaceMuted, opacity: 0.72 },
            style,
          ]}
          {...props}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={toggleLabel}
          onPress={() => setVisible((v) => !v)}
          hitSlop={8}
          style={{
            position: 'absolute',
            end: spacing.sm,
            top: 0,
            bottom: 0,
            justifyContent: 'center',
            paddingHorizontal: spacing.xs,
          }}
        >
          <MaterialIcons
            name={visible ? 'visibility-off' : 'visibility'}
            size={19}
            color={c.textMuted}
          />
        </Pressable>
      </View>
      {error ? (
        <AppText style={{ ...textStart, color: c.danger, fontSize: typography.tiny, fontFamily: fonts.medium }}>
          {error}
        </AppText>
      ) : null}
    </View>
  );
}
