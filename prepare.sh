#!/bin/zsh
set -eu
cd "${0:A:h}"
: "${FFMPEG_HEADERS:?Set FFMPEG_HEADERS to the matching FFmpeg include directory}"
mkdir -p .build
src=$PWD/.build/whisper.cpp-1.7.6
out=$PWD/.build/static
download(){
 if [[ ! -f $2 ]]; then curl --fail --location --retry 3 "$1" -o "$2"; fi
 echo "$3  $2" | shasum -a 256 -c -
}
download https://codeload.github.com/ggml-org/whisper.cpp/tar.gz/refs/tags/v1.7.6 .build/whisper.tar.gz 166140e9a6d8a36f787a2bd77f8f44dd64874f12dd8359ff7c1f4f9acb86202e
download https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-tiny-q5_1.bin Study.iinaplugin/model.bin 818710568da3ca15689e31a743197b520007872ff9576237bda97bd1b469c3d7
tar xzf .build/whisper.tar.gz -C .build
cmake -S "$src" -B "$out" -DCMAKE_C_FLAGS="-ffile-prefix-map=$PWD=." -DCMAKE_CXX_FLAGS="-ffile-prefix-map=$PWD=." -DCMAKE_BUILD_TYPE=Release -DBUILD_SHARED_LIBS=OFF -DWHISPER_BUILD_TESTS=OFF -DWHISPER_BUILD_EXAMPLES=OFF -DGGML_METAL=OFF -DGGML_NATIVE=OFF -DGGML_OPENMP=OFF -DGGML_ACCELERATE=ON
cmake --build "$out" -j 6
zsh anchor-build.sh "$src" "$out"
zsh build.sh
