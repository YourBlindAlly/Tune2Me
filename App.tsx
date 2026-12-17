import { useEffect, useState } from 'react';
import { View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import HelpScreen from './src/screens/HelpScreen';
import MainScreen from './src/screens/MainScreen';
import { colors } from './src/theme/theme';
import { useAppFonts } from './src/theme/useAppFonts';

const WELCOMED_KEY = 'tune2me.welcomed';

type Screen = 'main' | 'welcome' | 'help';

export default function App() {
  // Null until it is known whether this is the first time.
  const [screen, setScreen] = useState<Screen | null>(null);
  // Help replaces the main screen, so it remembers whether listening was on.
  const [resumeListening, setResumeListening] = useState(false);
  useEffect(() => {
    AsyncStorage.getItem(WELCOMED_KEY)
      .then((welcomed) => setScreen(welcomed ? 'main' : 'welcome'))
      .catch(() => setScreen('main'));
  }, []);
  const finishWelcome = () => {
    AsyncStorage.setItem(WELCOMED_KEY, 'yes').catch(() => {});
    setScreen('main');
  };
  const fontsReady = useAppFonts();
  if (!fontsReady || screen === null) return <View style={{ flex: 1, backgroundColor: colors.walnut }} />;
  return (
    <SafeAreaProvider>
      {screen === 'welcome' ? (
        <HelpScreen welcome onClose={finishWelcome} />
      ) : screen === 'help' ? (
        <HelpScreen onClose={() => setScreen('main')} />
      ) : (
        <MainScreen
          resumeListening={resumeListening}
          onOpenHelp={(wasListening) => {
            setResumeListening(wasListening);
            setScreen('help');
          }}
        />
      )}
    </SafeAreaProvider>
  );
}
