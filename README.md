# 外滩圣诞树

黄浦江上有两艘游船，红雀偶尔飞过钟楼。树上的小松鼠会沿着枝条向上爬，停下来抱着橡果啃一会儿，再钻回枝叶里。

[打开互动圣诞树](https://ygbingo.github.io/happly-holiday/) · [查看 14 秒互动演示](docs/christmas.mp4) · [查看手机竖屏效果](docs/mobile.jpg)

![夜晚的像素外滩与可旋转的圣诞树](docs/preview.jpg)

## 在浏览器里玩

- **找松鼠**。点松鼠，它会停下来看你、歪头甩尾，附近的树灯随之亮起。它藏好以后，点树枝就能把它叫回来。键盘也可用 Tab 选中松鼠，再按 Enter。
- **转动圣诞树**。在树上左右拖动，松手几秒后继续自动缓转。
- **切换风景**。网页默认跟随访客设备的时区。05:00 起是清晨，11:00 起是午间，17:00 起是夜晚。右上角可以选时段或恢复自动切换。
- **听音乐**。点音符播放《Jingle Bells》，再次点击暂停。录音按 [1888 年出版的公版乐谱](https://files.hawaii.gov/dags/archives/M93/M93-17-135_o.pdf#page=112)渲染，详见[音乐来源](public/audio/SOURCE.txt)。
- **发弹幕**。昵称最多 12 个字，祝福最多 60 个字。输入后按 Enter 或点发送。线上网站会永久保存并公开展示昵称和祝福。历史祝福从最新一条开始循环播放，新祝福优先插播，随后也会加入循环。请勿填写私人信息。自行部署时可按[多人弹幕说明](supabase/README.md)配置共享。

启用系统的“减少动态效果”时，页面初始暂停自动动画。点播放图标可启动。3D 交互需要 WebGL 2。无法启用时，网站会播放对应时段和屏幕方向的动画短片，仍可使用音乐和弹幕，但无法拖树和点击松鼠。

## 本地运行

使用 Node.js 24 和 npm。在项目根目录运行以下命令，用浏览器打开终端打印的本地地址。

```sh
npm ci
npm run dev
```

`npm test` 检查时段边界、松鼠交互、弹幕验证、标签页同步和共享请求。运行 `npm run build` 构建，`npm run preview` 预览。构建输出在 `dist/`，用 HTTP 服务访问。网址和资源路径兼容仓库子目录。

## 部署到 GitHub Pages

每次推送到 `main`，[Publish Christmas card](https://github.com/ygbingo/happly-holiday/actions/workflows/pages.yml) 都会自动安装依赖、运行测试、构建并发布到 [GitHub Pages](https://ygbingo.github.io/happly-holiday/)。无需提交 `dist/`。要手动重新部署，在该工作流中选择 **Run workflow**，选中 `main`。

在新仓库中使用本项目时，先在 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**。如需启用共享弹幕，按[多人弹幕说明](supabase/README.md)设置仓库变量 `VITE_SUPABASE_URL` 与 `VITE_SUPABASE_ANON_KEY`，然后重新部署。这两项会写入公开网页，只能用项目 URL 和公开密钥。

部署流程参考 [GitHub Pages 工作流文档](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)和 [Vite 静态部署指南](https://vite.dev/guide/static-deploy.html#github-pages)。

## 美术与代码

- [树模型生成脚本](tools/tree.py)通过 Blender 构建 22 层错开的针叶枝条、树干和立体金星。安装 Blender 并把 `blender` 加入 PATH 后，运行 `npm run model` 可重新导出 [fir.glb](public/models/fir.glb)。站点构建使用已导出的文件，无需安装 Blender。
- [Three.js 场景](src/scene.js)实时绘制枝叶、挂饰、礼盒、雪人、红雀和松鼠。[松鼠动作](src/climber.js)控制抓枝、攀爬和响应点击，[动物模型](src/wildlife.js)控制四肢关节、毛发和表情。
- [外滩背景](public/bund/)为本项目生成的六张像素风景图。云、流星、窗灯、波光和游船由 [bund.js](src/bund.js) 和 [ferry.js](src/ferry.js) 实时绘制。[兼容模式短片](public/postcards/)从页面逐帧录制。
- 字体与 Three.js 的许可证在 [public/licenses](public/licenses/)。
