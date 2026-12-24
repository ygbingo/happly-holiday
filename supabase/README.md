# 让访客互相看见弹幕

每次打开网页都会从最新一条开始回放历史祝福，最后一条离开画面后自动开始下一轮。新消息优先插播，随后从原来的位置继续回放。新祝福也会加入之后的循环。未配置 Supabase 时，祝福保存在当前浏览器的站点存储中，同站标签页之间可同步。存储空间由浏览器管理，清除站点数据会删除本地记录。

要让不同设备上的访客共享祝福，可以给 GitHub Pages 配置一个独立的 Supabase 项目。开启后，**昵称和祝福会永久保存并公开展示**。已有的本地记录不会上传。

## 升级旧项目

原先使用 `read_recent` 策略的项目，在 SQL Editor 中执行一次 [retain-wishes.sql](./retain-wishes.sql)，然后部署新版网页。脚本保留现有数据和发送频率限制。如果自行配置过旧版文档里的定时清理任务，需在 Supabase Cron 中停用对应任务。新项目直接使用下方的建表脚本。

## 开启共享

1. 在 Supabase 项目中打开 SQL Editor，执行一次 [setup.sql](./setup.sql)。确认项目启用了 Data API，并向它开放 `public` 架构。
2. 从项目的 Connect 面板复制项目 URL 和 [Publishable key](https://supabase.com/docs/guides/getting-started/api-keys)。也支持旧版 `anon` 密钥。浏览器能读到所有 `VITE_` 变量，**不要填入 `service_role`、`sb_secret_` 或数据库密码**。
3. 本地开发时，在仓库根目录的 `.env.local` 填入下面两个值，重启开发服务器。部署时，将同名值设为 GitHub Actions 的仓库变量，确保构建步骤能读取它们，再运行一次部署工作流。

   ```dotenv
   VITE_SUPABASE_URL=https://your-project.supabase.co
   VITE_SUPABASE_ANON_KEY=sb_publishable_your_key
   ```

4. 用两台设备打开同一网址，保持页面可见。在其中一台发送祝福，另一台通常会在 4 秒左右看到它。要切回本地模式，移除两个变量并重新构建部署。

## 数据与维护

- 每次打开先读取最近的祝福，随后根据播放进度分批加载更早的记录。之后的循环使用本次打开时已经收到的祝福。页面在前台时每 4 秒检查新消息，无需刷新。断线后逐步延长重试间隔。
- 数据表只记录随机消息编号、昵称、祝福和服务器时间。通过[行级安全策略](https://supabase.com/docs/guides/database/postgres/row-level-security)和表权限允许匿名访客读取历史、新增祝福，禁止访客修改或删除记录。没有自动过期或清理任务。
- 昵称最多 12 个 Unicode 码点，祝福最多 60 个。同一昵称每 2 秒可发 1 条，全站每 5 秒最多 20 条。匿名访客可以重名。此配置适合小范围节日分享，没有身份验证和内容审核。管理员可在 Table Editor 中删除不当记录。
