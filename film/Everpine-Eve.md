# Everpine 冬枝 · 钟楼下见

新版主片 **Everpine-Eve.mp4** 为 36 秒横版，配有 16 格分镜 **Everpine-Eve.jpg**。完整选项展示仍由 Everpine-Features 承担。前一个 36 秒版本 Everpine-Launch 原样保留。

| 时间 | 画面与功能 |
| --- | --- |
| 0–3 秒 | 雪景球旋转，钟楼、路灯、松树和两位居民依次进入视野 |
| 3–9 秒 | 切换树形，展示选定的拆信时间，复制邀请链接 |
| 9–12 秒 | 挂件快速掠过，热可可从图标变成立体杯子 |
| 12–16.6 秒 | 信纸换色，手写约定，合上信封并加盖火漆 |
| 16.6–20.8 秒 | 私密信挂到树上，说明正文在本机加密 |
| 20.8–27.6 秒 | 倒计时归零，收到邀约的朋友展开信纸 |
| 27.6–31.8 秒 | 俯视镜头推至钟楼广场，两人走近、招手。画面提示同屏需要主动开启 |
| 31.8–36 秒 | 品牌、站点与署名 |

## 视觉和声音

毛笔标题使用项目已有的马善政字体，信笺与结尾短句用华文行楷。日期、时间和操作提示保留清楚的常规字体。沿用项目原创乐曲《檐下微光》。画面为功能动画，时间、邀约和人物均为演示，不涉及站内用户数据。实际操作与可见范围由站内设置决定。

三维镜头采用 Three.js 逐帧渲染。复用小镇房屋、钟楼、树木、服饰和人物骨骼，另建桌面雪景底座、八点钟面、釉面可可杯、棉花糖和热气。为适配圆形底座，合成时省略方形宅地围栏，网站模型和地块不受影响。挂件展示中的三维特写和雪景球属于宣传片演绎。产品原有树形、挂件和信纸直接来自项目。镜头字幕不把拆信时间描述为加密保证。

## 本机重渲染

在仓库根目录执行，使用 Node 24、Edge、FFmpeg 8 和项目原有依赖。字体环境包括 Windows 上的华文行楷、微软雅黑、Georgia 和 Baskerville Old Face。无须修改网站、启动后端或连接生产环境。

~~~powershell
npm --prefix web ci
npm install --prefix .runtime/film --no-save @napi-rs/canvas@0.1.80
node film/score.cjs
node film/eve-models.cjs render
node film/launch.cjs --eve
node film/launch.cjs render --eve
ffprobe -v error -show_entries stream=codec_name,pix_fmt,width,height,avg_frame_rate,nb_frames,duration,sample_rate,channels film/Everpine-Eve.mp4
ffmpeg -v error -xerror -i film/Everpine-Eve.mp4 -f null -
~~~

三维缓存共 295 张 PNG，含转场的首尾余量。命令中带 --eve 才选择新版合成。单独运行 eve-models.cjs 不带 render 参数只出少量样帧。MP4 和分镜图沿用仓库忽略规则，随本地交付保留。