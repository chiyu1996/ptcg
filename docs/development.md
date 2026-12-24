# PTCG：可能是假的 · 开发指南

[返回项目介绍](../README.md) · [剧情与数值配置](game-config.md) · [Windows 桌面版](windows-desktop.md)

## 本地开发与验证

使用 Node.js 22.18+，项目已在 Node.js 24 下验证。

```powershell
npm ci
npm run dev
```

开发地址为 [http://127.0.0.1:5188](http://127.0.0.1:5188)，API 默认端口为 3001。运行 `npm run build` 和 `npm start` 后，生产服务在 [http://127.0.0.1:3001](http://127.0.0.1:3001) 提供页面与 API，可用 `PORT` 更改端口。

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
- [工作室委托](workshop-commissions.md)
- [剧情与数值配置](game-config.md)
