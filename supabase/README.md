# 让访客互相看见弹幕

默认情况下，祝福只在同一浏览器、同一站点的标签页之间同步。本机最多保留最近 5 条，超过 24 小时就不再显示。清除站点数据可以删除本机记录。

要让不同设备上的访客共享祝福，可以给 GitHub Pages 配置一个独立的 Supabase 项目。开启后，**昵称和祝福会公开展示**。已有的本地记录不会上传。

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

- 页面首次打开时显示最多 5 条近期祝福，随后每 4 秒读取最近 20 条。后台标签页暂停读取，断线后逐步延长重试间隔。离线期间可能错过部分弹幕。
- 数据表只记录随机消息编号、昵称、祝福和服务器时间。通过[行级安全策略](https://supabase.com/docs/guides/database/postgres/row-level-security)限制匿名读取范围为最近 24 小时，过期记录会在下一次成功写入时删除。若需要无人访问时也清理，可在 [Supabase Cron](https://supabase.com/docs/guides/cron/quickstart) 中每小时执行以下 SQL。

  ```sql
  delete from public.holiday_messages where created_at <= now() - interval '24 hours';
  ```

- 昵称最多 12 个 Unicode 码点，祝福最多 60 个。同一昵称每 2 秒可发 1 条，全站每 5 秒最多 20 条。匿名访客可以重名。此配置适合小范围节日分享，没有身份验证和内容审核。管理员可在 Table Editor 中删除不当记录。
