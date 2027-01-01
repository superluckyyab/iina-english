# English Study 2.3.0 · IINA 字幕学习插件

**[下载完整插件 EnglishStudy.iinaplgz](https://github.com/superluckyyab/iina-english/releases/download/plugin-v2.3.0/EnglishStudy.iinaplgz)** · [校验文件](https://github.com/superluckyyab/iina-english/releases/download/plugin-v2.3.0/SHA256SUMS) · [版本说明](https://github.com/superluckyyab/iina-english/releases/tag/plugin-v2.3.0)

**安装**　IINA 设置 → 插件 → 本地安装 → 选择下载的 EnglishStudy.iinaplgz，无需解压。

安装包已包含离线校准模型与辅助程序。无需另装 Python、Whisper 或 FFmpeg。请下载上方插件包，GitHub 自动生成的源码压缩包仅供开发。

## 安装与兼容性

1. 使用 Apple Silicon Mac 和支持插件的 IINA。验证环境为 IINA Nightly 1.5.3（185），依赖播放器自带 libavformat 63、libavcodec 63、libavutil 61、libswresample 7。其他版本和 Intel 未验证，离线语音工具仅 arm64。
2. IINA 设置 → 插件，启用插件功能，选择本地安装，直接选下载的 .iinaplgz，无需解压。升级前建议备份旧数据。检查文件系统、视频叠加层和网络权限，启用 Study 并重新打开视频。
3. 在插件菜单选择 Open Study。右上角翻译图标切换英文和简体中文。

**macOS 安全限制**　subs 和 anchor 仅有临时签名，未经过 Developer ID 签名和 Apple 公证。网络下载可能带隔离标记，插件检测到时会停止启动辅助程序，Gatekeeper 也可能阻止执行。这会影响内嵌字幕提取和 Auto Sync。本机安装测试不保证跨设备下载可执行。请勿关闭系统保护，可先使用外挂文字字幕和手动对时。

## 选择与复制

拖选中英文词句或跨行选择，双击选词，用 ⌘C 或右键菜单复制。悬停点双页图标可复制整句。仅复制当前显示语言的纯文本，不带时间戳。拖选时停止自动跟随，单击台词约半秒后播放，点时间立即播放。外部软件能否读取选区取决于其辅助功能支持，插件不会自动发送选区。

## 使用

- 自动匹配本地字幕。用文件夹导入 SRT、ASS、SSA、VTT，或选择已加载的文字轨。仅保留字幕文本与时间，不保留 ASS 特效。Search lines 按关键词定位，打开分段开关后点一句播放至句末，循环按钮反复听。
- Both / 中 / EN / ◌ 独立控制视频软字幕和侧栏。◌ 隐藏软字幕和侧栏台词，保留时间、回放和同步，关闭复制。按行识别汉字或拉丁字母，混写可能误分。遮罩可手调。无法移除硬字幕。
- Auto Sync 优先匹配内嵌字幕，再从本地视频当前音轨分段离线匹配英文对白。推荐英文原声和英文或双语字幕，显示仅中文也可用。可修正固定偏移和线性漂移。点击秒数调节字幕或音频，支持撤销和重置。错版、多处删减、配音或背景声过强时可能拒调或误调。支持多窗口能量核对，减少已同步字幕被调早的情况。
- 音视频和字幕在本地处理。地球按钮默认关闭。开启后会使用清理过的文件标题、季集或年份查询 OpenSubtitles 和 Commons，敏感文件请保持关闭。顶部可输入片名或剧名 S01E01。OpenSubtitles API 需个人开发者密钥，也可在浏览器打开官网搜索后自行下载导入。账号、验证及配额由服务方决定。

## 从源码构建

开发者需要 Xcode 命令行工具、CMake、Node.js、匹配的 IINA 和 FFmpeg 头文件。将 FFMPEG_HEADERS 指向包含 libavformat 的 include 目录，必要时设置 IINA_FRAMEWORKS。运行以下命令。

```sh
node test.cjs
zsh prepare.sh
```

脚本下载并校验固定版本依赖，编译辅助工具，输出 EnglishStudy.iinaplgz 和 SHA256SUMS。构建签名和时间戳可能不同。插件源码采用 [GPL v3](LICENSE)，[whisper.cpp v1.7.6](https://github.com/ggml-org/whisper.cpp/tree/v1.7.6) 和 [Whisper tiny Q5_1](https://huggingface.co/ggerganov/whisper.cpp/blob/main/ggml-tiny-q5_1.bin) 的 MIT 许可随包提供。播放器框架不随包分发。
