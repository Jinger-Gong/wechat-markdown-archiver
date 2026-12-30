# 安装与更新

[返回项目介绍](README.md) · [使用说明](USAGE.md)

## 安装

本项目通过 GitHub 分发，使用桌面版 Google Chrome 的「加载已解压的扩展程序」功能。无需命令行。

1. 在[项目首页](https://github.com/Jinger-Gong/wechat-markdown-archiver)点击绿色 **Code → Download ZIP**，或[直接下载 ZIP](https://github.com/Jinger-Gong/wechat-markdown-archiver/archive/refs/heads/main.zip)。
2. 解压到一个可以长期保留的文件夹。打开该文件夹，确认能直接看到 `manifest.json`、`popup.html`、`batch.html` 等文件。不要单独双击 HTML 文件。
3. 在 Chrome 地址栏输入 `chrome://extensions`，按回车键，打开右上角的「开发者模式」。
4. 点击「加载已解压的扩展程序」（Load unpacked），选择第 2 步中**直接包含 manifest.json 的文件夹**。不要选 ZIP 文件，也不要选它的上一级文件夹。
5. 检查扩展卡片是否显示「微信文章 Markdown 归档器」并已启用。点击浏览器工具栏的拼图图标，可将它固定到工具栏。

## 第一次验证

打开一个能正常阅读的微信公众号文章详情页。点击插件 →「预览当前文章与清理项」，核对标题、日期和图片数量，再保存 Markdown。单篇成功后再试两篇批量导出。

首次使用批量功能会要求允许访问 `mp.weixin.qq.com`。如果只需要单篇下载，可以不授予批量权限。无需开启 Apple 事件或安装其他插件。

## 更新与移除

**从 v1.1.1 或更早版本升级到 v1.2.0**：旧版本没有检查入口，请直接使用下面的下载链接。以后看到新版提醒时，可以从弹窗下载。两种方式的安装步骤相同。

1. 完成正在进行的导出，关闭旧批量页，备份原插件目录。
2. [下载最新插件 ZIP](https://github.com/Jinger-Gong/wechat-markdown-archiver/archive/refs/heads/main.zip)，解压。将包含 `manifest.json` 的目录里的**所有文件**复制到 Chrome 当前加载的原目录，替换同名文件。不要把整个目录再嵌套一层。
3. 打开 `chrome://extensions`，点击「微信文章 Markdown 归档器」卡片上的圆形箭头（重新加载）。核对卡片与弹窗的版本号，再重新打开批量页。无需先移除插件。

若仍显示旧版本，请检查是否替换了 Chrome 实际加载的目录。更新插件不需要移动或替换已经保存的笔记。

- **换电脑**：在新电脑重新解压并加载。不要把浏览器的 Cookie、登录凭据或个人笔记打包进插件。
- **移除**：在扩展管理页点击「移除」。已导出的 Markdown 文件需自行管理。

## 安装问题

- **提示找不到清单文件**：通常是多选了一层目录。选择打开后直接看得到 `manifest.json` 的文件夹。
- **扩展忽然不可用**：检查安装目录是否被移动、删除或未同步到本机。恢复后重新加载。
- **设备限制安装**：请联系设备管理员，不要绕过组织策略。

参考：[Chrome 官方加载本地扩展教程](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world#load-unpacked)。
