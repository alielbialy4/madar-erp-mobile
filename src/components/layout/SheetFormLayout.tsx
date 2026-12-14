import React from 'react';
import { View } from 'react-native';
import { AppBottomSheet } from '@/components/layout/AppBottomSheet';
import { spacing } from '@/constants/spacing';

type Props = {
  visible: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
};

export function SheetFormLayout({ visible, onClose, title, subtitle, children, footer }: Props) {
  return (
    <AppBottomSheet visible={visible} onClose={onClose} title={title} subtitle={subtitle} size="form" footer={footer}>
      <View style={{ gap: spacing.lg, paddingBottom: spacing.sm }}>
        {children}
      </View>
    </AppBottomSheet>
  );
}
