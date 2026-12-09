package db

import (
	"database/sql"
	"encoding/json"
	"testing"

	"github.com/pressly/goose/v3"
	_ "modernc.org/sqlite"
)

// TestExternalPriceMessageDefaultsMigration 验证历史外部跟价规则统一开启询价和改价成功通知，其他规则保持不变。
func TestExternalPriceMessageDefaultsMigration(t *testing.T) {
	// database 是从上一个迁移版本开始升级的独立 SQLite 数据库。
	database, openErr := sql.Open("sqlite", "file:external-price-message-defaults?mode=memory&cache=shared")
	if openErr != nil {
		t.Fatal(openErr)
	}
	defer database.Close()
	if dialectErr := goose.SetDialect("sqlite3"); dialectErr != nil { // dialectErr 是测试迁移使用的 Goose 方言设置错误。
		t.Fatal(dialectErr)
	}
	goose.SetBaseFS(migrationsFS)
	if upErr := goose.UpTo(database, "migrations/sqlite", 51); upErr != nil { // upErr 是历史基线模式的初始化错误。
		t.Fatal(upErr)
	}
	verifyExternalPriceMessageDefaultsMigration(t, database, "migrations/sqlite")
}

// TestMultiDB_ExternalPriceMessageDefaultsMigration 验证库内整数启用标记在三个方言均能筛选目标规则。
func TestMultiDB_ExternalPriceMessageDefaultsMigration(t *testing.T) {
	// target 是测试框架建立的独立数据库，不包含用户数据。
	for _, target := range allTestTargets(t) {
		t.Run(target.name /* 当前回调验证对应方言的旧规则配置升级。 */, func(t *testing.T) {
			defer target.cleanup()
			// subdir、dialect 是 Goose 使用的迁移目录和方言名。
			subdir, dialect := migrationTestSubdir(t, target.dialect)
			// err 保存切换到测试数据库方言时的错误。
			if err := goose.SetDialect(dialect); err != nil {
				t.Fatal(err)
			}
			goose.SetBaseFS(migrationsFS)
			// path 是该方言的内置迁移目录。
			path := "migrations/" + subdir
			// err 保存回到 52 号迁移之前的错误。
			if err := goose.DownTo(target.store.DB, path, 51); err != nil {
				t.Fatal(err)
			}
			verifyExternalPriceMessageDefaultsMigration(t, target.store.DB, path)
		})
	}
}

// verifyExternalPriceMessageDefaultsMigration 在 51 号测试库写入样本，并按 path 指定的方言升级。
func verifyExternalPriceMessageDefaultsMigration(t *testing.T, database *sql.DB, path string) {
	t.Helper()
	// userID 是隔离数据库中历史规则归属的固定测试主键。
	const userID = 901
	// userErr 保存写入历史规则所属用户的错误。
	if _, userErr := database.Exec(`INSERT INTO users(id,username,email,password_hash) VALUES(?,'message-default-user','message-default@example.invalid','test-only')`, userID); userErr != nil {
		t.Fatal(userErr)
	}
	if _, cookieErr := database.Exec(`INSERT INTO cookies(id,value,user_id) VALUES('message-default-account','',?)`, userID); cookieErr != nil { // cookieErr 是测试账号写入错误。
		t.Fatal(cookieErr)
	}
	// eligibleID 是当前历史规则的固定测试主键。
	const eligibleID = 902
	// eligibleErr 保存历史规则写入错误。
	if _, eligibleErr := database.Exec(`INSERT INTO automation_rules(id,user_id,cookie_id,item_id,name,trigger_type,enabled,priority,config_json) VALUES(?,?,'message-default-account','eligible','外部跟价','order_paid',1,100,'{"price_guidance_enabled":false,"existing":"keep"}')`, eligibleID, userID); eligibleErr != nil {
		t.Fatal(eligibleErr)
	}
	if _, actionErr := database.Exec(`INSERT INTO automation_rule_actions(rule_id,action_type,config_json,enabled,sort_order,message_template) VALUES(?,'send_card','{"source_type":"external","price_sync_enabled":true}',1,1,'')`, eligibleID); actionErr != nil { // actionErr 是外部跟价动作写入错误。
		t.Fatal(actionErr)
	}
	// localID 是当前历史规则的固定测试主键。
	const localID = 903
	// localErr 保存历史规则写入错误。
	if _, localErr := database.Exec(`INSERT INTO automation_rules(id,user_id,cookie_id,item_id,name,trigger_type,enabled,priority,config_json) VALUES(?,?,'message-default-account','local','本地库存','order_paid',1,100,'{"price_guidance_enabled":false}')`, localID, userID); localErr != nil {
		t.Fatal(localErr)
	}
	if _, actionErr := database.Exec(`INSERT INTO automation_rule_actions(rule_id,action_type,config_json,enabled,sort_order,message_template) VALUES(?,'send_card','{"source_type":"local"}',1,1,'')`, localID); actionErr != nil { // actionErr 是本地库存动作写入错误。
		t.Fatal(actionErr)
	}
	if upErr := goose.UpTo(database, path, 52); upErr != nil { // upErr 是应用通知默认值迁移的错误。
		t.Fatal(upErr)
	}
	// eligibleRaw 是迁移后外部跟价规则的完整扩展配置。
	var eligibleRaw string
	if scanErr := database.QueryRow(`SELECT config_json FROM automation_rules WHERE id=?`, eligibleID).Scan(&eligibleRaw); scanErr != nil { // scanErr 是读取迁移结果的错误。
		t.Fatal(scanErr)
	}
	// eligibleConfig 用字段语义验证开关和历史配置。
	var eligibleConfig map[string]any
	if decodeErr := json.Unmarshal([]byte(eligibleRaw), &eligibleConfig); decodeErr != nil { // decodeErr 是解析迁移结果的错误。
		t.Fatal(decodeErr)
	}
	if eligibleConfig["price_guidance_enabled"] != true || eligibleConfig["price_adjusted_notice_enabled"] != true || eligibleConfig["existing"] != "keep" {
		t.Fatalf("历史外部跟价规则迁移错误: %#v", eligibleConfig)
	}
	// localRaw 是迁移后应保持不变的本地库存规则配置。
	var localRaw string
	if scanErr := database.QueryRow(`SELECT config_json FROM automation_rules WHERE id=?`, localID).Scan(&localRaw); scanErr != nil || localRaw != `{"price_guidance_enabled":false}` { // scanErr 是读取非目标规则的错误。
		t.Fatalf("非外部跟价规则不应改动: config=%s err=%v", localRaw, scanErr)
	}
}
