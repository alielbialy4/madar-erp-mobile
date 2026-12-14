import { designColors } from '@/constants/colors';
import type { ComponentProps } from 'react';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import type { AppColors } from '@/constants/colors';

export type ToastTone = 'success' | 'error' | 'info' | 'warning';

type IconName = ComponentProps<typeof MaterialIcons>['name'];

export const TOAST_DURATION_MS = 3600;
export const TOAST_ERROR_DURATION_MS = 4800;
export const TOAST_STACK_OFFSET = 8;
export const TOAST_MAX_VISIBLE = 3;
export const TOAST_MAX_WIDTH = 384;

export const TOAST_SHELL = {
  shadowColor: designColors.slate900,
  shadowOffset: { width: 0, height: 8 },
  shadowOpacity: 0.22,
  shadowRadius: 16,
  elevation: 10,
} as const;

export const TOAST_ICON_CIRCLE = {
  backgroundColor: 'rgba(255, 255, 255, 0.18)',
  borderColor: 'rgba(255, 255, 255, 0.24)',
} as const;

export const TOAST_MESSAGE_COLOR = '#FFFFFF';
export const TOAST_ACTION_BG = 'rgba(255, 255, 255, 0.18)';
export const TOAST_ACTION_BORDER = 'rgba(255, 255, 255, 0.30)';
export const TOAST_ACTION_FG = '#FFFFFF';
export const TOAST_CLOSE_BG = 'rgba(255, 255, 255, 0.16)';
export const TOAST_CLOSE_BORDER = 'rgba(255, 255, 255, 0.26)';

export function toastToneStyle(
  _c: AppColors,
  tone: ToastTone,
): { bg: string; border: string; accent: string; fg: string; icon: IconName } {
  switch (tone) {
    case 'success':
      return {
        bg: '#15803D',
        border: 'rgba(255, 255, 255, 0.18)',
        accent: '#FFFFFF',
        fg: '#FFFFFF',
        icon: 'check-circle',
      };
    case 'error':
      return {
        bg: '#DC2626',
        border: 'rgba(255, 255, 255, 0.18)',
        accent: '#FFFFFF',
        fg: '#FFFFFF',
        icon: 'error-outline',
      };
    case 'warning':
      return {
        bg: '#B45309',
        border: 'rgba(255, 255, 255, 0.2)',
        accent: '#FFFFFF',
        fg: '#FFFFFF',
        icon: 'warning-amber',
      };
    default:
      return {
        bg: '#2563EB',
        border: 'rgba(255, 255, 255, 0.18)',
        accent: '#FFFFFF',
        fg: '#FFFFFF',
        icon: 'info-outline',
      };
  }
}
