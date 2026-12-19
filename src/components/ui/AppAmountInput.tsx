import React, { forwardRef } from 'react';
import { TextInput as RNTextInput, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { AppInput } from './AppInput';
import { money } from '@/utils/format';
import { parseLocalizedNumber, sanitizeNumericText } from '@/utils/numericInput';
import { textStart } from '@/constants/layout';
import { useColors } from '@/hooks/useColors';
import { typography } from '@/constants/typography';

type Props = {
  label?: string;
  value: string;
  onChangeText: (value: string) => void;
  error?: string;
  required?: boolean;
  returnKeyType?: 'done' | 'next' | 'go' | 'send';
  onSubmitEditing?: () => void;
};

export const AppAmountInput = forwardRef<RNTextInput, Props>(function AppAmountInput(
  { label, value, onChangeText, error, required, returnKeyType, onSubmitEditing },
  ref,
) {
  const c = useColors();
  const numeric = sanitizeNumericText(value, { allowDecimal: true });
  const parsed = parseLocalizedNumber(numeric);

  return (
    <View style={{ gap: 4 }}>
      <AppInput
        ref={ref}
        label={label}
        value={numeric}
        onChangeText={(text) => onChangeText(sanitizeNumericText(text, { allowDecimal: true }))}
        keyboardType="decimal-pad"
        returnKeyType={returnKeyType}
        onSubmitEditing={onSubmitEditing}
        error={error}
        required={required}
      />
      {parsed !== null ? (
        <AppText style={{ ...textStart, color: c.textMuted, fontSize: typography.tiny }}>
          {money(parsed)}
        </AppText>
      ) : null}
    </View>
  );
});

