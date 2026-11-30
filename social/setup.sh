#!/bin/bash
# One-time setup in a fresh workspace: speech engine + voices. Safe to re-run.
set -e
C=${GGG_CACHE:-/tmp/ggg}
mkdir -p "$C/tts" "$C/rc" "$C/wiw" "$C/out"
python3 -c "import kokoro_onnx, soundfile" 2>/dev/null || pip install --break-system-packages -q kokoro-onnx soundfile
R=https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0
[ -s "$C/tts/kokoro.onnx" ] || curl -sfL -o "$C/tts/kokoro.onnx" $R/kokoro-v1.0.int8.onnx
[ -s "$C/tts/voices.bin" ] || curl -sfL -o "$C/tts/voices.bin" $R/voices-v1.0.bin
echo "setup ok"
