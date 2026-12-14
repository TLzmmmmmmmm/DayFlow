# DayFlow

DayFlow 是一款面向 Windows 11 的个人计划工具。当前版本为 **M0 工程验证版**，启动后显示 `Desktop app ready`。本阶段验证桌面窗口、SQLite 和安装链路，尚未提供日历、任务或目标编辑功能。

## 本地开发

在 Windows x64 上使用 Node.js 和 npm。当前验证环境为 Node.js 26.13.1、npm 11.20.0。在项目根目录的 PowerShell 中运行以下命令。

```powershell
npm.cmd ci
npm.cmd run dev
```

首次安装依赖、下载 Electron 和打包工具需要网络。开发服务只用于本地开发。安装版从本地加载界面，无需账号或后台服务。

## 验证与打包

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
npm.cmd run test:e2e
npm.cmd run dist:win
```

- 开发版的 Electron 测试依赖 `out/` 下的最新构建。修改源码后先重新构建。
- NSIS 安装程序生成在 `release/`。面向当前 Windows 用户安装，添加开始菜单入口。M0 使用 Electron 默认图标，安装程序未签名。
- better-sqlite3 13 自带 Windows x64 原生模块。打包配置只解包对应二进制，不在本机编译。更换架构或升级原生依赖后，重新验证安装版。

安装后可在 PowerShell 里运行以下命令，使用实际安装的程序重复窗口测试和跨进程数据库读写测试。

```powershell
$env:DAYFLOW_TEST_EXE = "$env:LOCALAPPDATA\Programs\dayflow\DayFlow.exe"
try {
    npm.cmd run test:e2e
} finally {
    Remove-Item Env:DAYFLOW_TEST_EXE
}
```

## 数据与隐私

正常启动时主进程打开 `%APPDATA%\DayFlow\dayflow.sqlite`。SQLite 本地文件默认未加密。M0 没有业务表，正常启动不会写入测试值。

测试使用 `test-results/` 下独立的用户数据目录。SQLite 测试向临时表写入 42，关闭应用，再次启动并核对读回结果。构建产物、测试目录、私有数据文件和密钥不提交到 Git。
