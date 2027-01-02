import AVFoundation
import Foundation
import React
#if canImport(AppKit)
import AppKit
#endif

// Reads Portuguese out loud with Apple's own voices (AVSpeechSynthesizer), on the device and offline.
// The Portuguese course uses the Portugal voices (pt-PT); better ones can be downloaded in
// Settings > Accessibility > Spoken Content > Voices > Portuguese (Portugal), and are picked automatically.
// Shared between the iOS and macOS targets.
@objc(Speech)
final class Speech: NSObject {
    private let synthesizer = AVSpeechSynthesizer()
    // The delegate lives in its own class: a delegate conformance on Speech would show up in the generated
    // Objective-C header, which doesn't import AVFoundation, and break the build.
    private let finished = Finished()

    @objc static func requiresMainQueueSetup() -> Bool { true }

    override init() {
        super.init()
        synthesizer.delegate = finished
    }

    // The voices for a language, best first: [{id, name, quality}].
    @objc(voices:resolver:rejecter:)
    func voices(_ language: String, resolver resolve: @escaping RCTPromiseResolveBlock, rejecter reject: @escaping RCTPromiseRejectBlock) {
        resolve(Self.voices(for: language).map { ["id": $0.identifier, "name": $0.name, "quality": Self.qualityName($0.quality)] })
    }

    // options: {language: "pt-PT", voice: id, rate: 0.1–1 (0.5 is normal)}. Resolves once spoken (or stopped).
    @objc(speak:options:resolver:rejecter:)
    func speak(_ text: String, options: NSDictionary, resolver resolve: @escaping RCTPromiseResolveBlock, rejecter reject: @escaping RCTPromiseRejectBlock) {
        DispatchQueue.main.async {
            let language = options["language"] as? String ?? "pt-PT"
            let utterance = AVSpeechUtterance(string: text)
            utterance.voice = (options["voice"] as? String).flatMap { AVSpeechSynthesisVoice(identifier: $0) }
                ?? Self.voices(for: language).first
                ?? AVSpeechSynthesisVoice(language: language)
            let rate = (options["rate"] as? NSNumber)?.floatValue ?? 0.5
            utterance.rate = min(max(rate, AVSpeechUtteranceMinimumSpeechRate), AVSpeechUtteranceMaximumSpeechRate)
            utterance.postUtteranceDelay = 0.05

            self.activateSession()
            if self.synthesizer.isSpeaking { self.synthesizer.stopSpeaking(at: .immediate) }
            self.finished.pending[ObjectIdentifier(utterance)] = resolve
            self.synthesizer.speak(utterance)
        }
    }

    @objc func stop() {
        DispatchQueue.main.async { self.synthesizer.stopSpeaking(at: .immediate) }
    }

    // A short game sound on the Mac, one of the system sounds ("Pop", "Glass", "Hero"...), with a tap on
    // a Force Touch trackpad. The iPhone uses haptics instead (react-native-haptic-feedback).
    @objc(effect:)
    func effect(_ name: String) {
        #if canImport(AppKit)
        DispatchQueue.main.async {
            if let sound = NSSound(named: NSSound.Name(name)) {
                sound.volume = 0.5
                sound.play()
            }
            NSHapticFeedbackManager.defaultPerformer.perform(.generic, performanceTime: .now)
        }
        #endif
    }

    private static func voices(for language: String) -> [AVSpeechSynthesisVoice] {
        AVSpeechSynthesisVoice.speechVoices()
            .filter { $0.language == language }
            .sorted { $0.quality.rawValue > $1.quality.rawValue }
    }

    private static func qualityName(_ quality: AVSpeechSynthesisVoiceQuality) -> String {
        switch quality {
        case .enhanced: return "enhanced"
        case .premium: return "premium"
        default: return "default"
        }
    }

    // On iOS speech needs a playback session to be heard with the ring switch on silent.
    // The music player sets the same category, so this leaves music as it is.
    private func activateSession() {
        #if canImport(UIKit)
        let session = AVAudioSession.sharedInstance()
        if session.category != .playback { try? session.setCategory(.playback, mode: .spokenAudio, options: [.duckOthers]) }
        try? session.setActive(true)
        #endif
    }
}

// Resolves each speak() call's promise when its words have been spoken, or were stopped.
private final class Finished: NSObject, AVSpeechSynthesizerDelegate {
    var pending: [ObjectIdentifier: RCTPromiseResolveBlock] = [:]

    func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        pending.removeValue(forKey: ObjectIdentifier(utterance))?(true)
    }

    func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didCancel utterance: AVSpeechUtterance) {
        pending.removeValue(forKey: ObjectIdentifier(utterance))?(false)
    }
}
