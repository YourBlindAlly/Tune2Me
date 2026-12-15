import { useFonts } from 'expo-font';
import { Fraunces_700Bold } from '@expo-google-fonts/fraunces/700Bold';
import { AtkinsonHyperlegible_400Regular } from '@expo-google-fonts/atkinson-hyperlegible/400Regular';
import { AtkinsonHyperlegible_700Bold } from '@expo-google-fonts/atkinson-hyperlegible/700Bold';
import { fonts } from './theme';

/** True once the fonts are ready, or have failed (the app then uses the system font). */
export function useAppFonts(): boolean {
  const [loaded, error] = useFonts({
    [fonts.display]: Fraunces_700Bold,
    [fonts.body]: AtkinsonHyperlegible_400Regular,
    [fonts.bodyBold]: AtkinsonHyperlegible_700Bold,
  });
  return loaded || error !== null;
}
