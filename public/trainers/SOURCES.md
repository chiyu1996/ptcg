# 训练家像素素材

当前柜台、人物档案与缩略图使用根目录中经人工筛选的完整训练家立绘，筛选表为 `src/data/counter-trainers.ts`。柜台只显示上半身，保留原图的脸、发型与整套服装，不再随机拼接身体或服饰。优先使用面向玩家、姿态较平静的立绘；原素材仍存在轻微的头部朝向与手势差异。

`standing/` 中的脚本拼装人物已停用，`front/` 中的 Q 版地图人物也不再作为柜台人物使用。历史文件保留以便对照，不代表当前美术质量已获认可。

运行 `python scripts/build-standing-trainers.py` 可完整重建；需安装 Pillow。清单及像素去重哈希位于 `src/data/trainer-standing-sprites.json`，轻量运行时边界表位于 `src/data/trainer-standing-runtime.json`。预览图生成在 `.cache/standing-trainers/`。

完整训练家立绘保留在根目录，当前从中筛选 40 张用于柜台；Q 版地图站姿保留在 `front/`，当前未使用。以下是原立绘素材来源。

本地保存 400 张经过 PNG、透明边界及可见像素去重验证的训练家图片，总计 308457 字节。

来源：[Pokémon Showdown 训练家目录](https://play.pokemonshowdown.com/sprites/trainers/)，同 poke 项目采用的图源。目录包含游戏人物及社区像素重绘，图片身份沿用来源文件名；不代表全部由本项目原创。Pokémon 角色与商标属于各权利人，社区重绘的权利归对应作者。

逐文件来源为目录地址加 `<id>.png`；尺寸、裁切边界、文件 SHA-256 和可见像素哈希记录在 `src/data/trainer-sprites.json`。未将重复像素、换文件名或代际后缀算作新增素材。

运行 `node scripts/seed-trainers.mjs` 补齐并验证本地资源；加 `--refresh` 重新下载。并发最多 6 个请求，最多重试一次；只有完整取得 400 张后才更新清单。正常游玩只访问本地图片，不请求外部图源。
