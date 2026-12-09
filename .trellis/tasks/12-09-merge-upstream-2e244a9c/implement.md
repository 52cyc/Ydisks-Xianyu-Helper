# 执行与验证顺序

- [ ] 获得实施确认后核对 HEAD、工作区、规划资料和仓库规范。若目标变化重新比对。记录恢复点，保留无关改动。
- [ ] 本地执行 git merge --no-ff --no-commit 2e244a9c。按 research/conflicts.md 逐项处理，另查自动合并结果。放弃未完成合并时先保护用户改动，再用 git merge --abort。
- [ ] 先统一三库迁移和升级测试，再处理交易、账号、消息、发布与装配。对新增分支补成功、失败、重复事件和跨账号测试，使用模拟平台。
- [ ] 合并前端及契约，运行 make api-generate、make frontend，检查生成文件和过期资源。前端构建结束后再构建 Go。
- [ ] 验证全新 SQLite 和带业务样本及真实迁移账本的 fork 65 副本升级、再次启动。可用时运行 MySQL/PostgreSQL 回归。
- [ ] 执行 make api-check、make check、make comments、make cover、make cover-frontend、make smoke，有 Chromium 时执行 make cover-browser。记录环境限制、覆盖率、失败与基线差异。
- [ ] 核对 git ls-files -u、git diff --cached --check、冻结文件与调用链。汇报待提交内容，不推送、不部署。
