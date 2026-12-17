# Windows 桌面版

《PTCG：可能是假的》可打包为独立的 Windows EXE，支持 Windows 10／11 x64。Electron 内置浏览器与 Node.js 运行环境，Express 服务随应用启动并仅监听本机随机端口；玩家无需安装 Node.js、手动开终端或运行网页开发服务。

## 直接游玩

默认构建输出在项目的 `release/` 目录。本次构建单独保存在 `release/build-20261216/`，旁边的 `SHA256SUMS.txt` 可用于核对文件。

| 文件 | 用途 |
| --- | --- |
| `PTCG-Portable-1.0.0-x64.exe` | 免安装版，双击启动。首次启动会先解压运行文件，请稍候。 |
| `PTCG-Setup-1.0.0-x64.exe` | 安装版，可选安装目录，创建桌面与开始菜单快捷方式。安装到当前用户，无需管理员权限。 |
| `win-unpacked/` | 已打包的应用目录，用于开发验证；分发此目录时需要保留其中全部文件。 |

免安装版的「免安装」指程序启动方式，存档仍统一写入用户数据目录，不随 EXE 存放。两种版本使用同一份桌面进度；同时启动第二个实例会聚焦已经打开的窗口。升级前建议导出备份。当前构建没有数字签名，Windows 可能显示未知发布者或 SmartScreen 提示。

窗口菜单可打开存档与缓存目录，F11 切换全屏。关闭窗口会退出内置服务。桌面版使用稳定的 `pokemart://app/` 来源，内置服务端口变化、移动程序位置或更新应用不会创建另一份存档。

## 存档、图片与联网

默认数据位置：`%APPDATA%\PokeMart`，通常为 `C:\Users\你的用户名\AppData\Roaming\PokeMart`。

| 位置 | 内容 |
| --- | --- |
| `Local Storage/` 等 Chromium 数据目录 | 本机游戏进度与界面数据，由应用管理 |
| `cache/images/` | 已下载卡图，优先读本地，缺失时再下载 |
| `cache/catalog/` | 已获取的系列与卡牌目录缓存 |
| `logs/startup.log` | 启动失败时的错误日志 |

卸载默认保留应用数据，更新不会清空进度。删除整个用户数据目录会同时移除桌面存档与缓存。请使用游戏内导出功能保管可迁移的 JSON 存档，不手动修改 Chromium 数据文件。

人物、店铺背景、卡背、精选系列资料和内置卡图随程序打包。首次请求额外系列或图片需要联网，下载成功后优先读取本地缓存。

## 从网页版继续经营

1. 在网页版标题页打开「加载存档」，点击对应小店旁的「导出」，保存 JSON 文件。
2. 启动 EXE，从标题页进入「加载存档」，点击「导入存档」，选择该文件。
3. 核对预览的营业日与现金，确认后继续经营。

网页与桌面各自保存进度。导入时会校验数据，确认后占用一个新的存档位。导出的 JSON 记录最近一次日结保存的进度，卡图由目标设备读取本地资源或下载。

## 开发与打包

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

验证单独输出的版本时，在同一个 PowerShell 窗口先运行 `$env:PTCG_RELEASE_DIR = (Resolve-Path release/build-20261216).Path`，再执行桌面测试。

版本号来自 `package.json`；文件命名、图标和 NSIS 选项见 `electron-builder.yml`，应用入口为 `desktop/main.cjs`。`release/` 已加入 Git 忽略。`npm run dev`、`npm run build` 和 `npm start` 仍用于原有网页版。

应用仅打包构建后的界面、服务端运行文件、生产依赖和必要素材，不打入项目 `.cache`、用户存档或开发测试。渲染页面不获得 Node.js 权限，窗口启用隔离与沙箱。桌面测试使用 `.cache/session-*` 下的独立 profile，不修改玩家的网页版或正式桌面进度。

公开分发前仍需核对第三方卡图、角色与商标的使用范围；原素材来源说明保留在项目中。
