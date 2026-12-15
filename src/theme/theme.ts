// The look: dark walnut, cream type, teal controls, burnt orange for the one
// main action. Reads from the house palette in the style guide. No stock blue,
// no fire-engine red (out of tune is maroon).

export const colors = {
  walnut: '#1E140F',
  walnutLight: '#33231A',
  cream: '#F3E6CC',
  creamDim: '#C9BBA0',
  teal: '#14736F',
  tealLight: '#46B5AC',
  burntOrange: '#B3470F',
  forest: '#14532D',
  maroon: '#6E1423',
  errorBackground: '#F3E6CC',
  errorText: '#6E1423',
};

export const fonts = {
  // Warm old-style serif for the note names.
  display: 'Fraunces_700Bold',
  // Made for low-vision readers; everything else.
  body: 'AtkinsonHyperlegible_400Regular',
  bodyBold: 'AtkinsonHyperlegible_700Bold',
};

/** Large text may grow with the user's settings, but not enough to break the shapes. */
export const MAX_FONT_SCALE = 1.4;
