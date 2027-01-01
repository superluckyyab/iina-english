#!/bin/zsh
set -eu
cd "${0:A:h}"
src=$1; out=$2
fw="${IINA_FRAMEWORKS:-/Applications/IINA Nightly.app/Contents/Frameworks}"
clang++ -O3 -std=c++17 -I "$src/include" -I "$src/ggml/include" -I "${FFMPEG_HEADERS:?Set FFMPEG_HEADERS to the matching FFmpeg include directory}" Speech.cpp "$out"/src/libwhisper.a "$out"/ggml/src/{libggml,libggml-cpu,libggml-base,ggml-blas/libggml-blas}.a -framework Accelerate "$fw"/{libavformat.63,libavcodec.63,libavutil.61,libswresample.7}.dylib -Wl,-rpath,"$fw" -Wl,-rpath,/Applications/IINA.app/Contents/Frameworks -o Study.iinaplugin/speech
codesign -fs - Study.iinaplugin/speech
