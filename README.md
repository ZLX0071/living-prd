# Living PRD

把产品想法交付为**可交互、可迭代、可追溯**的活文档 PRD 工作区 —— 为 AI Coding Agent 设计的 Skill。

- **可交互**：每个功能模块都带可点击的网页原型、气泡标注和页面关系画布，读者直接"用"产品，而不是"读"文档
- **可迭代**：所有产物是本地 Markdown / HTML / JSON，随需求演进持续修改，不做一次性交付
- **可追溯**：门禁式作业流（G0–G5）加迭代记录，每一步决策、审核和修改都有据可查

## 这是什么

Living PRD 是一个遵循 [Agent Skills](https://agentskills.io/) 规范的 Skill，让 AI Agent 能够：

- 通过多轮对话**澄清产品想法**，逐步收敛为结构化 PRD
- 或者从**已有 Demo 代码**还原产品功能、规则和边界
- 生成包含**可交互网页原型**、**气泡标注**、**目录导航**和**页面关系画布**的完整 PRD 工作区
- 所有产物**本地可编辑**，支持实时预览和导出

> 适用于从粗糙想法、shaping 文档或 Coding Agent 产出的产品 Demo 代码新建或继续交互 PRD。纯静态文档不需要使用本 Skill。

## 核心特性

### 🧭 门禁式作业流

严格按 **G0 → G5** 六个门禁推进，每个门禁等待用户确认后才进入下一步：

| 门禁 | 内容 |
|------|------|
| **G0 产品定型** | 通过多轮对话或代码分析收敛产品定位、用户、场景和 MVP 范围 |
| **G1 板块计划** | 规划 PRD 模块的目标、边界、依赖和审核标准 |
| **G2 PRD 基础分析** | 交付产品定义、用户需求分析、用户故事与旅程、数据与北极星指标 |
| **G3 设计参考基线** | 确认视觉规范，建立组件与状态参考 |
| **G4 逐模块交付** | 逐个提交 PRD + 原型 + 标注，逐一审核 |
| **G5 全局收口** | 全量检查模块、页面、状态、标注和导出 |

先在定型摘要记录待审版本和决定，后续逐关追加到板块计划。退回时保留原因，规则变更后只重审受影响的交付物。生成文件或自动化通过不代表用户批准。

**验收和归档**。用 [验收与恢复流程](references/acceptance.md) 将已交付的文件、验收项、遗留问题、签收记录和工作区绑定。脚本支持 prepare、freeze、verify 和 restore。内部档案包含评审信息，不能当作对外材料。

**收到客户反馈**。离线网页中带版本和功能编号的公开标注可展开“反馈此项”。复制定位信息后通过原渠道反馈。产品经理在原版工作区副本运行 [二次交付命令](references/authoring-workflow.md#客户反馈与二次交付)，先预览影响再应用。新版首页展示公开变更说明，内部意见和工单号保留在本机。

**给外部读者**。完成 G5 后，在导出菜单选择“预览对外交付”。单个离线 HTML 汇总全部可见正式 PRD、静态原型截图和明确标为公开的标注。旧标注默认不公开，已解决的意见也不会自动公开。内部复制、下载和资料包保留完整讨论。下载前按[交付流程](references/authoring-workflow.md#对外交付)检查正文与截图。

**多人评审**。在“对照原型 → 页面标注 → 处理反馈”中回复、解决或重开。未关闭讨论会阻断最终交付。保存冲突时对照只读新版与草稿，合并后再保存。浏览器草稿不会自动跨会话恢复。交接前更新计划并核对[协作流程](references/authoring-workflow.md#协作评审与交接)。导出会包含署名和讨论内容。

**已有项目改需求**。在原工作区续做，先读决定和审核记录。按[版本迭代流程](references/authoring-workflow.md#版本迭代)登记受影响模块，用 `npm run validate -- --review` 查看本版待复核项。确认后再导出，核对文档、截图和标注的版本。旧工作区升级前先备份，不要重新初始化覆盖内容。

开发期间使用 `npm run validate`。G5 隐藏计划后再运行 `npm run validate -- --delivery`，检查定型摘要、计划、设计参考和正式模块的确认状态，以及业务原型是否存在。新建标注可关联当前文档的功能标题，例如 `### F-book-01 选择时段`。浏览器会提示目标丢失或编号不符，仍需逐项验证时长、权限和失败恢复等实际行为。

### 🎨 可视化底座

底座（Runtime）是一个本地 Web 应用，提供：

- **文档与原型同页对照**：约 2:1 布局，左侧原型、右侧审阅栏
- **全局画布**：基于页面关系自动分层布局，支持拖拽微调
- **气泡标注**：优先使用稳定 CSS 选择器锚定，支持坐标回退
- **分组目录**：正式 PRD / 产品研究与参考 / 作业过程三组分明
- **导出能力**：文档 + 原型截图 + 页面标注资料包；另可一键复制 / 下载**飞书、Notion 友好 Markdown**（Mermaid 折叠为节点说明、标注转为表格）

### 🔍 两种入口

| 入口 | 适用场景 | 特点 |
|------|---------|------|
| **想法 / Shaping** | 用户有粗糙需求或产品材料 | 通过对话逐步澄清，多轮问答收敛 |
| **Demo 代码** | 用户有可访问的产品 Demo 代码 | 从代码还原功能、规则、边界，区分"已实现事实"与"产品意图" |

## 版本亮点

- **数据与北极星指标**（第 4 个必交基础板块）：指标先于功能确认，验证器强制存在，避免功能交付与价值脱钩；模板覆盖指标树、护栏指标与虚荣指标反例
- **竞品分析（S0）**：作为定型依据前置，结论强制回写定位与 MVP 范围，不作为独立交付漂移
- **飞书 / Notion 导出**：本地转换 + 一键复制/下载，不做 API 集成，协作文档直接粘贴可用
- **完整落地样例**：随仓库流程产出的「AI 面试陪练」工作区——18 个模块、7 页可交互原型、14 条可追溯标注，源文件见 [examples/ai-interview-coach/](examples/ai-interview-coach/)（截图见下方）

## 快速开始

**在线 Demo**：[https://zlx0071.github.io/living-prd/](https://zlx0071.github.io/living-prd/) —— 无需安装。选择「体验交互原型」或「先读岗位准备 PRD」。七页原型均可通过「查看文档」阅读对应模块，按 Esc 或「返回原型」继续填写。首页的工作区预览为截图，保存、标注与导出需要启动本地服务。

### 本地体验

从仓库根目录启动静态演示，打开 http://127.0.0.1:49372/ 。原型使用 ES 模块，请通过 HTTP 访问。

```bash
python3 -m http.server 49372 --bind 127.0.0.1
```

如需编辑、标注和导出，在另一个终端运行以下命令，再打开 http://127.0.0.1:4173/ 。建议使用 Node.js 22 或 24，只打开可信的本地工作区。

```bash
cd examples/ai-interview-coach
npm ci
npm run validate
npm run dev
```

演示使用预设题目、固定报告和本地计时。岗位描述与作答留在当前页面，刷新后重置。编辑器和画布会写入工作区文件，试改前可复制示例目录。完整测试方法见 [REVIEW.md](REVIEW.md)。

### 安装 Skill

需要 Python 3.10+、Node.js 22 或 24 和 npm。在准备使用 Skill 的项目根目录运行以下命令，按提示选择 Agent 和安装范围。

```bash
npx skills add ZLX0071/living-prd
```

以 Codex 为例，选择项目级安装后确认存在 `.agents/skills/living-prd/SKILL.md`、`scripts/` 和 `assets/runtime/`。在该项目里新开会话使用 Skill。全局安装可追加 `-g`，脚本路径以安装器输出为准。

如需试用尚未发布的本地版本，在**另一个空目录**运行以下命令，将路径替换为包含 SKILL.md 的仓库根目录。仅克隆仓库不会注册 Skill。

```bash
npx skills add "/path/to/living-prd" -a codex --copy
```

### 对 AI Agent 说

**从想法开始：**

> "用 living-prd 帮我把这个产品想法做成活文档 PRD 工作区：[你的产品描述]"

**从 Demo 代码开始：**

> "用 living-prd 从这个 Demo 代码还原产品 PRD：[代码目录路径]"

在已安装 Skill 的项目中也可手动初始化。把 `./demo` 换成源码目录，工作区放在源码之外。

```bash
python3 .agents/skills/living-prd/scripts/init_living_prd.py --source-mode demo --source-path ./demo --root ./review-workspace --name 初选 --type Web
```

初始化只生成模板。Agent 需先还原实现事实，再请你确认哪些行为应保留或修改。新 Demo 的 G5 校验会追踪代码证据、产品决定、设计来源和功能条目。已有独立规范时追加 `--design-source` 和规范位置。详见[代码还原与行号复核](references/code-demo-intake.md)。

### 工作区初始化与底座

可以让 Agent 按上面的提示开始。若想先手动试用，在项目级安装的 Codex 项目根目录执行以下命令。初始化脚本输出实际目录，重跑只补缺失文件。

```bash
python3 .agents/skills/living-prd/scripts/init_living_prd.py --name "试用笔记" --type Web
cd 试用笔记-workspace
npm install
npm run validate
npm run dev
```

打开终端显示的地址。服务默认使用 http://127.0.0.1:4173/ ，需保持终端运行。若端口已占用，在 macOS 或 Linux 上可用 `PORT=4174 npm run dev`。结束时按 Ctrl+C。

1. **编辑文档**。初始工作区包含四个基础 PRD 模板。点击「编辑源文件」，修改正文并保存，关闭编辑器检查预览。
2. **练习标注**。基础 PRD 尚未绑定原型，点击「试用组件原型」会切换到 R2「组件与状态」。点击「添加标注」，在原型上选点，填写标题和说明后保存。刷新后再次打开该页，点击「显示标注」核对气泡。
3. **导出当前模块**。资料包写入工作区 `exports/` 下的独立目录，Markdown 在每张截图下列出对应标注。选择下载则由浏览器保存单个 Markdown 文件，包含标注表，不含截图。要导出第一步的正文，请先切回对应模块。没有原型的模块只导出文档。

## 示例截图

以下截图来自「AI 面试陪练」工作区（用本 Skill 完整走完 G0–G5 的真实产出，[工作区源文件](examples/ai-interview-coach/living-prd.json) 一并随仓库提供）。

### 底座 · 文档阅读视图

默认打开第一个正式 PRD 模块，支持 Markdown 渲染和 Mermaid 图表。

![文档阅读视图](docs/images/01-document-view.png)

### 底座 · 原型对照模式

约 2:1 布局，左侧原型、右侧审阅栏，可切换文档与页面标注。

![原型对照模式](docs/images/05-prototype-compare.png)

### 底座 · 全局页面关系画布

基于页面关系自动分层布局，展示页面跳转与触发条件，支持拖拽微调。

![全局画布](docs/images/08-global-canvas.png)

### 原型 · 岗位准备

![岗位准备](docs/images/prototype-prep-home.png)

### 原型 · 模拟面试（追问机制）

![模拟面试](docs/images/prototype-interview-session.png)

### 原型 · 练习报告

![练习报告](docs/images/prototype-report-detail.png)

## 工作区结构

另有[出片 v2.2 暂存示例](examples/shortlist/README.md)，可单独体验个人设备授权、刷新恢复和过期清理。

```
<workspace>/
├── living-prd.json           # 唯一索引，管理模块、页面、关系和坐标
├── shaping/                   # 产品定型文档（S0–S7）
│   ├── 00-code-evidence.md   # Demo 代码入口专属
│   ├── 00-competitive-analysis.md  # 竞品分析（S0）
│   ├── 00-intake.md
│   ├── 01-product-shaping.md
│   ├── 02-jtbd.md
│   ├── 03-scope.md
│   ├── 04-pages-and-flows.md
│   ├── 05-open-questions.md
│   └── 06-shaped-brief.md
├── prd/                       # 正式 PRD 模块（01–N）
│   ├── 00-plan.md            # 过程产物，最终交付前隐藏
│   ├── 01-product-definition.md
│   ├── 02-users-and-needs.md
│   ├── 03-user-stories-and-journey.md
│   ├── 04-metrics-and-north-star.md
│   └── ...功能模块
├── reference/                 # 设计参考（R1–R2）
│   ├── DESIGN.md
│   └── components-and-states.md
├── annotations/               # 页面标注 JSON
├── prototypes/                # 原型 HTML
│   ├── shared/               # 共享样式和组件
│   └── pages/                # 原型页面
├── runtime/                   # 底座实现（通常不修改）
└── exports/                   # 导出产物
```

## Skill 仓库结构

```
living-prd/
├── SKILL.md                  # Skill 指令（Agent 入口）
├── README.md                 # 本文件
├── AGENTS.md                 # 仓库维护规范
├── ITERATION_LOG.md          # 版本迭代记录
├── LICENSE                   # MIT 许可
├── agents/
│   └── openai.yaml           # OpenAI Agent 配置
├── references/               # 参考规范
│   ├── authoring-workflow.md
│   ├── content-contract.md
│   ├── product-shaping.md
│   ├── code-demo-intake.md
│   └── visual-system.md
├── scripts/
│   └── init_living_prd.py    # 工作区初始化脚本
├── docs/images/              # 示例截图
└── assets/
    └── runtime/              # 底座模板
```

## 数据契约

- `living-prd.json` 是唯一索引，管理模块、页面、设备尺寸和关系
- 每个原型页是独立 HTML，共享 `prototypes/shared/` 中的样式和组件
- 标注按页面独立保存为 JSON，优先使用稳定 CSS 选择器锚定
- 模块使用 `kind` 区分信息层级：`prd`（正式交付）、`shaping`（定型依据）、`reference`（设计参考）、`process`（可隐藏过程产物）

## 视觉规范

默认使用简洁单色规范（近白画布、近黑文字、发丝边框），详见 [visual-system.md](references/visual-system.md)。用户可提供自己的品牌/设计规范覆盖默认方案。

## 版本记录

当前版本 **v1.1.0**。新增移动端目录和上下对照、编辑冲突提示、可操作的面试演示，补齐初始化与导出校验。


详见 [ITERATION_LOG.md](ITERATION_LOG.md)。

## 许可

MIT。基于开源项目 [interaction-prd](https://github.com/comeonzhj/interaction-prd)（MIT）二次开发而来，版权声明见 [LICENSE](LICENSE)。

## 对外预检

新版工作区在根目录运行 `npm run validate -- --recipient`，完成 G5 校验后按浏览器预览的公开范围检查正文、标注和摘要。旧项目仍须显式运行 `npm run validate -- --delivery`，旧版可能忽略新参数。预检不生成截图，最终要在导出窗口逐页查看。离线网页可勾选“原尺寸查看”，在截图内滚动阅读细节，取消后恢复适合页面的宽度。详见[对外交付流程](references/authoring-workflow.md#对外交付)。

## 仓库维护与本地打包


在仓库根运行 `python3 tests/release.py ../living-prd-local.zip`。需要 Git、Python 3.9+、Node、npm、Chrome、可被 Node 解析的 Playwright 和已缓存的 npm 依赖。新文件先加入 Git 索引。脚本复制已跟踪文件的当前内容，在临时目录构建 Skill，解压后验证两种入口、首次使用、选片与子路径站点。只在测试通过且源文件保持一致后写入新 ZIP，已有路径会拒绝覆盖。缺少离线依赖时会报错。包内含 Skill、参考资料、模板和工具，示例和测试留在仓库。

维护者可从可信工作区执行 `node <仓库目录>/tests/next_review.mjs` 查看待复核的阶段。该工具只读，维护流程见 AGENTS.md。项目维护侧的自动验收不会改变 Skill 使用者的审核权限。

### 跨浏览器验收

默认使用本机 Chrome。可重复传入 `--browser`，例如 `python3 tests/release.py ../living-prd-mobile.zip --browser chrome --browser webkit`。支持 chrome、webkit、firefox，需预先安装与 Playwright 匹配的浏览器。任一指定引擎启动或验收失败均不生成新包。单独复测时可用 `TEST_BROWSER=webkit node tests/first-use.cjs`。

浏览器测试覆盖 320、390、1440 宽度及 568×320 横屏。窄屏启用触控，Chrome 与 WebKit 额外启用移动视口。Firefox 使用触控桌面视口。模拟不能覆盖真机软键盘、安全区域或操作系统的下载提示。WebKit 测试结果和 Safari 实机检查分开记录。

面向 main 的 PR、main 更新和手动触发均可运行 [自动验收](.github/workflows/acceptance.yml)。它先准备依赖，再用 Chrome、WebKit 和 Firefox 运行同一套打包检查。验收会用独立浏览器上下文打开刚下载的 HTML，拦截联网请求并核对目录、截图、标注和返回路径。全部通过后，Actions 保留安装包、SHA256SUMS 和受测提交号 7 天。下载并解开外层附件，校验内层 living-prd.zip 后使用。此流程不会合并、部署或代替产品评审。
