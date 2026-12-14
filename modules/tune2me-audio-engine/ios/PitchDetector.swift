import Foundation

// YIN pitch detection (de Cheveigné & Kawahara, 2002). Preferred over naive
// autocorrelation because the cumulative-mean-normalized-difference step
// (Step 2 below) specifically corrects the octave-error problems plain
// autocorrelation is prone to for musical pitch tracking.
//
// This file has no Expo/AVFoundation/UIKit dependencies on purpose — it's
// plain Foundation math over a Float sample array, so it can be exercised
// with synthetic sine-wave buffers independently of the audio engine or a
// real device, and unit-tested with XCTest if a test target is wired up
// later (deferred for the Phase 1 prototype — see AGENTS.md).
struct PitchResult {
    let frequencyHz: Double
    let confidence: Double
}

final class PitchDetector {
    private let sampleRate: Double
    private let minHz: Double
    private let maxHz: Double
    // Lower threshold = stricter match required before accepting a
    // candidate period. 0.10-0.20 is the commonly cited working range for
    // monophonic instrument pitch tracking; 0.15 is a reasonable starting
    // point to validate against real playing during Phase 1 testing.
    private let threshold: Double
    // Longest period searched, in samples (the lowest pitch we listen for).
    private let maxTau: Int
    // How many samples are compared at each lag.
    private let windowSize: Int

    /// Number of samples `detectPitch` needs. Grows as `minHz` drops, so low
    /// notes are reachable however small the buffers iOS delivers are.
    var requiredSampleCount: Int { windowSize + maxTau + 1 }

    init(sampleRate: Double, minHz: Double, maxHz: Double, threshold: Double = 0.15) {
        self.sampleRate = sampleRate
        self.minHz = minHz
        self.maxHz = maxHz
        self.threshold = threshold
        maxTau = Int((sampleRate / minHz).rounded(.up)) + 1
        windowSize = max(2048, 2 * maxTau)
    }

    func detectPitch(buffer: [Float]) -> PitchResult? {
        guard buffer.count >= requiredSampleCount else { return nil }

        var yinBuffer = [Double](repeating: 0, count: maxTau + 1)

        // Step 1: difference function d(tau) — how well the signal matches
        // itself shifted by tau samples.
        buffer.withUnsafeBufferPointer { samples in
            for tau in 1...maxTau {
                var sum: Double = 0
                for i in 0..<windowSize {
                    let delta = Double(samples[i]) - Double(samples[i + tau])
                    sum += delta * delta
                }
                yinBuffer[tau] = sum
            }
        }

        // Step 2: cumulative mean normalized difference function.
        // Normalizing by the running average (rather than using d(tau)
        // directly) is what suppresses the octave-doubling errors plain
        // autocorrelation is prone to.
        yinBuffer[0] = 1
        var runningSum: Double = 0
        for tau in 1...maxTau {
            runningSum += yinBuffer[tau]
            yinBuffer[tau] = runningSum == 0 ? 1 : yinBuffer[tau] * Double(tau) / runningSum
        }

        // Step 3: absolute threshold — take the first local minimum below
        // threshold, rather than the global minimum, since the global
        // minimum can land on a spurious short lag. The search starts at the
        // shortest lag even when that is above maxHz: starting at the range
        // edge would report a too-high sound as an octave (or more) lower.
        var tauEstimate = -1
        var tau = 2
        while tau <= maxTau {
            if yinBuffer[tau] < threshold {
                var localTau = tau
                while localTau + 1 <= maxTau && yinBuffer[localTau + 1] < yinBuffer[localTau] {
                    localTau += 1
                }
                tauEstimate = localTau
                break
            }
            tau += 1
        }

        guard tauEstimate != -1 else { return nil }

        // Step 4: parabolic interpolation around the chosen tau for a
        // fractional-sample estimate — meaningfully improves accuracy over
        // just using the integer tau.
        var betterTau = Double(tauEstimate)
        if tauEstimate < maxTau {
            let s0 = yinBuffer[tauEstimate - 1]
            let s1 = yinBuffer[tauEstimate]
            let s2 = yinBuffer[tauEstimate + 1]
            let denominator = 2 * (2 * s1 - s2 - s0)
            let adjustment = denominator == 0 ? 0 : (s2 - s0) / denominator
            if adjustment.isFinite { betterTau += adjustment }
        }

        guard betterTau > 0 else { return nil }

        // Anything outside the range is not the string being tuned.
        let frequency = sampleRate / betterTau
        guard frequency >= minHz, frequency <= maxHz else { return nil }

        let confidence = max(0, 1.0 - yinBuffer[tauEstimate])
        return PitchResult(frequencyHz: frequency, confidence: confidence)
    }
}
