import { useState } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import MainScreen from './src/screens/MainScreen';
import AudioEngineDebugScreen from './src/screens/AudioEngineDebugScreen';
import { colors } from './src/theme/theme';
import { useAppFonts } from './src/theme/useAppFonts';

export default function App() {
  const [showTestTools, setShowTestTools] = useState(false);
  const fontsReady = useAppFonts();
  if (!fontsReady) return <View style={{ flex: 1, backgroundColor: colors.walnut }} />;
  return (
    <SafeAreaProvider>
      {showTestTools ? (
        <AudioEngineDebugScreen onClose={() => setShowTestTools(false)} />
      ) : (
        <MainScreen onOpenTestTools={() => setShowTestTools(true)} />
      )}
    </SafeAreaProvider>
  );
}
