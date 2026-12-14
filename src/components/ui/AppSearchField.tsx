import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, type TextInputProps } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppInput } from './AppInput';
import { AppIcon } from './AppIcon';
import { useColors } from '@/hooks/useColors';
import { radius } from '@/constants/spacing';
import { haptics } from '@/utils/haptics';

type Props = Omit<TextInputProps, 'value' | 'onChangeText'> & {
  value: string;
  onChangeText: (value: string) => void;
  label?: string;
  compact?: boolean;
  loading?: boolean;
};

export function AppSearchField({ value, onChangeText, compact, loading, ...props }: Props) {
  const c = useColors();
  const { t, i18n } = useTranslation();
  const lang = i18n.resolvedLanguage ?? i18n.language ?? 'ar';
  const defaultPlaceholder = lang.startsWith('fr')
    ? 'Rechercher...'
    : lang.startsWith('en')
      ? 'Search...'
      : 'بحث...';

  const trailingControl = loading ? (
    <ActivityIndicator size="small" color={c.accent} />
  ) : value.length > 0 ? (
    <Pressable
      onPress={() => {
        haptics.selection();
        onChangeText('');
      }}
      hitSlop={8}
      style={[styles.clearBtn, { backgroundColor: c.actionSecondaryBg }]}
      accessibilityRole="button"
      accessibilityLabel={t('Clear')}
    >
      <AppIcon name="x" size={12} color={c.actionSecondaryFg} weight="bold" />
    </Pressable>
  ) : undefined;

  return (
    <View style={{ position: 'relative' }}>
      <AppInput
        prefixIcon="search"
        value={value}
        onChangeText={onChangeText}
        placeholder={props.placeholder ?? defaultPlaceholder}
        returnKeyType={props.returnKeyType ?? 'search'}
        suffix={trailingControl}
        {...props}
        style={[
          compact ? { minHeight: 40, paddingVertical: 6 } : undefined,
          props.style,
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  clearBtn: {
    width: 24,
    height: 24,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
