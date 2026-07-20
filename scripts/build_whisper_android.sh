#!/usr/bin/env bash
# Build whisper.cpp for Android arm64-v8a.
# Requires: ANDROID_NDK, cmake, git, ninja (optional)
#
# Usage:
#   export ANDROID_NDK=/path/to/ndk
#   ./scripts/build_whisper_android.sh

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WHISPER_DIR="${ROOT_DIR}/third_party/whisper.cpp"
BUILD_DIR="${ROOT_DIR}/build/whisper-android"
JNI_LIBS_DIR="${ROOT_DIR}/android/app/src/main/jniLibs/arm64-v8a"
MODEL_ASSET_DIR="${ROOT_DIR}/android/app/src/main/assets/models"
MODEL_PUBLIC_DIR="${ROOT_DIR}/public/assets/models"

ABI="arm64-v8a"
API_LEVEL=24

if [[ -z "${ANDROID_NDK:-}" ]]; then
  echo "ERROR: ANDROID_NDK is not set."
  echo "Example: export ANDROID_NDK=\$HOME/Android/Sdk/ndk/27.0.12077973"
  exit 1
fi

if [[ ! -d "${ANDROID_NDK}" ]]; then
  echo "ERROR: ANDROID_NDK path does not exist: ${ANDROID_NDK}"
  exit 1
fi

mkdir -p "${ROOT_DIR}/third_party"
mkdir -p "${BUILD_DIR}"
mkdir -p "${JNI_LIBS_DIR}"
mkdir -p "${MODEL_ASSET_DIR}"
mkdir -p "${MODEL_PUBLIC_DIR}"

if [[ ! -d "${WHISPER_DIR}/.git" ]]; then
  echo "Cloning whisper.cpp..."
  git clone --depth 1 https://github.com/ggerganov/whisper.cpp.git "${WHISPER_DIR}"
else
  echo "whisper.cpp already cloned at ${WHISPER_DIR}"
fi

MODEL_PATH="${MODEL_ASSET_DIR}/ggml-base.bin"
if [[ ! -f "${MODEL_PATH}" ]]; then
  echo "Downloading ggml-base.bin..."
  curl -L -o "${MODEL_PATH}" \
    "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.bin"
  cp "${MODEL_PATH}" "${MODEL_PUBLIC_DIR}/ggml-base.bin"
else
  echo "Model already present: ${MODEL_PATH}"
fi

TOOLCHAIN_FILE="${ANDROID_NDK}/build/cmake/android.toolchain.cmake"

echo "Configuring CMake for ${ABI}..."
cmake -S "${ROOT_DIR}/android/app/src/main/cpp" \
  -B "${BUILD_DIR}" \
  -G Ninja \
  -DCMAKE_TOOLCHAIN_FILE="${TOOLCHAIN_FILE}" \
  -DANDROID_ABI="${ABI}" \
  -DANDROID_PLATFORM="android-${API_LEVEL}" \
  -DANDROID_STL=c++_shared \
  -DCMAKE_BUILD_TYPE=Release

echo "Building libwhisper.so..."
cmake --build "${BUILD_DIR}" --target whisper_jni -j"$(nproc 2>/dev/null || sysctl -n hw.ncpu 2>/dev/null || echo 4)"

SO_PATH="${BUILD_DIR}/libwhisper.so"
if [[ ! -f "${SO_PATH}" ]]; then
  SO_PATH="$(find "${BUILD_DIR}" -name 'libwhisper.so' -type f | head -n 1)"
fi

if [[ -z "${SO_PATH}" || ! -f "${SO_PATH}" ]]; then
  echo "ERROR: libwhisper.so not found after build."
  exit 1
fi

cp "${SO_PATH}" "${JNI_LIBS_DIR}/libwhisper.so"
echo "Copied ${SO_PATH} -> ${JNI_LIBS_DIR}/libwhisper.so"
echo "Done. Run: npx cap sync android && ./gradlew assembleDebug"
