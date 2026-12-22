# 《PTCG：可能是假的》开发日记 · 找出破绽

横屏 16:9，40 秒，1080p60，原创 120 BPM 配乐和动作音效，无旁白。卖家的开价和推荐价直接从当次柜台读取。封面使用同一张卡的镜像正面，片尾展示连续经营 50 天的真实账本。上一版成片保留在 `release/trailer/`。

| 时间 | 画面与声音 |
| --- | --- |
| 0–3 秒 | 卖家开价，切到卡面。请观众找出异常。 |
| 3–6 秒 | 门铃响起，从晴空镇街景切回店内。 |
| 6–15 秒 | 从上沿撕开卡包，依次翻牌。第 11 秒手动揭晓月亮伊布 ex，再看卡面和收藏册。 |
| 15–19 秒 | 第一笔交易给买家加价 10%，第 18 秒落收银声。 |
| 19–31 秒 | 回到卖家的报价，用放大镜看反向印刷的卡名和数字，选择「正面整张镜像」。第 28 秒盖章，随后对质报警。 |
| 31–34 秒 | 满分评级卡、后街举牌、福袋扭蛋机各一秒。 |
| 34–36 秒 | 从本轮第 50 天结算存档打开「游戏统计」，展示累计结余。 |
| 36–40 秒 | 片名、关注开发日记的邀请及非官方声明。 |

## 拍摄准备

在仓库根目录运行。先安装项目 npm 依赖和 Playwright Chromium。合成使用 Windows、Python 3.15 和 `C:/Windows/Fonts/NotoSansSC-VF.ttf`。FFmpeg 随 Python 依赖安装。

```powershell
python -m venv .cache/trailer/venv
.cache/trailer/venv/Scripts/python.exe -m pip install numpy==2.5.5 Pillow==13.0.0 imageio-ffmpeg==0.8.2
```

先用独立存档连续经营 50 天，在第 50 天打烊、尚未关闭结算页时保留存档副本。默认从 `test/long-play/logs/evidence/day-50.json` 读取，也可在 PowerShell 里用 `$env:TRAILER_SAVE` 指向其他同进度的 JSON 文件。存档、缓存和成片只在本地保存。

## 录制与合成

```powershell
node scripts/trailer/capture.cjs
.cache/trailer/venv/Scripts/python.exe -B scripts/trailer/audio.py
.cache/trailer/venv/Scripts/python.exe -B scripts/trailer/render.py --preview
.cache/trailer/venv/Scripts/python.exe -B scripts/trailer/render.py
Copy-Item scripts/trailer/Bilibili.md release/trailer-evidence/Bilibili.md
```

录制器启动本机游戏服务，每段使用新的 Chromium 会话。可在录制命令后指定 `opening`、`counter`、`montage` 或 `report` 单独重拍。缓存和预览图 `edit0.jpg`、`edit1.jpg` 位于 `.cache/trailer/evidence/`。输出目录为 `release/trailer-evidence/`，再次合成会覆盖同名文件。

开包和柜台各使用固定种子的演示档。开包要求第一包末张为 SV8a-217。柜台先卖出一张卡，再接待带来镜像假卡的卖家。评级和后街镜头使用后期演示档，拍卖和福袋分两个晚上拍摄。只有账本镜头使用本轮连续试玩的结算档。

复拍后核对 `sale.json`、报价和封面卡面，按实际录制的时间调整剪辑点。检查卡图加载、字幕遮挡、选中证据、警员到场和片尾账本。完整解码成片并核对声画时长。对外发布前请核实第三方素材的使用范围。
