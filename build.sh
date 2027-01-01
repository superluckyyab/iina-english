#!/bin/zsh
set -eu
cd "${0:A:h}"
inc=${FFMPEG_HEADERS:?Set FFMPEG_HEADERS to the matching FFmpeg include directory}
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
clang -Wl,-rpath,'/Applications/IINA Nightly.app/Contents/Frameworks' -Wl,-rpath,/Applications/IINA.app/Contents/Frameworks -O2 -arch arm64 -arch x86_64 -I "$inc" Subs.c -o Study.iinaplugin/subs
codesign --force -s - Study.iinaplugin/subs
cd Study.iinaplugin
zip -q -X "$tmp/EnglishStudy.iinaplgz" Info.json main.js overlay.html panel.html subs SOURCE.txt plugin-LICENSE.txt anchor model.bin model-LICENSE.txt whisper-LICENSE.txt
mv "$tmp/EnglishStudy.iinaplgz" ..
cd ..
shasum -a 256 EnglishStudy.iinaplgz >SHA256SUMS
