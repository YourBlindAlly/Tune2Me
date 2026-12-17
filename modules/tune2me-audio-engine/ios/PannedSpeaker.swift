import ExpoModulesCore
import AVFoundation

// Speaks to one side of a stereo output. The system's speech has no pan
// control, so it is synthesized into buffers and played through the engine,
// as LyriCue does. Everything here runs on the main queue.
final class PannedSpeaker {
    private var synth: AVSpeechSynthesizer?
    private var node: AVAudioPlayerNode?
    private var engine: AVAudioEngine?
    private var promise: Promise?
    // Callbacks from an earlier line are ignored.
    private var generation = 0
    private var pending = 0
    private var synthFinished = false

    /// The promise resolves when the line ends or is cut off, and rejects if
    /// this voice can't be played this way.
    func speak(text: String, voice: String?, rate: Double, pan: Float, engine: AVAudioEngine, promise: Promise) {
        stop()
        let utterance = AVSpeechUtterance(string: text)
        if let voice = voice {
            utterance.voice = AVSpeechSynthesisVoice(identifier: voice)
        }
        // The same scale as expo-speech, so panned and centred speech match.
        utterance.rate = Float(rate) * AVSpeechUtteranceDefaultSpeechRate

        let synth = AVSpeechSynthesizer()
        self.synth = synth
        self.engine = engine
        self.promise = promise
        let current = generation

        synth.write(utterance) { [weak self] buffer in
            DispatchQueue.main.async { self?.handle(buffer, pan: pan, generation: current) }
        }

        // Some voices produce no audio this way; don't leave the caller waiting.
        DispatchQueue.main.asyncAfter(deadline: .now() + 3) { [weak self] in
            guard let self = self, current == self.generation, self.node == nil else { return }
            self.fail("This voice produced no audio when panned")
        }
    }

    var isSpeaking: Bool { promise != nil }

    /// Call before the engine is stopped or replaced.
    func stop() {
        guard let promise = end() else { return }
        promise.resolve()
    }

    private func fail(_ message: String) {
        guard let promise = end() else { return }
        promise.reject("ERR_PANNED_SPEECH", message)
    }

    private func end() -> Promise? {
        generation += 1
        synth?.stopSpeaking(at: .immediate)
        synth = nil
        if let node = node {
            node.stop()
            engine?.detach(node)
        }
        node = nil
        engine = nil
        pending = 0
        synthFinished = false
        let ended = promise
        promise = nil
        return ended
    }

    private func handle(_ buffer: AVAudioBuffer, pan: Float, generation current: Int) {
        guard current == generation, let engine = engine else { return }
        guard let pcm = buffer as? AVAudioPCMBuffer else { return fail("Unexpected audio buffer") }
        if pcm.frameLength == 0 {
            // The synthesizer's end-of-speech marker.
            synthFinished = true
            return finishIfDone()
        }
        guard let mono = toMono(pcm), engine.isRunning else { return fail("Could not play this voice") }
        if node == nil {
            let player = AVAudioPlayerNode()
            engine.attach(player)
            engine.connect(player, to: engine.mainMixerNode, format: mono.format)
            player.pan = pan
            player.play()
            node = player
        }
        pending += 1
        node?.scheduleBuffer(mono, completionCallbackType: .dataPlayedBack) { [weak self] _ in
            DispatchQueue.main.async {
                guard let self = self, current == self.generation else { return }
                self.pending -= 1
                self.finishIfDone()
            }
        }
    }

    private func finishIfDone() {
        guard synthFinished, pending <= 0 else { return }
        if node == nil { return fail("This voice produced no audio when panned") }
        stop()
    }

    // Pan only works on a mono source, and voices differ in sample format.
    private func toMono(_ pcm: AVAudioPCMBuffer) -> AVAudioPCMBuffer? {
        let frames = Int(pcm.frameLength)
        let channels = Int(pcm.format.channelCount)
        guard channels > 0,
              let format = AVAudioFormat(commonFormat: .pcmFormatFloat32, sampleRate: pcm.format.sampleRate,
                                         channels: 1, interleaved: false),
              let out = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: pcm.frameLength),
              let destination = out.floatChannelData?[0]
        else { return nil }
        out.frameLength = pcm.frameLength

        // The first channel is enough: speech is the same on all of them.
        let stride = pcm.format.isInterleaved ? channels : 1
        if let source = pcm.floatChannelData {
            for i in 0..<frames { destination[i] = source[0][i * stride] }
        } else if let source = pcm.int16ChannelData {
            for i in 0..<frames { destination[i] = Float(source[0][i * stride]) / 32768 }
        } else if let source = pcm.int32ChannelData {
            for i in 0..<frames { destination[i] = Float(source[0][i * stride]) / 2147483648 }
        } else {
            return nil
        }
        return out
    }
}
