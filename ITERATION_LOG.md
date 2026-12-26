# Living PRD Skill 迭代记录

> 本仓库 fork 自 [comeonzhj/interaction-prd](https://github.com/comeonzhj/interaction-prd)（MIT）。v0.1.0–v0.8.0 为上游版本的决策记录，原样保留以追溯设计来源；v0.9.0 起为本仓库独立迭代。

## v1.1.0 多人评审与交接 · 2026-12-26

- 问题。出片 v2.0 演练中，手动编辑冲突只能重载，初次打开的原型未感知 Agent 改动，意见历史和阶段确认缺乏独立的恢复依据。
- 决定。Skill、审核规范与计划模板补入交接记录。底座和示例同步支持比对磁盘新版、手动合并与重复冲突检查、标注回复/解决/重开、页面审核状态、G5 待处理反馈检查、三种导出保留讨论。明确署名与讨论随材料导出。
- 验证。出片独立副本三轮交接，两个浏览器上下文并发评审，重启服务后恢复。12 项 Python、13 项 Node、390/1440 浏览器回归、四视口原型复测与八模块导出通过。详见 REVIEW.md。
- 兼容。保留 schemaVersion 1，feedback 可选。历史说明标注无需批量关闭。升级前备份和比对本地改动，同时同步 runtime/public 和 runtime/server 后重启、刷新。旧工作区不自动改写。草稿未保存前不能跨会话恢复，署名不验证身份；不带 expectedContent 的旧 API 调用和直接文件写入没有并发保护。

## v1.1.0 已交付项目迭代 · 2026-12-26

- 问题。出片从可选 1–3 张变为新订单必须 2 张。续做时原有 approved 无法区分新旧版本，生成截图期间文件变化也可能导致导出混版。
- 决定。补充 Skill、作业流程、内容契约、计划模板和 README。明确保留基线、分析影响、按最早受影响阶段退回和逐项重新确认。底座与示例同步增加可选 product.revision、模块 reviewedDigest、--review 和 G5 复核。复制、下载与资料包标注版本、模拟状态和审核结论，检查导出期间的变动。
- 验证。12 项 Python、12 项 Node、两组浏览器回归及出片 v2.0 重放通过，覆盖修改标注、内容、关系、版本、模拟标记和导出并发冲突。详见 REVIEW.md。
- 兼容。schemaVersion 1，无 revision 沿用原检查。既有工作区不自动迁移。需要升级时先备份并比对定制项，同时同步 runtime/public 与 runtime/server，重启服务并刷新页面。版本化资料包请求需先获取 token。影响范围需人工判断，旧确认必须核对历史，不能自动补签。

## v1.1.0 Demo 还原复测 · 2026-12-26

- 问题。代码中硬编码的数量、模拟成功提示和一次性样式可能被写成产品目标。旧交付检查允许把空证据模板标记通过。来源路径还会因启动位置变化而失效。
- 决定。Skill、生成脚本、参考说明、底座和示例同步区分代码观察、用户裁决、设计来源和功能依据。新 Demo 以工作区为基准保存路径，可显式选择源码检查行号。默认不读取外部文件。
- 兼容。保留 schemaVersion 1，新 Demo 启用 evidenceVersion 1。旧 Demo 仅做基础交付检查，不自动改写旧路径或覆盖文稿。升级时同时同步 runtime/server 和 runtime/public，人工确认源路径、补齐编号后再启用新校验。
- 验证。出片样本走完 G0–G5，含一次退回。12 项 Python、11 项 Node、两套浏览器回归及独立样本回放通过。详见 REVIEW.md。

## v1.1.0 G0–G5 演练 · 2026-12-26

- 一句话需求演练发现定型稿写入时机矛盾、退回与续做依据不清、失效锚点静默回退、画布固定桌面尺寸和往返连线重叠。同步修订 Skill、Agent 提示、定型与规划模板、参考规范、底座和示例。
- 每轮聚焦 1–3 个未知的关键决定。先展示待审版本，按实际回复追加结论，区分模拟与真实用户批准。增加可选 --delivery，要求关键确认状态、计划隐藏、正式功能原型。新增可选 requirementId，校验与导出检查所属 PRD，浏览器核对实际目标。保留 schemaVersion 1 和不带编号的旧标注。
- 旧工作区只补缺，不自动改写或补签。升级前备份，成组迁移 runtime/public 和 runtime/server（含 trace.mjs）。历史项目按真实记录核实状态，日常继续使用普通 validate。验证包括新预约项目、旧面试示例、两种宽度、错误注入及 16 项测试，详见 REVIEW.md。

## v1.1.0 首次使用复测 · 2026-12-26

- 从本地仓库安装 Skill 后生成工作区。首屏提示对照却没有原型，取消说明仍会保存一条标注，资料包遗漏标注；初始计划也漏掉第四个基础模块。补齐安装说明、模板预检和 G2 计划，首屏可切换到 R2 练习。标注改为一次提交的表单，保存失败保留草稿。两种导出共用标注表，纯文档不再带空截图标题，服务端拒绝过程产物导出。
- 同步 Skill、参考规范、生成模板和示例运行时。新建工作区保持 schemaVersion 1。已有工作区初始化只补缺，不自动替换。升级前备份，成组对比并迁移 runtime/public 与 runtime/server，尤其注意服务端依赖同版 export-markdown.mjs。保留用户自定义文档与标注，按需手工补齐计划。
- 已验证本地 CLI 隔离安装、临时生成、Chrome 两种宽度真实写入及刷新、截图和 Markdown 导出。Python 9 项、Node 4 项、Skill 与三套工作区校验通过，详见 REVIEW.md。

## v1.1.0 访客路径复测 · 2026-12-26

访客从演示页只能返回目录，无法对照正文，也容易把工作区截图当成在线编辑器。首页分列交互、阅读和本地编辑入口。七个独立原型使用清单定位文档，以只读弹窗保留当前输入。增加 .nojekyll 保留静态 Markdown 路径。沿用原图入口、原型 URL 和内嵌审阅栏，无需迁移旧工作区。根路径与项目子路径均通过两种 Chrome 视口回归，另在副本验证保存与导出，见 REVIEW.md。

## v1.1.0 合入前复核 · 2026-12-26

本地工作区允许编辑文件，需限制浏览器访问来源。同步调整模板及示例服务，限定当前端口的 localhost 或 127.0.0.1，拒绝其他来源请求和跨站 API 访问。页面仅可同源嵌入。验证方式包括 Node API 来源测试、实际浏览器交互与临时工作区校验。现有工作区不自动替换，备份后可对照新版 runtime/server/server.mjs 更新，反向代理和自定义域名不受支持。

## v1.1.0 — 2026-12-26

### 用户问题与决定

- 手机打开工作区出现横向溢出，依赖悬停的目录难以操作。保留近白画布与黑白层级，桌面显示完整目录，窄屏按需打开目录并上下审阅。复用原型 iframe，缩放和切换标注保留输入。
- 初始化显式目录可能被忽略，重跑可能丢失 Demo 信息。优先显式路径，按原清单补缺，预检路径冲突。同步 Skill、Agent 提示和参考契约。
- 编辑切换会丢草稿，外部编辑可能被覆盖。新增放弃确认、可选 expectedContent、临时文件替换、标注与布局保存失败反馈。服务端校验页面归属、标注和路径，资料包先核对截图再分目录写入。
- 站点加入三视图预览。示例用本地预设题实现练习与错题重练，新增四条业务关系，修正循环流程布局，更新六张截图。

### 验证和兼容性

- Skill 快速校验、语法检查、Python 7 项、Node 4 项、想法与 Demo 新工作区及示例 validate、Chrome 两种宽度回归。启动和限制见 REVIEW.md。
- 保持 schemaVersion 1 和既有命令。新 Demo 必须指定存在的目录，保存相对路径。旧工作区不自动迁移，初始化只补缺。需升级时先备份，在副本中对比 runtime/ 与共享导航脚本并保留自定义内容，再验证引用、S0、标注与符号链接。旧清单如有不合规数据，需人工修正后再使用新版。

## v0.9.0 — 2026-10-02（fork 起点版本）

### 目标

- 从上游 v0.8.0 fork，建立本仓库的独立迭代线，品牌更名为 Living PRD。
- 规划本版本后续增量：数据与北极星指标模块、竞品分析模块、飞书/Notion 导出能力（随迭代逐个交付）。

### 关键决策

- 保留上游 ITERATION_LOG 全部历史决策记录（v0.1.0–v0.8.0），本仓库条目追加在同一文件，保证决策可追溯。
- 数据契约索引文件由 `interaction-prd.json` 更名为 `living-prd.json`，与品牌一致；`schemaVersion` 保持 `1`，字段结构不变，降低理解成本。
- 初始化脚本更名为 `scripts/init_living_prd.py`，行为不变：仅补齐缺失文件，不覆盖既有用户内容。
- 底座跨页导航 postMessage 类型由 `interaction-prd:navigate` 更名为 `living-prd:navigate`，iframe 收发两端（`prototypes/shared/components.js` 与 `runtime/public/app.js`）同步更新。
- 新增 LICENSE 文件，MIT 许可下同时列明上游原作者版权与本 fork 版权。

### 涉及范围

- SKILL.md、README.md、references/content-contract.md、agents/openai.yaml。
- scripts/init_living_prd.py、assets/runtime/package.json。
- runtime：server/lib.mjs（manifest 路径与可编辑集合）、server/server.mjs（启动横幅）、public/index.html（页面标题与品牌字样）、public/app.js（manifest 保存路径与导航消息类型）、prototypes/shared/components.js（导航消息类型）。

### 验证

- Skill quick validation：SKILL.md frontmatter 与 5 份 references 引用完整。
- JavaScript（node --check）与 Python（py_compile）语法检查全部通过。
- 临时初始化工作区执行 `npm run validate`：13 模块、2 页面、1 关系校验通过。
- 底座冒烟回归：首页、manifest API、文件 API 与 vendor 资源全部 200。

### 兼容性

- 上游旧工作区（含 `interaction-prd.json`）不会自动迁移：工作区发现与初始化器现在只识别 `living-prd.json`。迁移方式为将文件重命名为 `living-prd.json`，字段无变化。
- 初始化器"不覆盖既有文件"策略不变。
- docs/images 中的示例截图仍为上游 UI 录制，待后续在真实产品作业时重新截取。

## v0.10.0 — 2026-10-02

### 目标

- 让"成功指标"在功能模块启动前被确认：新增正式 PRD 基础板块"数据与北极星指标"。
- 让竞争环境进入定型依据：新增竞品分析 shaping 文档（S0）。

### 关键决策

- "数据与北极星指标"作为第 4 个必交基础板块（`prd/04-metrics-and-north-star.md`），在 G2 交付、G4 前确认：指标先于功能，避免功能交付与价值脱钩；`validate` 将其列入 requiredModules 强制存在。
- 指标板块要求区分北极星、输入指标树、护栏指标与虚荣指标反例，并落数据来源与埋点需求；无数据时写测量计划，不得虚构基线。
- "竞品分析"定为 shaping 类、`navNumber: "S0"`、`shaping/00-competitive-analysis.md`：它是定型依据而非面向最终读者的正式交付，编号置于 S1 之前体现"先研究、后定型"；结论必须回写 `01-product-shaping.md` 与 `03-scope.md`。
- 竞品模板以对比矩阵 + 差异化机会 + 可借鉴/应避免为主，不追求大而全的竞品百科。

### 涉及范围

- scripts/init_living_prd.py（shaping 模板与 manifest）、runtime/server/validate.mjs（requiredModules）、SKILL.md（G2）、references/authoring-workflow.md（G2/G5）、references/content-contract.md（目录树与不变条件）、references/product-shaping.md（推进方法/必问维度/通过标准）、README.md（工作区结构）、assets/runtime/prd/04-metrics-and-north-star.md（新增模板）。

### 验证

- Python/JavaScript 语法检查通过。
- 临时初始化工作区（idea 入口）执行 `npm run validate`：15 模块、2 页面、1 关系校验通过。
- 检查 demo 入口 manifest 中 C1、S0、S1–S7 的顺序与"产品研究与参考"分组展示预期。

### 兼容性

- 新增必交模块与 shaping 文件只影响新初始化的工作区；既有工作区按需自行补充 `prd/04-metrics-and-north-star.md` 与 `shaping/00-competitive-analysis.md`，否则 `validate` 报缺失。初始化器"不覆盖既有文件"策略不变。

## v1.0.0 — 2026-10-02

### 目标

- 标记首个正式版本：项目以 living-prd 为主体组织对外叙事，突出本仓库的能力增量与真实落地样例。

### 关键决策

- README 重写为产品优先结构：开头直接呈现 living-prd 的门禁流、底座能力与版本亮点；出处说明收拢到"许可"小节保留单行（满足 MIT 保留版权声明的义务），不再出现在正文叙事中。
- 示例截图全部替换为本仓库真实产出的实拍：底座文档视图 / 对照模式 / 全局画布，以及「AI 面试陪练」工作区的岗位准备、模拟面试、练习报告三页原型；删除上游时代的全部旧截图（其中部分仍显示旧品牌，已失真）。
- 版本号升至 v1.0.0：三大能力增量（北极星指标板块、竞品分析 S0、飞书/Notion 导出）与完整产品工作区均已验证，具备对外展示完成度。
- GitHub 仓库描述同步更新为产品描述。

### 涉及范围

- README.md（重写）、docs/images/（6 张新实拍，删除上游旧图）、ITERATION_LOG.md（本条目）、GitHub 仓库描述。

### 验证

- 全部截图来自运行中的底座与原型页实拍；README 图片引用逐一核对存在。
- `npm run validate` 在样例工作区通过（18 模块 / 7 页面 / 6 关系）。
- 提交并推送至 GitHub。

### 兼容性

- 无代码与数据契约变更；Skill 指令不变。

## v0.11.0 — 2026-10-02

### 目标

- 新增飞书 / Notion 友好 Markdown 导出，让 PRD 可以直接进入协作文档平台流转。

### 关键决策

- 不做 API 集成：飞书文档与 Notion 都原生粘贴/导入 Markdown，本地转换 + 复制/下载即可覆盖主流程，避免账号授权与凭证管理负担。
- 转换规则：Mermaid 代码块折叠为"节点流"说明（两个平台都不渲染 Mermaid，且保留可读的边列表）；页面标注与原型清单转为表格（气泡在协作文档中不可见）；导出头注明来源工作区与日期；表格内管道符转义、多行内容压平。
- 转换逻辑独立为 `runtime/public/export-markdown.mjs` 纯函数模块，不依赖浏览器 API，可用 Node 直接做 fixture 断言。
- 底座"导出"改为对话框，提供三个动作：资料包导出（原有）、复制飞书/Notion Markdown、下载 .md；剪贴板写入带 `execCommand` 降级。
- 该导出不替代截图资料包；SKILL.md 与 G5 检查单明确两者并存并分别抽查。

### 涉及范围

- runtime/public/export-markdown.mjs（新增）、public/index.html（导出对话框）、public/app.js（导出数据收集、复制/下载与对话框接线）、public/styles.css（对话框样式）、SKILL.md（运行与验证）、references/authoring-workflow.md（G5）、README.md（特性与版本）。

### 验证

- `node --check` 与 fixture 断言 9 项全部通过（Mermaid 折叠、无残留 mermaid 围栏、标注表格、坐标回退、管道转义、多行压平、原型附表、导出头、空标注分支）。
- 临时工作区 `npm run validate`：15 模块、2 页面、1 关系通过。
- 浏览器回归（IAB）：导出对话框正常打开并展示三个动作；"复制飞书 / Notion Markdown"点击后 toast 反馈正确；拦截 `clipboard.writeText` 验证复制内容为完整转换结果（导出头 + PRD 正文 + 标注附录，890 字符）。注：Playwright 高层定位点击在该环境下超时，回归通过 DOM click 事件完成，与真实点击走同一处理器。

### 兼容性

- 纯增量能力，不改数据契约；`/api/export` 资料包行为不变，旧工作区无需迁移。

## v0.8.0 — 2026-08-21

### 目标

- 增加从 Coding Agent 产出的产品 Demo 代码启动交互 PRD 的入口。
- 从关键代码恢复功能模块、业务规则、状态和边界，并让用户确认产品意图。
- 在没有独立设计规范时，从 Demo 样式还原 `DESIGN.md`。

### 关键决策

- 初始化器增加 `--source-mode demo`、`--source-path` 和 `--design-source`。
- Demo 模式生成 `C1 Demo 代码事实与规则`，所有重要结论区分“已实现事实 / 有证据推断 / 待确认 / 疑似技术偶然或缺陷”，并引用 `path:line`。
- 代码只作为实现证据，不直接等同于产品意图；代码还原审核通过后才进入正式 PRD。
- `R1 DESIGN` 成为两种入口共有的设计参考，组件与状态顺延为 `R2`。
- 用户提供独立设计规范时跳过代码样式反向提取；否则提取 tokens、布局、字体、资源和组件视觉，并区分观察事实与建议修订。
- 默认只读分析 Demo，不读取密钥/用户数据，不擅自安装依赖、运行未知脚本或修改产品代码。

### 涉及范围

- Skill 入口描述、Demo 代码审阅流程、产品定型门禁、视觉决策和设计参考门禁。
- 初始化 manifest、代码证据与 DESIGN 模板、数据契约、验证器和 UI 元数据。

### 验证

- 分别初始化 idea 与 demo 两种工作区并运行 `npm run validate`。
- 检查 `--design-source` 会登记用户规范并跳过反向提取模板。
- 浏览器检查 Demo 目录中的 `C1`、`S1–S7`、`R1`、`R2` 和 `00` 分组阅读行为。

### 兼容性

- 旧工作区缺少 `product.source`、`DESIGN.md` 和新版参考编号，需显式迁移；初始化器仍不覆盖既有内容。

## v0.7.0 — 2026-08-21

### 目标

- 将 shaping 全量展示在底座中。
- 将组件与状态从正式 PRD 移至产品研究与参考资料。
- 建立可持续的仓库版本管理。

### 关键决策

- 左侧目录分为“正式 PRD”“产品研究与参考”“作业过程”三组。
- 7 份 shaping 文件以 `S1–S7` 展示；组件与状态以 `R1` 展示，并继续支持原型、标注和导出资料包。
- 只有 `kind: prd` 的模块占用正式 PRD 的 `01...` 序号；`process` 不导出。
- 默认打开第一个正式 PRD，研究资料可直接编辑但不与正式交付混编。

### 涉及范围

- 初始化 manifest、运行时目录导航、导出状态、数据契约、验证器和作业门禁。
- 组件与状态文档迁移到 `reference/components-and-states.md`。

### 验证

- Skill quick validation。
- JavaScript/Python 语法检查。
- 临时工作区初始化与 `npm run validate`。
- 浏览器检查分组目录、默认模块、资料原型、过程产物隐藏与刷新持久化。

### 兼容性

- 初始化器坚持“不覆盖既有文件”；旧工作区不会自动获得新导航和 manifest 分组，需要显式迁移或新建工作区。

## v0.6.0 — 2026-08-21

- 将 PRD 板块计划固定为 `00` 过程产物，增加可隐藏/恢复及状态持久化。
- 强制正式交付产品定义、用户与需求分析、用户故事与旅程，避免 shaping 结论未转写进最终 PRD。

## v0.5.0 — 2026-08-21

- 修复导出截图缺少样式的问题：在原型 iframe 上下文内联样式并等待字体、图片和脚本稳定后截图。

## v0.4.0 — 2026-08-21

- 将 PRD/原型顶级 Tag 切换改为同页审阅模式。
- 支持约 2:1 原型/文档布局，以及展开原型后的悬浮审阅栏。

## v0.3.0 — 2026-08-21

- 为全局画布增加基于页面关系的自动分层布局、重叠检查和拖拽微调。
- 页面关系箭头随布局计算并保持可见。

## v0.2.0 — 2026-08-21

- 标注默认不常驻显示。
- 优先使用稳定元素选择器和实际落点，避免猜测坐标。
- 点击气泡改为页面内标注定位与闪烁提醒，禁止使用浏览器 alert 展示内容。

## v0.1.0 — 2026-08-21

- 建立自包含的产品定型、板块计划、逐模块审核工作流。
- 提供可本地编辑的 Markdown、原型、标注、全局画布和导出底座。
- 整合原 PM-Make 产品澄清流程与视觉规范。

## 后续记录格式

每次迭代新增一节，至少包含：目标、关键决策、涉及范围、验证结果、兼容性/迁移说明。
