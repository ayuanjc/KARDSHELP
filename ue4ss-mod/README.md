# KARDS_Export — 让 KARDSHELP 读到你的真实收藏

这是一个 UE4SS Lua 模组：进入游戏后把客户端内存里的收藏（`CardLibrary.filteredCardsOrdered`）写成 TSV，KARDSHELP 的「一键读取我的收藏」按钮读它。

## 一次性安装

1. 装 UE4SS v4.0.0 到 KARDS 的 Win64 目录（Steam 库通常是 `steamapps/common/KARDS/KARDS/Binaries/Win64`）。
   下载：https://github.com/UE4SS-RE/RE-UE4SS/releases/tag/v4.0.0 → `UE4SS_v4.0.0.zip`。
   解压后该目录里应有 `dwmapi.dll` 与 `ue4ss/UE4SS.dll`。
2. 把本目录（`KARDS_Export`）整个复制到 `.../Win64/ue4ss/Mods/` 下。
3. 编辑 `.../Win64/ue4ss/Mods/mods.txt`，在 `Keybinds : 1` 之前加一行：

   ```
   KARDS_Export : 1
   ```

4. 用 Steam 启动游戏：`steam://rungameid/544810`。直接跑 kards.exe 会报「steam 凭证无法初始化」。
5. 进游戏后打开一次「收藏」界面，等 20 秒左右（或按 Ctrl 无关的 `F7` 手动导出）。
6. 回到 KARDSHELP 点「一键读取我的收藏」。

## 输出

`ue4ss/Mods/KARDS_Export/Output/kards_collection.tsv`，制表符分隔：

```
deck_id	card_type	count	gold_card_count	wanted_card_count	recently_crafted_count
-1	card_unit_welsh_guards	4	1	0	0
```

`log.txt` 记录每次自动/手动导出的行数，出问题时先看它。

## 说明

- 模组只读内存、只写本地文件：不联网、不改游戏数据、不参与对局逻辑。
- 收藏由服务端下发，客户端内存里就有全量，所以进一次收藏界面即可。
- 改模组后必须重启游戏才会重新加载。
- 如果 `log.txt` 里出现 `filteredCardsOrdered unavailable`，通常是因为还没打开过收藏界面。