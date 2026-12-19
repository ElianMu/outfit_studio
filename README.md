# ELIANMU — AI 私人造型师与数字衣橱

手机优先的私人衣橱应用：拍照上传 → AI 识别拆分单品 → 建立衣橱知识库 → 按天气、场合和你的偏好给出 3–5 套打分穿搭，并有可以长期记住你审美的造型师对话。

技术栈：Next.js 15（App Router）+ Supabase（Postgres / Auth / Storage）+ Anthropic API（Claude Opus 5.5）+ Open-Meteo 天气，部署在 Vercel。

---

## 一、部署步骤（大约 20 分钟）

### 1. Supabase（数据库、登录、照片存储）
1. 在 <https://supabase.com> 新建项目（免费档够用），区域选 `East US`。
2. 打开 **SQL Editor**，把 `supabase/migrations/0001_init.sql` 全部粘贴进去运行。它会建好所有表、行级权限（每个人只能读写自己的数据）和私有照片桶 `wardrobe`。
3. **Project Settings → API**，记下 `Project URL` 和 `anon public` key。
4. **Authentication → URL Configuration**：
   - Site URL：`https://你的域名`
   - Redirect URLs：加上 `https://你的域名/auth/callback`
5. **Authentication → Email Templates**：在「Magic Link」和「Confirm signup」两个模板正文里各加一行 `验证码：{{ .Token }}`，这样邮件里会带 6 位验证码，在主屏幕 App 里也能登录。
6. 第一次用邮箱登录成功后，去 **Authentication → Providers → Email** 关闭 *Allow new users to sign up*。这样除了你没人能注册，应用保持私人。

### 2. Anthropic API Key
1. 在 <https://console.anthropic.com> 创建账号，充值（建议先充 $10–20），在 **API Keys** 新建一个 key。
2. 建议在 **Limits** 里给这个 key 设每月花费上限。

### 3. Vercel
1. 把这个仓库导入 Vercel（New Project → Import Git Repository）。
2. 在 **Settings → Environment Variables** 填：

| 变量 | 值 |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon key |
| `ANTHROPIC_API_KEY` | Anthropic key（只放这里，不要发到聊天或提交到代码） |
| `ANTHROPIC_MODEL` | `claude-opus-5-5`（可不填） |
| `DEFAULT_CITY` | `New York`（档案里没填城市时使用） |

3. Deploy。部署完成后把 Vercel 给的域名填回 Supabase 第 1.4 步。
4. 手机 Safari 打开域名 → 分享 → 添加到主屏幕，就像 App 一样使用。

### 本地开发
```bash
cp .env.example .env.local   # 填入上面的变量
npm install
npm run dev
```

---

## 二、费用估算

| 项目 | 费用 |
|---|---|
| Supabase 免费档 | $0（500MB 数据库、1GB 照片；照片多了升级 Pro $25/月） |
| Vercel Hobby | $0（个人使用） |
| Open-Meteo 天气 | $0，无需 key |
| 浏览器端抠图（@imgly） | $0，在你的手机上运行 |
| Claude Opus 5.5（$4 输入 / $20 输出 每百万 token） | 识别一张照片约 $0.03–0.08；生成一批 3–5 套穿搭约 $0.05–0.15；造型师一轮对话约 $0.02–0.08；联网补全一件约 $0.05–0.10 |

日常使用（每天一批今日穿搭 + 几轮对话，每月上传几十件）大约 **$5–15/月**。首次批量导入 200 件衣服约 $10–15（一次性）。

想更省：把 `ANTHROPIC_MODEL` 改成 `claude-sonnet-5-5`，费用约减半，识别和搭配质量会略降。

---

## 三、架构

```
手机浏览器
 ├─ 上传：压缩到 2000px → 存私有桶 → /api/uploads 入队
 ├─ 浏览器端抠图（应用打开时处理新单品，保留原图）
 └─ 页面：首页 / 衣橱 / 添加 / 造型师 / 我的

Next.js API（Vercel）
 ├─ uploads → after() 后台队列 → Claude 视觉识别 → 拆分单品、裁切、去重、写属性
 ├─ today / looks → 读取衣橱+档案+记忆+近期穿着+天气 → Claude 生成并打分 → 校验必须是衣橱里真实存在的单品
 ├─ chat → 造型师对话（文字/图片/语音转文字），自动提取长期偏好
 ├─ items/[id]/enrich → Claude 联网搜索补全品牌参数（标记来源和置信度）
 └─ feedback → 喜欢/不喜欢/今天穿/换单品 → 更新穿着记录和审美记忆

Supabase
 ├─ Postgres：单品、属性（来源+置信度）、尺寸、购买、穿搭、反馈、穿着日历、记忆、对话……
 ├─ RLS：所有表 user_id = auth.uid()
 └─ Storage：私有桶，路径以用户 id 开头，只用临时签名链接访问
```

**诚实原则**：品牌、材质、价格、尺码只有在照片/文字/网页里明确出现时才记为「已确认」或「网络检索」；AI 推断的值标记为「AI 推测」并带置信度；不知道就留空。推荐里的单品 ID 都会在服务端校验，编造的单品会被丢掉。

**尺码推断优先级**：P0 你手动确认 → P1 吊牌/洗标照片 → P2 订单截图 → P3 官网尺码表 → P4 品牌通用尺码 → P5 上身照推断 → P6 AI 估计。

---

## 四、完成 / 未完成清单

### 已完成（Phase 1 MVP，均为真实功能）
- 邮箱登录，私人部署，所有数据行级隔离
- 拍照 / 相册 / 截图 / 淘宝订单上传，一图多件自动拆分并裁切
- 文字或商品链接录入（链接会联网检索）
- 重复单品识别（同一件衣服的新照片归到原单品）
- 浏览器端自动抠图，保留原图，可切换主图
- 衣橱知识库：分类、颜色、色温、风格、场合、季节、正式度、金属、价格、购买信息、尺寸，每个属性带来源和置信度
- 单品详情：极简信息 + 折叠的「AI 分析详情」、联网补全、编辑、删除
- 状态：在用 / 想购买 / 已下单 / 运输中 / 闲置 / 已退货 / 已出售（愿望清单）
- 首页今日穿搭：按城市天气 + 场合 + 一句计划，3–5 套可横滑，换一批
- 七项打分（色彩 20、比例 20、风格 15、质感 15、配饰 10、场景天气 10、个人审美 10），推荐理由、视觉优势、潜在问题、穿着细节、替换建议、已知总价
- 搭配工作室：全自动 / 指定单品 / 自由搭配；搭配详情里可手动换单品或勾选让 AI 局部替换
- 造型师对话：文字、图片、语音输入；能引用衣橱单品、生成穿搭、判断该不该买、复刻灵感图
- 长期记忆：从对话和反馈中自动学习偏好，可查看、编辑、停用、删除
- 档案：身材数据与偏好（可粘贴一段话让 AI 填）
- 穿搭日历、收藏、衣橱数据（花费、品牌、类别、颜色、最常穿、单次成本 CPW、闲置、疑似重复）
- 导出 JSON / CSV，彻底删除全部数据

### 未完成（下一阶段）
- 虚拟试穿：需要图像生成服务（如 fal.ai，约 $0.05/张），需你同意再接
- 搭配工作室的自由拖拽画布、撤销、导出成图片
- 向量检索（表已预留 `item_embeddings`）
- 旅行打包规划界面（表已建）
- 独立的灵感图库页面（目前在对话里发图可复刻）
- 中英文切换
- 离线 PWA
- 提前一周的穿搭计划
- 根据反馈自动调整打分权重（目前权重可存，但不会自动学）
- 服务端抠图（目前只在应用打开时在手机上处理）

### 已测试
- TypeScript 类型检查、生产构建通过
- 数据库迁移在 Postgres 16 + pgvector 上运行通过；行级权限测试：用户 B 看不到也写不进用户 A 的数据
- 所有 AI 输出结构的 schema 转换测试通过
- 在 390px 手机宽度下用模拟后端逐页截图检查（首页、衣橱、单品、搭配、工作室、造型师、我的、添加）

### 需要你部署后验证
- 真实 Claude 识别与搭配（开发环境没有你的 API key）
- 真实 Supabase 登录邮件与照片上传
