# English Study 1.6.2 · IINA 本地插件

**[下载 EnglishStudy.iinaplgz](https://github.com/superluckyyab/iina-english/releases/download/plugin-v1.6.2/EnglishStudy.iinaplgz)** · [SHA256SUMS](https://github.com/superluckyyab/iina-english/releases/download/plugin-v1.6.2/SHA256SUMS) · [发布说明](https://github.com/superluckyyab/iina-english/releases/tag/plugin-v1.6.2)

1. 在支持插件的 IINA 中打开设置（⌘,），进入 **Plugins → Install Local Package…**，选择下载的原始文件，无需解压。不要选择 GitHub 自动生成的源码压缩包。
2. 确认来源与文件系统、视频叠加层、屏幕提示权限，安装并打开 Study 开关。升级前建议备份下述学习目录。
3. 重新打开本地视频，在 Study 侧栏使用。默认英文，顶部翻译图标切换简体中文。侧栏没出现时检查插件开关或按 Ctrl+Shift+J。

**兼容性**　开发验证环境为 Apple Silicon、macOS 27.3、原版 IINA Nightly 1.5.3（185）。未验证稳定版、Intel 或其他构建。语音仅支持 arm64。原生工具使用本地临时签名，未公证，若 macOS 阻止运行请遵循系统安全提示。本插件独立发布，GitHub 标为预发布以区别播放器版本。

## 学习功能

- **Subtitles** 跟随字幕，点行跳转。支持导入 SRT、VTT、ASS 和部分内嵌文字轨。自动扫描用系统 Vision 从本地原帧检测中英文硬字幕，可关闭。短句、花字、复杂背景可能漏识别。
- **Masks** 添加可移动、缩放和锁定的模糊区域。点 EN / ZH 指定语音卡的截图框。齿轮可改模糊强度、连续切段和打开侧栏的快捷键。
- **Clips** 按 Ctrl+Shift+K 标起点，再按结束本段并继续计时。支持回放、循环、仅时间及相机补截。Original 模式可单看英文、中文或双语原图，OCR text 切到识别文字。语言筛选不擦除视频内的硬字幕。
- **Live speech** 点 EN 或 ZH 转写当前本地视频的内置音轨，再点关闭。无需麦克风或上传。CC 切换视频上方的语音字幕，纸张图标独立切换卡片文字。首次按句识别存在延迟、错漏，回放时按已存时间轴显示。语音卡只截取指定框内的未模糊画面，无框仍存时间和文字。
- **Storage** 默认保存在 `~/Library/Application Support/com.colliderli.iina/plugins/.data/local.english.study/`。可以同步到视频旁或自选目录，本机资源缺失时可恢复唯一匹配项，设置页支持按标题搜索和导入副本。目录内含字幕、路径、截图及转写，请妥善保管。避免同时编辑同一视频或从不可信目录导入。网络流不支持本地解码识别。

## 构建与验证

运行只需上方安装包以及兼容的播放器。部分 MKV 取帧、内嵌字幕、语音工具依赖播放器已有的 FFmpeg 动态库，默认查找 /Applications/IINA Nightly.app 或 /Applications/IINA.app。库版本不匹配会导致相关功能不可用。

开发者在 Apple Silicon Mac 上准备 Xcode、CMake、Node.js、兼容 IINA 构建及其匹配的 FFmpeg 头文件（libavformat 63、libavcodec 63、libavutil 61、libswscale 10、libswresample 7）。播放器库需兼容 arm64 和 x86_64。启动目录路径建议不带空格。

```sh
export FFMPEG_HEADERS="/path/to/ffmpeg/include"
export IINA_FRAMEWORKS="/Applications/IINA Nightly.app/Contents/Frameworks"
node test.cjs
zsh prepare.sh
shasum -a 256 -c SHA256SUMS
```

prepare.sh 下载并校验固定版本的 whisper.cpp 和量化模型，调用 speech-build.sh 编译语音工具，再由 build.sh 编译其他工具并打包。打包产物位于仓库根目录。不同工具链、签名和时间戳会影响哈希。安装包验证时请使用同一发布页提供的 SHA256SUMS。

## 源码与许可

插件源码沿用本仓库的 [GPL v3](LICENSE)。Study.iinaplugin 包含界面、播放器交互和配置。Media.swift 与 Frame.c 负责识别和取帧，Subs.c 读取字幕，Speech.cpp 进行本地转写，Mirror.swift 保护目录同步。第三方组件保留各自许可。

- [whisper.cpp v1.7.6 与 ggml](https://github.com/ggml-org/whisper.cpp/tree/v1.7.6) 静态链接到 speech，采用 [MIT](Study.iinaplugin/whisper-LICENSE.txt)。
- [OpenAI Whisper](https://github.com/openai/whisper#license) 多语 tiny [Q5_1 权重](https://huggingface.co/ggerganov/whisper.cpp/blob/main/ggml-tiny-q5_1.bin) 随包分发，采用 [MIT](Study.iinaplugin/model-LICENSE.txt)。
- [FFmpeg](https://ffmpeg.org/legal.html) 库由已安装的播放器提供，包中不含 FFmpeg、IINA 或 Apple 系统框架。模型与语音引擎的许可声明随安装包提供。
