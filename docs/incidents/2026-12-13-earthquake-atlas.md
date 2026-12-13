# 全球地震目录故障记录 · 2026-12-13

时间均为 UTC。记录从首次复现开始，实际中断起点、影响人数及暂停原因未知。

## 影响与证据

- 23:32，网站提示后端暂不可达。Vercel 的 `GET /api/earthquakes?year=2026&minmagnitude=2.5` 返回 HTTP 502，响应为“读取地震目录失败，请稍后重试。”响应包含允许跨域的标头。
- Supabase 管理面显示 earthquake-atlas 为 INACTIVE。浏览器原有的 USGS 直连仍可能成功，但需能访问 USGS。无法据此推断所有用户都加载失败。
- 代码中 readCachedYear 抛错会直接进入最外层异常处理，跳过 fetchCompleteYear。缓存不可用因此导致整个接口报错。未取得暂停事件的审计信息，不能确认是否由低活跃度触发。

## 处置与验证

1. 在原项目发起恢复，状态从 INACTIVE 进入 COMING_UP。未重建数据库。
2. [后端修复](https://github.com/ChanJeunlam/earthquake-atlas/commit/939df2e41f23fd874270c2b01fe583010c297c68) 为每次 Supabase 请求设置 6 秒超时。读缓存异常时改查 USGS，并跳过本次回写。模拟缓存 HTTP 503 和网络异常均返回 200，两个上游同时失败时返回 502。
3. 23:36，数据库仍在启动，原查询已返回 HTTP 200，source=usgs，28,303 条，capped=false，耗时约 2.64 秒。
4. [前端修复](https://github.com/ChanJeunlam/earthquake-atlas/commit/b7ee8368bd25a0362c9a93dc9e7667a6e990f92c) 保留浏览器直连，单次 USGS 请求限时 18 秒。两条在线路径都失败时，2026 年显示标明范围的静态快照。其他年份保持报错，避免串年。

## 静态快照范围

[data/2026-m6.json](../../data/2026-m6.json) 收录 [USGS 查询](https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&starttime=2026-01-01&endtime=2026-12-13&minmagnitude=6) 的 138 条 M6.0+ 记录，截止 12 月 13 日 00:00。每行依次为事件 ID、UTC 毫秒、震级、地点、经度、纬度和深度（千米）。这是应急子集，不会自动更新，也不能用于恢复完整数据库。更新时需同步检查页面的年份、日期、震级标注和筛选逻辑。

## 恢复结果

- 23:38 确认项目经 RESTORING 转为 ACTIVE_HEALTHY。只读 SQL 与接口均显示 2026 年旧缓存有 21,553 条，最后加载于 9 月 28 日。
- 23:38 首次强制刷新后目录标记为 28,303 条，缓存接口却统计出 28,462 条。原有 upsert 未区分新旧批次，额外 159 条的具体变动原因未逐条核实。
- 23:39 新增可空字段 catalog_batch_at。[版本 3](https://github.com/ChanJeunlam/earthquake-atlas/commit/b7de211134e0666d56b6ded1fb79e8254117c5e3) 使用同一时间戳标记本批事件及年度目录，按批次查找，数量不符时回退 USGS。保留旧行，2026 年之前仍兼容版本 2。再次刷新后，SQL 确认 2026 年版本 3、28,303 条。
- 23:40 对 [全年接口](https://earthquake-atlas.vercel.app/api/earthquakes?year=2026&minmagnitude=2.5&compact=0&month=0) 复测得到 HTTP 200、source=supabase、count=features.length=28,303、capped=false，耗时约 3.61 秒。GitHub Pages 的快照返回 200，解析得到 138 条，校验震级和坐标通过。未在生产环境人为断开两个上游。

## 复查与后续维护

1. 检查 Supabase 项目状态、Vercel 函数日志及浏览器网络请求。HTTP 200 且 source=usgs 只说明上游可用。确认数据库恢复需同时验证 source=supabase 和年度标记。
2. 对比 public.catalog_years 中的 event_count、loaded_at、catalog_version 与接口 metadata.count。使用全年 M2.5+ 参数，移动端抽样点数不代表总数。CDN 可能缓存旧响应，复测可加等价参数 month=0。
3. 缓存过期时由维护者在年度接口加 refresh=1 重新采集，再去掉 refresh 检查缓存。该操作会写库，不要并发重复执行。当前未新增定时刷新或自动恢复任务。
4. 若版本 3 缓存异常，保留原数据与新增列，先查批次和数量。不要直接回滚至混读历史行的版本。后续建议监控 5xx、数据来源和当前年度缓存年龄。
