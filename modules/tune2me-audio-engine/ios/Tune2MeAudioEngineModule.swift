import ExpoModulesCore
import AVFoundation
import UIKit

// Owns the whole AVAudioEngine graph, both the input tap (pitch detection) and
// the tone synthesis, rather than two engines sharing one AVAudioSession.
//
// The audio setup was worked out on real phones: .default mode (.measurement
// lowers the volume of everything, VoiceOver included), one session category
// set once (changing it clips whatever VoiceOver is saying), and listening
// toggled by adding and removing the tap on a running engine (rebuilding the
// engine every time crashed).
public class Tune2MeAudioEngineModule: Module {
    // Replaced, not reconfigured, when the input changes - see rebuildEngine().
    private var engine = AVAudioEngine()
    private let toneGenerator = ToneGenerator()
    private var sourceNode: AVAudioSourceNode?
    private let speaker = PannedSpeaker()
    // -1 left, 0 centre, 1 right. Set on the main thread, read by the tone's render block.
    private var pan: Float = 0
    private var isListening = false
    private var lastEmitTime: TimeInterval = 0
    // ~15Hz is plenty for a tuning UI — no need to emit at audio rate.
    private let minEmitInterval: TimeInterval = 1.0 / 15.0
    private var routeObserver: NSObjectProtocol?
    private var configChangeObserver: NSObjectProtocol?
    // nil means the built-in mic.
    private var selectedInputUID: String?
    // The input the current tap was installed on.
    private var tapInputUID: String?
    // The built-in mic choice ("mic:Back", "mic:Back:directional") the tap was installed with.
    private var tapMicChoice: String?
    // Whether we have told iOS which built-in mic to use, so it can be handed back.
    private var micWasChosen = false

    // Range to listen for. Written from the main thread, read by the tap.
    private let analysisLock = NSLock()
    private var minHz: Double = 27
    private var maxHz: Double = 1400
    private var analysisGeneration = 0
    // 0 quiet, 1 loud, 2 very loud. In a loud room only readings clearly louder than the
    // room's background count, and two in a row have to agree.
    private var roomLevel = 0
    // Everything below is only touched by the tap.
    private var appliedGeneration = -1
    private var detector: PitchDetector?
    private var filter: PitchFilter?
    private var history: [Float] = []
    // The room's background loudness, followed slowly. Only touched by the tap.
    private var floorRms: Double = 0
    private var lastDetectTime: TimeInterval = 0
    private var candidate: (hz: Double, time: TimeInterval)?

    public func definition() -> ModuleDefinition {
        Name("Tune2MeAudioEngine")

        Events("onPitchDetected", "onInputRouteChanged", "onListeningFailed", "onMagicTap")

        OnCreate {
            self.installMagicTapHandler()
            self.routeObserver = NotificationCenter.default.addObserver(
                forName: AVAudioSession.routeChangeNotification,
                object: nil,
                queue: .main
            ) { [weak self] notification in
                let rawReason = notification.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt
                self?.handleRouteChange(reason: rawReason.flatMap { AVAudioSession.RouteChangeReason(rawValue: $0) })
            }

            // iOS can stop the engine when the audio setup changes under it.
            self.configChangeObserver = NotificationCenter.default.addObserver(
                forName: .AVAudioEngineConfigurationChange,
                // Any engine, not one instance: rebuildEngine() replaces it.
                object: nil,
                queue: .main
            ) { [weak self] notification in
                guard let self = self, (notification.object as? AVAudioEngine) === self.engine else { return }
                self.handleEngineConfigurationChange()
            }
        }

        AsyncFunction("startListening") { () throws -> Void in
            try self.startListening()
        }.runOnQueue(.main)

        AsyncFunction("stopListening") { () -> Void in
            let wasListening = self.isListening
            self.stopListening()
            if wasListening { self.releaseMicrophone() }
        }.runOnQueue(.main)

        AsyncFunction("playTone") { (frequencyHz: Double, durationSeconds: Double, timbre: String) throws -> Void in
            // The mic is only involved if already listening, as in Tune to Me.
            try self.ensureEngineRunning(needsRecording: self.isListening)
            self.toneGenerator.play(
                frequencyHz: frequencyHz,
                durationSeconds: durationSeconds,
                timbre: ToneTimbre(rawValue: timbre) ?? .warm
            )
        }.runOnQueue(.main)

        // Only used when panned; in the centre JavaScript speaks the usual way.
        AsyncFunction("speakPanned") { (text: String, voice: String?, rate: Double, promise: Promise) in
            do {
                try self.ensureEngineRunning(needsRecording: self.isListening)
            } catch {
                promise.reject("ERR_PANNED_SPEECH", error.localizedDescription)
                return
            }
            self.speaker.speak(text: text, voice: voice, rate: rate, pan: self.pan, engine: self.engine, promise: promise)
        }.runOnQueue(.main)

        Function("setPan") { (pan: Double) in
            self.pan = Float(min(max(pan, -1), 1))
        }

        Function("stopTone") {
            self.toneGenerator.fadeOut()
        }

        AsyncFunction("listInputs") { () throws -> [[String: Any]] in
            try self.listInputs()
        }.runOnQueue(.main)

        // Pass nil for the built-in mic.
        AsyncFunction("setInput") { (uid: String?) throws -> Void in
            try self.setInput(uid: uid)
        }.runOnQueue(.main)

        Function("setRoomNoise") { (level: Int) in
            self.analysisLock.lock()
            self.roomLevel = min(2, max(0, level))
            self.analysisGeneration += 1
            self.analysisLock.unlock()
        }

        Function("setPitchRange") { (minHz: Double, maxHz: Double) in
            guard minHz >= 20, maxHz > minHz else { return }
            self.analysisLock.lock()
            self.minHz = minHz
            self.maxHz = maxHz
            self.analysisGeneration += 1
            self.analysisLock.unlock()
        }

        OnDestroy {
            if let observer = self.routeObserver {
                NotificationCenter.default.removeObserver(observer)
            }
            if let observer = self.configChangeObserver {
                NotificationCenter.default.removeObserver(observer)
            }
            self.stopListening()
            self.teardownEngineIfIdle()
        }
    }

    // MARK: - Two-finger double tap (VoiceOver's Magic Tap)

    // React Native's own onMagicTap never reaches the app on the new
    // architecture, and a native wrapper view around the screen upset
    // VoiceOver's swipe order. iOS offers the gesture up the responder chain
    // and finally to the app delegate, so it is caught there instead, with
    // nothing added to the screen.
    private static weak var magicTapModule: Tune2MeAudioEngineModule?

    private func installMagicTapHandler() {
        Tune2MeAudioEngineModule.magicTapModule = self
        DispatchQueue.main.async {
            guard let delegate = UIApplication.shared.delegate else { return }
            let handler: @convention(block) (AnyObject) -> Bool = { _ in
                guard let module = Tune2MeAudioEngineModule.magicTapModule else { return false }
                module.sendEvent("onMagicTap", [:])
                return true
            }
            let implementation = imp_implementationWithBlock(unsafeBitCast(handler, to: AnyObject.self))
            _ = class_replaceMethod(object_getClass(delegate), Selector(("accessibilityPerformMagicTap")), implementation, "B@:")
        }
    }

    // MARK: - Session configuration

    private func configureSession(needsRecording: Bool) throws {
        let session = AVAudioSession.sharedInstance()
        // One category for everything (listening, tones and listing inputs).
        // Changing category makes iOS reconfigure the audio route, and that
        // glitch silences or clips whatever VoiceOver is saying at the time,
        // so it is set once and then left alone. Whether the mic is used is
        // decided by whether the engine's input is started, not by category.
        //
        // .measurement mode was the original choice here but lowers the
        // volume of ALL output, VoiceOver's speech included (confirmed
        // on-device 2026-09-14), so .default is used.
        try session.setCategory(
            .playAndRecord,
            mode: .default,
            options: [.mixWithOthers, .allowBluetoothA2DP, .defaultToSpeaker]
        )
        // iOS turns haptics off while the microphone is in use unless the app asks for them.
        try? session.setAllowHapticsAndSystemSoundsDuringRecording(true)
        try session.setActive(true)
        if needsRecording {
            try applyPreferredInput(session: session)
        }
    }

    // MARK: - Input selection

    // The user's chosen input if it is plugged in, otherwise the built-in mic.
    // The choice is kept when it is unplugged, so plugging it back in
    // restores it.
    private func targetInput(in inputs: [AVAudioSessionPortDescription]) -> AVAudioSessionPortDescription? {
        inputs.first { $0.uid == selectedInputUID } ?? inputs.first { $0.portType == .builtInMic }
    }

    private func applyPreferredInput(session: AVAudioSession) throws {
        // Nothing reported as available: keep whatever input is active.
        guard let target = targetInput(in: session.availableInputs ?? []) else { return }
        if session.currentRoute.inputs.first?.uid != target.uid {
            try session.setPreferredInput(target)
        }
        if target.portType == .builtInMic {
            applyMicChoice(to: target)
        } else {
            // A guitar may be on an interface's second input.
            try? session.setPreferredInputNumberOfChannels(min(2, session.maximumInputNumberOfChannels))
        }
    }

    // The chosen built-in mic, or nil for automatic (also when a plugged-in input is chosen).
    private var micChoice: String? {
        guard let uid = selectedInputUID, uid.hasPrefix("mic:") else { return nil }
        return uid
    }

    private func micUID(_ source: AVAudioSessionDataSourceDescription, directional: Bool) -> String {
        "mic:\(source.orientation?.rawValue ?? source.dataSourceName)" + (directional ? ":directional" : "")
    }

    // Picks which of the phone's own mics to use, and whether it listens in one direction.
    private func applyMicChoice(to port: AVAudioSessionPortDescription) {
        let sources = port.dataSources ?? []
        if let choice = micChoice {
            for source in sources {
                let directional = choice == micUID(source, directional: true)
                guard directional || choice == micUID(source, directional: false) else { continue }
                let supported = source.supportedPolarPatterns ?? []
                let pattern: AVAudioSession.PolarPattern = directional ? .cardioid : .omnidirectional
                if supported.contains(pattern) { try? source.setPreferredPolarPattern(pattern) }
                try? port.setPreferredDataSource(source)
                micWasChosen = true
                return
            }
        }
        // Automatic: leave iOS alone unless a mic was chosen earlier.
        guard micWasChosen else { return }
        for source in sources { try? source.setPreferredPolarPattern(nil) }
        try? port.setPreferredDataSource(nil)
        micWasChosen = false
    }

    private func listInputs() throws -> [[String: Any]] {
        let session = AVAudioSession.sharedInstance()
        // iOS only lists inputs while the category allows recording.
        // Set only the first time; changing it again later would glitch speech.
        if session.category != .playAndRecord || session.mode != .default {
            if engine.isRunning {
                speaker.stop()
                engine.stop()
                recordingCapable = false
            }
            try session.setCategory(.playAndRecord, mode: .default, options: [.mixWithOthers, .allowBluetoothA2DP, .defaultToSpeaker])
            try? session.setAllowHapticsAndSystemSoundsDuringRecording(true)
        }
        let inputs = session.availableInputs ?? []
        let target = targetInput(in: inputs)
        return inputs.flatMap { input -> [[String: Any]] in
            let isBuiltIn = input.portType == .builtInMic
            var entry: [String: Any] = [
                "uid": input.uid,
                "name": input.portName,
                "portType": input.portType.rawValue,
                "isBuiltIn": isBuiltIn,
                "isActive": input.uid == target?.uid,
            ]
            let sources = isBuiltIn ? (input.dataSources ?? []) : []
            if sources.isEmpty { return [entry] }

            // One entry for each of the phone's mics, and one more for each that can be directional.
            var mics: [[String: Any]] = []
            var choiceFound = false
            for source in sources {
                let canPoint = (source.supportedPolarPatterns ?? []).contains(.cardioid)
                for directional in canPoint ? [false, true] : [false] {
                    let uid = micUID(source, directional: directional)
                    let chosen = input.uid == target?.uid && uid == micChoice
                    choiceFound = choiceFound || chosen
                    mics.append([
                        "uid": uid,
                        "name": input.portName,
                        "portType": input.portType.rawValue,
                        "isBuiltIn": true,
                        "isActive": chosen,
                        "mic": source.orientation?.rawValue ?? source.dataSourceName,
                        "directional": directional,
                    ])
                }
            }
            entry["automatic"] = true
            entry["isActive"] = input.uid == target?.uid && !choiceFound
            return [entry] + mics
        }
    }

    private func setInput(uid: String?) throws {
        selectedInputUID = uid
        // The change itself waits a moment, so VoiceOver can say the new
        // choice first; reconfiguring audio at the same time silences it.
        scheduleInputApply()
    }

    // How long to leave VoiceOver alone before changing the audio setup.
    private let inputApplyDelay: TimeInterval = 2.0
    private var pendingInputWork: DispatchWorkItem?

    private func scheduleInputApply() {
        pendingInputWork?.cancel()
        let work = DispatchWorkItem { [weak self] in self?.applyInputChange() }
        pendingInputWork = work
        DispatchQueue.main.asyncAfter(deadline: .now() + inputApplyDelay, execute: work)
    }

    private func applyInputChange() {
        pendingInputWork = nil
        let session = AVAudioSession.sharedInstance()
        if isListening {
            guard let target = targetInput(in: session.availableInputs ?? []) else { return }
            let current = session.currentRoute.inputs.first
            if target.uid != tapInputUID || current?.uid != tapInputUID || micChoice != tapMicChoice {
                rebuildEngineReportingErrors()
            }
        } else if recordingCapable {
            try? applyPreferredInput(session: session)
        }
        // Otherwise it is applied when recording next starts.
    }

    // A tap installed for one input's format can crash AVAudioEngine once the
    // hardware format changes, so start again with a fresh engine.
    private func rebuildEngine() throws {
        let wasListening = isListening
        stopListening()
        speaker.stop()
        engine.stop()
        engine = AVAudioEngine()
        sourceNode = nil
        recordingCapable = false
        if wasListening { try startListening() }
    }

    private func rebuildEngineReportingErrors() {
        do {
            try rebuildEngine()
        } catch {
            sendEvent("onListeningFailed", ["message": error.localizedDescription])
        }
    }

    private func handleRouteChange(reason: AVAudioSession.RouteChangeReason?) {
        // Only plugging and unplugging matters. Other reasons, such as our own
        // category changes, must not cause any more audio work.
        guard reason == .newDeviceAvailable || reason == .oldDeviceUnavailable else { return }

        let input = AVAudioSession.sharedInstance().currentRoute.inputs.first
        sendEvent("onInputRouteChanged", [
            "portType": input?.portType.rawValue ?? "none",
            "portName": input?.portName ?? "None",
        ])
        // Plugging or unplugging can silently change the input, so the choice
        // is re-asserted, after VoiceOver has finished announcing the change.
        scheduleInputApply()
    }

    // MARK: - Engine lifecycle

    // Whether the running engine was started with its input set up, so a
    // later call that needs recording knows to restart it.
    private var recordingCapable = false

    private func ensureEngineRunning(needsRecording: Bool) throws {
        if engine.isRunning && (recordingCapable || !needsRecording) { return }
        speaker.stop()
        if engine.isRunning { engine.stop() }
        try configureSession(needsRecording: needsRecording)
        attachSourceNodeIfNeeded()
        reconnectSourceNodeToCurrentFormat()
        // The engine only sets up input if the input node has been asked for
        // before it starts; asked for afterwards, it can report no format.
        if needsRecording { _ = engine.inputNode }
        engine.prepare()
        try engine.start()
        recordingCapable = needsRecording
    }

    private var isInputReady: Bool {
        let format = engine.inputNode.inputFormat(forBus: 0)
        return format.sampleRate > 0 && format.channelCount > 0
    }

    // Read on the real-time render thread, written from the main thread —
    // in practice safe here because every write happens in
    // reconnectSourceNodeToCurrentFormat(), which always runs BEFORE the
    // engine (re)starts, so the render callback is never actually running
    // concurrently with a write. Not a textbook-guaranteed-atomic setup,
    // but a reasonable simplification for this prototype (same tradeoff
    // already made for ToneGenerator's NSLock — see its own comment).
    private var currentOutputSampleRate: Double = 44100

    private func attachSourceNodeIfNeeded() {
        guard sourceNode == nil else { return }
        let generator = toneGenerator

        let node = AVAudioSourceNode { [weak self] _, _, frameCount, audioBufferList -> OSStatus in
            guard let self = self else { return noErr }
            let bufferList = UnsafeMutableAudioBufferListPointer(audioBufferList)
            guard let first = bufferList.first, let data = first.mData else { return noErr }
            let output = data.assumingMemoryBound(to: Float.self)
            generator.render(into: output, frameCount: Int(frameCount), sampleRate: self.currentOutputSampleRate)
            // Any further channels get the same mono signal.
            if bufferList.count > 1 {
                for index in 1..<bufferList.count {
                    guard let destination = bufferList[index].mData else { continue }
                    memcpy(destination, data, Int(min(first.mDataByteSize, bufferList[index].mDataByteSize)))
                }
            }
            // Panned: silence the other side of a stereo output.
            if bufferList.count > 1 && self.pan != 0 {
                let muted = bufferList[self.pan < 0 ? 1 : 0]
                if let silent = muted.mData { memset(silent, 0, Int(muted.mDataByteSize)) }
            }
            return noErr
        }

        engine.attach(node)
        sourceNode = node
    }

    // Reconnects the source node using the engine's CURRENT output format,
    // rather than trusting a format cached from whenever the node was
    // first attached. The hardware/session format can genuinely change
    // across a stop/restart cycle (e.g. after a category switch between
    // .playback and .playAndRecord) — reusing a stale format is exactly
    // the kind of mismatch that crashes AVAudioEngine with a native
    // exception Swift's try/catch can't catch. Confirmed on-device
    // 2026-09-14: the app crashed on a second Start Listening after a
    // successful stop, matching this failure mode. Must be called AFTER
    // attachSourceNodeIfNeeded() and BEFORE engine.start(), every time.
    private func reconnectSourceNodeToCurrentFormat() {
        guard let node = sourceNode else { return }
        let format = engine.outputNode.inputFormat(forBus: 0)
        currentOutputSampleRate = format.sampleRate
        engine.connect(node, to: engine.mainMixerNode, format: format)
    }

    // Listening on and off only adds and removes the tap on a running engine;
    // the engine and session are left alone (see the note at the top).
    private func startListening() throws {
        guard !isListening else { return }
        try ensureEngineRunning(needsRecording: true)

        // installTap throws an uncatchable exception on an unusable format.
        // A change of input can take a moment, so start over once.
        if !isInputReady {
            speaker.stop()
            engine.stop()
            recordingCapable = false
            try ensureEngineRunning(needsRecording: true)
        }
        guard isInputReady else {
            let format = engine.inputNode.inputFormat(forBus: 0)
            let name = AVAudioSession.sharedInstance().currentRoute.inputs.first?.portName ?? "none"
            // Stopped so that the next try starts clean instead of reusing this.
            engine.stop()
            recordingCapable = false
            throw NSError(domain: "Tune2MeAudioEngine", code: 1, userInfo: [NSLocalizedDescriptionKey:
                "The input is not ready. Input \(name), \(Int(format.sampleRate)) hertz, \(format.channelCount) channels."])
        }
        tapInputUID = AVAudioSession.sharedInstance().currentRoute.inputs.first?.uid
        tapMicChoice = micChoice
        resetAnalysis()

        // format: nil (not a pre-computed format) is deliberate — it lets
        // AVAudioEngine use the input bus's own current format. Passing an
        // explicit format queried before the input route is fully settled
        // can be an invalid/zero-channel format, which crashes installTap
        // with a native exception Swift's try/catch cannot catch (this is
        // what caused the app to silently die on Start Listening during
        // Phase 1 on-device testing, 2026-09-14). The actual format is
        // read from each buffer instead.
        engine.inputNode.installTap(onBus: 0, bufferSize: 2048, format: nil) { [weak self] buffer, _ in
            self?.processInputBuffer(buffer, sampleRate: buffer.format.sampleRate)
        }
        isListening = true
    }

    private func stopListening() {
        guard isListening else { return }
        engine.inputNode.removeTap(onBus: 0)
        isListening = false
    }

    // Removing the tap leaves the engine's input running, and iOS keeps showing
    // "microphone in use" and holds the session in recording mode (Siri then
    // cannot open apps, and other audio can crackle). An engine whose input
    // node has been used cannot give the input up, so stop it and use a fresh
    // one that never asks for the input. Tones and speech start it again
    // without recording when they need it.
    private var releaseScheduled = false

    private func releaseMicrophone(attempt: Int = 0) {
        if attempt == 0 {
            guard !releaseScheduled else { return }
            releaseScheduled = true
            pendingInputWork?.cancel()
            pendingInputWork = nil
        }
        // Started listening again meanwhile: nothing to release.
        if isListening { releaseScheduled = false; return }
        // Let a spoken line finish first (up to about ten seconds).
        if speaker.isSpeaking && attempt < 40 {
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) { [weak self] in
                self?.releaseMicrophone(attempt: attempt + 1)
            }
            return
        }
        releaseScheduled = false
        let toneWasPlaying = toneGenerator.isActive
        speaker.stop()
        engine.stop()
        engine = AVAudioEngine()
        sourceNode = nil
        recordingCapable = false
        if toneWasPlaying { try? ensureEngineRunning(needsRecording: false) }
    }

    private func handleEngineConfigurationChange() {
        // Restart the engine if it is supposed to be running.
        if !engine.isRunning { speaker.stop() }
        guard !engine.isRunning, isListening || toneGenerator.isActive else { return }
        if isListening {
            rebuildEngineReportingErrors()
            return
        }
        engine.prepare()
        try? engine.start()
    }

    // Final cleanup only (OnDestroy).
    private func teardownEngineIfIdle() {
        speaker.stop()
        guard !isListening, !toneGenerator.isActive, engine.isRunning else { return }
        engine.stop()
        recordingCapable = false
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    }

    // MARK: - Pitch detection

    private func resetAnalysis() {
        analysisLock.lock()
        analysisGeneration += 1
        analysisLock.unlock()
    }

    // The loudest channel: a guitar may be on an interface's second input.
    private func loudestChannel(of buffer: AVAudioPCMBuffer, channelData: UnsafePointer<UnsafeMutablePointer<Float>>) -> [Float] {
        let frameLength = Int(buffer.frameLength)
        let channelCount = buffer.format.isInterleaved ? 1 : Int(buffer.format.channelCount)
        let channels = (0..<channelCount).map { Array(UnsafeBufferPointer(start: channelData[$0], count: frameLength)) }
        return channels.max { sumOfSquares($0) < sumOfSquares($1) } ?? []
    }

    private func sumOfSquares(_ samples: [Float]) -> Double {
        samples.reduce(0) { $0 + Double($1 * $1) }
    }

    private func processInputBuffer(_ buffer: AVAudioPCMBuffer, sampleRate: Double) {
        guard let channelData = buffer.floatChannelData, buffer.frameLength > 0 else { return }
        let samples = loudestChannel(of: buffer, channelData: channelData)

        analysisLock.lock()
        let generation = analysisGeneration
        let low = minHz
        let high = maxHz
        let level = roomLevel
        analysisLock.unlock()
        // How many times louder than the room a pluck has to be (0 means no check).
        let gate: Double = level == 2 ? 3.0 : (level == 1 ? 2.0 : 0.0)

        if generation != appliedGeneration {
            appliedGeneration = generation
            detector = PitchDetector(sampleRate: sampleRate, minHz: low, maxHz: high, threshold: level == 0 ? 0.15 : 0.25)
            filter = PitchFilter(minHz: low, maxHz: high, sampleRate: sampleRate)
            history = []
            floorRms = 0
            candidate = nil
        }
        guard let detector = detector, let filtered = filter?.process(samples) else { return }

        // Every buffer goes into the history, even ones we don't analyse, so
        // that the filtered signal stays continuous.
        history.append(contentsOf: filtered)
        let needed = detector.requiredSampleCount
        if history.count > needed { history.removeFirst(history.count - needed) }

        let now = Date().timeIntervalSince1970
        guard history.count == needed else { return }

        if gate > 0 {
            // Follow the room's loudness: down quickly, up slowly, and hardly at all while
            // something much louder (the pluck) is sounding.
            let windowRms = sqrt(sumOfSquares(history) / Double(history.count))
            if floorRms == 0 {
                floorRms = max(windowRms, 1e-6)
            } else {
                let seconds = Double(samples.count) / sampleRate
                let tau = windowRms < floorRms ? 0.5 : (windowRms > floorRms * gate ? 30.0 : 8.0)
                floorRms = max(1e-6, floorRms + (windowRms - floorRms) * (1 - exp(-seconds / tau)))
            }
            if windowRms < floorRms * gate {
                candidate = nil
                return
            }
            guard now - lastDetectTime >= minEmitInterval else { return }
            lastDetectTime = now
        }

        guard now - lastEmitTime >= minEmitInterval else { return }
        guard let result = detector.detectPitch(buffer: history) else {
            candidate = nil
            return
        }
        if gate > 0 {
            // A string gives the same pitch reading after reading; chatter does not.
            let previous = candidate
            candidate = (result.frequencyHz, now)
            guard let before = previous, now - before.time < 0.4,
                  abs(1200 * log2(result.frequencyHz / before.hz)) < 25 else { return }
        }

        lastEmitTime = now
        sendEvent("onPitchDetected", [
            "frequencyHz": result.frequencyHz,
            "confidence": result.confidence,
            "rmsLevel": sqrt(sumOfSquares(filtered) / Double(filtered.count)),
            "timestamp": now,
        ])
    }
}
