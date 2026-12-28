#!/bin/bash
# Downloads the two models that are too large for this repository and checks each one before using it.
#   scripts/fetch-models.sh            both
#   scripts/fetch-models.sh meaning    search by meaning, 118 MB
#   scripts/fetch-models.sh verifier   second speech recognizer model, 148 MB
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
get(){ # url, destination, sha256
  if [ -f "$2" ] && echo "$3  $2" | shasum -a 256 -c - >/dev/null 2>&1; then echo "Already here: ${2#"$root"/}"; return; fi
  mkdir -p "$(dirname "$2")"; echo "Downloading ${2#"$root"/}"
  curl -fL --retry 3 --progress-bar -o "$2.part" "$1"
  if ! echo "$3  $2.part" | shasum -a 256 -c - >/dev/null 2>&1; then rm -f "$2.part"; echo "Checksum did not match. Nothing was installed." >&2; exit 1; fi
  mv "$2.part" "$2"
}
want="${1:-all}"
case "$want" in all|meaning|verifier) ;; *) echo "usage: $0 [all|meaning|verifier]" >&2; exit 2;; esac
if [ "$want" != verifier ]; then
  get "${MEANING_URL:-https://huggingface.co/Xenova/multilingual-e5-small/resolve/761b726dd34fb83930e26aab4e9ac3899aa1fa78/onnx/model_quantized.onnx}" \
    "$root/web/meaning-model.onnx" f80102d3f2a1229f387d3c81909990d8945513e347b0eab049f7de3c6f98c193
fi
if [ "$want" != meaning ]; then
  get "${VERIFIER_URL:-https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.en.bin}" \
    "$root/runtime/ggml-base.en.bin" a03779c86df3323075f5e796cb2ce5029f00ec8869eee3fdfb897afe36c6d002
  [ -x "$root/runtime/whisper-server" ] || echo "Next: build whisper-server from whisper.cpp v1.9.6 and copy it to runtime/whisper-server"
fi
