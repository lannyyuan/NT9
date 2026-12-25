# NT9｜交互打磨、宿主架构与首次初始化决策增补 v0.5

- 日期：2026-11-24
- 范围：从 v0.4 五键交互决策完成至本轮 Device Config / Host Config 职责划分。独立增补，不覆盖旧版。
- 前序：[v0.3 硬件与 Magic Key](https://app.notion.com/p/4228a41fe0208186930cf7a0b443cfd9?pvs=204) · [v0.4 五键交互](https://app.notion.com/p/4228a41fe02081b4804bee440f6fc466?pvs=204)
- 状态：Owner 已确认的产品决策与待测工程方案分离。未实施、未实测，不视为 PRD 全量重写或量产签核。
- 视觉资产：两轮各 10 张原始 PNG，全部保留；均为探索稿，不是正式 UI。归档包附完整图册与逐图偏差记录。

---

## 1. 产品阶段与用户定位

**Polish, not Aggregate.** Owner 认为现有五键体系已经足够完整，下一阶段是交互打磨而不是堆叠功能。优先降低操作步骤、等待时间、误触与视觉负担，形成固定位置和肌肉记忆。独立的 NT9 输入法算法仍不进入本轮硬件范围。

NT9 的思想源于 Owner 在 DWM 与 Windows Workspace + AutoHotkey（AHK）的日常工作流：用固定位置和快捷键把多步操作压缩为一两步。不是要求用户掌握 DWM 或 AHK。产品需要平衡 Geek-friendly 与普通用户是否 overkill：低门槛、高上限（Low Floor, High Ceiling）；默认可用、逐步发现、深度配置。建议以 AI 重度用户为首批验证群体，包括开发者及非技术的创作、研究、管理用户；不引入两套产品或硬性 Basic/Pro 模式。以上人群选择及渐进式呈现为设计建议，需验证，不是已完成市场调研。

小屏是控制面，不是第二个工作屏。用户眼睛尽量留在宿主屏幕；不展示候选词、转写正文、历史任务、冗长引导或未经宿主确认的执行状态。视觉方向保留紧凑实体键、图标与色彩区分；实际 3.5 英寸 / 480×320 可读性、触摸热区、反馈及动作延迟待原型验证。保留英文/中文可换键帽与图形化表达方向。最终 ID 与视觉风格尚未签核。

## 2. 五键交互与本轮变更

| 位置（自上而下） | 正式键名 | 单击/短按 | 双击 | 长按 |
| --- | --- | --- | --- | --- |
| 01 | Agent | 固定九格，点选即触发目标 Agent | 未定义 | 未定义 |
| 02 | Magic Key | 4+4+1 九格，点选即触发 | 保留，不分配 | 达 1 秒直接锁屏 |
| 03 | Workspace | 1–9 桌面选择，点选直达 | 最近两个桌面快速往返 | 未定义 |
| 04 | Backspace | 松手发 Backspace，快速删除面板约 2s | 未定义 | 达 500ms 进入触控板/剪贴板，不误删 |
| 05 | Dictate | Toggle 开始/停止 | 未定义 | 按住说话，松手结束；初始判定 500ms |

Agent、Magic Key、Workspace 共用固定 3×3 触屏位置，共 27 槽位；不要求每一键都拥有两种手势。Agent 点选直接发启动/切换动作，不增加确认页、不宣称已进入会话。Magic Key 长按为本轮新增决策：1000ms 默认、可配置，锁屏无需确认；双击保留，不人为增加功能。短按/长按区分和长按仅执行一次为工程验收建议。Workspace 双击窗口初始 250ms；Backspace 面板初始 2s；其他既定长按初始 500ms。全部时间参数可调，待实测。Backspace 快速删词、句、行、清空输入的实际语义依应用；长按触控板区域尽量完整，Copy/Paste 固定位置，退出方式待测。Dictate 从空闲按下即发开始动作，短按释放维持听写、长按释放结束；需适配宿主热键语义；不自行 ASR、不伪造录音状态。

## 3. Magic Key：4+4+1 与锁屏

Owner 明确要求同类型集中排列，浏览器、文件管理器、Terminal 同组，四个常用短语同组，最后一格 Lock Screen。原 v0.3 混排示例以及图片中的 Common 命名均不得作为正式定义。

| 1–3 | | |
| --- | --- | --- |
| 1 Browser | 2 Explorer / Finder | 3 Terminal |
| 4 Editor | 5 Agree | 6 Continue |
| 7 Recheck | 8 Progress | 9 Lock Screen |

1–4 为桌面应用，5–8 为 Agent 高频短语，9 为系统锁屏。第四应用 Editor 是当前讨论中的建议默认值（非 Owner 单独签核）；其余短语为既有候选。九格全部可自定义且配置后保持固定。应用组与短语组可使用不同色彩；锁屏独立标识。后续仍可基于经授权个人历史及公开社区样本做高频语义统计，不在此阶段扩充功能。

锁屏有两条入口：Magic Key + 第9格；Magic Key 长按 1s。Windows 原生 Win+L、macOS Control+Command+Q，Linux 按桌面环境映射。无需 Companion 才能锁屏。不得把长按锁屏混同于切换界面。双击保留，当前不分配独立动作。

高频短语默认自动提交（可关闭），不增加第三次 Enter；必须区分对话提交与权限审批，避免发到错误焦点、直接执行为 shell 命令、覆盖已有草稿或重复发送。按键反馈只表示设备已触发，不能宣称宿主已成功处理，除非有真实回执。

## 4. 国际化：10 种语言、11 套 Locale

Owner 修正：简体与繁体按一种中文语言统计，但需两套书写/字形与本地化配置。加入俄语。候选首发范围如下；不是 11 种独立语言，也不是仅更换字体即可完整本地化。

| Locale | 同意 | 继续 |
| --- | --- | --- |
| en | Agreed | Continue |
| zh-CN | 同意 | 继续 |
| zh-TW | 同意 | 繼續 |
| ja | 同意します | 続けて |
| ko | 동의합니다 | 계속해 주세요 |
| fr | D'accord | Continuez |
| de | Einverstanden | Weiter |
| es | De acuerdo | Continúa |
| pt | De acordo | Continue |
| it | D'accordo | Continua |
| ru | Согласен | Продолжай |

俄语其余两条候选：Проверь ещё раз（重新检查）、Подведи итоги（总结进度）。翻译均是讨论样例，正式出厂短语需语义及母语校验（例如俄语性别中性表达）。每套 Locale 应含四个默认短语及 UI 文案、适用字库；可自行修改 Unicode 文本。设备界面语言跟随设备，Magic Key 短语语言跟随 Host Config，两者独立。Python 3 原生 Unicode，无需不同语言版本的程序。Windows 端可通过宿主输入 API 或剪贴板实现插入，按目标应用匹配提交方式；兼容性、剪贴板恢复、焦点和延迟要测。普通用户无需手动安装 Python；最终发布方式待定。

## 5. Windows Native First：先做能力审计

Owner 澄清：PS1 是用来自动化建立一套 Windows 原生 Key Binding / Shortcuts 的配置工具，而不是先安装 AHK；AHK 只是工作流参考。先完整考察和实际测试 Windows 自带能力，确认不足再引入辅助实现。原则为系统原生 → 固件标准 HID 快捷键/序列 → 必要的轻量 Companion 或按需脚本。无需 NT9 专用驱动。

| 功能 | 初步路线（未实测） |
| --- | --- |
| Agent 与常用应用 | 系统快捷方式热键或原生快捷键；核实全局范围、冲突、启动目标和分配限制 |
| Magic Key 多语言短语 | 原生能力有限；Python 3 / Windows 输入 API、剪贴板或 Companion 作为候选 |
| Workspace | 原生左右切换；直接编号和上次桌面往返由 Shell 接口 PoC 评估 |
| Backspace | 标准 HID Backspace；其他粒度按应用映射 |
| Trackpad / Copy Paste | 标准 HID 鼠标与键盘 |
| Dictate | 原生/第三方听写软件已配置的热键 |
| Lock Screen | Windows Win+L |

### 5.1 Windows Workspace PoC

Windows 默认快捷键：Win+Ctrl+D 创建、Win+Ctrl+左/右切换、Win+Ctrl+F4 关闭；无默认直接编号及最近两个桌面切换快捷键。讨论候选：[PSVirtualDesktop](https://github.com/MScholtes/PSVirtualDesktop)，参考其 `Get-Desktop 4 | Switch-Desktop`（零基编号，命令需按实际版本核验）。Windows Shell 未公开 COM 接口存在 Windows 版本更新风险，不能视作稳定公开 API；微软公开 IVirtualDesktopManager 不提供直接切换。

建议先做独立于硬件的 PoC：普通键盘触发系统热键 → Workspace.ps1 或 Companion → Shell 虚拟桌面操作。验证编号 1–9、双击历史、外部键盘/Task View 切换也被正确记录、重排/删除桌面、少于九桌面、Windows 版本更新、延迟与异常恢复。历史以宿主事件和真实桌面标识为准，不由设备猜测；不保证所有版本均能使用事件接口，待测试。DWM 可优先复用 `view(0)` 及原生 tag 快捷键。

## 6. 可选轻量常驻 Companion：架构 Baseline 修订

**Owner 已确认：允许自动化 Config 程序安装一个简单的常驻程序；用户手动关闭它，设备仍然基本可用。** 这一条修订 v0.3/v0.4 对无常驻软件的早期约束，但不改变零专用驱动、低耦合和不强制常驻的原则。常驻软件是增强层，不是依赖根。

Windows 候选为 System Tray（类似 Dock 式常驻）轻量进程；不做重型桌面客户端，配置仍以 Web Configurator 为入口。建议事件驱动、避免高频轮询、不联网、不要求账户、不收集数据；空闲 CPU 接近零、内存争取 10MB 以内为候选目标，未经验证。PoC 可用 PS1/Python，正式版 Rust/C++ 待选。用户可主动退出、禁用自启动或卸载，不能强制拉起。

| 能力 | Companion 正常 | 未安装/关闭/崩溃/卸载 |
| --- | --- | --- |
| Agent / 应用 | 高级脚本与快捷键 | 已配置且仍存在的原生快捷键；否则明确不可用 |
| 短语 | Unicode、自动提交 | 有可靠原生/按需映射则可用；否则不发送 |
| 锁屏 | 原生 | 原生，必须保留 |
| Workspace | 直接编号与历史切换目标 | 可靠原生左右切换；触屏降级布局待定，不虚假标识当前桌面 |
| Backspace | 高级删除映射 | 标准 Backspace；有可靠映射的粒度删除 |
| Trackpad | HID 鼠标和剪贴板快捷键 | HID 鼠标和剪贴板快捷键 |
| Dictate | 自定义映射与可选回执 | 已配置的宿主听写热键（若存在） |

Graceful Degradation 为强制 Gate：断开辅助程序不得造成卡键、重复动作、错误文本或全机失效。设备端如何发现 Companion 在线（USB vendor HID / BLE 自定义通道、心跳超时等）、如何选互斥原生/增强路由，需 PoC；不能假设标准 HID 自带该能力。未配置新宿主时，使用明确选定 OS 的安全基础默认值，不承诺自定义应用及听写已经可用。

## 7. USB-C + Bluetooth 与首次初始化

Owner 确认有电池则必须支持蓝牙；有线和无线双模为产品要求，具体芯片及无线音频兼容性仍待验证。USB-C 负责充电、有线 HID 数据、优先配置传输及固件更新候选；蓝牙负责无线 HID，配置传输可选验证。标准 HID 不能可靠识别宿主 OS，不能把 USB 插入当成必然识别成功。

建议的首次体验（尚待设计验证）：

1. 开机 Welcome，设备端选择界面语言（默认语言/首次语言选择具体 UI 待定）。自动检测是否存在 USB 数据连接，单纯充电不视作已连接电脑。
2. USB 已连接可跳过配对；否则进入 Bluetooth 配对，宿主原生蓝牙设置完成连接。避免两个通道重复发键。
3. 能通过网页或宿主配置工具识别 OS 则预选 Windows / macOS / Linux，用户可修正；没有可靠识别时由设备手动选择。Linux 还需具体桌面环境配置。无需强制先打开网站才能使用硬件基础功能。
4. 进入 Ready，使用安全 OS 基础映射。基础初始化目标 30 秒以内是建议目标，不含额外宿主软件安装，不是实测承诺。
5. 可选 Web Configurator：选择宿主短语语言及映射，生成一次性 PS1/Shell 配置，必要时安装 Companion，写入设备参数及显示/降级缓存。提供可复验的配置结果和失败提示。无账号、无强制云服务的既有方向不变。

USB 与 BLE HID、配对/重连、休眠唤醒、充电但无数据、双通道优先级、断线恢复及宿主 OS 切换均要测试。无线音频单独评估，不等同于 BLE HID 已支持麦克风。

## 8. Device Config 与 Host Config：设备负责交互，宿主负责工作流

Owner 最新决定：语言等设备属性跟随硬件，其他工作流配置尽量保存在连接的用户系统中。不要把完整 Host Profile 放进设备 Flash 作为主配置。以下为职责划分及工程建议：

| 配置 | 权威存储（Source of Truth） | 设备侧 |
| --- | --- | --- |
| 设备界面语言、亮度、休眠 | Device | 持久化 |
| 按键时间参数、蓝牙配对、基础 OS/HID 默认映射 | Device（候选划分） | 持久化 |
| Agent 路径、启动参数、应用动作、工作流脚本 | Host | 仅必要显示/动作 ID 或可降级的 HID 映射缓存 |
| Magic Key 短语、短语 Locale、Auto Send | Host | 只缓存必要标签与安全原生映射，不保存完整工作流 |
| Workspace 映射、当前状态与历史 | Host | 显示缓存；无回执不宣称真实状态 |
| Dictate 软件/热键映射 | Host | 必要的原生快捷键缓存 |

Web Configurator 是统一入口；分别生成宿主配置与设备配置。宿主是工作流唯一权威来源；设备缓存非权威、最小化、可重建。建议用 schema version / host ID / revision 管理缓存，换宿主时不误用另一台机器的自定义绑定，失联仍可执行安全原生动作。是否缓存多台宿主、如何关联 USB 与 BLE 同一宿主、同步方向/冲突处理、设备缓存容量与版本回滚均待设计。不要求把整个配置复制到设备；也不应因关闭 Companion 导致基本映射消失。换电脑无需重新选择设备语言，需按新宿主建立其工作流配置。

```text
Web Configurator（统一配置入口）
    ├── Device Config → NT9 Flash（设备偏好、原生能力、最小缓存）
    └── Host Config → PS1 / Shell → OS 原生绑定 + 可选 Companion
NT9 ── USB / Bluetooth ── Host
    ├── Native HID：基础操作独立可用
    └── 增强通道（候选）：高级动作、宿主回执、配置同步
```

## 9. 后续验证清单（未执行）

- [ ] Windows Native Key Binding Capability Matrix：所有五键、应用、短语、编辑、听写、锁屏逐项实测；记录 OS 版本、目标应用、延迟、失败和替代路径。
- [ ] Workspace 独立 PoC：编号直达、最近两桌面历史、外部切换、桌面变动及 COM 接口兼容性。
- [ ] 多语言短语：11 Locale 的文本输入/显示/自动提交，Windows Terminal 与 GUI/浏览器/Agent 客户端，焦点/草稿/权限/剪贴板/重复提交。
- [ ] Companion Lifecycle Gate：未安装、关闭、崩溃、卸载、重启、失联，双路径互斥、恢复及原生可用性；性能和资源实测。
- [ ] 首次初始化：纯 USB、纯 BLE、仅充电、无网络、系统识别失败/纠正、切换宿主、重配对与缓存一致性。
- [ ] Interaction Polish：真实 480×320 样机，盲操作、Magic Key 1s 锁屏、双击 250ms、Backspace 2s/500ms、Trackpad 退出及 Dictate 起止状态；对比 Geek 与非 Geek 用户任务完成时间、误触率、学习成本和主屏注意力。
- [ ] 最终视觉系统：正确键名/顺序、4+4+1 分组、色彩与固定热区、状态真实性、原始设计图复盘。错误图仅作为历史资料，不做开发依据。

## 10. 设计图归档与偏差台账

两批各 10 张，A 为首次生成（Agent / Workspace / Back / Backspace / Dictate），B 为第二次纠正顺序但误称 Common 的生成。原始 PNG 不修图、不丢弃；目录 `images/A/`、`images/B/`；每图均标记历史稿、未签核。后续统一整理，新图以 v0.5 决策为准。界面绘制的时间、连接、执行和录音状态均为示意，不构成真实回执。所有原图为 1448×1086 的产品效果图，不是 480×320 的实际可运行 UI。

| ID | 内容 | 已知偏差/保留价值 |
| --- | --- | --- |
| A01 | Agent 单击 | 键序/名称错误；九宫格可参考，说明文字过多 |
| A02 | Agent 选中 | 键序错误；增加确认/历史任务与未经确认的会话状态 |
| A03 | Workspace 单击 | 键序错误；保留九格思路，当前桌面需回执 |
| A04 | Workspace 双击 | 键序错误；往返示意可参考，不能凭设备猜测历史 |
| A05 | Back 单击 | Back 已取消；仅历史探索 |
| A06 | Back 长按 | Back 已取消；仪表盘非正式需求 |
| A07 | Backspace 短按 | 键序错误；2.8s 超过初始 2s；四格可参考 |
| A08 | Backspace 长按 | 键序错误；触控板需减少说明、保留 Copy/Paste |
| A09 | Dictate 单击 | 键序错误、双键高亮；听写开关思路可参考，勿虚报录音 |
| A10 | Dictate 长按 | 键序错误；波形与按住说话反馈可参考，移除示例指令堆叠 |
| B01 | Agent 单击 | 第二键误称 Common；九宫格可参考 |
| B02 | Agent 选中 | Common 错；仍多一次确认及虚构会话信息 |
| B03 | Common 单击 | 应为 Magic Key；未按 4+4+1 分组，末位应 Lock Screen |
| B04 | Common 触发 | 应为 Magic Key；两个动作不应同时默认触发，勿虚报成功 |
| B05 | Workspace 单击 | Common 错；第三键位置已正确，九格可参考 |
| B06 | Workspace 双击 | Common 错；状态需宿主真实反馈 |
| B07 | Backspace 短按 | Common 错；5s 错，应 2s；长按连删文案错误 |
| B08 | Backspace 长按 | Common 错；触控区域不必分割说明，剪贴板按钮可参考 |
| B09 | Dictate 单击 | Common 错；说明太多，录音状态需回执 |
| B10 | Dictate 长按 | Common 错；顶栏模式、示例指令需精简，按住/松手语义可参考 |

视觉打磨阶段尚未生成符合 v0.5 的正式新稿；本次任务只归档既有图片及新决策，不冒充最终设计。
