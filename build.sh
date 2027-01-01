#!/bin/zsh
set -eu
cd "${0:A:h}"
inc=${FFMPEG_HEADERS:?Set FFMPEG_HEADERS to the matching FFmpeg include directory}
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
frameworks=${IINA_FRAMEWORKS:-/Applications/IINA Nightly.app/Contents/Frameworks}
for arch in arm64 x86_64; do
 swiftc -O -target "$arch-apple-macosx12.0" Media.swift -o "$tmp/$arch"
 clang -O2 -target "$arch-apple-macosx12.0" -I "$inc" -c Frame.c -o "$tmp/$arch.o"
 swiftc -O -target "$arch-apple-macosx12.0" -DHOSTFF -import-objc-header Frame.h Media.swift "$tmp/$arch.o" "$frameworks"/{libavformat.63,libavcodec.63,libavutil.61,libswscale.10}.dylib -Xlinker -rpath -Xlinker '/Applications/IINA Nightly.app/Contents/Frameworks' -Xlinker -rpath -Xlinker /Applications/IINA.app/Contents/Frameworks -o "$tmp/$arch-ff"
done
lipo -create "$tmp/arm64-ff" "$tmp/x86_64-ff" -output Study.iinaplugin/frames
lipo -create "$tmp/arm64" "$tmp/x86_64" -output Study.iinaplugin/media
clang -Wl,-rpath,'/Applications/IINA Nightly.app/Contents/Frameworks' -Wl,-rpath,/Applications/IINA.app/Contents/Frameworks -arch arm64 -arch x86_64 -I "$inc" Subs.c -o Study.iinaplugin/subs
for binary in Study.iinaplugin/{media,subs,frames}; do codesign --force -s - "$binary";done
for arch in arm64 x86_64; do swiftc -O -target "$arch-apple-macosx12.0" Mirror.swift -o "$tmp/$arch-mirror"; done
lipo -create "$tmp/arm64-mirror" "$tmp/x86_64-mirror" -output Study.iinaplugin/mirror
codesign -fs - Study.iinaplugin/mirror
cd Study.iinaplugin
zip -q -X "$tmp/EnglishStudy.iinaplgz" Info.json main.js *.html media subs frames mirror speech model.bin SOURCE.txt *-LICENSE.txt
mv "$tmp/EnglishStudy.iinaplgz" ../EnglishStudy.iinaplgz
cd ..
shasum -a 256 EnglishStudy.iinaplgz > SHA256SUMS
