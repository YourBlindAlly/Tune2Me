import Foundation

// Band-pass in front of the pitch detector: a fourth-order Butterworth
// high-pass (rumble, footsteps, kick drum below the instrument) and a matching
// low-pass (hiss, cymbals, chatter above it). Filtering changes how loud each
// part of the signal is, not its period, so it does not shift the pitch.
//
// Keeps state between buffers, so use one instance per continuous stream and
// only from the audio tap.
struct Biquad {
    private let b0, b1, b2, a1, a2: Double
    private var x1 = 0.0, x2 = 0.0, y1 = 0.0, y2 = 0.0

    enum Kind { case highPass, lowPass }

    init(kind: Kind, cutoffHz: Double, q: Double, sampleRate: Double) {
        let omega = 2 * Double.pi * min(cutoffHz, sampleRate * 0.45) / sampleRate
        let cosOmega = cos(omega)
        let alpha = sin(omega) / (2 * q)
        let a0 = 1 + alpha
        let edge = kind == .highPass ? (1 + cosOmega) / 2 : (1 - cosOmega) / 2
        b0 = edge / a0
        b1 = (kind == .highPass ? -2 * edge : 2 * edge) / a0
        b2 = edge / a0
        a1 = -2 * cosOmega / a0
        a2 = (1 - alpha) / a0
    }

    mutating func process(_ x: Double) -> Double {
        let y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
        x2 = x1
        x1 = x
        y2 = y1
        y1 = y
        return y
    }
}

struct PitchFilter {
    // Never low-pass below this: the low strings' harmonics help the detector,
    // and a phone mic picks them up much better than the fundamental.
    private static let minimumLowPassHz = 600.0
    // The two section Qs that make a pair of biquads a 4th-order Butterworth.
    private static let sectionQs = [0.5411961, 1.3065630]

    private var sections: [Biquad]

    init(minHz: Double, maxHz: Double, sampleRate: Double) {
        let lowPassHz = max(maxHz * 2, Self.minimumLowPassHz)
        sections = Self.sectionQs.flatMap { q in
            [
                Biquad(kind: .highPass, cutoffHz: minHz, q: q, sampleRate: sampleRate),
                Biquad(kind: .lowPass, cutoffHz: lowPassHz, q: q, sampleRate: sampleRate),
            ]
        }
    }

    mutating func process(_ samples: [Float]) -> [Float] {
        samples.map { sample in
            var value = Double(sample)
            for index in sections.indices { value = sections[index].process(value) }
            return Float(value)
        }
    }
}
