# 最终验收、签收、冻结与恢复

G5 是项目交付检查。客户验收按实际收到的版本、约定范围和证据单独记录。客户提出反馈、同意方案、下载文件、内部测试通过或保持沉默，都不能推断为签收。无明确凭证时保留待签记录，不生成已签收档案。

## 验收准备

1. 对照约定的交付清单，定位接收方实际打开的 HTML 或 ZIP。核对版本、文件摘要、对应工作区和原渠道记录。脚本无法判断任意交付件是否确由该项目生成。需要多份文件时，以实际交付的完整 ZIP 为单位。prepare 和 freeze 会复读材料，拒绝空白内容、空包、损坏或加密后无法读取的 ZIP 及校验期间的变更。请先核对包来源和解压规模，使用可信交付件。
2. 逐项约定编号、前置条件、输入、期望、证据与责任人。使用收件方环境从空目录断网复验正文、主路径、异常、权限、数据保留及公开范围。验收材料与技术验证分开。不得用客户真实数据演练。
3. 仅在可信工作区运行工具。要求已登记 product.revision、有 package-lock.json、通过 G5；模拟演练必须提前设置 simulated 为 true。新建内部目录保管材料，停止并发编辑。以下命令中 TOOL 指向本 Skill 的 scripts/archive_living_prd.py。使用 Python 3.9+，Node 版本与工作区一致。

```sh
python3 "$TOOL" prepare --workspace ./workspace --delivery ./delivery.zip \
  --evidence ./checks.txt --evidence ./receipt.png --out acceptance.json
```

prepare 与 freeze 都执行工作区自身的 validate.mjs。工具按清单收集 Markdown、页面、标注、标准运行时、顶层共享 JS/CSS/JSON、依赖清单与锁文件，并单独收集明确指定的交付件和证据。不会遍历原 Demo、用户目录、node_modules 或旧 exports。自定义运行时、图片、字体、外部服务、依赖缓存等需另行梳理并实测还原。不要传凭据、未授权材料或大体积目录。工具在内存中处理归档，输出目录需支持硬链接。

## 验收记录与签收

保留生成的 baseline，逐项填写 scope、criteria 与 issues。每项 evidence 使用命令传入的证据文件名。下面仅展示结构。

```json
{
  "scope": "模拟项目 v2.1 离线演示，无生产服务",
  "criteria": [
    {"id":"AC-01","expected":"第三张不可选","actual":"选满后提示先撤选","evidence":"checks.txt","result":"pass"}
  ],
  "issues": [
    {"id":"L-01","status":"deferred","blocking":false,"impact":"刷新后清单清空","disposition":"评估恢复策略","owner":"模拟产品负责人","due":"2027-01-08"}
  ]
}
```

未通过的标准或阻塞问题须退回处理，不能为了通过校验改成延期。已解决问题填 status 为 resolved，保留 id、impact、disposition 与复测 evidence。经确认的范围外非阻塞项可延期，明确影响、处理人、复核日期和临时方案。无遗留问题写空数组。

用 `shasum -a 256 acceptance.json delivery.zip` 核对最终记录和交付件的原始字节。取得正式回复后，将凭证索引、授权签收人、含时区时间、原始文件摘要和结论转录到 receipt.json。原始签章或邮件按授权单独受控保管。以下为演练格式，禁止据此伪造签收。

```json
{
  "version":"v2.1","simulated":true,"decision":"accepted-with-exceptions",
  "signer":"虚构验收代表","signedAt":"2026-12-26T12:00:00+08:00",
  "reference":"演练记录 SIM-01，明确同意 L-01 的延期安排",
  "deliverySHA256":"实际交付文件摘要","recordSHA256":"最终验收记录摘要"
}
```

有延期项时必须明确接受例外，填 accepted-with-exceptions；无延期项填 accepted。脚本只核对记录和内容一致性，不验证授权、签名真实性、业务语义或客户收件状态。任何文件变化都要核查差异、重新确认受影响内容，禁止直接刷新旧签收凭证的摘要。

## 冻结与续做

```sh
python3 "$TOOL" freeze --workspace ./workspace --delivery ./delivery.zip \
  --evidence ./checks.txt --evidence ./receipt.png --record acceptance.json \
  --receipt receipt.json --out internal-v2.1.zip
python3 "$TOOL" verify --archive internal-v2.1.zip --sha256 "$TRUSTED_SHA256"
python3 "$TOOL" restore --archive internal-v2.1.zip --sha256 "$TRUSTED_SHA256" --out restored
```

冻结时把命令输出的归档 SHA-256 记录在独立可信位置，恢复时从该处取得 TRUSTED_SHA256。内部 ZIP 只读、不覆盖同名文件，含内部讨论、代码及证据，未经加密，须按权限和留存期限保管，不作为客户交付件。只读权限可被所有者更改，不能代替不可变存储。演练和真实项目分开保存。

verify 和 restore 不执行包内代码。恢复至不存在的新目录，核对 acceptance.json、receipt.json、delivery 和 evidence；再检查 workspace 中的依赖及脚本。确认可信后运行 npm ci、npm run validate -- --delivery、npm run dev。需要源码行号复核时另恢复已授权的源文件并显式指定。按原验收路径重放，检查证据是否仍可读。冻结包只作基线，不在里面编辑。从恢复副本按[二次交付流程](authoring-workflow.md#客户反馈与二次交付)开启新版本，关联遗留项，重新审批。最后再次核对原归档摘要。
