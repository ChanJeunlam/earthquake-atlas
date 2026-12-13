# 震域四端构建与验收

[网页](https://chanjeunlam.github.io/earthquake-atlas/) · [安装包](https://github.com/ChanJeunlam/earthquake-atlas/releases)

## 共享代码

以根目录 index.html、app.js、styles.css、config.js 和 data/ 为准。Pages 使用 CDN 上的 Cesium 1.145。运行 npm run web 时，web.cjs 将相同页面和本地 Cesium 复制到 www。升级 Cesium 时要同步修改 HTML 和构建脚本。Electron 通过 atlas://app 加载本地页面，Capacitor 将 www 同步到 Android 和 iOS 工程。地图瓦片和完整地震目录需要联网，2026 年 M6+ 静态应急快照不代表完整目录。

## 本地构建

使用 Node.js 24，在仓库根目录执行 npm ci 和 npm run web。网页可运行 python3 -m http.server 8080 -d www。使用 npm start 启动 Electron。安装包输出到 packages/。

| 环境 | 命令 | 输出 |
| --- | --- | --- |
| Windows | node package.cjs windows | NSIS EXE |
| macOS | node package.cjs mac | DMG，架构随构建机 |
| Linux | node package.cjs linux | AppImage |
| Android SDK 和 JDK 21 | node package.cjs android | debug APK |
| macOS 和 Xcode | node package.cjs ios | 未签名 IPA 和 Xcode 工程 |

Android 使用临时测试签名，后续构建可能无法覆盖安装。发布正式版前需配置固定签名。桌面包未做商业签名或 Apple 公证。iOS 真机安装需要 Apple 开发者签名，在 Mac 解压工程，打开 ios/App/App.xcodeproj，选择 App 目标，在 Signing & Capabilities 中设置自己的 Team 和唯一 Bundle Identifier，连接设备后运行。未签名 IPA 不能直接安装。没有签名时可用 Safari 访问网页并添加到主屏幕。

## 发布

推送新版本 v 标签触发 Atlas packages 工作流。五个构建任务全部成功后，发布 GitHub 预发行版和 SHA256SUMS。手动运行分支工作流只生成构建产物。版本号同时维护在 package.json 和锁文件中。

## 回归检查

- 小屏、横屏、平板和桌面上确认地图可旋转缩放，筛选面板可滚动、关闭，时间轴可拖动。
- 切换年份、月份与最低震级，检查目录总数与实际绘点数。紧凑模式全年请求采用抽样，应切换到单月查看更详细的分布。
- 点选震中，核对 UTC 时间、深度、位置、USGS 外链和关闭按钮。
- 断开 API 时验证 USGS 回退。两条在线路径均失败时检查 2026 年快照标注及其他年份的错误提示。
- 正式分发前需在对应设备验证安装、签名、WebGL、刘海安全区和横竖屏切换。
