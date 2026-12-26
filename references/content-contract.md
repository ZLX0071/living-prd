# Living PRD 数据契约

## 目录

```text
<workspace>/
├── living-prd.json
├── shaping/
│   ├── 00-code-evidence.md        # 仅 Demo 代码入口
│   ├── 00-competitive-analysis.md # 竞品分析（S0）
│   ├── 00-intake.md
│   ├── 01-product-shaping.md
│   ├── 02-jtbd.md
│   ├── 03-scope.md
│   ├── 04-pages-and-flows.md
│   ├── 05-open-questions.md
│   └── 06-shaped-brief.md
├── prd/
│   ├── 00-plan.md
│   ├── 01-product-definition.md
│   ├── 02-users-and-needs.md
│   ├── 03-user-stories-and-journey.md
│   └── 04-metrics-and-north-star.md
├── reference/
│   ├── DESIGN.md
│   └── components-and-states.md
├── annotations/
│   └── <page-id>.json
├── prototypes/
│   ├── shared/
│   │   ├── tokens.css
│   │   └── components.js
│   └── pages/
│       ├── components.html
│       └── states.html
├── runtime/              # 底座实现，通常不修改
├── exports/
└── package.json
```

## `living-prd.json`

下面是字段节选，省略了必需模块和页面。完整清单由初始化脚本生成。新建 Demo 的 `product.source.path` 以清单所在目录为基准，复制工作区后应重新核对。

```json
{
  "schemaVersion": 1,
  "product": {
    "name": "Example",
    "type": "Web",
    "status": "shaping",
    "source": { "mode": "demo", "path": "../example-demo" }
  },
  "modules": [
    {
      "id": "plan",
      "title": "PRD 板块计划",
      "prd": "prd/00-plan.md",
      "kind": "process",
      "navNumber": "00",
      "hidden": true,
      "status": "approved",
      "pages": []
    },
    {
      "id": "code-evidence",
      "title": "Demo 代码事实与规则",
      "prd": "shaping/00-code-evidence.md",
      "kind": "shaping",
      "navNumber": "C1",
      "status": "draft",
      "pages": []
    },
    {
      "id": "shaping-product",
      "title": "产品定型",
      "prd": "shaping/01-product-shaping.md",
      "kind": "shaping",
      "navNumber": "S2",
      "status": "draft",
      "pages": []
    },
    {
      "id": "design-system",
      "title": "视觉设计规范",
      "prd": "reference/DESIGN.md",
      "kind": "reference",
      "navNumber": "R1",
      "status": "draft",
      "pages": []
    },
    {
      "id": "foundation",
      "title": "组件与状态",
      "prd": "reference/components-and-states.md",
      "kind": "reference",
      "navNumber": "R2",
      "status": "draft",
      "pages": ["components", "states"]
    }
  ],
  "pages": [
    {
      "id": "components",
      "title": "组件展示",
      "moduleId": "foundation",
      "file": "prototypes/pages/components.html",
      "annotationFile": "annotations/components.json",
      "kind": "component-gallery",
      "device": "desktop",
      "viewport": { "width": 1440, "height": 900 },
      "canvas": { "x": 80, "y": 80 }
    }
  ],
  "relations": [
    { "id": "r-components-states", "from": "components", "to": "states", "label": "查看状态", "trigger": "data-nav=states" }
  ]
}
```

### 不变条件

- `schemaVersion` 必须是 `1`。
- 新 Demo 使用 `product.source.evidenceVersion: 1`。代码路径相对工作区，证据中的行号路径相对 Demo 根目录。独立规范若为现有本地文件则记录工作区相对路径，其他来源标识保留原文。旧清单缺少证据版本时继续按旧格式做基础检查。具体编号和校验见 [代码还原](code-demo-intake.md)。
- `product.source.mode` 必须为 `idea` 或 `demo`。Demo 模式还必须记录非空 `source.path`，并提供 `code-evidence` 模块：`kind: "shaping"`、`navNumber: "C1"`、`shaping/00-code-evidence.md`。
- 正式 PRD 必须包含 `product-definition`、`users-and-needs`、`stories-and-journey`、`metrics-and-north-star` 四个基础模块；不得以 shaping 文件代替。后续功能模块同样使用 `kind: "prd"`。
- 两种入口都包含竞品分析（`S0`，引用 `shaping/00-competitive-analysis.md`）与 7 个常规 `shaping` 模块（`S1`–`S7`，分别引用 `shaping/00-intake.md` 至 `shaping/06-shaped-brief.md`）。
- `design-system` 使用 `kind: "reference"`、`navNumber: "R1"`，引用 `reference/DESIGN.md`；`foundation` 使用 `kind: "reference"`、`navNumber: "R2"`，引用 `reference/components-and-states.md`。
- `plan` 是唯一的过程模块，固定使用 `kind: "process"`、`navNumber: "00"` 和布尔值 `hidden`。底座只从目录与默认阅读路径过滤 `hidden: true` 的模块，文件不会被删除；顶部按钮可随时显示或隐藏全部过程模块。
- `kind` 只允许 `prd`、`shaping`、`reference`、`process`。底座依次显示“正式 PRD”“产品研究与参考”“作业过程”；默认打开第一个可见的 `prd`。
- 正式模块目录序号按 manifest 中 `kind: "prd"` 的顺序从 `01` 递增，其他类型不占号。代码证据使用 `C*`，shaping/reference 使用稳定的 `S*`/`R*` 编号，process 使用 `00`。
- 所有 ID 在各自集合内唯一，只用小写字母、数字和连字符。
- 原型 HTML 的文件 basename 必须等于页面 ID，例如页面 `order-detail` 使用 `order-detail.html`；这样 iframe 的原生链接与底座状态可以双向同步。
- 模块必须引用存在的 PRD 和页面；页面必须引用存在的模块、HTML 和标注文件。
- `device` 为 `desktop` 或 `mobile`；宽高是正整数。一个页面 ID 只对应一种设备视口。
- `relations[].from/to` 必须引用已存在页面，边 ID 唯一。
- `canvas.x/y` 是全局画布坐标，由底座根据 `relations` 分层计算并在拖拽结束后保存。Agent 应先维护关系，再点击“自动排列”；仅在浏览器中拖拽页面标题做人工微调，不应直接批量猜写坐标。
- 底座将页面按关系深度分列、同层页面分行，默认页面卡片为 `440×300`，水平步长 `620`、垂直步长 `400`。已保存坐标缺失或发生重叠时，画布展示会自动采用无重叠布局。
- 拖拽结束会把所有页面位置写回 `living-prd.json`。页面关系仍以 `relations` 为事实源；坐标只描述展示布局，不表达业务跳转语义。

## 标注文件

```json
{
  "pageId": "components",
  "annotations": [
    {
      "id": "a-components-001",
      "number": 1,
      "coordinateSpace": "document",
      "x": 0.42,
      "y": 0.18,
      "target": "#primary-action",
      "anchor": { "x": 1, "y": 0.5 },
      "title": "主操作",
      "content": "对应 PRD §F-foundation-01。",
      "status": "active"
    }
  ]
}
```

- 功能标注可设 `"requirementId": "F-book-01"`，对应所属模块 Markdown 中唯一的 `### F-book-01 选择时段` 标题。编号使用 F、短横分隔的小写字母数字模块名和末尾数字。旧标注无此字段仍可读。已解决条目保留历史引用。有效引用缺失或重复时，校验和两种导出会报错。
- 目标元素可用 `data-requirement="F-book-01"` 标明规则。浏览器对照时核对选择器唯一性、当前可见性和编号；动态页面请切换到对应状态后再次点击标注。
- `target` 是同源原型页中的稳定 CSS 选择器，优先使用唯一 ID 或 `data-annotation-anchor`；不要依赖易变化的 `nth-child`、显示文案或长层级选择器。
- `anchor.x/y` 是目标元素内部的相对锚点，均为 `0..1`；默认 `{ "x": 0.5, "y": 0.5 }`。为避免遮挡正文，通常使用目标边缘，如 `{ "x": 1, "y": 0.5 }`。
- `coordinateSpace: "document"` 表示 `x/y` 相对完整可滚动文档归一化，而不是当前可见视口；它是 `target` 失效时的回退位置。
- 不允许手工猜测 `x/y`。没有稳定目标元素时，必须通过底座“添加标注”在实际渲染页面上点击生成坐标。
- `number` 在同页唯一且已发布后不因排序变化；删除旧标注不应重用序号。
- `status` 可为 `active` 或 `resolved`。

底座默认不显示原型上的气泡。添加标注时，选点后填写标题和可选说明，提交成功后退出添加模式，取消不写入。资料包在每张截图下列出对应标注表，保留编号、锚点与状态。“显示标注”只控制气泡可见性；对照模式右侧审阅栏通过“文档 / 页面标注”Tag 切换内容。点击气泡时自动切到“页面标注”并短暂高亮对应条目，不得调用浏览器 `alert`、`confirm` 或 `prompt` 展示标注详情。

## 审阅布局

- 顶级导航只保留“文档与原型”和“全局画布”，不把 PRD 与交互原型做成两个需要来回切换的同级 Tag。
- “文档与原型”默认展示完整 PRD；有原型的模块提供“对照原型”，无原型模块将该按钮禁用。
- 宽屏对照模式使用约 `2fr / 1fr` 两栏：左侧固定比例原型，右侧审阅栏；审阅栏内部用紧凑 Tag 切换当前模块 PRD 与当前页面标注。
- “展开原型”只扩大当前底座内的原型区域，不调用浏览器全屏权限。展开后右栏默认收起，显示一个悬浮入口；打开后以覆盖式面板呈现 PRD/标注，关闭不改变当前原型页。

- 窄屏用“目录”打开模块列表，原型和审阅栏上下排列。切换标注与展开原型应保留当前表单输入。

## 原型导航协议

原型 HTML 中的跨页操作使用原生链接 `<a href="./<page-id>.html" data-nav="<page-id>">…</a>`。原生 `href` 保证原型脱离底座也可跳转，`data-nav` 让底座同步页面选择；manifest 中应存在与真实操作相符的 relation，`trigger` 记录触发控件或条件。

## 保存协议

- 底座只允许读写 manifest 明确引用的 Markdown、HTML 和标注 JSON，以及 `prototypes/shared/` 下文件。
- 底座编辑器使用显式“保存”动作，成功后重新读取并更新视图。不使用仅存于浏览器的 localStorage 作为真相源。
- 后端拒绝绝对路径、`..`、符号链接逃逸和契约之外的文件扩展名。

### 可选的版本复核

按[版本迭代流程](authoring-workflow.md#版本迭代)使用 product.revision（id、affected、可选 simulated）与 modules[].reviewedDigest。未登记版本时沿用原校验。已登记时，受影响项须同时具备本版内容摘要和 approved 才能通过交付检查。导出前 GET `/api/export-review?id=<模块ID>` 获取 token，POST `/api/export` 同时提交 token；内容变化返回 409。旧版未登记版本的直接调用仍兼容。token 用于校验文件一致性，不承担身份验证。

### 评审记录与冲突

标注可选 feedback 数组，按时间顺序追加，例如 `{"action":"reply","author":"产品","message":"重试后请核对编号","at":"2026-12-26T08:00:00Z"}`。reply、reopen 对应 active，resolve 对应 resolved，已解决后再次讨论先重开。保留原标注 ID、序号、坐标、功能引用及历史。只有带讨论且未解决的标注阻断 G5，旧说明标注仍可使用。导出保留历史，已解决的气泡隐藏。

PUT /api/file 提供 expectedContent 时，磁盘不同返回 409 和 currentContent，客户端必须核对后再保存。兼容旧调用时省略该字段不提供冲突检测。浏览器草稿只在当前页面保留，关闭或刷新前将未合并的内容另存。此机制用于可信本地文件协作，不能锁定绕过服务的文件系统写入，署名也不提供身份认证。

### 对外阅读版

GET /api/delivery 在本地执行交付检查，返回预览所需的正式模块、截图路径和变动检测信息。此接口响应仅供本机客户端使用。最终离线 HTML 只含可见正式文档、静态 PNG、明确公开的标注字段及产品名、版本和模拟标识，不嵌入接口响应、原型代码或工作区文件路径。页面标注的 external 字段可选，必须是布尔值。没有该字段的历史标注默认不公开。处理反馈与公开范围相互独立。

对外文档使用成对的独立行 HTML 注释 internal 和 /internal 区隔内部段落，普通 HTML 注释、嵌套标记、未闭合区块、空正文、链接和活动内容会阻断生成。对照[交付流程](authoring-workflow.md#对外交付)复核。原型中有 data-internal 元素、密码框、嵌套页面或图片加载失败时，先准备可公开的演示页面。

### 二次交付追溯

通过 [二次交付流程](authoring-workflow.md#客户反馈与二次交付) 生成可选的 product.revision.reissue。from 和 summary 为可公开的上一版本号与变更摘要，其余字段只在内部使用。history 记录前版和已用反馈编号。baseline 记录发起时模块内容、页面、共享资源、显隐与关系的摘要，画布位置不参与。新版本需更新计划并重审 affected。变更公开摘要会使本轮批准失效。对应标注的 feedback 条目记录 from 和 ticket，必须有本次回复或重开及随后的解决。旧版的解决记录不能抵销新意见。
