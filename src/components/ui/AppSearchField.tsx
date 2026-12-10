import React from 'react';
import { Pressable, View, type TextInputProps } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useTranslation } from 'react-i18next';
import { AppInput } from './AppInput';
import { useColors } from '@/hooks/useColors';
import { spacing } from '@/constants/spacing';

type Props = Omit<TextInputProps, 'value' | 'onChangeText'> & {
  value: string;
  onChangeText: (value: string) => void;
  label?: string;
  compact?: boolean;
};

export function AppSearchField({ value, onChangeText, compact, ...props }: Props) {
  const c = useColors();
  const { t, i18n } = useTranslation();
  const lang = i18n.resolvedLanguage ?? i18n.language ?? 'ar';
  const defaultPlaceholder = lang.startsWith('fr')
    ? 'Rechercher...'
    : lang.startsWith('en')
      ? 'Search...'
      : 'بحث...';

  return (
    <View style={{ position: 'relative' }}>
      <AppInput
        prefixIcon="search"
        value={value}
        onChangeText={onChangeText}
        placeholder={props.placeholder ?? defaultPlaceholder}
        returnKeyType={props.returnKeyType ?? 'search'}
        {...props}
        style={[
          compact ? { minHeight: 38, paddingVertical: 6 } : undefined,
          value.length > 0 ? { paddingEnd: 38 } : undefined,
          props.style,
        ]}
      />
      {value.length > 0 ? (
        <Pressable
          onPress={() => onChangeText('')}
          hitSlop={6}
          style={{
            position: 'absolute',
            end: spacing.sm,
            bottom: compact ? 5 : 7,
            width: 28,
            height: 28,
            alignItems: 'center',
            justifyContent: 'center',
          }}
          accessibilityRole="button"
          accessibilityLabel={t('Clear')}
        >
          <MaterialIcons name="cancel" size={17} color={c.textCaption} />
        </Pressable>
      ) : null}
    </View>
  );
}
