import { View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import type { ReactNode } from 'react';

// Web build only so the bundler is happy; the gesture exists only on iOS.
export default function MagicTapView({ style, children }: { style?: StyleProp<ViewStyle>; onMagicTap: () => void; children?: ReactNode }) {
  return <View style={style}>{children}</View>;
}
