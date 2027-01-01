# English Study 1.8.0 · IINA 字幕学习插件

**[下载 EnglishStudy.iinaplgz](https://github.com/superluckyyab/iina-english/releases/download/plugin-v1.8.0/EnglishStudy.iinaplgz)** · [SHA256SUMS](https://github.com/superluckyyab/iina-english/releases/download/plugin-v1.8.0/SHA256SUMS) · [发布说明](https://github.com/superluckyyab/iina-english/releases/tag/plugin-v1.8.0)

在 IINA 设置 → 插件 → 安装本地包中选择下载的 .iinaplgz，无需解压。检查文件系统、视频叠加层和网络权限，启用 Study 后重新打开本地视频。若已安装旧版，请先备份学习数据。本版为插件预发布，独立于播放器更新。

## 一句一句学

1. 打开本地视频后，Study 自动匹配文字字幕。顶部放大镜重新查找，文件夹按钮导入文件，下拉菜单选择候选。默认英文，右上角翻译图标切换简体中文。
2. 在 Search lines 中输入中英文关键词，点结果跳到该句。清空关键词恢复整轨跟随。
3. 搜索框旁的横线加号开启自动分段，点一句播放到句尾，打开循环按钮反复听。分段开关会记住。关闭后点击仅定位并播放。时间以当前字幕及播放器字幕延迟为准。切换字幕直接替换当前列表，同轴双语合并，不积累重复条目。
4. 需要遮住画面文字时，打开框形按钮添加模糊区域，点移动按钮拖动或缩放，也可隐藏、锁定和删除。

## 匹配与隐私

- 支持常规 UTF-8 SRT、VTT、ASS、SSA 文件和部分内嵌文字轨。查找已加载字幕、同目录、Subs、Subtitles、Captions、字幕等子目录。按片名、季集、年份、版本及语言标签排序，优先英语或中英双语。推荐同名格式 Orbit.S01E05.mp4 和 Orbit.S01E05.en.srt。命名差异可能导致漏配或误配，可手选。
- 地球按钮默认关闭。主动开启后，无可靠本地匹配时向 commons.wikimedia.org 发送不含扩展名的文件标题，查询 [Commons TimedText](https://commons.wikimedia.org/wiki/Commons:Timed_Text)。不上传视频、目录或账号。标题本身可能包含隐私，敏感文件请保持关闭。无需账号，仅覆盖部分 Commons 作品，不能保证商业影视匹配。已选字幕可离线重开。
- 新记录以 reader18 为前缀，保存在 IINA 插件的本机数据目录。旧版记录不删除、不自动导入。1.8 只使用文字字幕，不再包含图像扫描、语音识别、截图、图片卡片、外部存储设置和相关模型。
- 验证环境为 Apple Silicon 上的 IINA Nightly 1.5.3（185）。其他构建、稳定版及 Intel 未验证。内嵌轨读取需要 IINA 自带兼容 libavformat 63。辅助程序为本地临时签名，未公证，若系统阻止请遵循安全提示并改用外挂字幕。

## 从源码构建

需要 macOS、Xcode 命令行工具、Node.js 和与播放器匹配的 FFmpeg 头文件。本包不分发 FFmpeg 库。唯一原生工具 subs 由 Subs.c 编译，用于读取本地内嵌字幕。

```sh
node test.cjs
FFMPEG_HEADERS=/path/to/ffmpeg/include zsh build.sh
shasum -a 256 -c SHA256SUMS
```

产物位于项目根目录。校验发布包时请使用同一发布页下载的 SHA256SUMS。本地构建的时间戳和签名可能不同。源码沿用仓库 [GPL v3](LICENSE)。
