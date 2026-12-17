import ExpoModulesCore

// Catches VoiceOver's two-finger double tap (the Magic Tap) for everything
// inside it. React Native's own onMagicTap prop never reaches the app on the
// new architecture (the native side looks for onAccessibilityMagicTap, which
// the JavaScript prop does not set), so this view handles it directly and
// sends an event instead. VoiceOver offers the gesture to the focused element
// and then to each view above it, so it arrives here from anywhere inside.
final class MagicTapView: ExpoView {
    let onMagicTap = EventDispatcher()

    override func accessibilityPerformMagicTap() -> Bool {
        onMagicTap()
        return true
    }
}
