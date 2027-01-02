# English Study 2.5.0 · IINA 本地字幕学习

**[下载完整插件 EnglishStudy.iinaplgz](https://github.com/superluckyyab/iina-english/releases/download/plugin-v2.5.0/EnglishStudy.iinaplgz)** · [SHA256SUMS](https://github.com/superluckyyab/iina-english/releases/download/plugin-v2.5.0/SHA256SUMS) · [发布说明](https://github.com/superluckyyab/iina-english/releases/tag/plugin-v2.5.0)

**安装**　IINA 设置 → 插件 → 启用插件 → 本地安装，直接选择下载的 .iinaplgz，无需解压。安装后重新打开视频，或通过插件菜单 Open Study 打开侧栏。GitHub 源码压缩包仅供开发。

## 文件权限与隐私

**安装仍会提示可读写文件。** IINA 的 file-system 是读写合并权限，未提供独立只读权限。读取本地字幕目录、选择文件和[调用随包工具](https://docs.iina.io/interfaces/IINA.API.Utils.html)需要此授权。另需 video-overlay 显示遮罩。没有网络权限或在线搜索。

插件和随包工具运行时只读文件，字幕传给 [mpv memory://](https://mpv.io/manual/stable/#protocols)，音频分析和内嵌轨通过标准输出返回。无文件导出、字幕落盘、临时文件、日志、缓存或设置写入。不读取或清理旧版存档。偏好只在当前插件实例中有效，切集重新匹配，重新打开不会恢复先前校准和遮罩。点击复制会写系统剪贴板。

这是代码行为，系统没有强制只读。安装会由 IINA 写入插件；宿主解析路径时可创建空目录，也可能记录媒体路径、播放历史、内存字幕参数或日志。插件不修改宿主配置，无法保证宿主或系统零写入。若不能接受合并授权，请勿安装。

## 自动匹配与使用

- 打开本地视频后，自动列出视频同目录和直接下级 subtitles 目录的字幕，也可选已有文字轨。例：Orbit Show (2009) - S09E01 (1080p WEB-DL x265 Group).mkv 对应 subtitles/Orbit Show S09E01 Episode Title.简英.ass。按规范化剧名和季集精确匹配，忽略剧名年份和发布后缀，优先简英。同名重拍剧或同分候选请手选。文件夹按钮可直接浏览其他字幕。
- 支持 SRT、ASS、SSA、VTT 和部分内嵌文字轨。转换后保留时间及文字，不保留特效。Search lines 搜索当前台词，拖选、双击、⌘C 或悬停图标复制。点击时间回放，开启自动分段与循环可反复听一句。
- Both / 中 / EN / ◌ 分别显示双语、中文、英文或隐藏台词。隐藏时仍可点击时间学习。按行筛选，混写行可能误分。翻译图标切换界面语言。
- Auto Sync 使用随包离线模型和本地音轨，建议英文原声配英文或双语字幕。点秒数可手动微调。短片、剪辑不一致、配音或强背景声可能无法自动对齐。

## 兼容性

验证环境为 Apple Silicon，IINA Nightly 1.5.3（185）。需要兼容的播放器内置 FFmpeg 库，离线语音工具仅 arm64。subs 和 anchor 为临时签名，未获 Developer ID 签名和 Apple 公证，下载隔离标记或 Gatekeeper 可能限制内嵌字幕及 Auto Sync。请保留系统保护，可使用外挂文字字幕和手动校准。

## 从源码构建

开发者需要 Xcode 命令行工具、CMake、Node.js、匹配的 IINA 和 FFmpeg 头文件。将 FFMPEG_HEADERS 指向包含 libavformat 的 include 目录，必要时设置 IINA_FRAMEWORKS。运行以下命令。

```sh
node test.cjs
zsh prepare.sh
```

脚本下载并校验固定版本依赖，编译辅助工具，输出 EnglishStudy.iinaplgz 和 SHA256SUMS。构建签名和时间戳可能不同。插件源码采用 [GPL v3](LICENSE)，[whisper.cpp v1.7.6](https://github.com/ggml-org/whisper.cpp/tree/v1.7.6) 和 [Whisper tiny Q5_1](https://huggingface.co/ggerganov/whisper.cpp/blob/main/ggml-tiny-q5_1.bin) 的 MIT 许可随包提供。播放器框架不随包分发。
