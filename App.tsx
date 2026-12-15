import { useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import MainScreen from './src/screens/MainScreen';
import AudioEngineDebugScreen from './src/screens/AudioEngineDebugScreen';

export default function App() {
  const [showTestTools, setShowTestTools] = useState(false);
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
