# 本地合并验证

合并基线为 fork b2040820，上游固定为 2e244a9c。通过 git ls-files -u 和 git diff --cached --check 核对冲突索引与空白。重建嵌入式前端产物。滑块冻结目录和规格与 fork 基线一致。

- SQLite 的 TestMigrate_UpgradesReleasedFork65 通过。核对真实迁移账本、历史业务记录、原密钥解密和重复启动。
- make api-check、make architecture、make docs-check、make smoke、make vet、make lint 均通过。
- make cover-frontend，189 个文件、1174 个测试通过，语句覆盖率 93.11%。
- RUN_BROWSER_INTEGRATION=1 make cover-browser，本地 Chromium 测试通过，语句覆盖率 63.9%。
- 前端注释检查通过。Go 注释检查仍报告 140 处历史缺项，与原 fork 的 142 处逐项比对无新增。未调整注释基线或测试门禁。

验证使用临时数据库和模拟平台。真实闲鱼账号、真实买家消息、实际供应商扣款采购、真实凭证和人工安全验证均未测试。飞牛 NAS 部署及其网络未验证。

- make cover 通过，未设置 RUN_BROWSER_INTEGRATION，Go 语句覆盖率 89.1%。
- REQUIRE_MULTIDB=1 go test ./internal/db -run '^TestMultiDB' -count=1 -v 通过。包含 SQLite、MySQL 8.4.11、PostgreSQL 16.15 的隔离库验证。
- PostgreSQL 00052 原迁移将整数开关与布尔值比较，修复后增加三库迁移回归。合并后分享采集同时补齐 5xx 底层日志与 MTOP 模拟器登记。
