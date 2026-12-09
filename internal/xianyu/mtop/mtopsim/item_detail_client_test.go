package mtopsim_test

import (
	"context"
	"testing"
)

// TestFetchShareItemSnapshot 验证平台模拟器提供在售商品详情，并拒绝读取下架商品。
func TestFetchShareItemSnapshot(t *testing.T) {
	// gateway、client、cookie 是隔离平台状态、真实客户端和模拟登录凭证。
	gateway, client, cookie := newSellerGateway(t)
	// itemID 标识用于采集的多规格商品。
	itemID := gateway.AddItem(sellerID, "分享商品", "9.90", true)
	// snapshot、err 是在售商品快照及采集结果。
	snapshot, err := client.FetchItemSnapshot(context.Background(), cookie, itemID)
	if err != nil || snapshot.Title != "分享商品" || snapshot.PriceText != "9.90" || !snapshot.IsMultiSpec || len(snapshot.ImageURLs) != 1 {
		t.Fatalf("商品详情解析失败: %+v err=%v", snapshot, err)
	}
	gateway.SetOnSale(itemID, false)
	// err 是读取已下架商品时应返回的业务错误。
	if _, err := client.FetchItemSnapshot(context.Background(), cookie, itemID); err == nil {
		t.Fatal("已下架商品不应返回公开详情")
	}
}
