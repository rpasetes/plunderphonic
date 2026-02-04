#!/usr/bin/env swift

import AVFoundation
import Foundation
import ScreenCaptureKit

@available(macOS 13.0, *)
class SystemAudioRecorder {
    private var stream: SCStream?
    private var audioFile: AVAudioFile?
    private var outputURL: URL?
    private var isRecording = false
    private let sampleRate: Double = 44100
    private let channelCount: AVAudioChannelCount = 1

    func startRecording(to url: URL) async throws {
        outputURL = url

        let content = try await SCShareableContent.excludingDesktopWindows(
            false,
            onScreenWindowsOnly: false
        )

        guard let display = content.displays.first else {
            throw NSError(
                domain: "AudioCapture",
                code: 1,
                userInfo: [NSLocalizedDescriptionKey: "No display found"]
            )
        }

        let filter = SCContentFilter(display: display, excludingWindows: [])

        let config = SCStreamConfiguration()
        config.capturesAudio = true
        config.excludesCurrentProcessAudio = true
        config.sampleRate = Int(sampleRate)
        config.channelCount = Int(channelCount)
        config.width = 2
        config.height = 2
        config.minimumFrameInterval = CMTime(value: 1, timescale: 1)

        let format = AVAudioFormat(
            standardFormatWithSampleRate: sampleRate,
            channels: channelCount
        )!

        audioFile = try AVAudioFile(
            forWriting: url,
            settings: format.settings,
            commonFormat: .pcmFormatFloat32,
            interleaved: false
        )

        stream = SCStream(filter: filter, configuration: config, delegate: nil)

        try stream?.addStreamOutput(
            AudioOutputHandler(audioFile: audioFile!),
            type: .audio,
            sampleHandlerQueue: DispatchQueue(label: "audio.capture.queue")
        )

        try await stream?.startCapture()
        isRecording = true

        fputs("Recording started to: \(url.path)\n", stderr)
    }

    func stopRecording() async {
        guard isRecording else { return }

        do {
            try await stream?.stopCapture()
        } catch {
            fputs("Error stopping capture: \(error)\n", stderr)
        }

        stream = nil
        audioFile = nil
        isRecording = false

        fputs("Recording stopped\n", stderr)
    }
}

@available(macOS 13.0, *)
class AudioOutputHandler: NSObject, SCStreamOutput {
    private let audioFile: AVAudioFile
    private var samplesWritten: Int64 = 0

    init(audioFile: AVAudioFile) {
        self.audioFile = audioFile
        super.init()
    }

    func stream(
        _ stream: SCStream,
        didOutputSampleBuffer sampleBuffer: CMSampleBuffer,
        of type: SCStreamOutputType
    ) {
        guard type == .audio else { return }
        guard sampleBuffer.isValid else { return }

        do {
            try sampleBuffer.withAudioBufferList { audioBufferList, blockBuffer in
                let format = AVAudioFormat(
                    standardFormatWithSampleRate: 44100,
                    channels: 1
                )!

                guard let pcmBuffer = AVAudioPCMBuffer(
                    pcmFormat: format,
                    bufferListNoCopy: audioBufferList.unsafePointer
                ) else {
                    return
                }

                try audioFile.write(from: pcmBuffer)
                samplesWritten += Int64(pcmBuffer.frameLength)
            }
        } catch {
            fputs("Error writing audio: \(error)\n", stderr)
        }
    }
}

@available(macOS 13.0, *)
func main() async {
    let args = CommandLine.arguments

    var outputPath = "/tmp/plunderphonic/recording.wav"

    for i in 0..<args.count {
        if args[i] == "--output" && i + 1 < args.count {
            outputPath = args[i + 1]
        }
    }

    let outputURL = URL(fileURLWithPath: outputPath)

    let dir = outputURL.deletingLastPathComponent()
    try? FileManager.default.createDirectory(
        at: dir,
        withIntermediateDirectories: true
    )

    let recorder = SystemAudioRecorder()

    signal(SIGINT) { _ in
        fputs("\nReceived SIGINT, stopping...\n", stderr)
        exit(0)
    }

    signal(SIGTERM) { _ in
        fputs("\nReceived SIGTERM, stopping...\n", stderr)
        exit(0)
    }

    do {
        try await recorder.startRecording(to: outputURL)

        while true {
            try await Task.sleep(nanoseconds: 100_000_000)
        }
    } catch {
        fputs("Error: \(error)\n", stderr)
        exit(1)
    }
}

if #available(macOS 13.0, *) {
    Task {
        await main()
    }
    RunLoop.main.run()
} else {
    fputs("Error: macOS 13.0 or later required\n", stderr)
    exit(1)
}
