# TodoList 里程碑记录

## 2026-05-31 — 项目初始化 v1.0
- **提交哈希**：51c561a
- **完成功能**：
  - 项目脚手架搭建（Electron + Jest）
  - 数据存储层（JSON本地持久化，任务/总结CRUD）
  - 日历组件（月视图，日期导航，任务状态指示点）
  - 任务列表组件（添加/完成切换/删除，统计栏）
  - 每周总结组件（周一自动生成，隐藏/历史查看）
  - 小清新UI风格（浅绿主题，圆角卡片，清晰排版）
  - 完整单元测试（4套件42用例，全部通过）

## 2026-05-31 — 打包配置
- **提交哈希**：60ed318
- **完成功能**：
  - electron-builder 打包配置
  - 生成 portable 单文件 exe (87MB)
  - 支持免安装、离线运行

## 2026-05-31 — 自定义背景图功能
- **提交哈希**：f7c361b
- **完成功能**：
  - 支持选取PC图片作为程序背景（🖼️按钮）
  - 透视显示，12%不透明度，不影响文字阅读
  - 面板/卡片半透明底色，层次分明
  - 一键重置背景（↺按钮）
  - 背景以base64持久化存储
  - 新增 background.test.js (14个用例)
  - 全量测试：5套件56用例全部通过

## 2026-05-31 — 背景图增强 + Bug修复
- **提交哈希**：fdc78d5
- **完成功能**：
  - 图片裁剪选框（8向拖拽缩放，自由选取区域）
  - 透明度滑块（5%-60%可调，默认22%）
  - 修复 toISOString 时区偏移问题（日历绿色圈/日期显示正确）
  - 过去日期禁用编辑（仅查看，不显示添加框）
  - 周总结改为周五16:00触发，标题改为"周工作总结"
  - 全量测试：5套件65用例全部通过

## 2026-06-01 — 背景透明化 + 周级锁定 + 空状态文案
- **提交哈希**：0e7e922
- **完成功能**：
  - 背景图后面板完全透明，文字白色阴影保证可读
  - 编辑权限改为本周内可编辑（防改系统时间作弊）
  - 过去日期空状态："那天还没有计划，从今天开始制定计划吧"
  - 全量测试：5套件72用例全部通过

## 2026-06-01 — 桌面悬浮小窗口
- **提交哈希**：37bae9c
- **完成功能**：
  - 最小化→屏幕右侧半透明悬浮小窗，仅展示今日任务
  - hover增强/离开弱化，不遮挡背后程序
  - 双击恢复主窗口，单点无反应
  - 拖拽移动，毛玻璃效果
  - 全量测试：6套件82用例全部通过

## 2026-06-01 — 任务优先级 + 三态空文案
- **提交哈希**：3b1a0d8
- **完成功能**：
  - 任务支持 P0(红)/P1(橙)/P2(灰) 优先级选择，默认P2
  - 列表按优先级排序(P0→P1→P2)，同优先级按创建时间
  - 小窗同步展示优先级色标
  - 三态空文案：过去/本周B类/未来超出一周
  - 全量测试：6套件89用例全部通过

## 2026-06-01 — README 文档
- **提交哈希**：d44e22b
- **完成功能**：
  - 完善 README：平台、功能特性、开发指南

## 2026-06-01 — 裁剪框居中修复
- **提交哈希**：d73af5b
- **完成功能**：
  - 修复裁剪框图片只在左侧加载、右侧灰色的问题
  - 图像居中显示，cropBox 坐标改为基于 Canvas 计算

## 2026-06-01 — 任务进度条 + 未完成任务自动迁移
- **提交哈希**：278236b
- **完成功能**：
  - 任务从二元(完成/未完成)改为进度百分比(0-100%)
  - 进度条颜色：100%=深绿, 60%+=浅绿, 30%+=黄, 10%+=橙, 0%+=浅蓝
  - 点击圆圈快速切换 0%↔100%
  - 拖拽进度条设置任意比例（10%步进）
  - 每天都8:00后，昨天未完成（进度<100%）任务自动复制到今天
  - 自动迁移保持原优先级和进度，不重复迁移
  - 兼容旧版completed字段
  - 小窗同步显示进度百分比
  - 全量测试：6套件95用例全部通过

## 2026-06-01 — 进度条拖拽实时更新
- **提交哈希**：70f303d
- **完成功能**：
  - 拖拽进度条时进度条、数字、颜色实时同步变化
  - 10% 为步进单位（0/10/20/.../100）
  - 松手才保存到存储

## 2026-06-01 — 错别字修复 + 低进度配色优化
- **提交哈希**：b1f777e
- **完成功能**：
  - 修复错别字：「指定」→「制定」（暂时只支持制定一周内的计划）
  - 低进度配色优化：10-29%=橙色(#FF9800), 0-9%=浅蓝(#81D4FA)
  - 进度条底色加深，空进度也能清晰可见
  - 全量测试：6套件95用例全部通过

## 2026-06-01 — README 重写
- **提交哈希**：e1c3a5a
- **完成功能**：
  - 重新组织结构，分类展示所有功能
  - 新增进度条、自动迁移、裁剪、悬浮窗等功能说明

## 2026-06-01 — 代码审计
- **提交哈希**：4ca305e
- **完成功能**：
  - 修复 summary.js toggleHistoryBtn 事件监听器重复绑定
  - 修复 mini.js setInterval 无清理
  - 修复 refreshCalendarData 仍用 completed 而非 progress
  - 全量测试：6套件95用例全部通过

## 2026-06-01 — 测试补充 + 真实Bug修复
- **提交哈希**：865bb15
- **完成功能**：
  - 补充17个测试：跨月跨年(4)、闰年2月(4)、progress混用(3)、非法输入(4)、大任务量(3)
  - 测试发现并修复 real Bug: calendar.js 12月跨年不进位、store.js setProgress(NaN)写入NaN
  - 全量测试：6套件113用例全部通过

## 2026-06-01 — 小窗体验优化 + 补充测试
- **提交哈希**：884ac5e
- **完成功能**：
  - 小窗进度颜色与大窗保持一致（深浅绿/黄/橙/浅蓝五色）
  - 小窗进度字体从 8px 加大到 11px
  - 大窗修改进度后切到小窗立即刷新，不再等 10 秒
  - 补充 17 个测试用例（跨月跨年/闰年/progress混用/非法输入/大任务量）
  - 测试发现并修复 2 个真实 Bug：12月跨年不进位、setProgress(NaN)写入 NaN
  - Jest 改为 --runInBand 解决临时文件并行竞争
  - 全量测试：6套件113用例全部通过

## 2026-06-02 — 合并 main 分支
- **提交哈希**：8d7d49d
- **完成功能**：
  - 合并任务编辑功能（点击标题弹出编辑卡片）
  - 合并托盘图标 + 桌面小浮窗 + 单实例锁
  - 全量测试：7套件140用例全部通过

## 2026-06-02 — 任务完成详情
- **提交哈希**：43a1862
- **完成功能**：
  - 五字段结构化填写：📝完成情况/📦产出交付/🚧遇到的问题/🔜后续跟进/💬自由备注
  - 点击📋按钮展开/折叠详情卡片，失焦自动保存
  - 编辑弹窗卡片 + 复制去emoji
  - 修复导出/编辑弹窗遮罩残留导致输入框无法点击
  - 全量测试：7套件151用例全部通过

## 2026-06-02 — 导出日报/周报
- **提交哈希**：b653e04
- **完成功能**：
  - 一键导出今日进展为邮件风格HTML报告（任务序号+详细字段）
  - 一键导出本周周报（卡片式布局，每天一张卡片，每行两列）
  - 复制文本无emoji，纯文本+标签
  - 全量测试：7套件160用例全部通过

## 2026-06-02 — 打包优化 + 图标 + 版本号
- **提交哈希**：4d75647
- **完成功能**：
  - NSIS 安装包（安装后秒开，解决 portable 每次解压耗时问题）
  - 自定义程序图标（使用 sharp 从设计 PNG 生成标准 ICO）
  - rcedit 手动嵌入图标到 exe（绕过网络无法下载 winCodeSign 问题）
  - 左下角显示版本号 v1.0.0
  - 点✕关闭时托盘提示 toast（700ms 隐藏延迟）
  - 全量测试：7套件160用例全部通过

## 2026-06-02 — 第3轮修复：深度资源释放与健壮性
- **提交哈希**：b48059f
- **完成功能**：
  - LLM HTTP 响应体加 25MB 上限，防止恶意/异常服务器耗尽内存
  - LLM request 用 Buffer.concat 替代字符串拼接，更高效且支持二进制
  - LLM `settled` 守卫升级为 `settledResolve/settledReject`，避免双重 resolve/reject
  - 迁移调度器在日期跨天后自动重置 `_migratedToday` 标志（处理系统时钟变化/跨天）
  - 迁移调度器传入 `now` 给 store，避免两次 `new Date()` 之间的时钟漂移
  - mini:getBounds 加 Number.isFinite 防御性校验
  - mini:setBounds 加完整输入验证（NaN/对象类型/尺寸范围），防止异常数据
  - renderer 的 LLM 测试按钮防重入（点击中再次点击忽略）
  - renderer 的 LLM 测试结果重置 timer 跟踪到 `_resetTimer`，cleanup 释放
  - 测试基础设施：mock `__mocks__/electron.js` 支持 per-suite 子目录
  - 测试基础设施：3 个 store 类测试用独立子目录（store-test/bg-test/llm-test），支持并行运行
  - 全量测试：8套件224用例全部通过（并行模式）

## 2026-06-03 — macOS 跨平台适配 v2.0
- **提交哈希**：17a5d9f
- **完成功能**：
  - **打包配置**：新增 macOS DMG/ZIP 构建目标，支持 x64 + arm64 双架构
  - **打包配置**：新增 `build:mac` / `build:mac:arm64` / `build:mac:x64` / `build:all` 脚本
  - **打包配置**：asar 打包启用，DMG 安装界面配置（拖拽到 Applications）
  - **平台检测**：main.js 新增 IS_MAC / IS_WIN 常量，所有平台特定逻辑分支化
  - **迷你窗口**：平台适配窗口层级（Windows: screen-saver, macOS: floating）
  - **迷你窗口**：每30秒周期性重断言置顶，防止其他应用抢占层级
  - **迷你窗口**：macOS 透明窗口 backgroundColor 显式设置为透明
  - **Dock 行为**：macOS 点击 Dock 图标恢复/重建主窗口
  - **应用菜单**：macOS 原生菜单栏（Cmd+Q 退出、Cmd+C/V 复制粘贴等标准快捷键）
  - **退出清理**：macOS will-quit 事件额外清理定时器
  - **报告路径**：改用 `app.isPackaged` 替代字符串匹配检测开发/打包模式
  - **任务继承**：双轨调度器——每分钟轮询 + 精确 8:00:30 定时器，确保后台不遗漏
  - **任务继承**：迁移函数拆分为 `_performMigration()` 和 `_scheduleNext8amCheck()`，逻辑清晰
  - **图标系统**：新增 make-icons.js 生成 512x512 PNG 供 macOS electron-builder 使用
  - **图标系统**：set-icon.js 自动检测平台，macOS 跳过 rcedit（由 electron-builder 处理）
  - 全量测试：8套件237用例全部通过

## 2026-06-03 — 15轮代码走读完成
- **提交哈希**：4f4fa31 → 85a3c1e → 7df4cc3 → 90cdc43 → f54af99
- **走读范围**：全量代码 9 个源文件，5 轮并行审查 × 3 组 = 15 轮
- **发现问题**：55 个（P1: 19, P2: 36, P0: 0）
- **完成功能**：
  - **资源释放**：_closeHideTimer 4 路径清除、textara 重渲染前自动保存、复制计时器 Set 追踪
  - **资源释放**：IPC 监听器页面重载清理、托盘退出销毁、mini 窗口拖拽 pointer capture 修复
  - **资源释放**：before-quit 完整链路(timer+interval+tray)、_cleanupRenderer 重入守卫
  - **任务继承**：_loadPromise 序列化改队列化(最新参数胜出)、_editingId 延迟到 save 完成清空
  - **任务继承**：_migratedToday 设置时机修正、启动迁移 try/catch、迁移错误日志
  - **小窗层级**：lostpointercapture 坐标修正(0,0→dragSX/SY)、topmostInterval 析构清理
  - **数据安全**：store Array.isArray 替代 falsy、_save 移除 TOCTOU、getSummaries 副本
  - **数据安全**：safeParseJSON 全局替代裸 JSON.parse、导出 HTML 注入防护
  - **跨平台**：报告路径改用 userData(防 macOS .app bundle EACCES)、macOS Dock 图标
  - **跨平台**：macOS 原生菜单栏、activate 窗口重建、will-quit 冗余清理移除
  - **构建链**：electron-winstaller 依赖补充、CSP 移除 file: 协议
  - **错误处理**：init() catch、llmTest try/catch、分析按钮 try/catch、shell.openPath catch
  - **错误处理**：mini.js loadTasks 错误边界、_checkAndMigrate 错误日志、_safeJSON 响应预览
  - **代码质量**：llm opts 默认值、Anthropic 模型默认值修正、currentWeek 动态计算
  - **代码质量**：summary init() 重复 _bindEvents 移除、historyContainer 隐藏清空
  - **终极评级**：资源释放 5/5 | 跨平台 5/5 | 错误处理 4/5 | 打包 4/5 | 迁移 5/5 | 小窗 5/5 | 测试 4/5
  - 全量测试：8套件237用例全部通过，零 P0/P1 残留

## 2026-06-03 — 第16-20轮联动审查 + macOS 个人使用适配
- **提交哈希**：a590584
- **走读范围**：5轮模块联动专项审查（IPC 通道完整性 / 数据流一致性 / 生命周期同步 / 事件回调链 / 错误传播链）
- **发现问题**：25 个（P1: 17, P2: 8, P0: 0）
- **完成功能**：
  - **重大修复**：tasks.js details JSON 字符串未解析 Bug——所有已保存任务明细在重新加载后显示为空，用户保存会覆盖全部明细（数据丢失）
  - **死代码清理**：summaries:getLatest / summaries:add 双端删除（main.js handler + preload.js API + store 内部方法保留供内部使用）
  - **竞态修复**：minimize 事件清除 _closeHideTimer 防关闭-最小化双重 hide
  - **竞态修复**：second-instance / macOS activate 增加 miniWindow 隐藏 + isDestroyed 检查
  - **错误处理**：_startEdit save 增加 catch 块防静默失败，_editingId 在 finally 中兜底清空
  - **错误处理**：预加载添加 IPC invoke 超时包装器（10s），防主进程崩溃导致渲染进程永久冻结
  - **优化**：移除 init() 中冗余的 taskManager.load()（selectDate 已通过回调触发加载）
  - **构建配置**：hardenedRuntime 改为 false（个人使用无需公证）
  - 全量测试：8套件237用例全部通过

## 2026-06-04 — 第7轮走读：长期运行BUG修复(跨天/跨月/跨年/资源泄露)
- **提交哈希**：d6622da
- **完成功能**：
  - **跨天BUG修复**：renderer.js today 变量改为动态 todayLocalStr() 调用，修复跨天后导出/空状态/迁移回调使用过期日期
  - **跨天BUG修复**：calendar.js render() 中使用 todayLocalStr() 替代 this.today，修复跨天后日历高亮错位
  - **资源泄露修复**：store.js 新增 _cleanOrphanFiles()，启动时清理孤儿 .tmp.<PID> 文件，仅保留最近 5 个 .corrupt.*.bak
  - **资源泄露修复**：renderer.js 新增 _isExporting 导出互斥锁，防止并发导出时进度条 _selfHideTimer 被覆盖泄漏
  - **资源泄露修复**：llm.js res error handler 中增加 req.destroy() 调用，防止 socket 泄漏
  - **资源泄露修复**：main.js _performMigration 包裹 try-catch，失败时不设置 _migratedToday 确保下次轮询重试
  - **资源泄露修复**：mini.js async IIFE 中检查 _isCleaningUp 标志，防止 unload 后创建多余定时器
  - **死代码清理**：删除 renderer.js 中无调用者 nextSunday() 函数
  - 5 轮全量代码走读审计（跨天/跨月/跨年/资源泄露 4 个维度），共确认 17 个问题，修复 15 个
  - 全量测试：8套件237用例全部通过

## 2026-06-04 — LLM分析按钮修复 + 诊断日志
- **提交哈希**：0cb8a29 / 779633b
- **完成功能**：
  - **BUG修复**：DeepSeek v4 API 默认启用 thinking 模式，响应 content[0] 为 thinking 块（无 .text 字段），导致 `chatAnthropic` 取 `content[0].text` 为 undefined → 抛出 "Empty response from LLM"
  - 请求中添加 `thinking: { type: 'disabled' }` 禁用思考模式
  - 响应解析改用 `find(c => c.type === 'text')` 安全查找 text 块
  - main.js `llm:generate` handler 添加请求参数和错误详情诊断日志
  - renderer.js 错误路径添加 `console.error` 日志
  - 全量测试：8套件237用例全部通过
