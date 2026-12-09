package db

import (
	"context"
	"fmt"
)

// CardInUseError 表示卡密仍被自动化规则（动作或发货模板变量绑定）引用，不能删除。
type CardInUseError struct {
	// ActiveRules 是引用该卡密且用户可见（未逻辑删除）的规则数。
	ActiveRules int
	// DeletedRules 是引用该卡密、已随商品删除但因运行记录尚未清理的规则数。
	DeletedRules int
}

// Error 返回仅含引用计数的诊断文本。
func (e *CardInUseError) Error() string {
	return fmt.Sprintf("卡密仍被自动化规则引用: active=%d deleted=%d", e.ActiveRules, e.DeletedRules)
}

// Delete 删除 cardID 指定的卡券；仍被自动化规则引用时返回 *CardInUseError。
// 计数与删除之间的并发新增引用仍由外键 RESTRICT 拒绝。
func (c *Cards) Delete(ctx context.Context, cardID int64) error {
	// inUse 汇总按规则去重后的两类引用数量。
	var inUse CardInUseError
	// err 保存引用计数查询错误。
	err := c.DB.QueryRowContext(ctx, `SELECT
		COALESCE(SUM(CASE WHEN r.deleted_at IS NULL THEN 1 ELSE 0 END),0),
		COALESCE(SUM(CASE WHEN r.deleted_at IS NULL THEN 0 ELSE 1 END),0)
		FROM automation_rules r
		WHERE EXISTS (SELECT 1 FROM automation_rule_actions a
			WHERE a.rule_id=r.id AND (a.card_id=? OR EXISTS (
				SELECT 1 FROM automation_action_template_bindings b WHERE b.action_id=a.id AND b.card_id=?)))`,
		cardID, cardID).Scan(&inUse.ActiveRules, &inUse.DeletedRules)
	if err != nil {
		return err
	}
	if inUse.ActiveRules > 0 || inUse.DeletedRules > 0 {
		return &inUse
	}
	_, err = c.DB.ExecContext(ctx, `DELETE FROM cards WHERE id=?`, cardID)
	return err
}
