# TGO API 接入 App 调研与接口设计报告

## 1. 调研目标

本次调研聚焦两个核心问题：

1. App 通过 API 对接 TGO，在功能上是否有明显限制。
2. App API 接入后的效果，是否可以与 TGO Web 端保持一致。

本次结论基于以下代码与配置：

- `D:\test\tgo\docker-compose.yml`
- `D:\test\tgo\repos\tgo-api\app\api\v1\endpoints\chat.py`
- `D:\test\tgo\repos\tgo-api\app\api\v1\endpoints\platforms.py`
- `D:\test\tgo\repos\tgo-api\app\services\chat_service.py`
- `D:\test\tgo\repos\tgo-api\app\schemas\chat.py`
- `D:\test\tgo\repos\tgo-platform\app\api\v1\messages.py`
- `D:\test\tgo\repos\tgo-web\src\components\platforms\CustomPlatformConfig.tsx`
- `D:\test\tgo\repos\tgo-web\src\types\index.ts`

---

## 2. 结论摘要

### 2.1 结论一：App 直接对接 API 完全可行

TGO 已提供第三方平台接入链路：

- App 用户消息 -> `POST /api/v1/chat/completions`
- TGO 返回 AI 回复 -> App 渲染
- 人工客服后台回复 -> TGO 回调 `callback_url`
- App 后端收到回调 -> 投递给 App 用户

这意味着可以把 TGO 作为客服与 AI 中台，用户前台由我们自行实现。

### 2.2 结论二：业务能力可对齐，体验能力需自研

可直接复用的中台能力：

- 平台 API Key 鉴权
- OpenAI 兼容聊天接口
- 平台 AI 模式（`auto` / `assist` / `off`）
- 平台绑定 Agent
- 人工客服回推

不能自动继承的前台能力：

- 会话列表/未读数
- 客户端消息状态（发送中、失败、已送达）
- 历史分页、离线缓存、在线状态
- 富交互消息渲染、提示音、推送提醒

结论是：后端能力可复用，App 体验层需要自己做，无法天然等于 Web 端。

---

## 3. 源码确认的真实链路

### 3.1 App 到 TGO 聊天入口

接口：`POST /api/v1/chat/completions`

鉴权：`X-Platform-API-Key`

请求示例：

```json
{
  "messages": [{ "role": "user", "content": "你好" }],
  "user": "third_party_user_123",
  "stream": false
}
```

### 3.2 同一用户识别机制

第三方用户标识使用 `user` 字段。只要 App 持续传稳定的 `user`，TGO 会复用同一访客上下文，不会每次创建新用户。

### 3.3 人工消息回推机制

客服在后台回复后，`tgo-platform` 会把消息 POST 到平台配置的 `callback_url`。

---

## 4. 关键风险：后台文案与实际回调结构存在差异

### 4.1 后台展示示例（简化）

```json
{
  "message_id": "msg_123",
  "user": "third_party_user_123",
  "content": "客服回复的消息内容",
  "timestamp": "2024-01-01T12:00:00Z"
}
```

### 4.2 实际代码回调结构（应以此为准）

```json
{
  "platform_api_key": "xxx",
  "message_id": "uuid",
  "channel_id": "xxx-vtr",
  "channel_type": 251,
  "platform_open_id": "third_party_user_123",
  "client_msg_no": "uuid",
  "payload": {
    "type": 1,
    "content": "客服回复内容"
  }
}
```

落地要求：App 回调接收器必须按实际结构解析，尤其是 `platform_open_id` 与 `payload`。

---

## 5. 能力对比（已按 Markdown 对齐优化）

| 能力项 | Web 端现状 | App API 接入可否复用 | 说明 |
| :--- | :---: | :---: | :--- |
| AI 对话 | 有 | 可以 | 直接调 `/api/v1/chat/completions` |
| 多轮会话保持 | 有 | 可以 | 依赖 `user` 持续稳定 |
| 平台 AI 模式 | 有 | 可以 | 平台级 `auto/assist/off` |
| Agent 绑定 | 有 | 可以 | 平台上可绑定 Agent |
| 人工客服回复 | 有 | 可以 | 通过 `callback_url` 回推到 App 后端 |
| 文本消息 | 有 | 可以 | 已确认支持 |
| 图片消息 | 有 | 部分可以 | 需 App 上传与渲染适配 |
| 文件消息 | 有 | 部分可以 | 需 App 上传与渲染适配 |
| 图文消息 | 有 | 部分可以 | 有 payload 结构，前端需自定义解析 |
| JSON Render 富交互 | 有 | 有限制 | Web 已有渲染体系，App 需自研 |
| 会话列表 | 有 | 不能直接继承 | App 自己实现 |
| 未读数 | 有 | 不能直接继承 | App 自己实现 |
| 历史消息分页 | 有 | 当前无简化公开方案 | Web 主要依赖内部 IM 链路 |
| WebSocket 实时同步 | 有 | 不能直接继承 | App 自行设计推送机制 |
| 在线状态 | 有 | 不能直接继承 | App 自己实现更合适 |
| 客服提示音/提示气泡 | 有 | 不能直接继承 | App 自己实现 |

---

## 6. 设计结论：限制点是什么

1. 限制不是后端能力缺失，而是接入后前台职责增多。
2. 回调协议必须按源码实际字段，不可只按后台说明文案。
3. 若要接近 Web 体验，需要完整支持多消息类型和推送机制。

---

## 7. App 侧接口设计稿

### 7.1 设计原则

1. App 不直连 TGO，统一由 App 后端代理，便于密钥保护与审计。
2. App 内部定义统一消息结构，屏蔽 TGO 回调差异。
3. 用 `external_user_id` 作为全局唯一用户键，并稳定映射到 TGO 的 `user/platform_open_id`。

### 7.2 建议的 App 后端 API 清单

| 接口 | 方法 | 作用 | 关键字段 |
| :--- | :---: | :--- | :--- |
| `/app-chat/v1/messages/send` | POST | 客户端发送消息 | `external_user_id`, `message`, `client_msg_id` |
| `/app-chat/v1/sessions/{external_user_id}` | GET | 拉取会话信息 | `unread_count`, `status`, `last_message` |
| `/app-chat/v1/sessions/{external_user_id}/messages` | GET | 历史消息分页 | `cursor`, `limit` |
| `/app-chat/v1/sessions/{external_user_id}/reset` | POST | 演示重置会话 | `reason`, `operator` |
| `/app-chat/v1/events/pull` | GET | 长轮询拉取增量事件 | `since`, `limit` |
| `/webhook/tgo/callback` | POST | 接收 TGO 客服回调 | `platform_open_id`, `payload` |

### 7.3 客户端发送消息请求结构

```json
{
  "external_user_id": "app_user_001",
  "client_msg_id": "cmsg_9f6f8b",
  "message": {
    "type": "text",
    "text": "你好，我想咨询订单进度"
  },
  "locale": "zh-CN",
  "metadata": {
    "app_version": "1.0.0",
    "platform": "ios"
  }
}
```

### 7.4 客户端统一消息结构（建议）

```json
{
  "message_id": "srv_msg_123",
  "session_id": "sess_456",
  "external_user_id": "app_user_001",
  "direction": "inbound",
  "sender_type": "customer",
  "type": "text",
  "content": {
    "text": "你好"
  },
  "status": "delivered",
  "created_at": "2026-03-11T08:00:00Z"
}
```

### 7.5 回调映射规则（TGO -> App）

| TGO 字段 | App 字段 | 处理规则 |
| :--- | :--- | :--- |
| `platform_open_id` | `external_user_id` | 一对一映射 |
| `message_id` | `upstream_message_id` | 原样保留 |
| `payload.type` | `type` | `1=text`, `2=image`, `3=file`, `12=rich_text` |
| `payload.content` | `content` | 按类型解析 |
| `client_msg_no` | `client_msg_id` | 可用于幂等去重 |

### 7.6 状态流转建议

| 状态 | 含义 | 触发条件 |
| :--- | :--- | :--- |
| `sending` | 客户端已发起 | 客户端本地创建 |
| `sent` | App 后端已接收 | `/messages/send` 返回成功 |
| `ai_replied` | AI 已回复 | TGO Chat API 返回内容 |
| `agent_replied` | 客服已回复 | 收到 `callback_url` 回调 |
| `failed` | 发送失败 | 超时/鉴权失败/服务异常 |

### 7.7 错误码建议

| code | 场景 | 客户端文案 |
| :---: | :--- | :--- |
| `CHAT_4001` | API Key 无效 | 服务鉴权失败，请稍后重试 |
| `CHAT_4002` | 参数缺失 | 请求参数不完整 |
| `CHAT_4008` | 上游超时 | 服务器响应超时，请重试 |
| `CHAT_5000` | 上游异常 | 服务暂时不可用 |

---

## 8. 测试用例建议

| 用例 ID | 目标 | 输入 | 期望结果 |
| :--- | :--- | :--- | :--- |
| `TC-01` | 平台鉴权 | 正确 API Key 请求 `/platforms/info` | 返回 200 与平台信息 |
| `TC-02` | 非流式 AI 回复 | `stream=false`，文本提问 | 返回完整 `assistant` 消息 |
| `TC-03` | 流式 AI 回复 | `stream=true` | 逐段返回数据流 |
| `TC-04` | 多轮上下文 | 同一 `user` 连续提问 3 次 | 上下文连续，不新建用户 |
| `TC-05` | 客服回推 | 后台发送一条文本 | App 回调接口收到并入库 |
| `TC-06` | 幂等去重 | 重复投递同 `client_msg_id` | 仅处理一次 |

---

## 9. 本地实测结果（2026-03-11）

### 9.1 已通过

- `GET http://localhost:31234/api/health` 返回 200。
- `GET http://localhost:31234/api/v1/platforms/info`（带 `X-Platform-API-Key`）返回 200。

### 9.2 待确认

- `POST /api/v1/chat/completions` 曾出现超时，倾向于模型链路或运行资源问题，不是接口缺失。

---

## 10. 当前演示环境补充说明

### 10.1 API 新会话默认先给 admin

当前演示环境已做最小范围适配：

- 仅对 `custom` 平台
- 仅对 `POST /api/v1/chat/completions`
- 仅对“新访客首次进入人工流程”

处理结果为：

- 新 API 用户首次发消息时，默认先分配给 `admin / Administrator`
- `admin` 仍保留后台手动转派客服能力
- 不影响旧会话、不影响网站 Web 渠道原有流程

### 10.2 为什么接口返回 202 但后台仍然算成功

当前自定义平台处于 `assist` 模式，因此当 App 用户发消息时：

- 接口返回 `202`
- 返回文案通常为 `Human service requested, AI is in assist mode (requires staff response)`

这不代表失败，而代表：

- 消息已进入 TGO
- 已进入人工优先流程
- 新访客会优先进入 `admin` 的会话列表

### 10.3 测试时必须使用全新 user

验证“默认先给 admin”时，必须使用一个从未出现过的 `user` 值，例如：

```json
{
  "messages": [
    {
      "role": "user",
      "content": "请人工客服接待"
    }
  ],
  "user": "app_user_new_20260311_001",
  "stream": false
}
```

原因：

- 系统会把同一个 `user` 视为同一个访客
- 如果该访客之前已经分给了 `客服1/客服2`，再次发消息不会重新走首次分配
- 因此旧 `user` 不能用于验证“默认先给 admin”

### 10.4 推荐验证 SOP

1. 打开后台并登录 `Administrator/admin`
2. 停留在 `我的` 会话页
3. 通过 Postman 或 App 后端发送一个全新的 `user`
4. 接口收到 `202` 后，不视为失败
5. 在后台 `admin` 的 `我的` 列表确认该新会话出现
6. 如需转派，直接使用后台原有“手动分配客服”能力

---

## 10. 当前演示环境策略说明

### 10.1 API 新会话默认先给 admin

结合当前演示诉求，已在本地环境中增加一条最小策略：

- 仅针对 `custom` 平台的 `POST /api/v1/chat/completions`
- 仅针对“新访客首次进入人工流程”的会话
- 首次分配优先落到 `admin`

这样做的目的：

1. 便于运营在 `admin` 账号下统一查看 API 新会话。
2. 保留 `admin` 原有的“手动分配客服/再次转派”能力。
3. 不影响网站访客、已有会话、后台手动接入等其他链路。

### 10.2 适用范围

| 场景 | 是否受影响 | 说明 |
| :--- | :---: | :--- |
| App/API 新用户首次发消息 | 是 | 优先分配给 `admin` |
| App/API 已有会话再次发消息 | 否 | 按既有会话归属继续处理 |
| Web/Widget 访客 | 否 | 保持原有逻辑 |
| admin 手动转派 | 否 | 原功能保留，不受影响 |

### 10.3 当前客服显示名整理

为避免演示时误判客服归属，已将演示环境中的客服显示名调整为：

| 账号 | 当前显示名 |
| :--- | :--- |
| `service1` | `客服1` |
| `service2` | `客服2` |

---

## 10. 已生成测试资产

| 文件 | 用途 |
| :--- | :--- |
| `D:\test\tgo\custom_platform_callback_receiver.mjs` | 本地回调接收器（模拟 App 后端） |
| `D:\test\tgo\test_custom_platform_api.ps1` | 平台信息/聊天/流式测试脚本 |
| `D:\test\tgo\postman\TGO-App-Integration.postman_collection.json` | Postman 集合（可直接导入） |
| `D:\test\tgo\postman\TGO-App-Integration.local.postman_environment.json` | Postman 本地环境变量 |

---

## 11. 最终建议

1. 采用“保留 TGO 中台 + App 自研前台”策略。
2. 首期优先打通文本消息与人工回调，再逐步扩展图片/文件/富消息。
3. 回调字段按源码协议实现，避免按后台示例误接。
4. 正式上线前补一轮稳定性测试：超时重试、幂等、回调重放、高并发。

一句话总结：

这套方案适合做 App 深度集成，业务能力可对齐，体验能力需自研，但整体可控、可落地。
