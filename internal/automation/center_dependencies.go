package automation

import (
	"context"
	"errors"

	"xianyu-go/internal/xianyu/mtop"
)

// ErrExternalSafePriceExceeded 表示协议适配器已确认供应站因实时采购价超过保护价而拒绝下单。
var ErrExternalSafePriceExceeded = errors.New("外部货源实时价格超过保护价")

// ErrExternalProductNotFound 表示货源实例有效，但对应远程商品已被供应站删除。
var ErrExternalProductNotFound = errors.New("外部货源商品不存在")

// CenterDependencies 保存自动化中心启动时必须固定的外部协作依赖。
type CenterDependencies struct {
	// MTop 提供确认发货使用的 MTOP 协议客户端；为空时使用默认实现。
	MTop mtop.Client
	// AccountTaskClient 提供自动评价与商品擦亮的协议调用；使用默认 MTOP 时可自动复用其任务能力。
	AccountTaskClient AccountTaskClient
	// OrderDetailFetcher 提供自动发货前的订单详情查询能力。
	OrderDetailFetcher OrderDetailFetcher
	// OrderStatusRefresher 在恢复历史付款运行前强制刷新平台订单状态。
	OrderStatusRefresher OrderStatusRefresher
	// Notifier 接收发货结果通知；为空时不发送通知。
	Notifier Notifier
	// CookieSource 提供自动发货读取 Cookie 的可替换边界；为空时读取仓储。
	CookieSource func(context.Context, string) (string, error)
	// APICardFetcher 提供普通 API 卡发货请求能力；为空时 API 卡执行会明确失败。
	APICardFetcher APICardFetcher
	// ReviewCopyGenerator 为求评价规则的 AI 好评文案提供生成能力；为空时只能使用固定模板池。
	ReviewCopyGenerator ReviewCopyGenerator
	// ExternalFulfillment 提供外部货源的幂等采购与查单能力。
	ExternalFulfillment ExternalFulfillment
}

// ExternalFulfillmentRequest 是自动化执行器发起的外部采购请求。
type ExternalFulfillmentRequest struct {
	// UserID 是闲鱼账号所属用户。
	UserID int64
	// InstanceID 是规则选择的货源实例。
	InstanceID int64
	// ExternalOrderNo 是由闲鱼订单和动作生成的稳定幂等键。
	ExternalOrderNo string
	// XianyuOrderID 是原始闲鱼订单号。
	XianyuOrderID string
	// GoodsID 是货源站商品主键。
	GoodsID int64
	// Quantity 是本次采购数量。
	Quantity int
	// SafePrice 是管理员设定的采购保护价。
	SafePrice string
	// Attach 是直充商品要求的附加字段。
	Attach map[string]string
}

// ExternalFulfillmentResult 是外部采购的已落库结果。
type ExternalFulfillmentResult struct {
	// State 是本地统一履约状态。
	State string
	// Cards 是可发送给买家的卡密列表。
	Cards []string
	// RechargeInfo 是直充成功结果。
	RechargeInfo string
	// RechargeHints 是直充进度或提示。
	RechargeHints string
}

// ExternalProductQuote 是待付款跟价所需的非敏感货源商品快照。
type ExternalProductQuote struct {
	// Price 是货源返回的当前单件采购价，使用十进制元字符串。
	Price string
	// CanBuy 表示货源商品当前允许采购；后台商品页同步会将不可采购商品调整为人工核对价，下单和待付款路径仍必须拒绝采购。
	CanBuy bool
}

// ExternalFulfillment 屏蔽具体供应商协议，只向自动化暴露实时商品报价和幂等履约结果。
type ExternalFulfillment interface {
	// QuoteProduct 查询当前货源商品价格，不创建远程订单或修改本地履约状态。
	QuoteProduct(context.Context, int64, int64, int64) (ExternalProductQuote, error)
	// Fulfill 使用稳定外部单号采购或查询既有订单，调用方通过 SafePrice 限制最高采购成本。
	Fulfill(context.Context, ExternalFulfillmentRequest) (ExternalFulfillmentResult, error)
}
