import React, { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppSwitch } from '@/components/ui/AppSwitch';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import type { ComponentProps } from 'react';
import { useColors } from '@/hooks/useColors';
import { elevation } from '@/constants/elevation';
import { flexRow, textStart } from '@/constants/layout';
import { spacing, radius } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import type { AppColors } from '@/constants/colors';
import { Text } from '@/components/ui/AppText';

type IconName = ComponentProps<typeof MaterialIcons>['name'];

type Props = {
  title: string;
  subtitle?: string;
  icon: IconName;
  children: React.ReactNode;
};

export function FormSection({ title, subtitle, icon, children }: Props) {
  const c = useColors();
  const styles = useMemo(() => createFormSectionStyles(c), [c]);

  return (
    <View style={[styles.card, elevation(c, 'sm')]}>
      <View style={styles.header}>
        <View style={styles.iconWrap}>
          <MaterialIcons name={icon} size={18} color={c.accent} />
        </View>
        <View style={styles.headerText}>
          <Text style={styles.title}>{title}</Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        </View>
      </View>
      <View style={styles.body}>{children}</View>
    </View>
  );
}

export function SwitchRow({
  label,
  hint,
  value,
  onValueChange,
  disabled,
}: {
  label: string;
  hint?: string;
  value: boolean;
  onValueChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  const c = useColors();
  const styles = useMemo(() => createFormSectionStyles(c), [c]);

  return (
    <Pressable
      onPress={() => {
        if (!disabled) onValueChange(!value);
      }}
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: Boolean(value), disabled: Boolean(disabled) }}
      {...({ 'aria-checked': Boolean(value) } as Record<string, unknown>)}
      style={[styles.switchRow, disabled && { opacity: 0.5 }]}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.switchLabel}>{label}</Text>
        {hint ? <Text style={styles.switchHint}>{hint}</Text> : null}
      </View>
      <View pointerEvents="none">
        <AppSwitch
          value={value}
          onValueChange={onValueChange}
          disabled={disabled}
          decorative
          trackColor={{ false: c.border, true: c.accent }}
        />
      </View>
    </Pressable>
  );
}

function createFormSectionStyles(c: AppColors) {
  return StyleSheet.create({
    card: {
      borderRadius: radius.card,
      backgroundColor: c.surface,
      borderWidth: 1,
      borderColor: c.borderSubtle,
      overflow: 'hidden',
    },
    header: {
      ...flexRow,
      alignItems: 'center',
      gap: spacing.md,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md,
      borderBottomWidth: 1,
      borderBottomColor: c.borderSubtle,
      backgroundColor: c.surface,
    },
    iconWrap: {
      width: 34,
      height: 34,
      borderRadius: radius.md,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: c.softPrimary,
      borderWidth: 1,
      borderColor: c.softPrimaryBorder,
    },
    headerText: { flex: 1, gap: 1 },
    title: {
      ...textStart,
      fontSize: typography.cardTitle,
      fontFamily: fonts.bold,
      fontWeight: '700',
      color: c.text,
    },
    subtitle: {
      ...textStart,
      fontSize: typography.tiny,
      fontFamily: fonts.regular,
      color: c.textMuted,
    },
    body: {
      padding: spacing.lg,
      gap: spacing.md,
    },
    switchRow: {
      ...flexRow,
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.md,
      paddingVertical: spacing.xs,
    },
    switchLabel: {
      ...textStart,
      fontSize: typography.body,
      fontFamily: fonts.bold,
      color: c.text,
    },
    switchHint: {
      ...textStart,
      fontSize: typography.tiny,
      fontFamily: fonts.regular,
      color: c.textCaption,
    },
  });
}
