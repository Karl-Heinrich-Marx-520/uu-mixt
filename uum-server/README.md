# uum-server —— UU&Mixt 统一小服务

写作台写入 API + 桌宠 LLM 转发，**同进程**（决策 7.18 / 7.19 · docs/09）。
Go 标准库零依赖单二进制，只监听 `127.0.0.1`，公网入口仅 Nginx 反代 `/api/`。

**master 部署看 [DEPLOY.md](DEPLOY.md)（一页）**；本页只讲本地开发与自测。

## 接口一览

| 方法/路径 | 语义 | 鉴权 |
|---|---|---|
| `POST /api/verify` | 登录验证 `{token}` → `{login, face}` | 无（防爆破限频） |
| `GET /api/list?path=` | 列目录 → `[{name,path,sha,type}]` | Bearer token |
| `GET /api/read?path=` | 读文件 → `{content, sha}`；404=不存在 | Bearer token |
| `POST /api/write` | 写文件：JSON 文本 / multipart 图片 | Bearer token |
| `GET /api/appearance` | 读取本人头像、首页背景的预览与版本 SHA | Bearer token |
| `POST /api/appearance` | 上传本人头像或首页背景（multipart） | Bearer token |
| `DELETE /api/file?path=&sha=&message=` | 删文件（sha 乐观锁） | Bearer token |
| `POST /api/pet/chat` | 桌宠 LLM 转发（OpenAI 兼容 messages） | 无（IP 限流+日配额） |
| `POST /api/chat` | 同上的兼容别名（pet.js 切换后移除） | 同上 |
| `GET /healthz` | 健康检查 | 无 |

**强制约束**：face 由 token 推导（接口不接受 face 参数）；路径白名单 =
`src/content/<face>/**` + `src/config/categories-<face>.json` + `src/data/friends.json`（站点级）+
`public/images/<face>/**`；拒绝 `..` / 绝对路径 / 反斜杠 / 符号链接；
Markdown ≤ 200KB、图片 ≤ 2MB；写/删即 `git commit` 并 push 到主库（失败仅告警不阻塞作者）。

### 头像与首页背景

工作台「个人设置」提供独立的选图、预览和上传操作，不会提交或清除旁边未保存的简介。前端接受 JPG、PNG、WebP 原图（≤ 20MB），自动转为 JPEG，头像长边 ≤ 640 px、背景长边 ≤ 2400 px，并压缩到 ≤ 400KB。画面完整保留；背景在首页按屏幕比例铺满。

`GET /api/appearance` 返回 `{avatar:{sha,preview},background:{sha,preview}}`，`preview` 为 JPEG data URL，响应禁止缓存。读取仓库当前图片，因此上传后尚未构建也能看到最新预览。

`POST /api/appearance` 接收 `kind=avatar|background`、`sha` 和二进制 `file`，不接受 `face` 或 `path`。作者由 token 确定，服务端只写入 `public/assets/avatars/<face>.jpg` 或 `public/assets/bg/bg-<face>.jpg`。接口验证 JPEG 完整性、≤ 400KB、单边 ≤ 4096 px、总像素 ≤ 1600 万；SHA 不匹配返回 409。通用写入和删除接口禁止修改这两个资源，不能绕过图片校验。入口页共用背景不属于本接口。

上传成功即提交并推送主库，仍需点击「构建发布」更新前台。前台头像和首页背景使用随图片内容变化的版本参数，避免固定文件名的缓存造成换图后仍显示旧图。

服务端回归执行 `go test ./...` 与 `go vet ./...`。前端上传验收执行项目根目录的 `npm run selftest:appearance`；默认预览为 `127.0.0.1:4321`，测试 API 为 `127.0.0.1:8789`，支持用 `UUM_PREVIEW_URL`、`UUM_TEST_API` 覆盖。测试只连接独立的 mock 服务，不使用线上作者凭据。

## 本地自测（mock 模式，不碰 git）

```bash
go build -o uum-server.exe .
./uum-server.exe -hash "任意明文token"     # 生成 SHA-256 hash 填进配置
# config.dev.json 已含两个开发 token 的 hash：dev-uu-token / dev-mixt-token
./uum-server.exe -config config.dev.json   # mock=true：内存存储，8791 端口
sh selftest.sh                             # 26 项断言（BASE/token 可用环境变量覆盖）
```

## 本地自测（git 模式，真实 commit 链路）

建一个临时仓库（`git init -b main` + 任意首提交），写 `config.git.json`：
`mock=false`、`repoPath` 指向它；启动后走 `selftest.sh` 的写/删用例，
用 `git -C <repo> log --oneline` 验证每笔操作都有 commit；
无 origin 时响应带 `warning`（推送主库失败），挂 bare 库为 origin 后 warning 消失。

## 供应商切换（桌宠）

`config.json` 的 `pet` 三元组：`baseUrl + model + apiKeyEnv`。
Key 放环境变量，不落盘：`UUM_LLM_KEY=sk-xxx ./uum-server -config config.json`。

| 供应商 | baseUrl | model 示例 |
|---|---|---|
| DeepSeek | `https://api.deepseek.com` | `deepseek-chat` |
| OpenAI | `https://api.openai.com` | `gpt-4o-mini` |
| Kimi | `https://api.moonshot.cn` | `moonshot-v1-8k` |
| 智谱 GLM | `https://open.bigmodel.cn/api/paas` | `glm-4-flash` |
| 通义 Qwen | `https://dashscope.aliyuncs.com/compatible-mode` | `qwen-plus` |
| Ollama | `http://127.0.0.1:11434` | 本地模型名 |

## 桌宠上下文与缓存

`POST /api/pet/chat` 可选接收 `context:{face,page,title,category}`。后端仅接受已知作者面和页面类型，并限制标题与分类长度；页面信息只帮助理解“这篇”等指代，不能作为文章事实。前端从 `/search-index.json` 提供匹配文章的摘要、正文片段和本站链接；本地回答也会用同一索引，AI 通道失败时仍能推荐相关内容。

同题缓存键覆盖完整的有效对话上下文与页面上下文，避免不同作者页或多轮对话误用旧答案。验证执行 `go test ./...`、`go vet ./...` 和 `npm run selftest:pet`。
