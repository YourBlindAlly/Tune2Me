import { requireNativeViewManager } from 'expo-modules-core';
import type { ComponentType, ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

type Props = {
  style?: StyleProp<ViewStyle>;
  /** VoiceOver's two-finger double tap, from anywhere inside. */
  onMagicTap: () => void;
  children?: ReactNode;
};

// React Native's own onMagicTap does not reach the app on iOS's new
// architecture, so a small native view catches the gesture instead.
const MagicTapView: ComponentType<Props> = requireNativeViewManager('Tune2MeAudioEngine');

export default MagicTapView;
