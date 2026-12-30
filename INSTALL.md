# 安装与更新

[返回项目介绍](README.md) · [使用说明](USAGE.md)

## 安装前准备

**v1.3.0 使用同一个 ZIP**，请选择支持 Manifest V3、脚本注入和本地加载扩展的桌面版本。批量还需要可选微信站点授权。浏览器名称相同，操作系统、内核版本和管理策略也可能不同。仅使用官方提供的扩展入口；不能加载时请勿关闭安全防护。

1. 在[项目首页](https://github.com/Jinger-Gong/wechat-markdown-archiver)点击绿色 **Code → Download ZIP**，或[直接下载 ZIP](https://github.com/Jinger-Gong/wechat-markdown-archiver/archive/refs/heads/main.zip)。
2. 解压到一个可以长期保留的文件夹。打开该文件夹，确认能直接看到 `manifest.json`、`popup.html`、`batch.html` 等文件。不要单独双击 HTML 文件。
3. 确认该目录里还包含 `compat.js`。以下每种浏览器都选择**这个文件夹**，不选 ZIP 或上一级目录。安装后不要移动或删除它。

选择浏览器：[Chrome](#chrome) · [Edge](#edge) · [QQ 浏览器](#qq) · [360 安全浏览器](#360) · [Brave](#brave) · [Opera](#opera)

## Chrome

1. 在地址栏输入 `chrome://extensions`，打开「开发者模式」。
2. 点「加载已解压的扩展程序」，选择上述文件夹。
3. 从工具栏拼图菜单固定「微信文章 Markdown 归档器」。在微信文章页点击图标。[Chrome 官方教程](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world#load-unpacked)

## Edge

1. 输入 `edge://extensions`，或从菜单进入「扩展」→「管理扩展」。
2. 开启「开发人员模式」，点击「加载解压缩的扩展」或 Load unpacked，选择上述文件夹。
3. 在扩展菜单中将图标显示在工具栏。请在 Edge 中打开文章，Chrome 的标签页不会出现在此处。[Edge 官方教程](https://learn.microsoft.com/en-us/microsoft-edge/extensions/getting-started/extension-sideloading)

## QQ

1. QQ 浏览器电脑版可尝试「设置」→「更多工具」→「扩展程序」，或「应用中心」→「管理我的应用」。部分版本可输入 `qqbrowser://extensions/manage`。
2. 若提供「开发者模式」，开启后选择「加载已解压的扩展程序」，选插件文件夹。回到微信文章页，从扩展菜单打开。
3. Windows 与 Mac 版入口和权限可能不同。仅有应用商店、无法加载目录或不支持 Manifest V3 时，此安装包不能直接使用。可参考[印象笔记的 QQ 浏览器本地扩展示例](https://www.yinxiang.com/product/webclipper/install/qqbrowser/)了解入口，**安装包仍用本项目的 ZIP**。

## 360

1. 在 **360 安全浏览器** 的「工具」→「扩展程序」或扩展管理页，查找「开发人员模式」。
2. 点击「载入正在开发的扩展程序」或「加载已解压的扩展程序」，选择插件文件夹。不同版本名称可能变化。[360 扩展开发说明](https://open.chrome.360.cn/extension_dev/getstarted.html)
3. 如果有双核选项，请在极速模式下打开文章。若浏览器阻止加载或拒绝脚本接口，换用支持的新版浏览器，不要降低安全设置。

## Brave

1. 输入 `brave://extensions`，打开 Developer mode（开发者模式）。
2. 点击 Load unpacked（加载已解压的扩展程序），选择插件文件夹。
3. 从扩展菜单固定图标。打开微信文章后，先看正文是否正常显示，再测试单篇。无需全局关闭 Shields。[Brave 扩展说明](https://support.brave.com/hc/en-us/articles/360017909112-How-can-I-add-extensions-to-Brave)

## Opera

1. 在地址栏输入 `opera:extensions`，打开 Developer Mode。
2. 选择 Load Extension 或 Load unpacked，选中插件文件夹。[Opera 官方教程](https://help.opera.com/en/extensions/testing/)
3. 从扩展菜单打开插件，先预览当前文章；批量页仅查看当前浏览器可访问的普通窗口。

## 第一次验证

Chrome 与 Edge 已在 macOS 上运行本地样例测试，授权与标签页接口为模拟。QQ 浏览器、360 安全浏览器、Brave、Opera 还需在对应客户端实测。不能仅凭安装成功判断批量下载可用。

打开一个能正常阅读的微信公众号文章详情页。点击插件 →「预览当前文章与清理项」，核对标题、日期和图片数量，再保存 Markdown。单篇成功后再试两篇批量导出。

首次使用批量功能会要求允许访问 `mp.weixin.qq.com`。如果只需要单篇下载，可以不授予批量权限。无需开启 Apple 事件或安装其他插件。

核对弹窗版本为 **v1.3.0**。在「浏览器兼容性与使用说明」查看提示。打开两篇不同文章再重复打开其中一篇，批量页应列出两篇、提示重复一页。下载 ZIP 并确认解压后有两份 Markdown。没有「保存到文件夹」也可用 ZIP。更多操作见[使用说明](USAGE.md)。

## 更新与移除

**v1.2.0 起**可点击「检查更新」查看摘要和下载入口。更早版本请直接用下面的下载链接。[各版本变化](CHANGELOG.md)按新版在前排列。检查不会自动安装。

1. 完成正在进行的导出，关闭旧批量页，备份原插件目录。
2. [下载最新插件 ZIP](https://github.com/Jinger-Gong/wechat-markdown-archiver/archive/refs/heads/main.zip)，解压。将包含 `manifest.json` 的目录里的**所有文件**复制到浏览器当前加载的原目录，替换同名文件。不要把整个目录再嵌套一层。
3. 返回上方对应的扩展管理页，点击插件卡片的「重新加载」或圆形箭头。核对卡片与弹窗的版本号，再重新打开批量页。无需先移除插件。
4. 多个浏览器共用一个插件文件夹时，文件只需替换一次，但**每个浏览器都需分别重新加载**。若各自使用不同目录，则分别替换。

若仍显示旧版本，请检查是否替换了浏览器实际加载的目录。更新插件不需要移动或替换已经保存的笔记。

- **换电脑**：在新电脑重新解压并加载。不要把浏览器的 Cookie、登录凭据或个人笔记打包进插件。
- **移除**：在扩展管理页点击「移除」。已导出的 Markdown 文件需自行管理。

## 安装问题

- **提示找不到清单文件**：通常是多选了一层目录。选择打开后直接看得到 `manifest.json` 的文件夹。
- **扩展忽然不可用**：检查安装目录是否被移动、删除或未同步到本机。恢复后重新加载。
- **设备限制安装**：请联系设备管理员，不要绕过组织策略。
- **弹窗有界面但按钮无反应**：检查是否漏掉新版的 `compat.js`，完整覆盖插件文件后重新加载。
