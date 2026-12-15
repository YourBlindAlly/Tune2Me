import ExpoModulesCore
import AVFoundation

// Owns the whole AVAudioEngine graph — both the input tap (pitch detection)
// and output synthesis (reference tone / confirmation pluck) — rather than
// two separate engines/sessions. This matters most for Mode 3 ("Tune to
// Me"), which plays and listens at the same time; two independent engines
// fighting over one AVAudioSession is a real source of bugs.
//
// PHASE 1 PROTOTYPE — see AGENTS.md and the build plan. This is the single
// technical risk in the app and needs validation against real hardware
// before any UI is built on top of it:
//   1. Built-in mic override survives a Bluetooth/wired headphone connect.
//      CONFIRMED WORKING on-device 2026-09-14 (survived a wired headphone
//      connect without falling back to the headphone mic). The input has
//      since become user-selectable, with the built-in mic as the default.
//      Switching inputs, and the range filtering, are NOT yet tried on a
//      device.
//   2. No VoiceOver volume ducking while listening. CONFIRMED WORKING for
//      plain listening (Mode 2) on-device 2026-09-14: switching from
//      .measurement to .default mode fixed it, volume stayed normal with
//      listening on. (Backstory: this was NOT ordinary ducking, it was a
//      uniform drop in ALL output including our own tone, happened on
//      Start Listening alone with no tone needed, and real phone calls
//      stay loud on speakerphone — Rusty's own catch — which is what
//      pointed at .measurement mode's deliberate quiet-output design as
//      the real culprit, not .playAndRecord itself.) STILL UNPROVEN for
//      Mode 3's drone mode (.voiceChat + Voice Processing I/O) — not yet
//      tested.
//   3. Pitch accuracy against a known-good reference. Still not reached —
//      blocked on repeated crashes on a second Start Listening. Two
//      causes fixed so far (a stale-format crash in installTap, then a
//      stale-format crash in the output node's connection after a
//      stop/restart), but crashed AGAIN after those fixes specifically
//      because the toggle was still fully stopping/reconfiguring/
//      restarting the whole engine on every use. Fixed 2026-09-14 by not
//      doing that anymore — see startListening()'s comment. Needs
//      re-testing.
//   4. Tone character + exact target frequency, by ear. CONFIRMED WORKING
//      on-device 2026-09-14 (a tone played, audibly at the right pitch).
// None of these are verifiable from CI — CI can only prove this compiles.
public class Tune2MeAudioEngineModule: Module {
    // Replaced, not reconfigured, when the input changes - see rebuildEngine().
    private var engine = AVAudioEngine()
    private let toneGenerator = ToneGenerator()
    private var sourceNode: AVAudioSourceNode?
    private var isListening = false
    private var lastEmitTime: TimeInterval = 0
    // ~15Hz is plenty for a tuning UI — no need to emit at audio rate.
    private let minEmitInterval: TimeInterval = 1.0 / 15.0
    private var routeObserver: NSObjectProtocol?
    private var configChangeObserver: NSObjectProtocol?
    private var isDroneModeActive = false
    // nil leaves the system's own choice alone.
    private var preferredIOBufferSeconds: Double?

    // nil means the built-in mic.
    private var selectedInputUID: String?
    // The input the current tap was installed on.
    private var tapInputUID: String?

    // Range to listen for. Written from the main thread, read by the tap.
    private let analysisLock = NSLock()
    private var minHz: Double = 27
    private var maxHz: Double = 1400
    private var analysisGeneration = 0
    // Everything below is only touched by the tap.
    private var appliedGeneration = -1
    private var detector: PitchDetector?
    private var filter: PitchFilter?
    private var history: [Float] = []

    public func definition() -> ModuleDefinition {
        Name("Tune2MeAudioEngine")

        Events("onPitchDetected", "onInputRouteChanged", "onListeningFailed")

        OnCreate {
            self.routeObserver = NotificationCenter.default.addObserver(
                forName: AVAudioSession.routeChangeNotification,
                object: nil,
                queue: .main
            ) { [weak self] notification in
                let rawReason = notification.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt
                self?.handleRouteChange(reason: rawReason.flatMap { AVAudioSession.RouteChangeReason(rawValue: $0) })
            }

            // Enabling voice processing (drone mode) can make AVAudioEngine
            // stop itself as a side effect of the internal graph changing —
            // confirmed via research, not something preventable, only
            // reactable-to. Without this observer, drone mode would go
            // silent immediately after starting.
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
            guard !self.isDroneModeActive else { return }
            try self.startListening()
        }.runOnQueue(.main)

        AsyncFunction("stopListening") { () -> Void in
            guard !self.isDroneModeActive else { return }
            self.stopListening()
        }.runOnQueue(.main)

        AsyncFunction("playTone") { (frequencyHz: Double, durationSeconds: Double, timbre: String) throws -> Void in
            guard !self.isDroneModeActive else { return }
            // The mic is only started if we're already listening (Mode 3's
            // simultaneous play+listen); a standalone tone never touches it.
            try self.ensureEngineRunning(needsRecording: self.isListening)
            self.toneGenerator.play(
                frequencyHz: frequencyHz,
                durationSeconds: durationSeconds,
                timbre: ToneTimbre(rawValue: timbre) ?? .warm
            )
        }.runOnQueue(.main)

        // Speech-clipping experiments, driven from the Test tools screen.
        Function("setKeepAwakeNoise") { (enabled: Bool) in
            self.toneGenerator.keepAwakeEnabled = enabled
        }

        Function("setIOBufferDuration") { (seconds: Double) in
            self.preferredIOBufferSeconds = seconds
            try? AVAudioSession.sharedInstance().setPreferredIOBufferDuration(seconds)
        }

        Function("stopTone") {
            guard !self.isDroneModeActive else { return }
            self.toneGenerator.fadeOut()
        }

        Function("getCurrentInputPortName") { () -> String? in
            AVAudioSession.sharedInstance().currentRoute.inputs.first?.portName
        }

        AsyncFunction("listInputs") { () throws -> [[String: Any]] in
            try self.listInputs()
        }.runOnQueue(.main)

        // Pass nil for the built-in mic.
        AsyncFunction("setInput") { (uid: String?) throws -> Void in
            try self.setInput(uid: uid)
        }.runOnQueue(.main)

        Function("setPitchRange") { (minHz: Double, maxHz: Double) in
            guard minHz >= 20, maxHz > minHz else { return }
            self.analysisLock.lock()
            self.minHz = minHz
            self.maxHz = maxHz
            self.analysisGeneration += 1
            self.analysisLock.unlock()
        }

        // Mode 3's "drone" experiment: play a reference tone continuously
        // WHILE listening, rather than play-then-listen sequentially.
        // Mode 2's plain .default mode (see configureSession) doesn't
        // force echo cancellation, which is fine when nothing is playing
        // — but here we DO need to play something loud while listening,
        // and without echo cancellation that risks feedback between our
        // own output and the mic. .voiceChat mode + Voice Processing I/O
        // is the real mechanism a phone call uses to solve exactly that.
        // Genuinely unproven territory - needs real on-device testing for
        // both volume AND whether echo cancellation distorts pitch
        // detection of the user's actual note.
        AsyncFunction("startDroneListening") { (frequencyHz: Double) throws -> Void in
            try self.startDroneListening(frequencyHz: frequencyHz)
        }.runOnQueue(.main)

        AsyncFunction("stopDroneListening") { () -> Void in
            self.stopDroneListening()
        }.runOnQueue(.main)

        OnDestroy {
            if let observer = self.routeObserver {
                NotificationCenter.default.removeObserver(observer)
            }
            if let observer = self.configChangeObserver {
                NotificationCenter.default.removeObserver(observer)
            }
            self.stopListening()
            self.stopDroneListening()
            self.teardownEngineIfIdle()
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
        // The device's audio runs in steps of this length, shared with
        // VoiceOver. Short steps leave little time to spare on a busy phone and
        // are heard as clicks; tuning doesn't need them short.
        if let seconds = preferredIOBufferSeconds {
            try? session.setPreferredIOBufferDuration(seconds)
        }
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
        if target.portType != .builtInMic {
            // A guitar may be on an interface's second input.
            try? session.setPreferredInputNumberOfChannels(min(2, session.maximumInputNumberOfChannels))
        }
    }

    private func listInputs() throws -> [[String: Any]] {
        let session = AVAudioSession.sharedInstance()
        // iOS only lists inputs while the category allows recording.
        // Set only the first time; changing it again later would glitch speech.
        if session.category != .playAndRecord || session.mode != .default {
            if engine.isRunning {
                engine.stop()
                recordingCapable = false
            }
            try session.setCategory(.playAndRecord, mode: .default, options: [.mixWithOthers, .allowBluetoothA2DP, .defaultToSpeaker])
        }
        let inputs = session.availableInputs ?? []
        let target = targetInput(in: inputs)
        return inputs.map { input in
            [
                "uid": input.uid,
                "name": input.portName,
                "portType": input.portType.rawValue,
                "isBuiltIn": input.portType == .builtInMic,
                "isActive": input.uid == target?.uid,
            ]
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
        guard !isDroneModeActive else { return }
        let session = AVAudioSession.sharedInstance()
        if isListening {
            guard let target = targetInput(in: session.availableInputs ?? []) else { return }
            let current = session.currentRoute.inputs.first
            if target.uid != tapInputUID || current?.uid != tapInputUID { rebuildEngineReportingErrors() }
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

    // Toggling listening on/off just installs/removes the tap on an
    // already-running engine — it deliberately does NOT stop/reconfigure
    // the engine or session each time. That used to happen on every
    // toggle (to recover VoiceOver's volume after .measurement mode), but
    // now that plain listening uses .default mode (no ducking to recover
    // from, see configureSession()), that stop/reconfigure/restart cycle
    // was pure unnecessary risk — confirmed on-device 2026-09-14: it
    // crashed on a second Start Listening even after the earlier format-
    // staleness fix, and repeatedly tearing down and rebuilding the whole
    // engine graph is a much riskier operation than just toggling a tap.
    // The engine stays running (session active) between starts/stops now;
    // teardownEngineIfIdle() only runs at OnDestroy as final cleanup.
    // Known follow-up for later polish, not blocking Phase 1 testing: this
    // means iOS's microphone privacy indicator likely stays lit after
    // "Stop Listening" too, since the session itself stays active even
    // with the tap removed — the real app should probably deactivate on
    // navigating away from a tuning screen (or after a longer idle
    // period), just not on every single toggle.
    private func startListening() throws {
        guard !isListening else { return }
        try ensureEngineRunning(needsRecording: true)

        // installTap throws an uncatchable exception on an unusable format.
        // A change of input can take a moment, so start over once.
        if !isInputReady {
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

    // MARK: - Drone mode (Mode 3, simultaneous play + listen)

    private func startDroneListening(frequencyHz: Double) throws {
        guard !isListening, !isDroneModeActive else { return }

        // .voiceChat (not .measurement) keeps full output volume, matching
        // how a real phone call stays loud while two-way — see
        // configureSession()'s comment for why .measurement can't do this.
        let session = AVAudioSession.sharedInstance()
        try session.setCategory(
            .playAndRecord,
            mode: .voiceChat,
            options: [.mixWithOthers, .allowBluetoothA2DP, .defaultToSpeaker]
        )
        try session.setActive(true)
        try applyPreferredInput(session: session)

        if engine.isRunning { engine.stop() }
        recordingCapable = false

        // Order matters here (confirmed via research): the playback graph
        // must exist BEFORE voice processing is enabled, or its echo
        // cancellation has no reference for "what the speaker is playing"
        // and never removes our own tone from the mic signal.
        attachSourceNodeIfNeeded()
        try engine.inputNode.setVoiceProcessingEnabled(true)
        try engine.outputNode.setVoiceProcessingEnabled(true)
        reconnectSourceNodeToCurrentFormat()

        engine.prepare()
        try engine.start()
        recordingCapable = true

        resetAnalysis()

        // format: nil for the same reason as startListening() — see that
        // function's comment. Voice processing also changes the input
        // buffer's channel count (reportedly 1 -> 5) - reading channel 0
        // via floatChannelData[0] (in processInputBuffer) should still be
        // the processed mono voice signal regardless, but this needs
        // confirming on-device, not just assumed.
        engine.inputNode.installTap(onBus: 0, bufferSize: 2048, format: nil) { [weak self] buffer, _ in
            self?.processInputBuffer(buffer, sampleRate: buffer.format.sampleRate)
        }

        toneGenerator.playSustained(frequencyHz: frequencyHz)
        isListening = true
        isDroneModeActive = true
    }

    private func stopDroneListening() {
        guard isDroneModeActive else { return }
        toneGenerator.stop()
        if isListening {
            engine.inputNode.removeTap(onBus: 0)
            isListening = false
        }
        if engine.inputNode.isVoiceProcessingEnabled {
            try? engine.inputNode.setVoiceProcessingEnabled(false)
        }
        if engine.outputNode.isVoiceProcessingEnabled {
            try? engine.outputNode.setVoiceProcessingEnabled(false)
        }
        isDroneModeActive = false
        engine.stop()
        recordingCapable = false
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    }

    private func handleEngineConfigurationChange() {
        // Enabling voice processing (or other engine-graph changes) can
        // stop the engine out from under us - confirmed via research as a
        // known AVAudioEngine behavior, not preventable, only reactable
        // to. Restart it if it's supposed to be running.
        guard !engine.isRunning, isListening || toneGenerator.isActive else { return }
        if isListening && !isDroneModeActive {
            rebuildEngineReportingErrors()
            return
        }
        engine.prepare()
        try? engine.start()
    }

    // Final cleanup only (OnDestroy) — see startListening()'s comment for
    // why this is no longer called on every ordinary stop.
    private func teardownEngineIfIdle() {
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
    // In drone mode, voice processing's output is channel 0.
    private func loudestChannel(of buffer: AVAudioPCMBuffer, channelData: UnsafePointer<UnsafeMutablePointer<Float>>) -> [Float] {
        let frameLength = Int(buffer.frameLength)
        let channelCount = isDroneModeActive || buffer.format.isInterleaved ? 1 : Int(buffer.format.channelCount)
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
        analysisLock.unlock()

        if generation != appliedGeneration {
            appliedGeneration = generation
            detector = PitchDetector(sampleRate: sampleRate, minHz: low, maxHz: high)
            filter = PitchFilter(minHz: low, maxHz: high, sampleRate: sampleRate)
            history = []
        }
        guard let detector = detector, let filtered = filter?.process(samples) else { return }

        // Every buffer goes into the history, even ones we don't analyse, so
        // that the filtered signal stays continuous.
        history.append(contentsOf: filtered)
        let needed = detector.requiredSampleCount
        if history.count > needed { history.removeFirst(history.count - needed) }

        let now = Date().timeIntervalSince1970
        guard now - lastEmitTime >= minEmitInterval, history.count == needed else { return }
        guard let result = detector.detectPitch(buffer: history) else { return }

        lastEmitTime = now
        sendEvent("onPitchDetected", [
            "frequencyHz": result.frequencyHz,
            "confidence": result.confidence,
            "rmsLevel": sqrt(sumOfSquares(filtered) / Double(filtered.count)),
            "timestamp": now,
        ])
    }
}
