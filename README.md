# FileDrop

自建的私有文件中转站。纯静态站点，没有构建步骤，可直接部署到 GitHub Pages / Cloudflare Pages。

## 两个版本

| 路径 | 存储后端 | 单文件上限 | 说明 |
|---|---|---|---|
| `/` | GitHub 私有仓库 | 45 MB | 走 GitHub Contents API 读写 |
| `/r3/` | 雨云 R3 对象存储 | 数 GB | 浏览器直传 S3，预签名 URL 预览 |

两者完全独立，互不影响。

## 部署配置

**没有构建命令，不需要 npm install，没有 node_modules。**

| 配置项 | 值 |
|---|---|
| Framework preset | None |
| Build command | （留空） |
| Build output directory | `/` |
| Node version | 不需要 |

本地预览用任意静态服务器：

```bash
python -m http.server 8000
```

## 文件说明

- `index.html` — GitHub 存储版
- `r3/index.html` — R3 对象存储版
- `.nojekyll` — 禁用 GitHub Pages 的 Jekyll 处理
- `p.enc` — 便携码密文（AES-256-GCM，没有 8 位口令解不开，公开无妨）

## 安全说明

- 代码里**不含任何密钥**，所有凭证由使用者在页面填写，只存本地 localStorage
- `p.enc` 是加密后的凭证，安全性依赖使用者自设的 8 位口令

## 功能

- 拖拽 / 点击 / 粘贴上传，带实时进度与速度
- 浏览器内直接打开（PDF、图片、音视频原生渲染；HTML 走沙箱 iframe）
- 下载、重命名、删除
- 8 位便携码登录（陌生设备免输长凭证）
- 配对链接登录（跨设备一键进入）
