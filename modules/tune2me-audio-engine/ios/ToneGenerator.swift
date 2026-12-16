import Foundation

// Renders a short "plucked" tone at an exact target frequency: a stack of
// the fundamental plus 2nd and 3rd harmonics at decaying amplitude, with a
// fast attack and exponential-ish decay envelope. This is what gives the
// tone "character" beyond a bare sine wave (per spec) while staying cheap
// enough to compute per-sample in a real-time render callback, and it
// serves both the reference tone (longer duration) and the in-tune
// confirmation pluck (short duration) from the same code path — the only
// difference between them is the duration passed in.
//
// NOTE: `render` is called from the audio render thread (see
// Tune2MeAudioEngineModule.swift's AVAudioSourceNode callback). Using an
// NSLock here to guard `activeVoice` is a pragmatic simplification for
// this Phase 1 prototype, not best practice for a real-time audio thread
// (a lock can in principle cause priority inversion / glitches under
// contention). `play`/`stop` are only ever called from user-initiated JS
// actions, which are infrequent and short, so contention should be
// negligible in practice — but if Phase 1's on-device testing turns up any
// audio glitches/dropouts, this is the first place to look, and the fix
// would be a lock-free ring buffer or atomic instead.

/// The sound of a tone. All are steady in pitch, so they are easy to tune against.
enum ToneTimbre: String {
    /// Steady, soft and a little reedy.
    case warm
    /// A bare sine wave.
    case pure
    /// Bright to start and dying away like a string, higher overtones first.
    case plucked

    /// (harmonic multiple, relative amplitude), fundamental first.
    var harmonics: [(multiple: Double, amplitude: Double)] {
        switch self {
        case .warm: return [(1, 1.0), (2, 0.5), (3, 0.25), (4, 0.1)]
        case .pure: return [(1, 1.0)]
        case .plucked: return [(1, 1.0), (2, 0.6), (3, 0.35), (4, 0.2), (5, 0.1)]
        }
    }

    /// Below this a phone speaker barely reproduces the fundamental.
    static let lowNoteHz = 190.0

    /// Low notes get one and two octaves above, in tune with the note, so they
    /// can be heard. The third harmonic is left out: on a small speaker it is
    /// heard as a different note.
    func harmonics(for frequencyHz: Double) -> [(multiple: Double, amplitude: Double)] {
        frequencyHz < Self.lowNoteHz ? [(1, 1.0), (2, 1.0), (4, 0.6)] : harmonics
    }

    var attackSeconds: Double {
        self == .plucked ? 0.004 : 0.02
    }

    /// Seconds for the fundamental to fall to 1/e of its level; 0 never decays.
    /// Overtone n decays n times faster.
    var decaySeconds: Double {
        self == .plucked ? 2.2 : 0
    }
}

final class ToneGenerator {
    private struct Voice {
        let frequencyHz: Double
        let startSample: Double
        let durationSeconds: Double
        let timbre: ToneTimbre
    }

    private static let releaseSeconds = 0.08
    private static let outputGain = 0.3

    private var activeVoice: Voice?
    private var sampleClock: Double = 0
    private var lastSampleRate: Double = 44100

    // A whisper of noise, far below hearing, played whenever the engine runs.
    // Phone speakers and Bluetooth headphones switch their amplifier off after
    // a spell of pure digital silence and take a moment to wake, which clips the
    // first part of the next sound, here VoiceOver's first syllable. Never
    // quite silent means it never switches off.
    private static let keepAwakeLevel: Float = 0.0002
    /// Off by default: being tried on a phone to see whether it helps.
    var keepAwakeEnabled = false
    private var noiseState: UInt32 = 2463534242
    private let lock = NSLock()

    /// Whether a tone is currently sounding — used by the module to decide
    /// whether it's safe to tear down the engine/session (see
    /// Tune2MeAudioEngineModule.teardownEngineIfIdle()).
    var isActive: Bool {
        lock.lock()
        defer { lock.unlock() }
        return activeVoice != nil
    }

    // A "sustained" tone (Mode 3's drone-style simultaneous play+listen)
    // just uses a very long duration and relies on an explicit stop()
    // rather than the envelope's own release — reuses the exact same
    // render path as a short pluck instead of needing separate logic.
    private static let sustainedDurationSeconds: Double = 3600

    /// Starts playing `frequencyHz` for `durationSeconds`, replacing
    /// whatever tone (if any) is currently sounding.
    func play(frequencyHz: Double, durationSeconds: Double, timbre: ToneTimbre = .warm) {
        lock.lock()
        activeVoice = Voice(frequencyHz: frequencyHz, startSample: sampleClock, durationSeconds: durationSeconds, timbre: timbre)
        lock.unlock()
    }

    /// Starts playing `frequencyHz` indefinitely, until `stop()` is called.
    func playSustained(frequencyHz: Double) {
        play(frequencyHz: frequencyHz, durationSeconds: Self.sustainedDurationSeconds)
    }

    func stop() {
        lock.lock()
        activeVoice = nil
        lock.unlock()
    }

    /// Ends the tone with a short fade instead of cutting it, which clicks.
    func fadeOut() {
        lock.lock()
        if let voice = activeVoice {
            let elapsed = (sampleClock - voice.startSample) / lastSampleRate
            let endsAt = elapsed + Self.releaseSeconds
            if endsAt < voice.durationSeconds {
                activeVoice = Voice(
                    frequencyHz: voice.frequencyHz,
                    startSample: voice.startSample,
                    durationSeconds: endsAt,
                    timbre: voice.timbre
                )
            }
        }
        lock.unlock()
    }

    /// Writes `frameCount` mono samples at `sampleRate` straight into
    /// `output`, advancing the internal sample clock regardless of whether a
    /// voice is active (so a voice's elapsed-time math stays correct across
    /// calls). Nothing is allocated here: this runs on the audio thread, where
    /// waiting on memory can make the whole device's audio glitch.
    func render(into output: UnsafeMutablePointer<Float>, frameCount: Int, sampleRate: Double) {
        lock.lock()
        let voice = activeVoice
        let startClock = sampleClock
        lastSampleRate = sampleRate
        lock.unlock()

        // Only the audio thread touches the noise generator (xorshift).
        var noise = noiseState
        let noiseLevel: Float = keepAwakeEnabled ? Self.keepAwakeLevel : 0
        for frame in 0..<frameCount {
            noise ^= noise << 13
            noise ^= noise >> 17
            noise ^= noise << 5
            let unit = Float(noise) / Float(UInt32.max) * 2 - 1
            output[frame] = unit * noiseLevel
        }
        noiseState = noise

        if let voice = voice {
            for frame in 0..<frameCount {
                let elapsed = (startClock + Double(frame) - voice.startSample) / sampleRate
                guard elapsed >= 0 && elapsed < voice.durationSeconds else { continue }

                let timbre = voice.timbre
                var sample: Double = 0
                let harmonics = timbre.harmonics(for: voice.frequencyHz)
                for harmonic in harmonics {
                    var level = harmonic.amplitude
                    if timbre.decaySeconds > 0 {
                        level *= exp(-elapsed * harmonic.multiple / timbre.decaySeconds)
                    }
                    sample += level * sin(2 * .pi * voice.frequencyHz * harmonic.multiple * elapsed)
                }
                sample /= harmonics.reduce(0) { $0 + $1.amplitude }

                var envelope = 1.0
                if elapsed < timbre.attackSeconds {
                    envelope = elapsed / timbre.attackSeconds
                } else if elapsed > voice.durationSeconds - Self.releaseSeconds {
                    envelope = max(0, (voice.durationSeconds - elapsed) / Self.releaseSeconds)
                }

                output[frame] += Float(sample * envelope * Self.outputGain)
            }
        }

        lock.lock()
        sampleClock += Double(frameCount)
        if let voice = activeVoice, (sampleClock - voice.startSample) / sampleRate >= voice.durationSeconds {
            activeVoice = nil
        }
        lock.unlock()
    }
}
