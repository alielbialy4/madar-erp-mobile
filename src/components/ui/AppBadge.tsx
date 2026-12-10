import React from 'react';
import { View } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { radius } from '@/constants/spacing';
import { fonts } from '@/constants/fonts';
import { AppText } from './AppText';
import { appWritingDirection } from '@/constants/layout';

type Tone = 'default' | 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'outline';

export function AppBadge({ label, tone = 'default' }: { label: string; tone?: Tone }) {
  const c = useColors();
  const toneStyles: Record<Tone, { bg: string; fg: string; border: string }> = {
    default: { bg: c.softPrimary, fg: c.accent, border: c.softPrimaryBorder },
    neutral: { bg: c.softNeutral, fg: c.textMuted, border: c.softNeutralBorder },
    success: { bg: c.softSuccess, fg: c.success, border: c.softSuccessBorder },
    warning: { bg: c.softWarning, fg: c.warning, border: c.softWarningBorder },
    danger: { bg: c.softDanger, fg: c.danger, border: c.softDangerBorder },
    info: { bg: c.softInfo, fg: c.info, border: c.softInfoBorder },
    outline: { bg: 'transparent', fg: c.text, border: c.border },
  };
  const t = toneStyles[tone];
  return (
    <View
      style={{
        borderRadius: radius.badge,
        paddingHorizontal: 9,
        paddingVertical: 2.5,
        alignSelf: 'flex-start',
        backgroundColor: t.bg,
        borderWidth: 1,
        borderColor: t.border,
      }}
    >
      <AppText
        style={{
          fontSize: 11,
          lineHeight: 15,
          fontFamily: fonts.bold,
          fontWeight: '700',
          color: t.fg,
          writingDirection: appWritingDirection,
        }}
        numberOfLines={1}
      >
        {label}
      </AppText>
    </View>
  );
}
