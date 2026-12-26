#!/usr/bin/env python3
"""Create or complete a self-contained living PRD workspace."""

from __future__ import annotations

import argparse
import json
import re
import os
from datetime import date
from pathlib import Path


SKILL_ROOT = Path(__file__).resolve().parents[1]
RUNTIME_TEMPLATE = SKILL_ROOT / "assets" / "runtime"


def slugify(value: str) -> str:
    value = value.strip() or "living-prd"
    return re.sub(r"[^\w一-鿿.-]+", "-", value, flags=re.UNICODE).strip("-") or "living-prd"


def find_workspace(start: Path) -> Path | None:
    for candidate in (start, *start.parents):
        if (candidate / "living-prd.json").exists():
            return candidate
    return None


def write_missing(workspace: Path, files: dict[Path, bytes]) -> None:
    # Check every destination before creating anything, including dangling links.
    for relative in files:
        target = workspace / relative
        for parent in relative.parents:
            directory = workspace / parent
            if directory.is_symlink() or (directory.exists() and not directory.is_dir()):
                raise ValueError(f"需要普通目录，无法写入 {directory}")
        if target.is_symlink() or (target.exists() and not target.is_file()):
            raise ValueError(f"需要普通文件，无法写入 {target}")

    for relative, data in files.items():
        target = workspace / relative
        if target.exists():
            continue
        target.parent.mkdir(parents=True, exist_ok=True)
        with target.open("xb") as stream:
            stream.write(data)


def resolve_workspace(name: str, root: str | None) -> Path:
    cwd = Path.cwd().resolve()
    if root:
        base = Path(root).expanduser()
        if base.is_symlink():
            raise ValueError(f"工作区路径不能是符号链接 {base}")
        base = base.resolve()
        if (base / "living-prd.json").exists() or base.name.endswith("-workspace"):
            return base
        return base / f"{slugify(name)}-workspace"
    return find_workspace(cwd) or cwd / f"{slugify(name)}-workspace"


def shaping_templates(name: str, product_type: str) -> dict[str, str]:
    today = date.today().isoformat()
    return {
        "00-competitive-analysis.md": """# 竞品分析

> 在定型确认前完成。结论需回写到 `01-product-shaping.md`（定位与差异化）和 `03-scope.md`（MVP 边界），不作为独立交付漂移在外。

## 竞品选择

| 竞品 | 类型（直接/间接/参照） | 选择理由 | 信息来源 |
| --- | --- | --- | --- |
| [待确认] | 直接 | [待确认] | [待确认] |

## 对比矩阵

| 维度 | 本产品 | 竞品 A | 竞品 B |
| --- | --- | --- | --- |
| 目标用户 | [待确认] | [待确认] | [待确认] |
| 核心场景 | [待确认] | [待确认] | [待确认] |
| 关键能力 | [待确认] | [待确认] | [待确认] |
| 定价/成本 | [待确认] | [待确认] | [待确认] |
| 明显短板 | [待确认] | [待确认] | [待确认] |

## 差异化机会

- [待确认: 本产品可赢的角度，必须与用户痛点对应，不与 01-product-shaping.md 冲突]

## 可借鉴与应避免

| 来源竞品 | 可借鉴 | 应避免 | 对 MVP 的影响 |
| --- | --- | --- | --- |
| [待确认] | [待确认] | [待确认] | [待确认: 回写到 03-scope.md] |
""",
        "00-intake.md": f"""# 输入材料

| 项目 | 内容 |
| --- | --- |
| 产品名 | {name} |
| 产品类型 | {product_type} |
| 创建日期 | {today} |

## 用户原始想法

[待确认]

## 已有材料

- [待确认: 文档、截图、竞品、会议纪要、数据来源]
""",
        "01-product-shaping.md": """# 产品定型

## 一句话定位

[待确认: 为谁，在什么场景，解决什么问题，带来什么进展]

## 目标用户

| 用户类型 | 特征 | 核心诉求 | 决策权/影响 |
| --- | --- | --- | --- |
| 主用户 | [待确认] | [待确认] | [待确认] |

## 核心场景

| 场景 | 触发条件 | 当前做法 | 痛点 | 成功标准 |
| --- | --- | --- | --- | --- |
| [待确认] | [待确认] | [待确认] | [待确认] | [待确认] |

## 产品形态与视觉输入

[待确认: Web / App / 小程序 / 插件 / API / 内部系统；用户视觉规范或默认简洁规范]
""",
        "02-jtbd.md": """# JTBD 分析

## Job Story

当 [情境]，我想要 [动机]，从而 [期望进展]。

## 四力分析

| Push 当前痛点 | Pull 新方案吸引力 | Anxiety 顾虑 | Habit 惯性 |
| --- | --- | --- | --- |
| [待确认] | [待确认] | [待确认] | [待确认] |

## 任务分层

| 类型 | 内容 |
| --- | --- |
| 功能任务 | [待确认] |
| 情感任务 | [待确认] |
| 社会任务 | [待确认] |
""",
        "03-scope.md": """# MVP 范围

## 做
- [待确认]

## 暂缓
- [待确认]

## 不做
- [待确认]

## 成功指标
| 指标 | 定义 | 目标 | 数据来源 |
| --- | --- | --- | --- |
| [待确认] | [待确认] | [待确认] | [待确认] |
""",
        "04-pages-and-flows.md": """# 页面与流程

## 页面清单
| 页面 | 用户任务 | 核心信息 | 主要操作 | 入口/出口 |
| --- | --- | --- | --- | --- |
| [待确认] | [待确认] | [待确认] | [待确认] | [待确认] |

## 主流程
```mermaid
flowchart TD
  A[进入产品] --> B[完成核心任务]
  B --> C[获得结果]
```

## 关键状态
| 对象 | 状态 | 触发条件 | 可执行操作 |
| --- | --- | --- | --- |
| [待确认] | [待确认] | [待确认] | [待确认] |
""",
        "05-open-questions.md": """# 待确认问题

| 编号 | 已知事实与来源 | 问题及建议 | 影响与阻塞阶段 | 结论与依据 |
| --- | --- | --- | --- | --- |
| Q1 | [待确认] | [待确认] | [待确认] | 未决 |
""",
        "06-shaped-brief.md": """# 定型摘要记录

> 先写待审稿，确认或退回后追加结论。新版本保留旧版及取舍依据。

## G0 v1 · 待审
- 用户、场景与现有做法：
- 目标、范围和非目标：
- 主流程、权限、关键数值及失败恢复：
- 成功指标及视觉选择：
- 未决问题与影响：
- 决定记录（日期、回复依据、下一步）：尚未确认
""",
    }


def code_evidence_template(source_path: str) -> str:
    return f"""# Demo 代码事实与规则

> 代码来源：`{source_path}`。本文件记录实现证据，不把当前实现自动等同于最终产品意图。

快照：[待记录：提交号或冻结副本标识、范围、是否有未提交变更]

## 证据索引
> 逐条编号。正文写触发条件、执行结果及边界；每条至少一处相对源码位置。分类可用已实现事实、有证据推断、待确认、疑似技术偶然或缺陷。代码中的文案与真正执行的分支分别记录。

### E-01 已实现事实
`path/to/file:line` [待提取]

## 代码快照

| 项目 | 内容 |
| --- | --- |
| 仓库/目录 | `{source_path}` |
| Git commit | [待记录；无 Git 时写明文件时间或快照方式] |
| 技术栈与启动入口 | [待提取] |
| 审阅范围与排除项 | [待记录] |

## 功能模块与页面

| 模块/页面 | 用户可见能力 | 入口/出口 | 关键实现证据 | 结论类型 |
| --- | --- | --- | --- | --- |
| [待提取] | [待提取] | [待提取] | `path/to/file:line` | 已实现事实/推断/待确认 |

## 业务规则与状态

| 规则 ID | 触发/前置 | 规则与结果 | 异常/边界 | 代码证据 | 是否需用户确认 |
| --- | --- | --- | --- | --- | --- |
| CR-01 | [待提取] | [待提取] | [待提取] | `path/to/file:line` | 是 |

## 数据、权限与外部依赖

| 对象/API/角色 | 字段或权限 | 生命周期/约束 | 代码证据 | 不确定性 |
| --- | --- | --- | --- | --- |
| [待提取] | [待提取] | [待提取] | `path/to/file:line` | [待确认] |

## 实现事实与产品意图差异

| 观察 | 当前分类 | 原因 | 需要用户决定的问题 |
| --- | --- | --- | --- |
| [待提取] | 疑似技术偶然/缺陷/产品规则/占位实现 | [证据] | [待确认] |

## 回写 shaping 对照

| 代码结论 | 回写文件/小节 | 状态 |
| --- | --- | --- |
| [待提取] | `shaping/...` | 待回写 |
"""


def design_template(source_mode: str, design_source: str | None) -> str:
    if design_source:
        return f"""# DESIGN · 独立规范

权威来源：`{design_source}`
适用范围：[待确认：版本、平台和页面]
实现差异：[待核对：无差异时记录核对范围]

## 差异处理
| 规范条目 | 当前实现及位置 | 目标做法 | 审核依据 |
| --- | --- | --- | --- |
| [待确认] | [待核对] | [待确认] | [待确认] |

仅登记来源与差异，不反向推导另一套规范。若无法读取权威来源，先澄清，不将 Demo 样式当作已确认规范。
"""
    elif source_mode == "demo":
        provenance = "未提供独立设计规范。根据 Demo 中重复出现的样式、组件和资源提取；观察事实与建议修订必须分开。"
    else:
        provenance = "等待用户提供品牌/设计规范；若用户没有规范，再采用 Skill 的默认简洁视觉基线。"
    observations = """### V-01 已观察
`path/to/style:line` [待提取：重复值、作用域与生效条件]

### V-02 候选规范
[待确认：归纳依据与未覆盖情况]

### V-03 建议修订
[待确认：一次性例外、设计债务与批准结果]
""" if source_mode == "demo" else ""
    return f"""# DESIGN

> {provenance}

{observations}

## 来源与适用范围

| 项目 | 内容 |
| --- | --- |
| 权威来源 | [待确认/待提取] |
| 对应代码快照 | [待记录] |
| 适用平台与视口 | [待确认] |
| 已知不一致 | [待记录] |

## 设计原则与视觉语言

- [待确认/待提取]

## Design Tokens

### 颜色

| Token | 值 | 用途 | 代码证据 | 状态 |
| --- | --- | --- | --- | --- |
| [待提取] | [待提取] | [待提取] | `path/to/file:line` | 已观察/候选/已确认 |

### 字体、间距、圆角与阴影

| 类别/Token | 值 | 用途 | 代码证据 | 状态 |
| --- | --- | --- | --- | --- |
| [待提取] | [待提取] | [待提取] | `path/to/file:line` | 已观察/候选/已确认 |

## 页面框架与响应策略

| 平台/断点 | 固定视口或布局规则 | 页面框架 | 代码证据 |
| --- | --- | --- | --- |
| [待提取] | [待提取] | [待提取] | `path/to/file:line` |

## 组件视觉与交互

| 组件 | 变体/状态 | 视觉规则 | 交互/动效 | 代码证据 |
| --- | --- | --- | --- | --- |
| [待提取] | [待提取] | [待提取] | [待提取] | `path/to/file:line` |

## 图标、图片与其他资源

| 资源 | 来源/许可 | 使用规则 | 文件证据 |
| --- | --- | --- | --- |
| [待提取] | [待确认] | [待提取] | `path/to/asset` |

## 可访问性与设计债务

- 对比度、字号、焦点、键盘与触控目标：[待检查]
- 重复值、一次性样式和不一致组件：[待提取]
- 观察到的实现不等于推荐规范；需要用户确认的修订：[待确认]
"""


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--name", default="未命名产品")
    parser.add_argument("--type", default="待确认")
    parser.add_argument("--root", help="优先使用指定的父目录或已有工作区；以 -workspace 结尾时直接使用该目录")
    parser.add_argument("--source-mode", choices=["idea", "demo"], default="idea")
    parser.add_argument("--source-path", default=None, help="Demo source directory recorded for code-first shaping")
    parser.add_argument("--design-source", default=None, help="User-provided design specification; skips style reverse-engineering")
    args = parser.parse_args()

    try:
        initialize(args)
    except (ValueError, OSError, RuntimeError) as error:
        parser.error(str(error))


def initialize(args: argparse.Namespace) -> None:
    requested_demo = args.source_mode == "demo"
    requested_path = args.source_path
    if requested_demo and requested_path is None:
        args.source_path = "."
    workspace = resolve_workspace(args.name, args.root)
    if workspace.is_symlink() or RUNTIME_TEMPLATE in (workspace, *workspace.parents):
        raise ValueError(f"无效的工作区位置 {workspace}")
    if args.source_mode == "demo" and not args.root and not find_workspace(Path.cwd().resolve()):
        demo_root = Path(args.source_path).expanduser().resolve()
        if demo_root in workspace.parents:
            workspace = demo_root.parent / workspace.name
            if workspace.is_symlink() or workspace.exists():
                raise ValueError("默认工作区已存在，请用 --root 明确指定工作区")
    manifest_path = workspace / "living-prd.json"
    evidence_version = 1
    if manifest_path.is_symlink():
        raise ValueError(f"拒绝读取符号链接 {manifest_path}")
    if manifest_path.exists():
        # A repair must use the original inputs, even when invoked without flags.
        try:
            existing = json.loads(manifest_path.read_text(encoding="utf-8"))
            if existing["schemaVersion"] != 1:
                raise ValueError("仅支持 schemaVersion 1")
            product = existing["product"]
            source = product["source"]
            evidence_version = source.get("evidenceVersion")
            args.name, args.type = product["name"], product["type"]
            args.source_mode = source["mode"]
            args.source_path = source.get("path")
            args.design_source = source.get("designSource")
        except (ValueError, KeyError, TypeError, AttributeError) as error:
            raise ValueError(f"无法读取产品信息 {manifest_path} ({error})") from error
    if args.source_mode not in ("idea", "demo"):
        raise ValueError("product.source.mode 必须是 idea 或 demo")
    required = {"name": args.name, "type": args.type}
    if args.source_mode == "demo":
        required["source-path"] = args.source_path
    for field, value in required.items():
        if not isinstance(value, str) or not value.strip():
            raise ValueError(f"{field} 不能为空")
    if requested_demo and manifest_path.exists():
        if args.source_mode != "demo":
            raise ValueError("已有工作区并非 Demo 入口，请用 --root 另选目录")
        if requested_path is not None and Path(requested_path).expanduser().resolve() != (workspace / args.source_path).resolve():
            raise ValueError("已有工作区的 Demo 来源不一致，请核实路径或另选 --root")
    if args.source_mode == "demo" and not manifest_path.exists():
        demo = Path(args.source_path).expanduser().resolve()
        if not demo.is_dir():
            raise ValueError(f"找不到 Demo 目录 {demo}")
        if demo == workspace or demo in workspace.parents:
            raise ValueError("工作区不能写入 Demo 源目录，请用 --root 指定独立目录")
        args.source_path = os.path.relpath(demo, workspace)
    if args.design_source and not manifest_path.exists():
        design = Path(args.design_source).expanduser()
        if design.is_file():
            args.design_source = os.path.relpath(design.resolve(), workspace)

    files = {}
    for item in RUNTIME_TEMPLATE.rglob("*"):
        relative = item.relative_to(RUNTIME_TEMPLATE)
        if any(part.startswith(".") or part in {"node_modules", "exports"} for part in relative.parts):
            continue
        if item.is_file():
            files[relative] = item.read_bytes()
    for required_file in (
        "package.json", "runtime/server/server.mjs", "runtime/server/lib.mjs",
        "runtime/server/reissue.mjs", "runtime/server/validate.mjs", "runtime/server/demo.mjs", "runtime/public/index.html", "runtime/public/app.js",
        "runtime/public/delivery.mjs", "runtime/public/export-markdown.mjs", "runtime/public/trace.mjs", "runtime/public/styles.css",
        "prototypes/shared/components.js", "prototypes/shared/tokens.css",
        "prototypes/pages/components.html", "prototypes/pages/states.html",
        "annotations/components.json", "annotations/states.json",
        "reference/components-and-states.md", "prd/00-plan.md",
        "prd/01-product-definition.md", "prd/02-users-and-needs.md",
        "prd/03-user-stories-and-journey.md", "prd/04-metrics-and-north-star.md",
    ):
        if Path(required_file) not in files:
            raise ValueError(f"运行时模板缺失 {required_file}，请重新安装完整的 living-prd Skill")

    for filename, content in shaping_templates(args.name, args.type).items():
        files[Path("shaping") / filename] = content.encode()
    files[Path("reference/DESIGN.md")] = design_template(args.source_mode, args.design_source).encode()
    if args.source_mode == "demo":
        if evidence_version == 1:
            for relative in files:
                if relative.parent == Path("prd") and not relative.name.startswith("00-"):
                    heading, _, body = files[relative].partition(b"\n")
                    files[relative] = heading + "\n\n依据：[待填写已采纳的 D 编号]\n".encode() + body
        files[Path("shaping/00-intake.md")] += (
            f"\n## Demo 入口\n源目录：`{args.source_path}`（相对工作区）。先读 C1，再确认目标和边界。\n"
        ).encode()
        files[Path("shaping/06-shaped-brief.md")] += """
## 产品意图裁决
> 编号不复用。每条列出来源 E 编号、用户回复及实际规则。新增需求注明用户确认依据，不归因于源码。写入 PRD 时以“依据：D-01”关联已采纳决定。

### D-01 待确认
依据 E-01。[待确认：保留、修订、删除、暂缓或新增，以及理由和验收条件]
""".encode()
        files[Path("shaping/00-code-evidence.md")] = code_evidence_template(args.source_path).encode()

    source = {"mode": args.source_mode}
    if args.source_mode == "demo":
        source["path"] = args.source_path
        source["evidenceVersion"] = 1
    if args.design_source:
        source["designSource"] = args.design_source

    research_modules = []
    if args.source_mode == "demo":
        research_modules.append({"id": "code-evidence", "title": "Demo 代码事实与规则", "prd": "shaping/00-code-evidence.md", "kind": "shaping", "navNumber": "C1", "status": "draft", "pages": []})
    research_modules.extend([
        {"id": "competitive-analysis", "title": "竞品分析", "prd": "shaping/00-competitive-analysis.md", "kind": "shaping", "navNumber": "S0", "status": "draft", "pages": []},
        {"id": "shaping-intake", "title": "输入材料", "prd": "shaping/00-intake.md", "kind": "shaping", "navNumber": "S1", "status": "draft", "pages": []},
        {"id": "shaping-product", "title": "产品定型", "prd": "shaping/01-product-shaping.md", "kind": "shaping", "navNumber": "S2", "status": "draft", "pages": []},
        {"id": "shaping-jtbd", "title": "JTBD 分析", "prd": "shaping/02-jtbd.md", "kind": "shaping", "navNumber": "S3", "status": "draft", "pages": []},
        {"id": "shaping-scope", "title": "MVP 范围", "prd": "shaping/03-scope.md", "kind": "shaping", "navNumber": "S4", "status": "draft", "pages": []},
        {"id": "shaping-flows", "title": "页面与流程", "prd": "shaping/04-pages-and-flows.md", "kind": "shaping", "navNumber": "S5", "status": "draft", "pages": []},
        {"id": "shaping-questions", "title": "待确认问题", "prd": "shaping/05-open-questions.md", "kind": "shaping", "navNumber": "S6", "status": "draft", "pages": []},
        {"id": "shaping-brief", "title": "定型摘要", "prd": "shaping/06-shaped-brief.md", "kind": "shaping", "navNumber": "S7", "status": "draft", "pages": []},
        {"id": "design-system", "title": "视觉设计规范", "prd": "reference/DESIGN.md", "kind": "reference", "navNumber": "R1", "status": "draft", "pages": []},
        {"id": "foundation", "title": "组件与状态", "prd": "reference/components-and-states.md", "kind": "reference", "navNumber": "R2", "status": "draft", "pages": ["components", "states"]},
    ])

    manifest = {
        "schemaVersion": 1,
        "product": {"name": args.name, "type": args.type, "status": "shaping", "source": source},
        "modules": [
            {"id": "product-definition", "title": "产品定义与目标", "prd": "prd/01-product-definition.md", "kind": "prd", "status": "draft", "pages": []},
            {"id": "users-and-needs", "title": "用户与需求分析", "prd": "prd/02-users-and-needs.md", "kind": "prd", "status": "draft", "pages": []},
            {"id": "stories-and-journey", "title": "用户故事与旅程", "prd": "prd/03-user-stories-and-journey.md", "kind": "prd", "status": "draft", "pages": []},
            {"id": "metrics-and-north-star", "title": "数据与北极星指标", "prd": "prd/04-metrics-and-north-star.md", "kind": "prd", "status": "draft", "pages": []},
            *research_modules,
            {"id": "plan", "title": "PRD 板块计划", "prd": "prd/00-plan.md", "kind": "process", "navNumber": "00", "hidden": False, "status": "draft", "pages": []},
        ],
        "pages": [
            {"id": "components", "title": "组件展示", "moduleId": "foundation", "file": "prototypes/pages/components.html", "annotationFile": "annotations/components.json", "kind": "component-gallery", "device": "desktop", "viewport": {"width": 1440, "height": 900}, "canvas": {"x": 80, "y": 80}},
            {"id": "states", "title": "状态展示", "moduleId": "foundation", "file": "prototypes/pages/states.html", "annotationFile": "annotations/states.json", "kind": "state-gallery", "device": "desktop", "viewport": {"width": 1440, "height": 900}, "canvas": {"x": 620, "y": 80}},
        ],
        "relations": [{"id": "r-components-states", "from": "components", "to": "states", "label": "查看状态", "trigger": "data-nav=states"}],
    }
    files[Path(".gitignore")] = b"node_modules/\nexports/\n"
    files[Path("living-prd.json")] = (json.dumps(manifest, ensure_ascii=False, indent=2) + "\n").encode()
    write_missing(workspace, files)
    print(workspace)


if __name__ == "__main__":
    main()
