# demo-kit · 现场交付练兵场

> 这不是给某个客户的成品，也不是生产系统。它是团队练“现场出 demo”的**基线资产**：一条命令起界面，换 JSON 就换行业。

## 一条命令启动

```bash
cd demo-kit
./start.sh
```

打开：**http://127.0.0.1:8765/**

- 换端口：`./start.sh 9000`
- 不自动开浏览器：`python3 serve.py --no-open`
- Windows：`python serve.py --port 8765`

要求：Python 3.9+，零第三方依赖，不联网、不开外网端口。

## 三个视图

| 视图 | 用途 |
|---|---|
| 业务演练 | 客户看到的界面：指标、趋势、异常、列表、详情、动作 |
| 组织模型 | ANC 的 5 个岗位、9 个阶段、3 个人类门，可“运行一单” |
| 演练控制台 | 160 分钟计时、换模块 5 步、自检清单、话术映射 |

## 内置场景

| 模块 | 说明 |
|---|---|
| `modules/pig_farm.json` | 生猪养殖，12 个批次，含指标/趋势/异常/详情/动作/8 分钟脚本 |
| `modules/feed_mill.json` | 饲料生产，8 张工单，用来练“换行业不换代码” |
| `modules/_template.json` | 通用模板，复制后改成客户模块；不会出现在场景下拉框 |

## 现场换模块（5 步）

1. 复制模板：

```bash
cp modules/_template.json modules/customer.json
```

2. 改 `id`、`name`、`client`、`tagline`、`accent`；
3. 改 `kpis`：只留 4 个客户真的会问的；
4. 改 `table.columns` 与 `table.rows`：8-12 行，字段用客户原话；
5. 改 `alerts`、`actions`、`demo_script`，刷新页面。

> 不需要重启服务，也不需要改前端代码。改完刷新即可。

## 模块结构

```json
{
  "id": "customer",
  "name": "客户业务 · 核心对象",
  "client": "示例客户",
  "tagline": "一句话价值主张",
  "accent": "#2f7d4f",
  "kpis": [{ "label": "指标", "value": "128", "unit": "单", "delta": "+12%", "trend": "up", "hint": "较上月" }],
  "chart": {
    "title": "趋势",
    "labels": ["W1", "W2"],
    "series": [{ "name": "数量", "values": [10, 12], "axis": "left", "color": "#2f7d4f" }]
  },
  "filters": [{ "key": "status", "label": "状态", "options": ["全部", "处理中"] }],
  "table": {
    "columns": [{ "key": "id", "label": "编号" }, { "key": "status", "label": "状态", "type": "badge" }],
    "rows": [{ "id": "A-001", "status": "处理中", "detail": { "fields": [], "timeline": [] } }],
    "search_keys": ["id"]
  },
  "alerts": [{ "level": "高", "title": "异常", "meta": "说明", "time": "09:00" }],
  "actions": [{ "key": "resolve", "label": "处理", "style": "primary" }],
  "demo_script": [{ "title": "开场", "time": "0:00", "say": "说什么", "do": "做什么" }],
  "notes": ["Mock 数据，演示用途"]
}
```

字段说明：

| 字段 | 必填 | 说明 |
|---|---|---|
| `kpis` | 是 | 4-6 个指标，`trend` 用 `up/down/flat` 控制颜色 |
| `chart.series[].axis` | 否 | `left` / `right`，双轴时用 |
| `table.columns[].type` | 否 | `badge` 显示状态标签 |
| `table.columns[].format` | 否 | `number` 千分位 |
| `table.rows[].detail` | 否 | 详情抽屉的字段与时间线 |
| `actions[].key` | 是 | 内置动作：`plan/release/start/assign/resolve/export/label` |
| `demo_script` | 否 | 8 分钟脚本，弹窗逐步显示 |

## API

| 路径 | 说明 |
|---|---|
| `GET /api/health` | 健康检查 |
| `GET /api/modules` | 场景列表（忽略 `_` 开头的模板） |
| `GET /api/modules/<id>` | 单个场景完整数据 |
| `GET /api/anc` | ANC 组织数据 |

所有数据每次请求从磁盘读取，禁止缓存，方便现场改完刷新。

## 故障处理

| 现象 | 处理 |
|---|---|
| 端口占用 | 服务会自动尝试 8766-8775；或 `./start.sh 9000` |
| JSON 写坏 | 页面顶部提示文件名；恢复上一版 JSON，刷新 |
| 页面白屏 | 打开浏览器控制台，或访问 `/api/health` 确认服务 |
| 断网 | 本服务不依赖外网；提前断网验证一次 |
| 模块不出现 | 文件名不能以 `_` 开头；`id` 不要重复 |

## 边界

- 所有数据是 mock，不代表真实业务；
- 没有登录、数据库、权限、后端集成；
- 页面状态只保存在内存，刷新后重置；
- 不含 memory-governance-mcp；记忆写入能力未在此验证。

## 目录

```
demo-kit/
├─ start.sh
├─ serve.py
├─ app/
│  ├─ index.html
│  ├─ app.js
│  └─ styles.css
├─ modules/
│  ├─ pig_farm.json
│  ├─ feed_mill.json
│  └─ _template.json
└─ anc/
   └─ company.json
```
