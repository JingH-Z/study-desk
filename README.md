# Study Desk · 学习桌

一个面向 Windows 的本地学习计划桌面应用。中文界面、固定侧栏，使用 **Tauri 2 + React 19 + TypeScript + Vite + Tailwind CSS 4 + SQLite**。无需账户或网络服务。

## 直接使用

本次构建的安装程序：

```text
src-tauri\target\release\bundle\nsis\Study Desk_0.5.0_x64-setup.exe
```

独立可执行文件：`src-tauri\target\release\study-desk.exe`。目标机器需要 Microsoft Edge WebView2；安装程序会处理缺少运行时的情况。日常学习数据不在 EXE 或源代码目录内。

## 已实现

- 学习概览：本地实时钟表、当前日期、月历、今日课程/日程与近 7 天任务、考试倒计时、基于真实课表的下一节课。
- 课程：一次填写名称、地点、颜色、日期范围与多条每周安排；大节/小节或自定义时间；保存即进入课表。编辑长期规则保留单日例外，按真实下一节课排序。
- 课表：紧凑的总小节 1～14 左栏、动态高度与压缩课间，午休/晚饭细分隔；周翻页与日期跳转；连续课程合并、多重冲突并列；点击块仅调整当天时间/地点或取消，空白格添加单日补课/普通日程。
- 任务：近 7 天指今天起至第 7 天到期的未完成任务；长期任务可置顶，不受截止日期限制，持续显示在概览顶部。任务行图钉或编辑表单均可设置/取消；完成后隐藏、恢复后保留置顶。概览任务面板位于主栏首位，加宽并增大行高。逾期任务保留独立提醒。
- 考试：新增、编辑、删除、日期、备注；仪表盘与课程内展示；历史考试可展开查看。
- 数据：SQLite 事务、外键级联删除、版本化迁移；每日启动备份，最多保留 7 份自动备份。
- 外观：侧栏「设置 / 外观」可导入本地背景、调整背景可见度与四种显示方式、统一调整卡片与课表底板的不透明度，并可选择系统字体或导入自定义字体；文字、图标和侧边栏保持不透明。详见 [外观验收说明](docs/APPEARANCE_ACCEPTANCE.md)。
- 体验：浅色、深色和跟随系统主题；键盘焦点、原生 modal 焦点约束、Escape 关闭、必填与时间验证、删除确认、错误反馈。

## 开发环境

标准环境需要 Node.js 22.12+（推荐 24 LTS）、Rust stable MSVC、Visual Studio C++ Build Tools（含 Windows SDK）、WebView2。依赖版本由 `package-lock.json` 与 `src-tauri/Cargo.lock` 固定。

```powershell
cd D:\code\python\study-desk
npm install
npm run tauri dev
```

正式打包：

```powershell
npm run tauri build
```

本次已在项目的 `.tools` 目录内安装 Node.js 24 与 Rust，未修改系统 PATH。**在这台机器上可以直接运行：**

```powershell
.\scripts\dev.cmd
# 或构建安装程序
.\scripts\build.cmd
```

若要在 PowerShell 中使用标准 npm 命令，先执行以下环境配置；它只影响当前窗口：

```powershell
$env:PATH = "$PWD\.tools\node-v24.21.0-win-x64;$PWD\.tools\cargo\bin;$env:PATH"
$env:CARGO_HOME = "$PWD\.tools\cargo"
$env:RUSTUP_HOME = "$PWD\.tools\rustup"
npm.cmd run tauri dev
# 正式构建：npm.cmd run tauri build
```

仅 `npm run dev` 会启动前端浏览器预览。浏览器没有 Tauri IPC，页面会明确提示使用桌面程序，不会伪装为可持久化的应用。

## 课表使用方法（v2）

1. 在「我的课程」添加课程与上课地点。展开课程后点「安排课程」，或进入「课表」点「加课 / 加安排」。
2. 选择「每周重复」，填写开始/结束日期、星期。时间段可以选择大节和小节；**不勾选小节表示整大节**。可用「添加时间段」录入同一天的相邻大节；每周其他星期另建一条规则。
3. 第 2 大节只选小节 1+2 得到 09:50–11:25；只选 1+3 会保留中间空档。第 3 大节全部 + 第 4 大节小节 1 会合并为 13:30–16:05。
4. 点击周课表中的课程块，只调整当天时间或删除当天。合并块会对其全部来源规则创建同一组例外，周期规则本身不改变。「本周单日调整」中可恢复原安排。
5. 点击周六空白时间格，选择已有课程即可创建单日补课；日期和点击的小节会自动带入。它不会新增一门课程。
6. 选择「新日程」可添加讨论、讲座等，可单日或按日期范围每周重复。它们不进入 Courses，也不参与下一节课排序。
7. 「管理安排」用来修改/删除整条规则或单日安排。若规则已有单日例外，编辑整条规则前需要勾选确认清除其例外；其他规则不受影响。

课表以真实分钟布局，默认展示 07:00–22:00，超出此范围的安排会自动扩展时间轴。横向空间不足或冲突较多时可滚动，每个冲突块保持独立可点击。页首显示实际周日期范围，不引入复杂学期编号。

## 数据与备份位置

通过 Tauri `app_data_dir()` 获取系统目录。Windows 默认：

```text
%APPDATA%\com.studydesk.app\study-desk.sqlite3
%APPDATA%\com.studydesk.app\backups\study-desk-YYYY-MM-DD.sqlite3
```

本机已验证的路径是 `C:\Users\jingh\AppData\Roaming\com.studydesk.app\`。点击左下角「数据保存在本机」可查看实际位置。

SQLite 是学习数据的唯一来源；localStorage 只保存主题。应用标识 `com.studydesk.app` 必须在后续更新中保持不变，以继续使用原有目录。数据库采用 WAL，正常关闭会完成写入；更新 EXE、重新打包和源代码移动不会删除数据。

启动时，如数据库已存在，会使用 **SQLite Online Backup API** 生成一致性快照（包含已提交的 WAL 数据），先写临时文件，再改名为当天的备份文件。每天最多一份，清理时只匹配自动备份文件名，保留最近 7 份；不会删除主数据库。备份失败会打印诊断并在界面提示，不阻止主数据库正常使用。首次创建全新数据库时不产生无意义的空备份，下一次启动会备份。

恢复或迁移：关闭所有 Study Desk 窗口，先另外复制整个数据目录留存，再将选定备份复制为 `study-desk.sqlite3`。确保没有旧的 `study-desk.sqlite3-wal` / `study-desk.sqlite3-shm` 文件与恢复后的数据库混用（关闭应用后将这些旧文件随原数据库一同移到留存目录）。重新启动应用。当前没有图形化导入/恢复向导。

## 结构

```text
src/
  components/        月历、任务行、可访问的模态框
  features/          课程/任务/考试编辑表单
    timetable/       时段、周期/单日安排、当天实例编辑表单
  hooks/             时钟、数据加载与统一提交
  lib/               Tauri API、日期和排序逻辑及测试
    timetable/       统一时段配置、实例展开、合并、冲突布局、测试
  pages/             学习概览、课程、周课表页面
  styles/            双主题样式与 Tailwind 入口
  types/             领域类型
src-tauri/
  src/db.rs          SQLite CRUD、验证、备份、数据库测试
  src/lib.rs         Tauri 启动与有限的类型化 IPC 命令
  src/timetable.rs   安排/时段/单日例外 CRUD、验证与事务
  migrations/       原子迁移，PRAGMA user_version 版本管理
tests/               真实 WebView2 桌面端到端测试
scripts/             当前环境开发/打包启动脚本
```

每条课表安排与其所有时段在同一事务中保存，合并实例的批量单日调整也在同一事务中完成。外键在每个连接上启用；删除课程级联删除安排、时段、例外、任务和考试。前端提交后重新读取数据库快照。启动时遇到高于当前支持版本的数据库会拒绝操作，不降级覆盖。

`002_timetable.sql` 把 `code` 改为 `location`（不沿用旧代码内容），新增 `schedule_entries`、`schedule_slots`、`schedule_exceptions`、`exception_slots`，迁移旧周课表后移除 `course_schedules`。`003_course_plans.sql` 增加长期规则归档标记和单日地点覆盖。课程与全部每周规则在同一事务中保存，使用稳定规则 ID 保留例外；移除规则只归档，已明确调整的日期继续保留。**升级不会清空课程、任务、考试或日程**。

大节定义唯一来源为 `src/lib/timetable/periods.json`，TypeScript 导入它，Rust 用 `include_str!` 校验同一份配置。每个时段保存输入模式、大节编号及小节数组，或真实起止时间；数据库不保存显示字符串。规则按日期范围和星期展开，应用单日例外，再合并连续片段，最后做区间冲突列分配。课程页和仪表盘共用 `occurrences.ts` 的实例/下一节课算法。

## 验证命令

在已配置 Node/Rust PATH 的终端运行：

```powershell
npm run typecheck
npm test
npm run format:check
npm run build
cargo test --manifest-path src-tauri/Cargo.toml
cargo fmt --manifest-path src-tauri/Cargo.toml -- --check
npm run tauri build
```

项目未单独配置 ESLint；TypeScript 严格模式包含未使用变量/参数检查，另使用 Prettier 与 rustfmt。

真实桌面交互测试需要一个已启动且启用调试端口的 Tauri 应用：

```powershell
# 终端 A：临时启用测试连接，只用于本地验证
$env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = '--remote-debugging-port=9222'
npm run tauri dev

# 终端 B
npm run test:ui
```

测试通过 WebView2 CDP 操作真实页面与 Rust/SQLite。`desktop.spec.mjs` 回归课程/任务/考试；`timetable.spec.mjs` 验证一次录入多条每周安排、长期编辑保留单日时间/地点调整、14 个小节预填、三重冲突、取消/恢复、补课/普通日程，以及 1080/900/768 高度的双主题真实渲染。测试使用唯一前缀，只清理本轮创建的记录，不清空用户数据库。截图与高度测量位于 `test-results/`。

任务置顶升级使用 `004_pinned_tasks.sql`；课程外任务升级使用
`008_standalone_tasks.sql`，将课程关联改为可选并保留全部原有课程任务。课程外任务必须填写截止日期。

课表验收记录：[紧凑课表与课程录入验收](docs/COMPACT_TIMETABLE_ACCEPTANCE.md)。早期 v2 记录仅反映历史版本。

## 课表使用

1. 「我的课程 → 添加课程」填写课程基础信息、有效日期、至少一条每周安排。增加安排可选择其他星期；同一天可添加多个大节，小节全部不勾选即整大节。
2. 保存后自动进入开始日期所在周。课程卡片会显示常规安排与下一节课。
3. 调整长期规则，在课程页编辑，或从课表课程块点击「编辑课程长期安排」。已有单日取消/覆盖保留；旧规则日期范围不同的课程，在修改公共日期之前分别保留原范围。
4. 临时取消/改时间/改地点直接点击该天课程块。「本周调整」可恢复当天，恢复后按当前长期规则显示。
5. 补课或普通日程点击空白小节，日期与对应时间自动填入，默认仅指定日期。普通日程不会加入课程列表。

课表高度由容器实测高度扣除日期栏与课间固定间隙后分配给 14 小节，小节行高限制在 34～72px。自定义时段按分段单调时间轴定位，冲突和合并始终按真实分钟计算；课间内独立事件会获得额外可读空间。只有窗口高度过小或额外时段过多时才纵向滚动；冲突很多时保留横向滚动以保证各项能单独点击。长标题会截断，悬停或点击可查看完整信息。
