import { ReactNode, useState } from 'react';
import { LayoutChangeEvent, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';
import { arrowPentagon, toPoints } from '../theme/shapes';

type Props = {
  fill: string;
  stroke: string;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
};

const STROKE = 3;

// A wide pentagon with its right end pointed, drawn behind its content. It
// follows the content's size, so larger text makes a larger shape.
export default function PentagonFrame({ fill, stroke, style, children }: Props) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setSize({ width, height });
  };
  return (
    <View style={[styles.frame, style]} onLayout={onLayout}>
      {size.width > 0 && (
        <Svg
          width={size.width}
          height={size.height}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Polygon
            points={toPoints(arrowPentagon(size.width, size.height, STROKE / 2))}
            fill={fill}
            stroke={stroke}
            strokeWidth={STROKE}
            strokeLinejoin="round"
          />
        </Svg>
      )}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  // Room on the right for the point.
  frame: { minHeight: 56, justifyContent: 'center', paddingVertical: 14, paddingLeft: 20, paddingRight: 44 },
});
