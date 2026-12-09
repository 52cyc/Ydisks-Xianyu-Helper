package automation

import (
	"encoding/json"
	"errors"
	"strings"

	"xianyu-go/internal/money"
)

// validateAdjustPriceConfig 校验改价动作配置中的目标价格。
// 金额使用十进制字符串校验：0.01 到 1000000 元、至多两位小数，禁止浮点解析。
func validateAdjustPriceConfig(configJSON string) error {
	// cfg 保存改价动作的目标价格配置；target_price 以元为单位的字符串。
	var cfg struct {
		TargetPrice string `json:"target_price"`
	}
	if json.Unmarshal([]byte(configJSON), &cfg) != nil {
		return errors.New("改价动作配置必须是 JSON 对象")
	}
	// raw 是去空白后的目标价格文本。
	raw := strings.TrimSpace(cfg.TargetPrice)
	if raw == "" {
		return errors.New("改价动作必须填写目标价格")
	}
	// cents 是经统一整数解析器计算出的目标价格分值。
	cents, parseErr := money.ParseYuanToCents(raw)
	if parseErr != nil {
		return errors.New("目标价格必须是最多两位小数的金额")
	}
	if cents <= 0 || cents > 100000000 {
		return errors.New("目标价格必须在 0.01 到 1000000 元之间")
	}
	return nil
}
