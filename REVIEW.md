# Living PRD v1.1.0 本地审查记录

2026-12-26 · codex/modernize · 基线 62461e3

## 打开与启动

从仓库根目录运行，两个服务分别占用一个终端。

```sh
python3 -m http.server 49372 --bind 127.0.0.1
```

[静态演示](http://127.0.0.1:49372/) 提供工作区截图和七个独立原型。浏览器通过 HTTP 加载模块。

```sh
cd examples/ai-interview-coach
npm ci
npm run validate
PORT=49371 npm run dev
```

[可编辑工作区](http://127.0.0.1:49371/) 可在「岗位准备」选择「对照原型」，再点击「继续整场模拟」检查联动。编辑、标注、布局会落盘。试写建议先复制示例，只加载可信内容。

## 基线和本轮改动

| 范围 | 基线问题 | 处理 |
|---|---|---|
| Skill 与生成模板 | 显式路径可能被已有工作区吞掉，重跑可能丢 Demo 来源 | 优先显式路径，预检目标冲突，按原清单补缺。同步 Agent、契约和 Demo 说明 |
| 站点与示例 | 静态链接目录，多个按钮没有动作 | 增加三视图切换、安装命令复制、岗位与 JD 校验、预设题单、提示扣减、计时、发送、报告摘要、错题重练和状态恢复入口 |
| 工作区 | 900px 最小宽度，目录依赖悬停，调整视图会刷新 iframe | 桌面常驻目录，窄屏按钮与纵向审阅，原型输入保持，消除重复导航 |
| 标注与画布 | 新增标注可能覆盖外部修改，回路布局拥挤 | 保存前检查原文，失败反馈；增加 4 条业务关系并改进回路排列、跨卡连线与间距保护 |
| 编辑与导出 | 切换文件丢草稿、写入冲突、截图缺失和目录重名 | 放弃确认、409 冲突保护、临时文件替换、PNG 签名与完整性检查、独立导出目录 |

示例基线通过 18 模块、7 页面、6 关系校验，现为 18 / 7 / 10。保留 schemaVersion 1、原入口和可选参数兼容性。旧工作区只补缺，升级方式见 ITERATION_LOG.md。新版会拒绝部分不合规路径、标注及引用。

## 实测结果

- macOS，Node 24.22.3，Chrome + Playwright。项目没有独立 build 脚本，已通过锁文件安装依赖并实际启动静态站、示例与新工作区。
- Skill quick validation、Python 编译、JS / MJS / CJS 语法和 git diff --check 通过。Python 7/7，Node 4/4，包括错误清单、S0 缺失、归属冲突、非法标注、链接路径、旧版本写入、无效截图及模板与示例客户端/服务端一致性。
- 新建想法工作区 15 / 2 / 1，新建 Demo 工作区 16 / 2 / 1，示例 18 / 7 / 10，均通过 npm run validate。
- 390×900、1440×900 两种视口均通过。检查首页切换图片、七页加载和横向溢出、空表单与短 JD、生成题单、耗尽提示、无效回答与 Enter 发送、报告到单题重练、掌握计数、原型展开保留输入、跨模块导航、显示标注、取消丢弃、模拟冲突、Markdown 下载文件名和画布缩放。新工作区从组件页跳转到状态页成功。
- 另在独立示例副本实际写入。过程显隐两次、文档修改和还原、新增标注、自动排列共六次 PUT 均返回 200，重新校验通过。资料包包含 mock-interview.md、interview-session.png 和 interview-states.png，实测 PNG 为 1280×800。重复落点测试会选中已有标注，重置测试副本后验证新增成功。

## 复测

```sh
python3 -m unittest discover -s tests
node --test tests/server.test.mjs
(cd examples/ai-interview-coach && npm run validate)
```

浏览器脚本需要 Chrome 与 Playwright。先启动静态站及示例副本，设置 TEST_PORT 为副本端口。可选 GENERATED_PORT 指向新生成的工作区服务，追加组件跳转检查。脚本拦截 PUT 并模拟冲突，实际写入另在临时副本验证。

```sh
NODE_PATH="$HOME/.local/share/codex-kit/node_modules" TEST_PORT=49373 GENERATED_PORT=49374 node tests/browser.cjs
```

## 边界与未验证项

- 演示使用预设问题与固定评分，未接入真实 AI、账户、支付或远端提交。未验证飞书、Notion 实际粘贴及系统剪贴板权限差异。
- Chrome 视口模拟未覆盖手机真机、Safari、Firefox 和 Windows。未测试磁盘耗尽、断电、跨进程同时替换文件。PNG 校验检查签名，不做完整解码。
- 未推送、未部署。线上站点不包含本次本地修改。
