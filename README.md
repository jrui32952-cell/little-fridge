# The Little Fridge — P2 V2

手机优先的食品库存网站。给一名照顾者记录食品、数量、单位、分类与实际存放位置。使用 HTML、CSS、JavaScript、原生 Netlify Functions、Mongoose 和 MongoDB Atlas；没有 Express、第三方食品 API、登录或照片上传。

## 文件与版本

这是 V2，新版目录与 V1 分开。不要覆盖 V1，后续保留它作为过程证据。生产数据库集合仍是 `fridge_items`，不会自动删除或重写旧记录。

## 1. 先查看界面（无需连接数据库）

建议使用 Node.js 24 LTS（24.15.0 或以上）；测试工具的最低受支持 22.x 版本为 22.22.2。

在 VS Code **打开本项目根文件夹**，再打开 Terminal → New Terminal：

```sh
npm ci
npm run preview
```

打开终端显示的地址（默认 http://localhost:4173）。页面顶部明确标示 **Temporary preview**。这里使用内存临时数据，关闭预览服务器后会丢失；它不连接 MongoDB。可以自行添加示例食品，查看完整操作。没有默认假库存。

## 2. 连接真实 MongoDB

1. 在项目根目录复制 `.env.example` 为 `.env`。
2. 在本机 `.env` 中填写真实 `MONGODB_URI`；不要发送密码或上传 `.env`。
3. 确认 URI 的数据库名称与你要使用的一致；示例为 `baby_food_library`。
4. 启动：

```sh
npm run dev
```

打开 Netlify CLI 在终端显示的地址，通常为 http://localhost:8888。此方式加载前端与 Netlify Functions，连接 Atlas。不要只用 VS Code Live Server，它不会运行后端。

## 3. 界面与字段

- 库存：首页展示食品卡片；按类型与实际位置组合筛选。
- 添加：单独表单，五项内容都需填写。
- 编辑：加载原记录；保存和取消分开。
- 删除：先确认，可选 Keep it 或 Esc 取消。
- 旧记录：缺少字段显示未记录；编辑时补齐；不擅自生成类型、单位或位置。

| 字段 | 类型与允许值 |
| --- | --- |
| name | 必填字符串，trim，最多 120 字符 |
| quantity | 必填整数，1–999 |
| food_type | Puree / Cereal / Snack / Other |
| unit | pouch / jar / pack / container / cube |
| location | Fridge / Freezer / Cupboard |
| _id | 数据库生成，客户端不能改写 |
| createdAt / updatedAt | 服务端管理 |

日期没有用来推断保质期，位置也不是系统推荐的存放方式。食品分类由输入者选择，不等于系统判断“适合婴儿”或“不过敏”。

## 4. API

| 请求 | 用途 |
| --- | --- |
| GET /api/fridge-items | 读取库存 |
| GET /api/fridge-items?food_type=Puree | 数据库按类型查询 |
| GET /api/fridge-items?location=Freezer | 数据库按位置查询 |
| GET /api/fridge-items?food_type=Puree&location=Cupboard | 组合数据库查询 |
| POST /api/fridge-item | 添加五字段记录 |
| PUT /api/fridge-item?id=记录ID | 修改五字段记录 |
| DELETE /api/fridge-item?id=记录ID | 删除记录 |

网页筛选在本次已成功读取的库存上完成，不在每次点击时额外发请求。API 同时支持数据库过滤，用 Bruno 可独立检查。invalid input / no matching items / empty inventory / service failure 分开显示。

## 5. 检查

```sh
npm test
node scripts/check-http.mjs
```

- `npm test`：9 组后端、Schema 与 jsdom 界面逻辑检查。
- `check-http.mjs`：11 项真实 localhost HTTP 检查，使用内存数据库替身。
- 上述不证明真实 MongoDB、Netlify 部署、浏览器排版或目标用户试用成功。
- Bruno 文件已更新为 11 个请求，尚未在你的 Bruno 执行。POST 后手动将响应 `_id` 填入集合变量 `itemId`，再检查 PUT / DELETE。只删除自行添加的测试记录。

## 6. 本机真实验收（请按这个顺序）

1. 连接真实 `.env`，运行 `npm run dev`。
2. 添加 `V2 test — Apple puree`，数量 3，Puree / pouch / Cupboard。
3. 在 Compass 确认五字段与 `_id`，刷新网页后确认记录仍在。
4. 编辑为数量 2、unit jar、location Fridge；在 Compass 确认修改，核对 `_id` 和创建时间不变。
5. 选择类型与位置筛选，检查匹配、无结果和 Clear filters。
6. 取消删除，确认记录还在；再确认删除这条测试记录。
7. 试空名称、0、1.5 等输入；确认不能新增无效记录。
8. 手机宽度 320 / 390 / 430 px 与电脑 1440 px 检查：无横向滚动、按钮未被固定底栏遮挡、长名称可换行。
9. 真实浏览器检查键盘、焦点、删除弹窗与断网时保留输入。

只把真实观察写进过程文档；不要把预览或自动检查写成家长试用。

## 7. 部署

GitHub 保存源码；Netlify 连接该仓库。使用现有 `netlify.toml`（public + netlify/functions）。在 Netlify 环境变量填写真实 `MONGODB_URI`，再部署并重复真实 CRUD 检查。此前没有确认过 P2 线上部署，因此本文件不提供假 Live URL。

## 8. 共享演示边界

用户定位为一名照顾者，但当前代码没有身份隔离：访问者共用一份课堂演示库存。只使用示例食品，不记录儿童姓名、过敏诊断或个人健康信息。将私人库存提供给实际用户之前，需要另行设计访问控制。

## 来源与 AI 协作

基础代码来自 Harold Sikkema 的课堂示例：
https://github.com/ixd-system-design/Resume-Builder-CRUD

AI 协助把简历数据模型改为库存模型、编写界面和测试。范围、字段与手机优先方向来自项目讨论。自动测试有明确边界；真实用户反馈只能由实际试用产生。
