# Everpine 冬枝 · 平安夜的来信

一张邀请，一枚热可可挂件，一封约在钟楼下见面的信。全片 36 秒，适合首页、发布动态和演示开场。完整选择目录另见 Everpine-Features。

| 时段 | 画面 |
|---|---|
| 0–3 秒 | 极光与品牌开场 |
| 3–9 秒 | 切换树形，设定平安夜拆信，复制邀请链接 |
| 9–16.6 秒 | 挂件依次飞入，留下热可可。选信纸，写下约定并封口 |
| 16.6–20.8 秒 | 挂件落到枝头，私密信提示 |
| 20.8–27.6 秒 | 时钟走到 20 点，信封打开，朋友读到邀约 |
| 27.6–36 秒 | 冬日小镇灯火亮起，两人会合，片尾展示站点 |

采用项目自有树形、挂件、信纸、冬景和原版动画绘制方法。音乐为 score.cjs 合成的《檐下微光》。画面是产品功能动画，树主和朋友的视角依次出现。片中的来信、时间和选项均为演示，拆信时间在建树时确定。小镇镜头是插画演绎。保留了较长的旧版功能片和之前的配乐生成脚本。

## 重新渲染

使用 Node 24、FFmpeg 8、Windows 字体（楷体、微软雅黑、Georgia、Baskerville Old Face）及仓库原有 web 依赖。在仓库根目录依次运行以下命令。

~~~powershell
npm --prefix web ci
npm install --prefix .runtime/film --no-save @napi-rs/canvas@0.1.80
node film/score.cjs
node film/launch.cjs
node film/launch.cjs render
ffprobe -v error -show_entries stream=codec_name,width,height,avg_frame_rate,nb_frames,duration,sample_rate,channels film/Everpine-Launch.mp4
~~~

第三、四、五步分别生成原声、16 格分镜预览和 MP4。视频为 1920 × 1080，30 fps，H.264，AAC 双声道。字体替换可能改变排版。MP4 和 JPG 按现有规则仅在本地保留。
