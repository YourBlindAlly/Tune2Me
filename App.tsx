import { useState } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import HelpScreen from './src/screens/HelpScreen';
import MainScreen from './src/screens/MainScreen';
import AudioEngineDebugScreen from './src/screens/AudioEngineDebugScreen';
import { colors } from './src/theme/theme';
import { useAppFonts } from './src/theme/useAppFonts';

export default function App() {
  const [screen, setScreen] = useState<'main' | 'help' | 'testTools'>('main');
  const fontsReady = useAppFonts();
  if (!fontsReady) return <View style={{ flex: 1, backgroundColor: colors.walnut }} />;
  return (
    <SafeAreaProvider>
      {screen === 'testTools' ? (
        <AudioEngineDebugScreen onClose={() => setScreen('main')} />
      ) : screen === 'help' ? (
        <HelpScreen onClose={() => setScreen('main')} />
      ) : (
        <MainScreen onOpenTestTools={() => setScreen('testTools')} onOpenHelp={() => setScreen('help')} />
      )}
    </SafeAreaProvider>
  );
}
