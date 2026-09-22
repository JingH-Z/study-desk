# 外观设置验收 · 0.4.2

依据 `study_desk_appearance_background_font_requirements.txt`，在现有 React → Tauri Rust → SQLite 项目中增加外观设置。课程、课表、任务与考试的数据结构和工作流保留。

## 使用与存储

侧栏底部「设置 / 外观」提供主题、选择/更换/移除图片、可见度、显示方式、界面字体、自定义字体与恢复默认。设置自动保存，修改实时预览。

- 背景：`%APPDATA%\com.studydesk.app\assets\backgrounds\<UUID>.png`。
- 自定义字体：`%APPDATA%\com.studydesk.app\assets\fonts\<UUID>.<扩展名>`。
- 数据库：`%APPDATA%\com.studydesk.app\study-desk.sqlite3`，schema 7，新增单行 `app_settings` 表。
- 表字段：`id`、`background_image_path`、`background_image_name`、`background_visibility`、`card_opacity`、`background_fit`、`background_position`、`font_mode`、`font_family`、`custom_font_path`、`custom_font_name`。
- 路径保存为应用数据目录内的相对路径；通过受限 Tauri asset protocol 加载稳定 URL，不使用临时 object URL。移动原文件不影响副本。
- 更换/移除仅清理应用生成的 UUID 副本；路径校验拒绝目录穿越和指向外部的链接。原图片、原字体不修改或删除。

## 显示实现

背景图片、主题 tint、界面内容为独立层。滑杆 0～100 对应图片层 opacity 0～1，内容根节点和文字不设置透明度。图片支持 cover、contain、stretch（object-fit: fill）、center（object-fit: none），始终居中。

卡片不透明度以一个 20～100 的滑杆统一控制卡片和课表内容底板的背景色透明度；背景图片层完全独立。文字、图标、按钮内容、输入内容、弹窗和整个侧边栏不设置 opacity，始终保持完全不透明。默认值与恢复默认值均为 100%。

浅色 tint 使用浅色 12% 遮罩；深色使用深色 24% 遮罩。侧栏、卡片、表单、弹窗与课表保留清晰的内容底板，课表使用独立的可调透明底板和原有课程颜色。切换主题不改变背景和字体。

字体通过根级 `--app-font` 应用到全部界面，按钮/输入框继承字体。可选系统默认、Segoe UI、Arial、Georgia、Cascadia Code、Consolas；不存在的字体和中文缺字回退到系统字体。支持 TTF/OTF/WOFF/WOFF2，以 FontFace API 动态注册，路径改变时才加载。字体缺失或解析失败显示提示并回退系统字体。项目不捆绑第三方字体。

恢复默认清除背景和自定义字体副本，恢复默认字体、40% 可见度、cover、居中及跟随系统主题；不修改学习数据。

## 验收方式

- `npm test`：48 项前端单元测试。
- `cargo test --manifest-path src-tauri/Cargo.toml`：19 项通过，含图片格式/复制/替换/删除/重开数据库、透明度边界、schema 6 到 7 无损迁移、无效文件、路径安全、失败清理及业务数据不变测试。
- 真实桌面 `tests/appearance.spec.mjs`：Windows 文件选择器导入 JPG/JPEG/PNG/WebP 和 TTF/WOFF，原图片移动后继续显示，背景可见度 0/50/100、卡片不透明度 20/60/100、四种 fit、全部字体选项、损坏字体回退、两种主题、课表截图、移除和恢复默认。测试前备份外观设置与副本，结束恢复，比较学习数据快照。
- 原有 `desktop.spec.mjs`、`tasks.spec.mjs`、`timetable.spec.mjs` 验证课程、任务、考试、近 7 天/置顶和课表回归。
- 正式版以新进程重启验收：背景、卡片不透明度与自定义字体保持，学习数据完整快照一致；随后恢复用户外观并仅清理测试业务数据。
- `npm run tauri build` 生成 `src-tauri/target/release/bundle/nsis/Study Desk_0.4.2_x64-setup.exe`。TypeScript 检查和 Vite production build 均成功。

桌面测试需启动带 `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9222` 的桌面程序；其他端口通过 `STUDY_DESK_CDP` 指定。先运行 `python tests/appearance-fixtures.py` 生成本地素材（需要 Pillow、fontTools）。生成素材和 Windows 字体副本仅在忽略的 `.tools` 中，不进入发布包。

## 非关键限制

- 单个输入资源最大 32 MB，图片最大 4000 万像素；背景按比例缩至最长边不超过 2560，再保存 PNG 副本。小图片不放大。动态图片作为静态背景。
- 本次不增加字号系统、字体变体/粗细管理或背景位置拖动；位置固定居中。
- TTF/WOFF 已做桌面实际导入；OTF/WOFF2 使用同一资源管线及浏览器字体解析，未随项目附带这些格式的字体样本。
- SQLite 日常备份不包含图片/字体文件；迁移到另一台机器应复制整个应用数据目录，不能只复制数据库。
- 本轮交付 Windows x64；macOS/Linux 未验收。
