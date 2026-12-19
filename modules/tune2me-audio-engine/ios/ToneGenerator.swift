import Foundation

// Renders a tone at an exact frequency: a fundamental and a few overtones.
//
// `render` runs on the audio thread. The lock guarding `activeVoice` is only
// contended when a tone is started or stopped by hand.

/// The sound of a tone. All are steady in pitch, so they are easy to tune against.
enum ToneTimbre: String {
    /// Steady, soft and a little reedy.
    case warm
    /// A bare sine wave.
    case pure
    /// Bright to start and dying away like a string, higher overtones first.
    case plucked
    /// A short, bright ping that dies away in a fraction of a second. Used to
    /// say a string is in tune, so it must not sound like the note itself.
    case ping

    /// (harmonic multiple, relative amplitude), fundamental first.
    var harmonics: [(multiple: Double, amplitude: Double)] {
        switch self {
        case .warm: return [(1, 1.0), (2, 0.5), (3, 0.25), (4, 0.1)]
        case .pure: return [(1, 1.0)]
        case .plucked: return [(1, 1.0), (2, 0.6), (3, 0.35), (4, 0.2), (5, 0.1)]
        case .ping: return [(1, 1.0), (2, 0.45), (3, 0.2)]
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
        switch self {
        case .plucked: return 0.004
        case .ping: return 0.002
        default: return 0.02
        }
    }

    /// Seconds for the fundamental to fall to 1/e of its level; 0 never decays.
    /// Overtone n decays n times faster.
    var decaySeconds: Double {
        switch self {
        case .plucked: return 2.2
        case .ping: return 0.11
        default: return 0
        }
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

    private let lock = NSLock()

    /// Whether a tone is currently sounding — used by the module to decide
    /// whether it's safe to tear down the engine/session (see
    /// Tune2MeAudioEngineModule.teardownEngineIfIdle()).
    var isActive: Bool {
        lock.lock()
        defer { lock.unlock() }
        return activeVoice != nil
    }

    /// Starts playing `frequencyHz` for `durationSeconds`, replacing
    /// whatever tone (if any) is currently sounding.
    func play(frequencyHz: Double, durationSeconds: Double, timbre: ToneTimbre = .warm) {
        lock.lock()
        activeVoice = Voice(frequencyHz: frequencyHz, startSample: sampleClock, durationSeconds: durationSeconds, timbre: timbre)
        lock.unlock()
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

        for frame in 0..<frameCount {
            output[frame] = 0
        }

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
