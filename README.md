<div align="center">

# 全案汇报前期网页版（`quanan-huibao`）

**将建筑 / 室内 CAD 平面图（DWG / DXF / 矢量 PDF）结合外观实景照与软装参考图，一键生成画廊级 4K 网页端 3D 交互白模汇报系统**

桌面 4K + 手机自动适配 · 60 FPS 丝滑切层/分层 · 3D 边线吸附测距 · 3500K–5000K 渐亮夜景 · 全自托管 Three.js 零海外 CDN 延迟

[![License: MIT](https://img.shields.io/badge/License-MIT-002FA7.svg)](LICENSE)
[![Engine: Three.js r172](https://img.shields.io/badge/Engine-Three.js_r172_Self--Hosted-1d1d1f.svg)](templates/lib/three)
[![Skill](https://img.shields.io/badge/Agent_Skill-quanan--huibao-002FA7.svg)](SKILL.md)

<br />

<img src="assets/preview-day.jpg" alt="全案汇报前期网页版 3D 建筑白模日间全景" width="88%" />

</div>

---

## 核心特性

| 夜间 4000K 渐亮光影与立体家具投影 | 浅蓝灰剖切面与 3D 边线吸附测距 |
| :---: | :---: |
| <img src="assets/preview-night.jpg" alt="夜间 4000K 建筑灯光与家具投影" width="100%" /> | <img src="assets/preview-measure.jpg" alt="两点自由 3D 边线吸附测距" width="100%" /> |

- **风格驱动建模与客餐厅背景墙聚焦**
  - 启用 Skill 后主动询问设计风格与参考图：有参考图则严格按参考图建模立面造型，无参考图则联网搜索对应风格自主建模；
  - 背景墙建模严格聚焦**客餐厅**（客厅/餐厅/会客厅主背景墙），**厨房、卧室、卫生间、书房不建背景墙**，兼顾表现力与白模空间克制感。
- **严格忠于 CAD 图纸（1:1 叠图硬门禁）**
  - 内置 5 cm 形态学墙体提取（`scripts/grid.mjs`）、4 cm 家具 OBB 自动提取（`scripts/furn.mjs`）与门弧朝向读取（`scripts/doors_from_cad.mjs`），配套 `validate_white.mjs`、`cad_check.mjs`、`overlay_check.py` 与 `capture.mjs` 自动化校验；
  - 区分 `flat`（平层）/ `duplex`（复式）/ `villa`（别墅）建筑类型，弧形墙角支持墙体、楼板、内腔与定制柜联动建模，全楼层统一哑光浅蓝灰（`#55667a`）建筑剖切面。
- **两段式法式线稿开场首页**
  - 第一幕零延迟展示项目标题与 `0% → 100%` 实时百分比进度条；
  - 第二幕走满 `100%` 后由纯 GPU 合成羽化幕帘带动建筑线稿缓升与落叶轻飘，点击“进入白模空间”平滑入场。
- **4K 画廊画质 + 60 FPS 丝滑切层/分层**
  - 桌面端锁定原生 2× DPR（`3840×2160`）、`4× MSAA`、`4096×4096` 紧贴地阴影与 `24-sample GTAO`；运动期间动态绕过重渲染并在静止后 `0.38 s` 柔和回升，保证切层与爆炸分层全程 60 FPS 无卡顿；
  - 全屋定制柜体与软装家具双色系分区，支持可动门体、双层褶皱窗帘与三面观光家用电梯（手动选层 + 切层自动跟层）。
- **建筑级夜间灯光、三档色温与严格卧室分区**
  - 支持 **`3500K` / `4000K`（默认）/ `5000K`** 三档亮度归一化色温，切换日夜与场景时呈现柔和**光晕渐亮**动效，并带真实家具立体投影；
  - 严格区分卧室与非卧室（门洞 + 薄隔墙零渗光）：**全屋**全开、**会客**仅开非卧室公区灯、**就寝**仅开卧室灯；自动覆盖地下室车库与夹层挑空空间，并按文字标注中心/区域几何中心自动布光。
- **两点 3D 边线吸附测距工具**
  - 起点与终点均支持墙边/门洞/柜边磁吸（不做强跳顶点）及 `X / Z / 垂直 / 水平` 自动正交吸附，实时显示米 + 毫米与高差；退出测距时自动清空全部测量数据。
- **电脑 / 手机单链接全自动适配 & 移动端 WebGL 防发黑**
  - 同一网址在手机微信 / Safari / Chrome 打开自动切换竖屏广角取景、单指旋转/双指缩放平移与零溢出双排悬浮栏；
  - 彻底消除天空贴图与夜间查表纹理的 `FloatType` 浮点纹理依赖，移动端自动切为原生硬件抗锯齿直出 + 硬件半球天光补光，真机明亮通透不发黑。
- **100% 自托管 Three.js 与防缓存部署**
  - 全部 17 个 Three.js r172 ES 模块内置于 `templates/lib/three/`，国内打开零海外 CDN 延迟；配合导入图完整性校验与 `?v=<release>` 防缓存机制，一键直传 Cloudflare Pages。

---

## 快速安装与使用

### 1. 安装 Skill

```bash
# 安装到 Antigravity / Claude Code / Codex 等全局 Skills 目录
git clone https://github.com/Eidosss/quanan-huibao.git ~/.gemini/config/skills/quanan-huibao
```

### 2. 在对话中调用

准备好项目 CAD 图纸（DWG / DXF / 矢量 PDF），可选附带建筑外观实景照与软装参考图，直接告诉 AI：

```text
请调用 quanan-huibao 技能，根据这些 CAD 平面图（及外观/参考图）为我生成网页版 3D 建筑白模。
先在本地预览并完成核对与精修，经我审核确认后再同步上线。
```

---

## 仓库目录结构

```text
.
├── SKILL.md                      # AI Agent 标准 Skill 入口（硬红线 + 全流程 + 验收清单）
├── README.md                     # 本说明文档
├── docs/
│   ├── production-rules.md       # 实战固化生产规则（4K/60FPS、移动端防发黑、灯光分区、测距、防缓存部署）
│   ├── aesthetic-spec.md         # 建筑画廊白模视觉与双色系规范
│   ├── cad-semantics.md          # CAD 语义判读手册（混层、楼梯、门向、下沉庭院/采光井）
│   ├── cad-preparation.md        # CAD 图层清理与导出清单
│   └── visual-refinement.md      # 红框截图闭环精修指南
├── scripts/                      # CAD 矢量/网格/家具提取、自动门禁校验、无头实拍与本地静态服务
├── templates/
│   ├── index.html                # 通用 3D 白模入口页（含两段式法式开场与双端响应式结构）
│   ├── css/model.css             # 桌面 + 手机竖屏/横屏响应式画廊 UI 样式
│   ├── js/                       # Three.js 白模引擎（app / build / scene-builder / nightlight / components / env / measure）
│   ├── lib/three/                # 100% 本地自托管 Three.js r172（17 个核心与后处理 ES 模块）
│   └── schema/                   # 跨层标定 cal.json 与 white.json 数据规范
└── assets/                       # 脱敏成品效果预览图
```

---

## 网页端交互快捷键

| 按键 | 功能 | 按键 | 功能 |
| :---: | :--- | :---: | :--- |
| `0` | 全景模式 | `Space` | 日间 / 夜间渐亮切换 |
| `E` | 多层 60 FPS 爆炸分层 | `L` | 切换夜间场景（全屋 / 会客 / 就寝） |
| `1–5` | 单层剖切（电梯自动跟层） | `K` | 切换光源色温（3500K / 4000K / 5000K） |
| `T` | 纯顶视平面切换 | `M` | 开启 / 退出 3D 测距（退出自动清空） |
| `D / C / V` | 开关全屋门体 / 窗帘 / 切换电梯 | `B / H / ESC` | 房间标注 / 隐藏界面 / 取消退出 |

---

## License

MIT License — 详见 [LICENSE](LICENSE)。
