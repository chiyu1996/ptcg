# 正面站立的像素来客

柜台、人物档案和缩略图统一使用朝南（面向玩家）的地图人物站立帧，替代原来的战斗姿势。400 个存档人物 ID 及轮换顺序保持兼容。

素材来自 [pret/pokeemerald](https://github.com/pret/pokeemerald/tree/master/graphics/object_events/pics/people) 与 [pret/pokefirered](https://github.com/pret/pokefirered/tree/master/graphics/object_events/pics/people)，提取第一个 16×16 或 16×32 站立帧，索引 0 转透明并裁去空边；排除骑行、冲浪、游泳、钓鱼、跑步及卧倒等动作。采用 172 个去重原型，另有 228 个服装配色变体，共 400 张不同可见像素的本地图片，并非 400 个不同的原作角色。配色处理保留轮廓与肤色。原作角色、美术和商标属于相应权利人。

逐文件来源、裁切参数、配色编号、尺寸、边界和 SHA-256 在 `src/data/trainer-front-sprites.json`；清单同时记录上游归档的 SHA-256。原名能对应地图素材时优先匹配，其余 ID 是兼容存档的随机来客外观标识，不表示原作角色身份。

重建：将两仓库 master 分支 ZIP 分别保存至 `.cache/front-trainers/emerald.zip`、`firered.zip`，用带 Pillow 的 Python 执行 `scripts/build-front-trainers.py`。运行游戏不需要访问外部人物图源。
