import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MeanderBorder from '../components/MeanderBorder';
import PentagonFrame from '../components/PentagonFrame';
import { HELP_SECTIONS } from '../help/helpText';
import { colors, fonts } from '../theme/theme';

// Headings let VoiceOver's rotor jump between sections.
type Props = {
  /** The very first time the app is opened. */
  welcome?: boolean;
  onClose: () => void;
};

export default function HelpScreen({ welcome = false, onClose }: Props) {
  const title = (
    <Text style={styles.title} accessibilityRole="header">
      {welcome ? 'Welcome to Tune2Me' : 'Help and privacy'}
    </Text>
  );
  const closeButton = (
    <Pressable onPress={onClose} accessibilityRole="button">
      <PentagonFrame fill={colors.teal} stroke={colors.cream} style={styles.back}>
        <Text style={styles.backText}>{welcome ? 'Start tuning' : 'Back'}</Text>
      </PentagonFrame>
    </Pressable>
  );
  return (
    // VoiceOver's two-finger scrub goes back.
    <View style={styles.screen} onAccessibilityEscape={onClose} collapsable={false}>
      <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
        <ScrollView contentContainerStyle={styles.container}>
          {/* Help starts with the way back. The welcome offers its button after Getting started. */}
          {!welcome && closeButton}
          {title}
          {HELP_SECTIONS.map(({ heading, paragraphs }, index) => (
            <View key={heading} style={styles.section}>
              <MeanderBorder />
              <Text style={styles.heading} accessibilityRole="header">
                {heading}
              </Text>
              {paragraphs.map((paragraph) => (
                <Text key={paragraph} style={styles.body}>
                  {paragraph}
                </Text>
              ))}
              {welcome && index === 0 && closeButton}
            </View>
          ))}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.walnut },
  container: { padding: 20, gap: 16 },
  back: { minHeight: 60 },
  backText: { color: colors.cream, fontFamily: fonts.bodyBold, fontSize: 22 },
  title: { color: colors.cream, fontFamily: fonts.display, fontSize: 34 },
  section: { gap: 12 },
  heading: { color: colors.cream, fontFamily: fonts.display, fontSize: 26 },
  body: { color: colors.cream, fontFamily: fonts.body, fontSize: 18, lineHeight: 26 },
});
