#!/usr/bin/env swift

import AVFoundation
import CoreAudio
import Foundation

// MARK: - Audio Device Discovery

func findBlackHoleDevice() -> AudioDeviceID? {
    var propertySize: UInt32 = 0
    var propertyAddress = AudioObjectPropertyAddress(
        mSelector: kAudioHardwarePropertyDevices,
        mScope: kAudioObjectPropertyScopeGlobal,
        mElement: kAudioObjectPropertyElementMain
    )

    // Get size of device list
    var status = AudioObjectGetPropertyDataSize(
        AudioObjectID(kAudioObjectSystemObject),
        &propertyAddress,
        0,
        nil,
        &propertySize
    )
    guard status == noErr else { return nil }

    let deviceCount = Int(propertySize) / MemoryLayout<AudioDeviceID>.size
    var devices = [AudioDeviceID](repeating: 0, count: deviceCount)

    status = AudioObjectGetPropertyData(
        AudioObjectID(kAudioObjectSystemObject),
        &propertyAddress,
        0,
        nil,
        &propertySize,
        &devices
    )
    guard status == noErr else { return nil }

    // Find BlackHole device
    for device in devices {
        var nameSize: UInt32 = 0
        var nameAddress = AudioObjectPropertyAddress(
            mSelector: kAudioDevicePropertyDeviceNameCFString,
            mScope: kAudioObjectPropertyScopeGlobal,
            mElement: kAudioObjectPropertyElementMain
        )

        status = AudioObjectGetPropertyDataSize(device, &nameAddress, 0, nil, &nameSize)
        guard status == noErr else { continue }

        var name: CFString = "" as CFString
        status = AudioObjectGetPropertyData(device, &nameAddress, 0, nil, &nameSize, &name)
        guard status == noErr else { continue }

        let deviceName = name as String
        if deviceName.lowercased().contains("blackhole") {
            fputs("Found BlackHole device: \(deviceName) (ID: \(device))\n", stderr)
            return device
        }
    }

    return nil
}

// MARK: - Audio Recorder

class BlackHoleRecorder {
    private var audioEngine: AVAudioEngine?
    private var outputFile: AVAudioFile?
    private var fileHandle: FileHandle?
    private var outputURL: URL?
    private var isRecording = false
    private var samplesWritten: Int64 = 0
    private var lastLevelOutput: Date = Date.distantPast
    private var actualSampleRate: Double = 44100  // Will be set from actual input format
    private let channels: AVAudioChannelCount = 2

    func startRecording(to url: URL) throws {
        outputURL = url

        // Find BlackHole device
        guard let blackholeID = findBlackHoleDevice() else {
            throw NSError(
                domain: "AudioCapture",
                code: 1,
                userInfo: [NSLocalizedDescriptionKey: "BlackHole device not found. Install with: brew install blackhole-2ch"]
            )
        }

        // Create audio engine
        let engine = AVAudioEngine()
        audioEngine = engine

        // Get the input node
        let inputNode = engine.inputNode

        // Try to set BlackHole as the input device
        var deviceID = blackholeID
        let deviceSize = UInt32(MemoryLayout<AudioDeviceID>.size)

        let audioUnit = inputNode.audioUnit!
        let status = AudioUnitSetProperty(
            audioUnit,
            kAudioOutputUnitProperty_CurrentDevice,
            kAudioUnitScope_Global,
            0,
            &deviceID,
            deviceSize
        )

        if status != noErr {
            fputs("Warning: Could not set BlackHole as input device (status: \(status)). Using default input.\n", stderr)
        }

        // Get the format and use actual sample rate
        let format = inputNode.outputFormat(forBus: 0)
        actualSampleRate = format.sampleRate
        fputs("Recording format: \(format.sampleRate)Hz, \(format.channelCount)ch\n", stderr)

        // Create output file with WAV header placeholder
        let header = Data(count: 44)
        try header.write(to: url)
        fileHandle = try FileHandle(forWritingTo: url)
        try fileHandle?.seek(toOffset: 44)

        // Install tap on input node
        inputNode.installTap(onBus: 0, bufferSize: 4096, format: format) { [weak self] buffer, time in
            self?.processAudioBuffer(buffer)
        }

        // Start the engine
        try engine.start()
        isRecording = true

        fputs("Recording started to: \(url.path)\n", stderr)
        fputs("Capturing from BlackHole - make sure audio is routed to it!\n", stderr)
    }

    private func processAudioBuffer(_ buffer: AVAudioPCMBuffer) {
        guard let fileHandle = fileHandle else { return }

        let frameLength = Int(buffer.frameLength)
        guard frameLength > 0 else { return }

        // Calculate RMS level
        var rmsSum: Float = 0
        if let channelData = buffer.floatChannelData {
            let samples = channelData[0]
            for i in 0..<frameLength {
                let sample = samples[i]
                rmsSum += sample * sample
            }
        }

        let level = min(1.0, sqrt(rmsSum / Float(max(1, frameLength))) * 3.0)

        // Output level every ~50ms
        let now = Date()
        if now.timeIntervalSince(lastLevelOutput) >= 0.05 {
            lastLevelOutput = now
            print("{\"level\":\(level)}")
            fflush(stdout)
        }

        // Convert float samples to int16 and write
        if let channelData = buffer.floatChannelData {
            let channelCount = Int(buffer.format.channelCount)
            var int16Data = Data()

            for frame in 0..<frameLength {
                for ch in 0..<min(channelCount, 2) {
                    let sample = max(-1.0, min(1.0, channelData[ch][frame]))
                    let int16Sample = Int16(sample * 32767)
                    withUnsafeBytes(of: int16Sample.littleEndian) { int16Data.append(contentsOf: $0) }
                }
                // If mono, duplicate for stereo output
                if channelCount == 1 {
                    let sample = max(-1.0, min(1.0, channelData[0][frame]))
                    let int16Sample = Int16(sample * 32767)
                    withUnsafeBytes(of: int16Sample.littleEndian) { int16Data.append(contentsOf: $0) }
                }
            }

            try? fileHandle.write(contentsOf: int16Data)
            samplesWritten += Int64(frameLength * 2) // stereo samples
        }
    }

    func stopRecording() {
        guard isRecording else { return }

        audioEngine?.inputNode.removeTap(onBus: 0)
        audioEngine?.stop()
        audioEngine = nil

        // Finalize WAV header
        finalizeWavFile()

        isRecording = false
        fputs("Recording stopped. Samples written: \(samplesWritten)\n", stderr)
    }

    private func finalizeWavFile() {
        guard let fileHandle = fileHandle else { return }

        let dataSize = UInt32(samplesWritten * 2) // 16-bit = 2 bytes per sample
        let fileSize = dataSize + 36
        let sampleRateInt = UInt32(actualSampleRate)
        let channelCountInt = UInt16(2) // Always stereo output
        fputs("Writing WAV with sample rate: \(sampleRateInt)Hz\n", stderr)

        var header = Data()

        // RIFF header
        header.append(contentsOf: "RIFF".utf8)
        header.append(contentsOf: withUnsafeBytes(of: fileSize.littleEndian) { Array($0) })
        header.append(contentsOf: "WAVE".utf8)

        // fmt chunk
        header.append(contentsOf: "fmt ".utf8)
        header.append(contentsOf: withUnsafeBytes(of: UInt32(16).littleEndian) { Array($0) })
        header.append(contentsOf: withUnsafeBytes(of: UInt16(1).littleEndian) { Array($0) }) // PCM
        header.append(contentsOf: withUnsafeBytes(of: channelCountInt.littleEndian) { Array($0) })
        header.append(contentsOf: withUnsafeBytes(of: sampleRateInt.littleEndian) { Array($0) })
        let byteRate = UInt32(sampleRateInt * UInt32(channelCountInt) * 2)
        header.append(contentsOf: withUnsafeBytes(of: byteRate.littleEndian) { Array($0) })
        let blockAlign = UInt16(channelCountInt * 2)
        header.append(contentsOf: withUnsafeBytes(of: blockAlign.littleEndian) { Array($0) })
        header.append(contentsOf: withUnsafeBytes(of: UInt16(16).littleEndian) { Array($0) }) // bits per sample

        // data chunk
        header.append(contentsOf: "data".utf8)
        header.append(contentsOf: withUnsafeBytes(of: dataSize.littleEndian) { Array($0) })

        // Write header at beginning
        try? fileHandle.seek(toOffset: 0)
        try? fileHandle.write(contentsOf: header)
        try? fileHandle.close()

        fputs("WAV file finalized\n", stderr)
    }
}

// MARK: - Main

var shouldStop = false
var recorder: BlackHoleRecorder?

func main() {
    let args = CommandLine.arguments

    var outputPath = "/tmp/plunderphonic/recording.wav"

    var i = 1
    while i < args.count {
        if args[i] == "--output" && i + 1 < args.count {
            outputPath = args[i + 1]
            i += 2
        } else {
            i += 1
        }
    }

    let outputURL = URL(fileURLWithPath: outputPath)

    // Create output directory
    let dir = outputURL.deletingLastPathComponent()
    try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)

    fputs("=== BlackHole Audio Capture ===\n", stderr)
    fputs("Output: \(outputPath)\n", stderr)
    fputs("Press Ctrl+C to stop\n\n", stderr)

    // Set up signal handlers
    signal(SIGINT) { _ in
        if shouldStop {
            fputs("\nForce exit\n", stderr)
            exit(1)
        }
        fputs("\nStopping...\n", stderr)
        shouldStop = true
    }
    signal(SIGTERM) { _ in
        if shouldStop {
            fputs("\nForce exit\n", stderr)
            exit(1)
        }
        fputs("\nStopping...\n", stderr)
        shouldStop = true
    }

    // Create and start recorder
    recorder = BlackHoleRecorder()

    do {
        try recorder?.startRecording(to: outputURL)

        // Run loop until stopped
        while !shouldStop {
            RunLoop.current.run(until: Date(timeIntervalSinceNow: 0.1))
        }

        recorder?.stopRecording()
        fputs("Done!\n", stderr)
        exit(0)
    } catch {
        fputs("Error: \(error.localizedDescription)\n", stderr)
        exit(1)
    }
}

main()
