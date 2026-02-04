#!/bin/bash
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

echo "Building audio-capture..."
swiftc -O -o audio-capture audio-capture.swift \
    -framework AVFoundation \
    -framework ScreenCaptureKit \
    -framework CoreMedia

echo "Build complete: $SCRIPT_DIR/audio-capture"
