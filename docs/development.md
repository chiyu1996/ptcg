# PTCG：可能是假的 · 开发指南

[返回项目介绍](../README.md) · [剧情与数值配置](game-config.md) · [Windows 桌面版](windows-desktop.md)

## 项目结构

```text
ptcg/
├── src/
│   ├── pages/                 # 柜台、开包、收藏册、评级、委托、账本等页面
│   ├── components/            # 窗口、卡牌选卡器、人物立绘、统计面板等共用组件
│   ├── game/                  # reducer、存档、经济、定价、评级、委托、拍卖等规则
│   ├── data/
│   │   ├── story/             # 剧情、台词、顾客、升级指导、新闻与活动
│   │   └── balance/           # 定价、评分、交易、行情、拍卖、卡包数值与概率
│   ├── hooks/                 # 窗口导航、回退与页面交互 Hook
│   ├── lib/                   # 本地化、卡名、收藏筛选、随机 ID 等工具
│   ├── styles/                # global、pages、components 样式，入口为 index.css
│   └── assets/                # 源码引用的项目内素材
├── server/                    # 网页服务、卡图缓存、目录接口与静态资源回退
├── desktop/                   # Electron 主进程、预加载脚本、资源与安全策略
├── public/                    # 卡图、卡包、人物、店铺场景、图标和音频
├── scripts/                   # 构建、单文件导出、素材处理、种子与桌面验证
├── docs/                      # 玩家指南、经营规则、数值说明和开发文档
├── test/                      # 单元测试、浏览器验证、存档、截图与日志（本地测试产物）
├── dist/                      # 前端构建输出
├── release/                   # 桌面打包与单文件输出
├── .cache/                    # 本地运行缓存
├── package.json               # 依赖、脚本和版本号
├── vite.config.ts             # 前端构建与开发服务配置
└── electron-builder.yml       # Windows 桌面安装包配置
```

核心依赖方向是：页面与组件调用 `src/game/` 中的规则和 `src/lib/` 中的工具，规则模块读取 `src/data/` 配置；`server/` 和 `desktop/` 分别提供网页服务与 Windows 桌面外壳。调整规则时优先改 `src/game/`，调整数值或文案时优先改 `src/data/`。

具体配置位置见[配置文件位置](game-config.md#配置文件位置)，场景与样式约定见[店内场景界面](game-scenes-ui.md)。

## 本地开发与验证

使用 Node.js 22.18+，项目已在 Node.js 24 下验证。

```powershell
npm ci
npm run dev
```

开发地址为 [http://127.0.0.1:5188](http://127.0.0.1:5188)，API 默认端口为 3001。运行 `npm run build` 和 `npm start` 后，生产服务在 [http://127.0.0.1:3001](http://127.0.0.1:3001) 提供页面与 API，可用 `PORT` 更改端口。

## 网页打包

### 单文件网页版

运行 `npm run build:html` 会生成 `release/PTCG-<版本>-single.html`，可以直接双击游玩，不需要启动服务器。基础资源与部分卡图已内置，其他卡图仍由 TCGdex 在线提供，首次展示时需要网络。

### 哔哩哔哩 Toy 网页包

运行 `npm run build:toy` 会生成供 Toy 上传的 `release/PTCG-<版本>-toy.zip`，同时保留解包目录 `release/PTCG-<版本>-toy/`。入口页与脚本、样式、图片均分开保存，入口文件小于 Toy 的 1 MiB 限制，压缩包小于 50 MiB。

运行 `npm run preview:toy` 会在 `http://127.0.0.1:5190/toy/preview/index.html` 按 Toy 的子路径方式预览。Toy 会把作品放在 `/toy/<slug>/` 下，页面、脚本和样式里的资源地址必须使用相对路径。`npm run test:toy` 会把 ZIP 放在模拟子路径下检查路径、体积和移动端运行情况。

Toy 版会打包低清卡图与压缩后的场景素材，停用第三方卡图服务和站外入口。上传前需要开启访问者水印，或者为输入框接入官方安全检查。具体发布要求见 [Toy 发布说明](toy-publishing.md)。

| 命令 | 用途 |
| --- | --- |
| `npm test` | 游戏规则、存档、服务端和桌面协议测试 |
| `npm run typecheck` | TypeScript 类型检查 |
| `node scripts/test-game-session.cjs --web` | 开发服务运行时，用独立 Chromium 档案试玩 |

## Windows 桌面版开发与打包

在 Windows x64 上使用 Node.js 22.18+（本次以 Node.js 24 验证），第一次准备运行时和打包工具需要联网：

```powershell
npm ci
npm run desktop
```

`npm run desktop` 构建前端并启动开发用桌面程序。其他命令见下表。

| 命令 | 作用 |
| --- | --- |
| `npm run desktop:prepare` | 准备 Electron 运行时；优先使用已安装版本或通过 SHA-256 核验的本机下载缓存 |
| `npm run desktop:pack` | 构建 `release/win-unpacked/`，用于快速验证 |
| `npm run desktop:dist` | 构建安装版与免安装版 EXE，不上传发布 |
| `npm run test:desktop` | 用隔离存档测试实际的 `win-unpacked/PTCG.exe` |
| `npm run test:desktop:portable` | 验证免安装 EXE 自解压、实际开包、品相翻面与重启存档 |
| `npm run test:desktop -- --development` | 使用开发 Electron 运行时验证项目 |

验证单独输出的版本时，在同一个 PowerShell 窗口先运行 `$env:PTCG_RELEASE_DIR = (Resolve-Path release).Path`，再执行桌面测试。

版本号来自 `package.json`；文件命名、图标和 NSIS 选项见 `electron-builder.yml`，应用入口为 `desktop/main.cjs`。`release/` 已加入 Git 忽略。`npm run dev`、`npm run build` 和 `npm start` 仍用于原有网页版。

应用仅打包构建后的界面、服务端运行文件、生产依赖和必要素材，不打入项目 `.cache`、用户存档或开发测试。渲染页面不获得 Node.js 权限，窗口启用隔离与沙箱。桌面测试使用 `.cache/session-*` 下的独立 profile，不修改玩家的网页版或正式桌面进度。

公开分发前仍需核对第三方卡图、角色与商标的使用范围；原素材来源说明保留在项目中。

## 规则与数值文档

精确费用、概率、收益、开放条件和结算规则由以下文档维护：

- [经营规则](business-rules.md)
- [单卡定价](market-prices.md)
- [卡包价格依据](pack-prices.md)
- [中文卡名](card-names.md)
- [卡牌品相](card-condition.md)
- [剧情与数值配置](game-config.md)
