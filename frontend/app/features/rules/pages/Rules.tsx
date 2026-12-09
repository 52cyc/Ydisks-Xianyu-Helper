import {
  AlertCircle,
  Bot,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  Clock3,
  Edit,
  Gift,
  ScrollText,
  Layers3,
  MessageCircle,
  Network,
  Plus,
  RefreshCw,
  Save,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import React, { Suspense, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import AgentReplyPanel from "../components/AgentReplyPanel";
import ItemGreetingPanel from "../components/ItemGreetingPanel";
import { ImageSourceField } from "../../../../shared/ui/ImageSourceField";
import { PageHeader } from "../../../../shared/ui/PageHeader";
import Toast from "../components/Toast";
import ReplyRuleEditor from "../components/ReplyRuleEditor";
import SearchableSelect from "../../../../shared/ui/SearchableSelect";
import AllItemsConfirmation from "../components/AllItemsConfirmation";
import { AutomationIssuePanel } from "../components/AutomationIssuePanel";
import ExternalPriceMessageEditor from "../components/ExternalPriceMessageEditor";
import TemplateVariantEditor from "../components/TemplateVariantEditor";
import {
  getFulfillmentProduct,
  listFulfillmentInstances,
  type FulfillmentInstance,
} from "../api";
import ReviewPlanEditor from "../components/ReviewPlanEditor";
import { buildReviewActions, parseReviewPlan } from "../reviewPlan";
import { useRulesData } from "../hooks";
import { filterAutomationIssues } from "../issueState";
import { useRuleActions } from "../ruleActions";
import type {
  AutomationTriggerType,
  ReplyRule,
  RulesProps,
  RulesTab,
} from "../types";
import type { CreatedCard } from "../../../../shared/ui/cardCreate";
import {
  accentClasses,
  accountLabel,
  actionSummary,
  adjustPriceTarget,
  buildExternalPriceMessageConfig,
  buildReviewConfig,
  canUseCreatedCard,
  reviewLookbackHours,
  cardActionsForTrigger,
  isDeliveryCardReady,
  fulfillmentGoodsID,
  externalSalePrice,
  needsAllItemsConfirmation,
  parseJSONObject,
  recommendedExternalPricing,
  statusPill,
  triggerMeta,
  triggerOrder,
  variantPatchForCreatedCard,
  withAllItemsConfirmation,
} from "../utils";

// attachSourceOptions 是直充字段可以绑定的闲鱼订单数据来源。
const attachSourceOptions = [
  { value: "{receiver_phone}", label: "闲鱼联系电话" },
  { value: "{receiver_name}", label: "闲鱼收货人" },
  { value: "{receiver_address}", label: "闲鱼收货地址" },
  { value: "{receiver_city}", label: "闲鱼收货城市" },
  { value: "{buyer_id}", label: "闲鱼买家 ID" },
  { value: "{order_id}", label: "闲鱼订单号" },
  { value: "{spec_value}", label: "闲鱼规格值" },
] as const;

// Rules 是规则 feature 在旧页面目录下保留的兼容入口组件。
const Rules: React.FC<RulesProps> = ({
  initialDeliveryTarget,
  onDeliveryTargetHandled,
  auditPanel: AuditPanel,
  libraryImageChooser,
  cardCreateDialog: CardCreateDialog,
}) => {
  // [activeTab, 解构得到当前 Hook 返回的状态和操作函数。
  const [activeTab, setActiveTab] = useState<RulesTab>("automation");
  // [selectedAccountId, 解构得到当前 Hook 返回的状态和操作函数。
  const [selectedAccountId, setSelectedAccountId] = useState("");
  // [automationSearch, 解构得到当前 Hook 返回的状态和操作函数。
  const [automationSearch, setAutomationSearch] = useState("");
  // [debouncedAutomationSearch, 解构得到当前 Hook 返回的状态和操作函数。
  const [debouncedAutomationSearch, setDebouncedAutomationSearch] =
    useState("");
  // [automationTriggerFilter, 解构得到当前 Hook 返回的状态和操作函数。
  const [automationTriggerFilter, setAutomationTriggerFilter] = useState<
    AutomationTriggerType | ""
  >("");
  // [automationStatusFilter, 解构得到当前 Hook 返回的状态和操作函数。
  const [automationStatusFilter, setAutomationStatusFilter] = useState<
    "all" | "enabled" | "disabled"
  >("all");
  // [automationPage, 解构得到当前 Hook 返回的状态和操作函数。
  const [automationPage, setAutomationPage] = useState(1);
  // [automationPageSize, 解构得到当前 Hook 返回的状态和操作函数。
  const [automationPageSize, setAutomationPageSize] = useState(10);
  // fulfillmentInstances 是自动发货内可选的已配置外部货源。
  const [fulfillmentInstances, setFulfillmentInstances] = useState<
    FulfillmentInstance[]
  >([]);
  // validatingVariant 是当前正在远程校验商品的发货内容下标。
  const [validatingVariant, setValidatingVariant] = useState<number | null>(
    null,
  );

  // rulesData 规则列表数据，负责当前功能中的对应处理。
  const rulesData = useRulesData({
    activeTab,
    selectedAccountId,
    automationTriggerFilter,
    automationStatusFilter,
    debouncedAutomationSearch,
    automationPage,
    automationPageSize,
    setSelectedAccountId,
    onAutomationPageChange: setAutomationPage,
  });
  // 解构数据 解构得到当前 Hook 返回的状态和操作函数。
  const {
    automationRules,
    automationIssues,
    replyRules,
    defaultReplies,
    accounts,
    cards,
    deliveryTemplates,
    items,
    loading,
    setLoading,
    automationTotal,
    automationTotalPages,
    automationTriggerCounts,
    setAutomationRules,
    setCards,
    reloadCards,
    setItems,
    loadReferenceData,
    loadAutomationRules,
    loadReplyRules,
    loadDefaultReplies,
    refresh,
  } = rulesData;

  // ruleActions 规则 feature 提供弹窗状态、编辑草稿和所有保存删除动作。
  const ruleActions = useRuleActions({
    selectedAccountId,
    setSelectedAccountId,
    setActiveTab,
    items,
    deliveryTemplates,
    setAutomationRules,
    setCards,
    setItems,
    setLoading,
    loadAutomationRules,
    loadReferenceData,
    loadReplyRules,
    loadDefaultReplies,
    initialDeliveryTarget,
    onDeliveryTargetHandled,
  });
  // 解构规则动作，保持旧页面 JSX 的字段名称和行为不变。
  const {
    showAutomationModal,
    setShowAutomationModal,
    showReplyModal,
    setShowReplyModal,
    showDefaultModal,
    setShowDefaultModal,
    editingAutomationRule,
    setEditingAutomationRule,
    editingReplyRule,
    setEditingReplyRule,
    defaultForm,
    setDefaultForm,
    selectedRuleItem,
    isMultiSpecRule,
    currentTrigger,
    currentMeta,
    reviewConfig,
    displayVariants,
    openAutomationRule,
    openNewAutomationRule,
    handleTriggerChange,
    handleAutomationItemChange,
    updateVariant,
    updateAdjustPriceTarget,
    updateAdjustPriceNotifyText,
    appendDeliveryContent,
    handleSaveAutomationRule,
    handleDeleteAutomation,
    handleToggleAutomation,
    handleResolveRunIssue,
    handleResolveDeferredIssue,
    handleAddReplyRule,
    handleSaveReplyRule,
    handleDeleteReply,
    toast,
    showReplyToast,
    openDefaultReplyModal,
    handleSaveDefaultReply,
    handleDeleteDefaultReply,
    handleClearDefaultReplyRecords,
  } = ruleActions;

  // externalPriceMessageConfig 是当前付款规则的咨询引导和改价成功通知配置。
  const externalPriceMessageConfig = parseJSONObject(
    editingAutomationRule?.config_json,
  );
  // hasExternalPendingPrice 表示至少一条外部货源内容已经开启价格自动同步。
  const hasExternalPendingPrice = displayVariants.some(
    /* pendingPriceVariantMatcher 查找会接管待付款订单价格的外部发货内容。 */ (
      variant,
    ) =>
      variant.source_type === "external" && variant.price_sync_enabled === true,
  );
  // hasExternalFulfillment 表示至少一条已启用发货内容会向外部货源采购。
  const hasExternalFulfillment = displayVariants.some(
    /* externalFulfillmentVariantMatcher 查找允许配置最终失败提示的外部货源内容。 */ (
      variant,
    ) => variant.source_type === "external" && variant.enabled !== false,
  );
  /** updateExternalPriceMessageConfig 合并规则级聊天文案配置且不覆盖其他规则字段。 */
  const updateExternalPriceMessageConfig = (
    patch: Record<string, boolean | string>,
  ): void => {
    if (!editingAutomationRule) return;
    setEditingAutomationRule({
      ...editingAutomationRule,
      config_json: buildExternalPriceMessageConfig(
        editingAutomationRule.config_json,
        patch,
      ),
    });
  };

  /** validateFulfillmentVariant 按货源实例和商品 ID 校验单个商品，不做全量同步。 */
  const validateFulfillmentVariant = async (index: number): Promise<void> => {
    // variant 是当前待校验的外部发货内容。
    const variant = displayVariants[index];
    // goodsID 是从纯数字或链接中提取的货源商品主键。
    const goodsID = fulfillmentGoodsID(variant?.goods_ref || "");
    if (!variant?.instance_id) return alert("请先选择货源站");
    if (!goodsID) return alert("请填写正确的商品 ID 或 goods?id=4366 链接");
    setValidatingVariant(index);
    try {
      // product 是货源站返回的商品详情和直充字段。
      const product = await getFulfillmentProduct(variant.instance_id, goodsID);
      // attachValues 保留已经配置的值，并为新发现的货源字段建立空输入项。
      const attachValues = parseJSONObject(variant.attach_json);
      for (const field /* field 是当前货源返回的直充字段定义。 */ of product.attach ||
        []) {
        if (!(field.key in attachValues)) attachValues[field.key] = "";
      }
      updateVariant(index, {
        goods_id: goodsID,
        goods_ref: String(goodsID),
        goods_name: product.goods_name,
        goods_type: product.goods_type,
        goods_price: product.goods_price || "",
        ...recommendedExternalPricing(product.goods_price || ""),
        attach_fields: product.attach || [],
        attach_json: JSON.stringify(attachValues, null, 2),
        product_verified: true,
      });
    } catch (/* error 是单商品校验失败原因。 */ error) {
      updateVariant(index, { product_verified: false });
      alert("商品校验失败：" + (error as Error).message);
    } finally {
      setValidatingVariant(null);
    }
  };

  /** updateAttachField 更新一个货源字段绑定的闲鱼订单变量或固定值。 */
  const updateAttachField = (
    index: number,
    key: string,
    value: string,
  ): void => {
    // variant 是当前直充发货内容。
    const variant = displayVariants[index];
    // values 是当前发货内容的完整 attach 对象。
    const values = parseJSONObject(variant?.attach_json);
    values[key] = value;
    updateVariant(index, { attach_json: JSON.stringify(values, null, 2) });
  };

  useEffect(
    /* 当前回调同步 React 副作用和资源生命周期。 */ () => {
      // timer 定时器。
      const timer = window.setTimeout(
        /* 当前回调处理用户交互或异步状态变化。 */ () => {
          setAutomationPage(1);
          setDebouncedAutomationSearch(automationSearch.trim());
        },
        300,
      );
      return /* 当前回调处理用户交互或异步状态变化。 */ () =>
        window.clearTimeout(timer);
    },
    [automationSearch],
  );

  useEffect(
    /* 当前回调处理异步操作结果。 */ () => {
      void loadReferenceData().catch(
        /* 当前回调处理异步操作结果。 */ (error) =>
          console.error("加载规则参考数据失败", error),
      );
      void listFulfillmentInstances()
        .then(setFulfillmentInstances)
        .catch(
          /* error 是货源实例参考数据失败原因。 */ (error) =>
            console.warn("加载外部货源失败，不阻断本地卡密规则", error),
        );
    },
    [loadReferenceData],
  );

  useEffect(
    /* 当前回调处理异步操作结果。 */ () => {
      void refresh().catch(
        /* 当前回调处理异步操作结果。 */ (error) =>
          console.error("刷新规则页面失败", error),
      );
    },
    [refresh],
  );

  // visibleAutomationRules 可见数据自动化规则列表，负责当前功能中的对应处理。
  const visibleAutomationRules = useMemo(
    /* 当前回调处理集合中的单个元素。 */ () =>
      automationRules.filter(
        /* 当前回调处理集合中的单个元素。 */ (rule) =>
          !selectedAccountId || rule.cookie_id === selectedAccountId,
      ),
    [automationRules, selectedAccountId],
  );

  // visibleAutomationIssues 可见数据自动化Issues，负责当前功能中的对应处理。
  const visibleAutomationIssues = useMemo(
    /* 当前回调计算并缓存派生数据。 */ () =>
      filterAutomationIssues(automationIssues, selectedAccountId),
    [automationIssues, selectedAccountId],
  );

  // visibleDefaultAccounts 可见数据默认账号列表，负责当前功能中的对应处理。
  const visibleDefaultAccounts = useMemo(
    /* 当前回调处理集合中的单个元素。 */ () =>
      accounts.filter(
        /* 当前回调处理集合中的单个元素。 */ (account) =>
          !selectedAccountId || account.id === selectedAccountId,
      ),
    [accounts, selectedAccountId],
  );

  // automationPageNumbers 自动化页码Numbers，负责当前功能中的对应处理。
  const automationPageNumbers = useMemo(
    /* 当前回调计算并缓存派生数据。 */ () => {
      if (automationTotalPages <= 1) return [];
      // first 首项。
      const first = Math.max(
        1,
        Math.min(automationPage - 2, automationTotalPages - 4),
      );
      // last last，负责当前功能中的对应处理。
      const last = Math.min(automationTotalPages, first + 4);
      return Array.from(
        { length: last - first + 1 },
        /* 当前回调处理用户交互或异步状态变化。 */ (_, index) => first + index,
      );
    },
    [automationPage, automationTotalPages],
  );

  // hasAutomationListFilters has自动化列表Filters，负责当前功能中的对应处理。
  const hasAutomationListFilters = Boolean(
    automationSearch.trim() ||
      automationTriggerFilter ||
      automationStatusFilter !== "all",
  );

  // clearAutomationListFilters 清理自动化列表Filters，负责当前功能中的对应处理。
  const clearAutomationListFilters = () => {
    setAutomationSearch("");
    setDebouncedAutomationSearch("");
    setAutomationTriggerFilter("");
    setAutomationStatusFilter("all");
    setAutomationPage(1);
  };

  // modalAccountItems modal账号商品列表，负责当前功能中的对应处理。
  const modalAccountItems = useMemo(
    /* 当前回调计算并缓存派生数据。 */ () => {
      // cookieID 账号凭证标识。
      const cookieID = editingAutomationRule?.cookie_id || selectedAccountId;
      return items.filter(
        /* 当前回调处理集合中的单个元素。 */ (item) =>
          item.cookie_id === cookieID,
      );
    },
    [editingAutomationRule?.cookie_id, items, selectedAccountId],
  );

  // replyModalItems 是回复规则弹窗可关联的本地商品候选。
  const replyModalItems = useMemo(
    /* 当前回调按当前账号过滤本地商品。 */ () =>
      items.filter(
        /* 当前回调处理集合中的单个元素。 */ (item) =>
          !selectedAccountId || item.cookie_id === selectedAccountId,
      ),
    [items, selectedAccountId],
  );

  // itemTitleIndex 保存当前账号商品标识到商品标题的映射，用于列表展示已关联商品。
  const itemTitleIndex = useMemo(
    /* 当前回调建立当前账号的商品标题索引。 */ () => {
      // index 是本次构建的商品标识到标题的映射。
      const index = new Map<string, string>();
      // item 表示当前待登记的商品。
      for (const /* item 是当前待登记商品标题的本地商品。 */ item of replyModalItems) {
        // itemID 是去除首尾空白后的商品标识。
        const itemID = item.item_id?.trim();
        if (itemID && !index.has(itemID))
          index.set(itemID, item.item_title || itemID);
      }
      return index;
    },
    [replyModalItems],
  );

  // replyRuleItemLabels 返回规则关联商品的可读标签集合，账号级规则返回空集合。
  const replyRuleItemLabels = (rule: ReplyRule): string[] => {
    // itemIDs 是规则关联的商品标识集合，优先使用多选集合并回退兼容单值。
    const itemIDs = rule.item_ids?.length
      ? rule.item_ids
      : rule.item_id
        ? [rule.item_id]
        : [];
    return itemIDs.map(
      /* 当前回调把商品标识还原为可读标题。 */ (itemID: string) =>
        itemTitleIndex.get(itemID) || itemID,
    );
  };

  // auditAccountLabel 把规则日志中的账号标识转换为账号展示名，未知账号回退为原标识。
  const auditAccountLabel = (cookieId: string): string => {
    // account 是与日志账号标识匹配的账号摘要。
    const account = accounts.find(
      /* candidate 是当前比较的账号摘要。 */ (candidate) =>
        candidate.id === cookieId,
    );
    return account ? accountLabel(account) : cookieId;
  };

  // primaryActionLabel 主操作按钮文案。
  const primaryActionLabel =
    activeTab === "automation"
      ? "新建自动化"
      : activeTab === "reply"
        ? "新增关键词"
        : "编辑默认回复";

  // cardTarget 是正在新建卡密的发货规格位置；variableKey 非空表示回填模板变量绑定。为空表示新建弹窗关闭。
  const [cardTarget, setCardTarget] = useState<{
    /** index 是发货规格行号。 */ index: number;
    /** variableKey 是要回填的模板变量键。 */ variableKey?: string;
  } | null>(null);

  // handleCardCreated 在卡密创建成功后刷新卡密列表，并仅在新卡密可用于自动发货时回填到发起位置。
  const handleCardCreated = async (card: CreatedCard): Promise<void> => {
    // target 是触发新建时记录的回填位置。
    const target = cardTarget;
    setCardTarget(null);
    if (!target) return;
    try {
      // cardList 是刷新后的卡密列表；被更新的刷新取代时为空。
      const cardList = await reloadCards();
      if (!cardList) return;
      // created 是刷新后列表中的新卡密。
      const created = cardList.find(
        /* candidate 是待匹配的卡密。 */ (candidate) =>
          candidate.id === card.id,
      );
      // variant 是发起新建的发货规格行。
      const variant = displayVariants[target.index];
      // usable 表示发起行仍存在且新卡密能被该位置使用。
      const usable =
        !!variant && canUseCreatedCard(created, target.variableKey);
      if (usable) {
        updateVariant(
          target.index,
          variantPatchForCreatedCard(variant, card.id, target.variableKey),
        );
        showReplyToast("success", `已创建并选中「${card.name}」`);
      } else {
        showReplyToast(
          "success",
          `已创建「${card.name}」，但暂不能用于自动发货（API 配置未就绪、已停用或类型不支持），请在下拉中确认`,
        );
      }
    } catch {
      showReplyToast("error", "卡密已创建，但刷新卡密列表失败，请稍后重试");
    }
  };

  return (
    <div className="min-w-0 space-y-8 animate-fade-in">
      <PageHeader
        title="自动化规则"
        description="系统通知卡片只进入自动化判断；买家消息进入关键词、默认或 AI 回复。"
      >
        <div className="flex flex-col sm:flex-row sm:flex-wrap gap-3">
          <select
            value={selectedAccountId}
            onChange={
              /* 当前回调处理用户交互或异步状态变化。 */ (event) => {
                setSelectedAccountId(event.target.value);
                setAutomationPage(1);
              }
            }
            className="ios-input w-full px-4 py-3 rounded-2xl text-sm sm:w-64"
          >
            <option value="">全部账号</option>
            {accounts.map(
              /* 当前回调处理集合中的单个元素。 */ (account) => (
                <option key={account.id} value={account.id}>
                  {accountLabel(account)}
                </option>
              ),
            )}
          </select>
          <button
            onClick={refresh}
            className="px-4 py-3 rounded-2xl font-bold bg-gray-100 hover:bg-gray-200 text-gray-700 flex items-center justify-center gap-2 whitespace-nowrap transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            刷新
          </button>
          {activeTab !== "greeting" &&
            activeTab !== "agent" &&
            activeTab !== "logs" && (
              <button
                onClick={
                  activeTab === "automation"
                    ? /* 当前回调处理用户交互或异步状态变化。 */ () =>
                        openNewAutomationRule("order_paid")
                    : activeTab === "reply"
                      ? handleAddReplyRule
                      : /* 当前回调处理用户交互或异步状态变化。 */ () =>
                          void openDefaultReplyModal()
                }
                disabled={!selectedAccountId}
                className="ios-btn-primary px-5 py-3 rounded-2xl text-sm font-extrabold flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-50"
              >
                <Plus className="w-4 h-4" />
                {primaryActionLabel}
              </button>
            )}
        </div>
      </PageHeader>

      <div className="flex flex-wrap gap-2 p-2 bg-gray-100/50 rounded-2xl">
        {[
          { id: "automation" as const, label: "交易自动化", icon: Zap },
          { id: "reply" as const, label: "关键词回复", icon: MessageCircle },
          { id: "default" as const, label: "账号默认回复", icon: Bot },
          { id: "greeting" as const, label: "商品首次回复", icon: Gift },
          { id: "agent" as const, label: "Agent 回复", icon: Network },
          { id: "logs" as const, label: "规则日志", icon: ScrollText },
        ].map(
          /* 当前回调处理用户交互或异步状态变化。 */ (tab) => {
            // Icon 渲染Icon React 组件。
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={
                  /* 当前回调处理用户交互或异步状态变化。 */ () =>
                    setActiveTab(tab.id)
                }
                className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition-all ${
                  activeTab === tab.id
                    ? "bg-brand text-white shadow-md"
                    : "bg-white text-gray-600 hover:text-ink hover:bg-gray-50"
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          },
        )}
      </div>

      {activeTab === "automation" &&
        (visibleAutomationIssues.runs.length > 0 ||
          visibleAutomationIssues.pending_tasks.length > 0) && (
          <AutomationIssuePanel
            runs={visibleAutomationIssues.runs}
            pendingTasks={visibleAutomationIssues.pending_tasks}
            onResolveRun={
              /* 当前回调处理用户交互或异步状态变化。 */ (id, resolution) =>
                void handleResolveRunIssue(id, resolution)
            }
            onResolveDeferredTask={
              /* 当前回调处理用户交互或异步状态变化。 */ (id, resolution) =>
                void handleResolveDeferredIssue(id, resolution)
            }
          />
        )}

      {activeTab === "automation" && (
        <div className="grid min-w-0 grid-cols-1 gap-6 xl:grid-cols-[minmax(270px,0.72fr)_minmax(0,1.28fr)]">
          <aside className="min-w-0 space-y-4">
            <div className="bg-white rounded-xl p-5 border border-gray-100 shadow-sm">
              <h3 className="font-black text-gray-900 mb-1">新建规则</h3>
              <p className="text-sm text-gray-500 mb-4">
                先选自动化类型，再配置对应动作。
              </p>
              <div className="space-y-3">
                {triggerOrder.map(
                  /* 当前回调处理集合中的单个元素。 */ (trigger) => {
                    // meta 元数据。
                    const meta = triggerMeta[trigger];
                    // Icon 渲染Icon React 组件。
                    const Icon = meta.icon;
                    return (
                      <button
                        key={trigger}
                        type="button"
                        onClick={
                          /* 当前回调处理用户交互或异步状态变化。 */ () =>
                            openNewAutomationRule(trigger)
                        }
                        className={`w-full text-left rounded-2xl border p-4 transition-colors ${accentClasses(meta.accent)}`}
                      >
                        <div className="flex items-start gap-3">
                          <div className="w-10 h-10 rounded-xl bg-white/80 flex items-center justify-center shrink-0">
                            <Icon className="w-5 h-5" />
                          </div>
                          <div>
                            <div className="font-extrabold">{meta.label}</div>
                            <div className="text-xs opacity-75 mt-1 leading-5">
                              {meta.description}
                            </div>
                          </div>
                        </div>
                      </button>
                    );
                  },
                )}
              </div>
            </div>

            <div className="bg-white rounded-xl p-5 border border-gray-100 shadow-sm">
              <div className="mb-4 flex items-center justify-between gap-3">
                <h3 className="font-black text-gray-900">筛选结果构成</h3>
                <span className="text-xs font-bold text-gray-400">
                  共 {automationTotal} 条
                </span>
              </div>
              <div className="space-y-3">
                {triggerOrder.map(
                  /* 当前回调处理集合中的单个元素。 */ (trigger) => {
                    // meta 元数据。
                    const meta = triggerMeta[trigger];
                    // Icon 渲染Icon React 组件。
                    const Icon = meta.icon;
                    return (
                      <div
                        key={trigger}
                        className="flex items-center justify-between rounded-2xl bg-gray-50 p-3"
                      >
                        <div className="flex items-center gap-3">
                          <Icon className="w-4 h-4 text-gray-500" />
                          <span className="text-sm font-bold text-gray-700">
                            {meta.shortLabel}
                          </span>
                        </div>
                        <span className="text-sm font-black text-gray-900">
                          {automationTriggerCounts[trigger] || 0}
                        </span>
                      </div>
                    );
                  },
                )}
              </div>
            </div>
          </aside>

          <section className="min-w-0 space-y-4">
            <div className="rounded-xl border border-gray-100 bg-surface-muted p-4 shadow-sm">
              <div className="flex flex-col gap-3 xl:flex-row xl:items-center">
                <div className="relative min-w-0 flex-1">
                  <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                  <input
                    type="search"
                    aria-label="搜索自动化规则"
                    placeholder="搜索规则名、商品名或商品 ID..."
                    value={automationSearch}
                    onChange={
                      /* 当前回调处理用户交互或异步状态变化。 */ (event) => {
                        setAutomationSearch(event.target.value);
                        setAutomationPage(1);
                      }
                    }
                    className="ios-input w-full rounded-xl border-none bg-white py-2.5 pl-10 pr-4 text-sm shadow-sm"
                  />
                </div>
                <div className="relative xl:w-52">
                  <SlidersHorizontal className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                  <select
                    aria-label="按自动化类型筛选"
                    value={automationTriggerFilter}
                    onChange={
                      /* 当前回调处理用户交互或异步状态变化。 */ (event) => {
                        setAutomationTriggerFilter(
                          event.target.value as AutomationTriggerType | "",
                        );
                        setAutomationPage(1);
                      }
                    }
                    className="ios-input w-full rounded-xl border-none bg-white py-2.5 pl-10 pr-9 text-sm shadow-sm"
                  >
                    <option value="">全部自动化类型</option>
                    {triggerOrder.map(
                      /* 当前回调处理集合中的单个元素。 */ (trigger) => (
                        <option key={trigger} value={trigger}>
                          {triggerMeta[trigger].shortLabel}
                        </option>
                      ),
                    )}
                  </select>
                </div>
                <select
                  aria-label="按启用状态筛选"
                  value={automationStatusFilter}
                  onChange={
                    /* 当前回调处理用户交互或异步状态变化。 */ (event) => {
                      setAutomationStatusFilter(
                        event.target.value as "all" | "enabled" | "disabled",
                      );
                      setAutomationPage(1);
                    }
                  }
                  className="ios-input rounded-xl border-none bg-white px-4 py-2.5 text-sm shadow-sm xl:w-36"
                >
                  <option value="all">全部状态</option>
                  <option value="enabled">已启用</option>
                  <option value="disabled">已禁用</option>
                </select>
                {hasAutomationListFilters && (
                  <button
                    type="button"
                    onClick={clearAutomationListFilters}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-gray-500 shadow-sm transition-colors hover:bg-gray-100 hover:text-gray-900"
                    title="清除筛选"
                    aria-label="清除筛选"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
              <div className="mt-3 flex items-center justify-between text-xs font-bold text-gray-400">
                <span>找到 {automationTotal} 条规则</span>
                {loading && (
                  <span className="inline-flex items-center gap-1.5">
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                    正在更新
                  </span>
                )}
              </div>
            </div>

            {loading && visibleAutomationRules.length === 0 ? (
              <div className="flex min-h-56 items-center justify-center rounded-xl border border-gray-100 bg-white text-sm font-bold text-gray-400">
                <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                正在加载规则
              </div>
            ) : visibleAutomationRules.length === 0 ? (
              <div className="bg-white rounded-xl border border-dashed border-gray-200 p-16 text-center">
                <Zap className="w-12 h-12 text-gray-300 mx-auto mb-4" />
                <h3 className="text-xl font-black text-gray-900">
                  {hasAutomationListFilters
                    ? "没有匹配的自动化规则"
                    : "还没有自动化规则"}
                </h3>
                <p className="text-gray-500 mt-2">
                  {hasAutomationListFilters
                    ? "调整或清除筛选条件后再试。"
                    : "从左侧选择一个模板开始配置。"}
                </p>
              </div>
            ) : (
              visibleAutomationRules.map(
                /* 当前回调处理集合中的单个元素。 */ (rule) => {
                  // meta 元数据。
                  const meta = triggerMeta[rule.trigger_type];
                  // Icon 渲染Icon React 组件。
                  const Icon = meta.icon;
                  return (
                    <article
                      key={rule.id}
                      className="bg-white rounded-xl border border-gray-100 p-5 shadow-sm hover:shadow-lg transition-all"
                    >
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                        <div className="flex items-start gap-4 min-w-0">
                          <div
                            className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${accentClasses(meta.accent, true)}`}
                          >
                            <Icon className="w-5 h-5" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2 mb-2">
                              <h3 className="text-lg font-black text-gray-900 truncate">
                                {rule.name}
                              </h3>
                              <span
                                className={`px-2.5 py-1 rounded-full text-xs font-bold ${statusPill(rule.enabled)}`}
                              >
                                {rule.enabled ? "已启用" : "已禁用"}
                              </span>
                            </div>
                            <div className="flex flex-wrap gap-2 text-xs font-bold">
                              <span className="px-2.5 py-1 rounded-lg bg-gray-100 text-gray-600">
                                {meta.label}
                              </span>
                              <span className="px-2.5 py-1 rounded-lg bg-gray-100 text-gray-600">
                                {rule.item_title ||
                                  rule.item_id ||
                                  "账号级规则"}
                              </span>
                              {needsAllItemsConfirmation(rule) && (
                                <span className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800">
                                  需确认适用于全部商品 · 暂不发货
                                </span>
                              )}
                              <span className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700">
                                {actionSummary(rule)}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            onClick={
                              /* 当前回调处理用户交互或异步状态变化。 */ () =>
                                openAutomationRule(rule)
                            }
                            className="px-4 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-sm font-bold flex items-center gap-2"
                          >
                            <Edit className="w-4 h-4" />
                            编辑
                          </button>
                          <button
                            onClick={
                              /* 当前回调处理用户交互或异步状态变化。 */ () =>
                                handleToggleAutomation(rule)
                            }
                            className={`px-4 py-2 rounded-xl text-sm font-bold ${rule.enabled ? "bg-amber-50 text-amber-700 hover:bg-amber-100" : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"}`}
                          >
                            {rule.enabled ? "禁用" : "启用"}
                          </button>
                          <button
                            onClick={
                              /* 当前回调处理用户交互或异步状态变化。 */ () =>
                                handleDeleteAutomation(rule.id)
                            }
                            className="p-2.5 rounded-xl text-red-500 hover:bg-red-50"
                            title="删除"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                },
              )
            )}

            {automationTotal > 0 && (
              <div className="flex flex-col gap-3 rounded-xl border border-gray-100 bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3 text-sm font-medium text-gray-500">
                  <span>
                    第 {automationPage} / {Math.max(automationTotalPages, 1)} 页
                  </span>
                  <span className="h-4 w-px bg-gray-200" />
                  <label className="flex items-center gap-2">
                    <span className="sr-only">每页显示数量</span>
                    <select
                      value={automationPageSize}
                      onChange={
                        /* 当前回调处理用户交互或异步状态变化。 */ (event) => {
                          setAutomationPageSize(Number(event.target.value));
                          setAutomationPage(1);
                        }
                      }
                      className="ios-input rounded-lg border-none bg-gray-50 px-2.5 py-2 text-sm"
                    >
                      {[10, 20, 50].map(
                        /* 当前回调处理集合中的单个元素。 */ (size) => (
                          <option key={size} value={size}>
                            {size} 条/页
                          </option>
                        ),
                      )}
                    </select>
                  </label>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={automationPage <= 1 || loading}
                    onClick={
                      /* 当前回调处理用户交互或异步状态变化。 */ () =>
                        setAutomationPage(
                          /* 当前回调处理用户交互或异步状态变化。 */ (page) =>
                            Math.max(1, page - 1),
                        )
                    }
                    className="flex h-9 w-9 items-center justify-center rounded-lg bg-gray-50 text-gray-600 transition-colors hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40"
                    aria-label="上一页"
                    title="上一页"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  {automationPageNumbers.map(
                    /* 当前回调处理集合中的单个元素。 */ (pageNumber) => (
                      <button
                        key={pageNumber}
                        type="button"
                        disabled={loading}
                        onClick={
                          /* 当前回调处理用户交互或异步状态变化。 */ () =>
                            setAutomationPage(pageNumber)
                        }
                        className={`h-9 min-w-9 rounded-lg px-2 text-sm font-bold transition-colors ${pageNumber === automationPage ? "bg-brand text-white" : "bg-gray-50 text-gray-600 hover:bg-gray-100"} disabled:cursor-not-allowed disabled:opacity-60`}
                        aria-label={`第 ${pageNumber} 页`}
                        aria-current={
                          pageNumber === automationPage ? "page" : undefined
                        }
                      >
                        {pageNumber}
                      </button>
                    ),
                  )}
                  <button
                    type="button"
                    disabled={automationPage >= automationTotalPages || loading}
                    onClick={
                      /* 当前回调处理用户交互或异步状态变化。 */ () =>
                        setAutomationPage(
                          /* 当前回调处理用户交互或异步状态变化。 */ (page) =>
                            Math.min(automationTotalPages, page + 1),
                        )
                    }
                    className="flex h-9 w-9 items-center justify-center rounded-lg bg-gray-50 text-gray-600 transition-colors hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40"
                    aria-label="下一页"
                    title="下一页"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {activeTab === "reply" && (
        <section className="bg-white rounded-xl border border-gray-100 p-6 shadow-sm">
          <div className="flex items-center gap-2 text-sm text-blue-700 bg-blue-50 px-4 py-2 rounded-xl mb-5 w-fit">
            <AlertCircle className="w-4 h-4" />
            这里只处理买家用户消息；系统通知不会进入关键词或 AI 回复。
          </div>
          <div className="space-y-3">
            {replyRules.map(
              /* rule 是当前列表中待展示的关键词回复规则。 */ (rule) => {
                // itemLabels 是当前规则关联商品的可读标签集合。
                const itemLabels = replyRuleItemLabels(rule);
                // expressions 是当前规则按 OR 语义展示的表达式集合，兼容旧 keyword 单值。
                const expressions = rule.expressions?.length
                  ? rule.expressions
                  : rule.keyword
                    ? [rule.keyword]
                    : [];
                // firstExpression 是列表中突出展示的首个表达式。
                const firstExpression = expressions[0] || "";
                // additionalExpressionCount 是除首项外仍隐藏在规则中的表达式数量。
                const additionalExpressionCount = Math.max(
                  0,
                  expressions.length - 1,
                );
                // matchLabel 是列表中说明当前规则匹配模式的中文标签。
                const matchLabel =
                  rule.match_type === "regexp" ? "正则表达式" : "包含匹配";
                return (
                  <div
                    key={rule.id}
                    className="flex flex-col md:flex-row md:items-center justify-between p-5 rounded-2xl border border-gray-100 bg-surface-subtle hover:bg-white hover:shadow-lg transition-all gap-4"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-3 mb-2">
                        <span
                          className={`px-3 py-1 rounded-lg text-xs font-bold ${rule.match_type === "regexp" ? "bg-purple-100 text-purple-700" : "bg-contrast text-on-contrast"}`}
                        >
                          {matchLabel}
                        </span>
                        <h3 className="font-bold text-gray-900">
                          “{firstExpression}”
                        </h3>
                        {additionalExpressionCount > 0 && (
                          <span className="px-3 py-1 bg-amber-50 text-amber-700 rounded-lg text-xs font-bold">
                            +{additionalExpressionCount} 个表达式
                          </span>
                        )}
                        {rule.notify_manual && (
                          <span className="px-3 py-1 bg-orange-50 text-orange-700 rounded-lg text-xs font-bold">
                            通知人工
                          </span>
                        )}
                        {itemLabels.length === 0 ? (
                          <span className="px-3 py-1 bg-gray-100 text-gray-600 rounded-lg text-xs font-bold">
                            账号级
                          </span>
                        ) : (
                          itemLabels.map(
                            /* label 是当前规则关联商品的可读标题。 */ (
                              label,
                            ) => (
                              <span
                                key={`${rule.id}-${label}`}
                                className="max-w-[16rem] truncate px-3 py-1 bg-blue-50 text-blue-700 rounded-lg text-xs font-bold"
                                title={label}
                              >
                                {label}
                              </span>
                            ),
                          )
                        )}
                      </div>
                      <div className="bg-white p-3 rounded-xl border border-gray-100 text-sm text-gray-600 leading-relaxed">
                        {rule.type === "image"
                          ? rule.image_url ||
                            (rule.library_image_id
                              ? `图片库图片 #${rule.library_image_id}`
                              : "")
                          : rule.reply_content}
                      </div>
                    </div>
                    <div className="flex items-center gap-3 border-t md:border-t-0 md:border-l border-gray-200 pt-4 md:pt-0 md:pl-6">
                      <button
                        onClick={
                          /* 当前回调处理用户编辑并回填历史表达式和匹配模式。 */ () => {
                            // editExpressions 是编辑器需要展示的表达式行，兼容旧 keyword 响应。
                            const editExpressions = rule.expressions?.length
                              ? rule.expressions
                              : [rule.keyword || ""];
                            // editMatchType 是编辑器支持的匹配模式，历史 fuzzy/exact 均按 contains 展示。
                            const editMatchType =
                              rule.match_type === "regexp"
                                ? "regexp"
                                : "contains";
                            setEditingReplyRule({
                              ...rule,
                              expressions: editExpressions,
                              keyword: editExpressions[0] || "",
                              match_type: editMatchType,
                            });
                            setShowReplyModal(true);
                          }
                        }
                        className="p-2 text-gray-400 hover:text-ink hover:bg-gray-100 rounded-xl transition-colors"
                        title="编辑"
                      >
                        <Edit className="w-4 h-4" />
                      </button>
                      <button
                        onClick={
                          /* 当前回调处理用户交互或异步状态变化。 */ () =>
                            handleDeleteReply(rule.id)
                        }
                        className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-xl transition-colors"
                        title="删除"
                      >
                        <Trash2 className="w-5 h-5" />
                      </button>
                    </div>
                  </div>
                );
              },
            )}
            {replyRules.length === 0 && (
              <div className="text-center py-20 text-gray-400">
                暂无关键词回复规则
              </div>
            )}
          </div>
        </section>
      )}

      {activeTab === "default" && (
        <section className="bg-white rounded-xl border border-gray-100 p-6 shadow-sm">
          <div className="flex items-center gap-2 text-sm text-blue-700 bg-blue-50 px-4 py-2 rounded-xl mb-5 w-fit">
            <AlertCircle className="w-4 h-4" />
            默认回复只处理买家用户消息；关键词未命中且 AI 未接管时才会使用。
          </div>
          <div className="space-y-3">
            {visibleDefaultAccounts.map(
              /* 当前回调处理集合中的单个元素。 */ (account) => {
                // defaultReply 默认Reply，负责当前功能中的对应处理。
                const defaultReply = defaultReplies[account.id];
                // enabled 启用状态。
                const enabled = Boolean(defaultReply?.enabled);
                return (
                  <div
                    key={account.id}
                    className={`flex flex-col md:flex-row md:items-center justify-between p-5 rounded-2xl border transition-all gap-4 ${enabled ? "border-purple-100 bg-purple-50/50 hover:bg-white hover:shadow-lg" : "border-gray-100 bg-surface-subtle hover:bg-white hover:shadow-lg"}`}
                  >
                    <div className="flex items-center gap-4 min-w-0">
                      <div
                        className={`w-12 h-12 rounded-2xl flex items-center justify-center ${enabled ? "bg-purple-600 text-white" : "bg-gray-200 text-gray-400"}`}
                      >
                        <Bot className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 mb-2">
                          <h3 className="font-bold text-gray-900 text-lg truncate">
                            {accountLabel(account)}
                          </h3>
                          <span
                            className={`px-2 py-0.5 rounded-lg text-xs font-bold ${enabled ? "bg-green-100 text-green-700" : "bg-gray-200 text-gray-500"}`}
                          >
                            {enabled ? "已启用" : "未启用"}
                          </span>
                          {defaultReply?.reply_once && (
                            <span className="px-2 py-0.5 rounded-lg text-xs font-bold bg-purple-100 text-purple-700">
                              只回复一次
                            </span>
                          )}
                        </div>
                        <div className="text-sm text-gray-600 line-clamp-2">
                          {enabled
                            ? defaultReply.reply_content ||
                              defaultReply.reply_image_url ||
                              (defaultReply.reply_library_image_id
                                ? `图片库图片 #${defaultReply.reply_library_image_id}`
                                : "已配置默认回复")
                            : "未配置默认回复"}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 border-t md:border-t-0 md:border-l border-gray-200 pt-4 md:pt-0 md:pl-6">
                      <button
                        onClick={
                          /* 当前回调处理用户交互或异步状态变化。 */ () =>
                            void openDefaultReplyModal(account.id)
                        }
                        className="p-2 text-gray-400 hover:text-ink hover:bg-gray-100 rounded-xl transition-colors"
                        title="编辑"
                      >
                        <Edit className="w-4 h-4" />
                      </button>
                      {enabled && (
                        <>
                          <button
                            onClick={
                              /* 当前回调处理用户交互或异步状态变化。 */ () =>
                                void handleClearDefaultReplyRecords(account.id)
                            }
                            className="px-3 py-2 text-xs font-bold text-blue-600 hover:bg-blue-50 rounded-xl transition-colors"
                          >
                            清空记录
                          </button>
                          <button
                            onClick={
                              /* 当前回调处理用户交互或异步状态变化。 */ () =>
                                void handleDeleteDefaultReply(account.id)
                            }
                            className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-xl transition-colors"
                            title="删除"
                          >
                            <Trash2 className="w-5 h-5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              },
            )}
            {visibleDefaultAccounts.length === 0 && (
              <div className="text-center py-20 text-gray-400">暂无账号</div>
            )}
          </div>
        </section>
      )}

      {activeTab === "greeting" && (
        <ItemGreetingPanel
          accountID={selectedAccountId}
          libraryImageChooser={libraryImageChooser}
        />
      )}

      {activeTab === "agent" && (
        <AgentReplyPanel accountID={selectedAccountId} />
      )}

      {activeTab === "logs" &&
        (AuditPanel ? (
          <Suspense
            fallback={
              <div className="text-center py-20 text-gray-400">加载中…</div>
            }
          >
            <AuditPanel
              key={selectedAccountId}
              accountId={selectedAccountId}
              accountLabel={auditAccountLabel}
            />
          </Suspense>
        ) : (
          <div className="text-center py-20 text-gray-400">
            规则日志暂不可用
          </div>
        ))}

      {showAutomationModal &&
        editingAutomationRule &&
        createPortal(
          <div className="modal-overlay">
            <div
              className="modal-container"
              style={{ maxWidth: "72rem", maxHeight: "92vh" }}
            >
              <div className="px-6 py-5 border-b border-gray-100 flex items-center justify-between">
                <div>
                  <h3 className="text-2xl font-black text-gray-900">
                    {editingAutomationRule.id
                      ? "编辑自动化规则"
                      : "新建自动化规则"}
                  </h3>
                  <p className="text-sm text-gray-500 mt-1">
                    {currentMeta.description}
                  </p>
                </div>
                <button
                  onClick={
                    /* 当前回调处理用户交互或异步状态变化。 */ () =>
                      setShowAutomationModal(false)
                  }
                  className="w-10 h-10 rounded-2xl bg-gray-100 hover:bg-gray-200 flex items-center justify-center"
                  title="关闭"
                >
                  <X className="w-5 h-5 text-gray-600" />
                </button>
              </div>

              <div className="grid min-w-0 grid-cols-1 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)] min-h-0">
                <aside className="bg-dark-panel text-white p-5 overflow-y-auto">
                  <div className="text-xs font-bold text-slate-400 mb-3">
                    选择自动化类型
                  </div>
                  <div className="space-y-3">
                    {triggerOrder.map(
                      /* 当前回调处理集合中的单个元素。 */ (trigger) => {
                        // meta 元数据。
                        const meta = triggerMeta[trigger];
                        // Icon 渲染Icon React 组件。
                        const Icon = meta.icon;
                        // selected 处理当前选择（ed）。
                        const selected = currentTrigger === trigger;
                        return (
                          <button
                            key={trigger}
                            type="button"
                            onClick={
                              /* 当前回调处理用户交互或异步状态变化。 */ () =>
                                handleTriggerChange(trigger)
                            }
                            className={`w-full rounded-2xl p-4 text-left border transition-all ${
                              selected
                                ? "bg-on-accent text-dark-panel border-on-accent"
                                : "bg-on-accent/5 text-white border-on-accent/10 hover:bg-on-accent/10"
                            }`}
                          >
                            <div className="flex items-start gap-3">
                              <Icon
                                className={`w-5 h-5 mt-0.5 ${selected ? "text-brand" : "text-white"}`}
                              />
                              <div>
                                <div className="font-black">{meta.label}</div>
                                <div
                                  className={`text-xs mt-1 leading-5 ${selected ? "text-gray-500" : "text-gray-400"}`}
                                >
                                  {meta.description}
                                </div>
                              </div>
                            </div>
                          </button>
                        );
                      },
                    )}
                  </div>

                  <div className="mt-6 rounded-2xl bg-on-accent/5 border border-on-accent/10 p-4">
                    <div className="text-xs font-bold text-slate-400 mb-3">
                      执行流程
                    </div>
                    <div className="space-y-3">
                      {currentMeta.flow.map(
                        /* 当前回调处理集合中的单个元素。 */ (step, index) => (
                          <div key={step} className="flex items-center gap-3">
                            <div className="w-6 h-6 rounded-full bg-white text-slate-950 text-xs font-black flex items-center justify-center">
                              {index + 1}
                            </div>
                            <span className="text-sm font-bold text-gray-100">
                              {step}
                            </span>
                          </div>
                        ),
                      )}
                    </div>
                  </div>
                </aside>

                <div className="p-6 overflow-y-auto bg-surface-subtle">
                  <div className="space-y-5">
                    <section className="bg-white rounded-3xl border border-gray-100 p-5">
                      <div className="flex items-center gap-2 mb-4">
                        <CheckCircle2 className="w-5 h-5 text-brand" />
                        <h4 className="font-black text-gray-900">生效范围</h4>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="md:col-span-2">
                          <label className="block text-sm font-bold text-gray-700 mb-2">
                            规则名称
                          </label>
                          <input
                            type="text"
                            value={editingAutomationRule.name || ""}
                            onChange={
                              /* 当前回调处理用户交互或异步状态变化。 */ (
                                event,
                              ) =>
                                setEditingAutomationRule({
                                  ...editingAutomationRule,
                                  name: event.target.value,
                                })
                            }
                            placeholder="不填时按类型和商品自动生成"
                            className="w-full ios-input px-4 py-3 rounded-xl"
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-bold text-gray-700 mb-2">
                            闲鱼账号
                          </label>
                          <select
                            value={editingAutomationRule.cookie_id || ""}
                            onChange={
                              /* 当前回调处理用户交互或异步状态变化。 */ (
                                event,
                              ) =>
                                setEditingAutomationRule({
                                  ...editingAutomationRule,
                                  cookie_id: event.target.value,
                                  config_json: withAllItemsConfirmation(
                                    editingAutomationRule.config_json,
                                    false,
                                  ),
                                  item_id: "",
                                  item_title: "",
                                  item_keyword: "",
                                })
                            }
                            className="w-full ios-input px-4 py-3 rounded-xl"
                          >
                            <option value="">选择账号</option>
                            {accounts.map(
                              /* 当前回调处理集合中的单个元素。 */ (
                                account,
                              ) => (
                                <option key={account.id} value={account.id}>
                                  {accountLabel(account)}
                                </option>
                              ),
                            )}
                          </select>
                        </div>
                        <div>
                          <label className="block text-sm font-bold text-gray-700 mb-2">
                            关联商品
                          </label>
                          <select
                            value={editingAutomationRule.item_id || ""}
                            onChange={
                              /* 当前回调处理用户交互或异步状态变化。 */ (
                                event,
                              ) =>
                                handleAutomationItemChange(event.target.value)
                            }
                            className="w-full ios-input px-4 py-3 rounded-xl"
                          >
                            <option value="">账号级规则（不限定商品）</option>
                            {modalAccountItems.map(
                              /* 当前回调处理集合中的单个元素。 */ (item) => (
                                <option
                                  key={`${item.cookie_id}-${item.item_id}`}
                                  value={item.item_id}
                                >
                                  {item.item_title || item.item_id}
                                </option>
                              ),
                            )}
                          </select>
                        </div>
                      </div>

                      {selectedRuleItem &&
                        currentTrigger !== "review_missing_timeout" &&
                        currentTrigger !== "order_created" && (
                          <div className="mt-4 rounded-2xl bg-gray-50 border border-gray-100 p-4">
                            <div className="flex flex-wrap items-center gap-2 mb-2">
                              <span className="px-3 py-1.5 rounded-lg bg-gray-100 text-gray-700 text-xs font-bold">
                                {selectedRuleItem.item_title ||
                                  selectedRuleItem.item_id}
                              </span>
                              <span
                                className={`px-3 py-1.5 rounded-lg text-xs font-bold ${isMultiSpecRule ? "bg-blue-50 text-blue-700" : "bg-gray-100 text-gray-500"}`}
                              >
                                {isMultiSpecRule ? "多规格商品" : "普通商品"}
                              </span>
                              <span className="px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-50 text-emerald-700">
                                按订单购买数量自动发货
                              </span>
                            </div>
                            <p className="text-xs leading-5 text-gray-500">
                              多规格状态来自闲鱼商品本身，发布后不能在这里修改；系统会在买家付款后读取订单详情，按实际购买规格和数量匹配下面的发货规则。
                            </p>
                          </div>
                        )}
                    </section>

                    {currentTrigger === "order_paid" &&
                    !editingAutomationRule.item_id ? (
                      <AllItemsConfirmation
                        confirmed={reviewConfig.allow_all_items === true}
                        onChange={
                          /* confirmed 保存用户对账号全商品发货范围的显式授权。 */ (
                            confirmed,
                          ) =>
                            setEditingAutomationRule({
                              ...editingAutomationRule,
                              config_json: withAllItemsConfirmation(
                                editingAutomationRule.config_json,
                                confirmed,
                              ),
                            })
                        }
                      />
                    ) : null}

                    {currentTrigger === "order_created" ? (
                      <section className="bg-white rounded-3xl border border-gray-100 p-5">
                        <div className="flex items-center gap-2 mb-4">
                          <CircleDollarSign className="w-5 h-5 text-violet-600" />
                          <h4 className="font-black text-gray-900">改价设置</h4>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-sm font-bold text-gray-700 mb-2">
                              目标价格（元）
                            </label>
                            <input
                              type="text"
                              inputMode="decimal"
                              value={adjustPriceTarget(
                                editingAutomationRule.actions,
                              )}
                              onChange={
                                /* 当前回调处理用户交互或异步状态变化。 */ (
                                  event,
                                ) => updateAdjustPriceTarget(event.target.value)
                              }
                              placeholder="例如：9.9"
                              className="w-full ios-input px-4 py-3 rounded-xl"
                            />
                            <p className="text-xs text-gray-500 mt-2">
                              买家拍下未付款后，系统会把该笔订单价格修改为此金额（0.01
                              - 1000000 元，最多两位小数）。
                            </p>
                          </div>
                          <div>
                            <label className="block text-sm font-bold text-gray-700 mb-2">
                              改价后提醒买家（可选）
                            </label>
                            <textarea
                              value={
                                editingAutomationRule.actions?.find(
                                  /* 当前回调处理集合中的单个元素。 */ (
                                    action,
                                  ) => action.action_type === "send_text",
                                )?.message_template || ""
                              }
                              onChange={
                                /* 当前回调处理用户交互或异步状态变化。 */ (
                                  event,
                                ) =>
                                  updateAdjustPriceNotifyText(
                                    event.target.value,
                                  )
                              }
                              placeholder="例如：已为您改好价格，请尽快支付哦～"
                              className="w-full ios-input px-4 py-3 rounded-xl h-24 resize-none"
                            />
                            <p className="text-xs text-gray-500 mt-2">
                              留空则只改价不发送消息。
                            </p>
                          </div>
                        </div>
                        <div className="mt-4 rounded-2xl bg-violet-50 border border-violet-100 p-4">
                          <p className="text-xs leading-5 text-violet-700">
                            改价仅对买家尚未付款的订单生效；订单已付款、已关闭或平台限制改价时任务会记录失败原因。建议配合商品说明引导买家「先拍下再等改价」。
                          </p>
                        </div>
                      </section>
                    ) : currentTrigger !== "review_missing_timeout" ? (
                      <section className="bg-white rounded-3xl border border-gray-100 p-5">
                        <div className="flex items-start justify-between gap-4 mb-4">
                          <div>
                            <div className="flex items-center gap-2">
                              <Layers3 className="w-5 h-5 text-brand" />
                              <h4 className="font-black text-gray-900">
                                {currentTrigger === "buyer_reviewed"
                                  ? "赠品库存"
                                  : "发货库存"}
                              </h4>
                            </div>
                            <p className="text-sm text-gray-500 mt-1">
                              {isMultiSpecRule
                                ? "每条发货内容绑定一个订单规格；同一规格可添加多条内容并全部发送。"
                                : "可添加多条发货内容，买家付款后会按顺序全部发送。"}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={appendDeliveryContent}
                            className="px-3 py-2 rounded-xl bg-contrast text-on-contrast text-xs font-bold hover:bg-contrast/90 flex items-center gap-1.5"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            添加发货内容
                          </button>
                        </div>

                        <div className="space-y-3">
                          {displayVariants.map((variant, index) => (
                            /* 当前回调处理集合中的单个元素。 */
                            <div
                              key={variant.id || index}
                              className="space-y-4 rounded-2xl border border-gray-200 p-4"
                            >
                              {isMultiSpecRule && (
                                <div className="grid gap-3 md:grid-cols-2">
                                  <div>
                                    <label className="block text-xs font-bold text-gray-600 mb-2">
                                      规格名称
                                    </label>
                                    <input
                                      value={variant.spec_name}
                                      onChange={
                                        /* 当前回调处理用户交互或异步状态变化。 */ (
                                          event,
                                        ) =>
                                          updateVariant(index, {
                                            spec_name: event.target.value,
                                          })
                                      }
                                      className="w-full ios-input px-3 py-2.5 rounded-lg"
                                      placeholder="例如：套餐"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-xs font-bold text-gray-600 mb-2">
                                      规格值
                                    </label>
                                    <input
                                      value={variant.spec_value}
                                      onChange={
                                        /* 当前回调处理用户交互或异步状态变化。 */ (
                                          event,
                                        ) =>
                                          updateVariant(index, {
                                            spec_value: event.target.value,
                                          })
                                      }
                                      className="w-full ios-input px-3 py-2.5 rounded-lg"
                                      placeholder="例如：30天"
                                    />
                                  </div>
                                </div>
                              )}
                              <div>
                                <div className="mb-2 text-xs font-bold text-gray-600">
                                  发货来源
                                </div>
                                <div className="grid gap-2 sm:grid-cols-3">
                                  <button
                                    type="button"
                                    onClick={
                                      /* localSourceHandler 切换到本地卡密来源。 */ () =>
                                        updateVariant(index, {
                                          source_type: "local",
                                          delivery_mode: "card",
                                          product_verified: false,
                                        })
                                    }
                                    className={`min-h-11 rounded-xl border px-4 text-sm font-bold ${variant.source_type !== "external" ? "border-brand bg-blue-50 text-brand" : "border-gray-200 text-gray-600 hover:bg-gray-50"}`}
                                  >
                                    本地卡密库存
                                  </button>
                                  <button
                                    type="button"
                                    onClick={
                                      /* 将当前发货内容切换为模板并清除旧库存绑定。 */ () =>
                                        updateVariant(index, {
                                          source_type: "local",
                                          delivery_mode: "template",
                                          card_id: 0,
                                          product_verified: false,
                                        })
                                    }
                                    className={`min-h-11 rounded-xl border px-4 text-sm font-bold ${variant.delivery_mode === "template" ? "border-emerald-500 bg-emerald-50 text-emerald-700" : "border-gray-200 text-gray-600 hover:bg-gray-50"}`}
                                  >
                                    发货模板
                                  </button>
                                  <button
                                    type="button"
                                    onClick={
                                      /* externalSourceHandler 切换到外部货源。 */ () =>
                                        updateVariant(index, {
                                          source_type: "external",
                                          delivery_mode: "card",
                                          card_id: 0,
                                        })
                                    }
                                    className={`min-h-11 rounded-xl border px-4 text-sm font-bold ${variant.source_type === "external" ? "border-violet-500 bg-violet-50 text-violet-700" : "border-gray-200 text-gray-600 hover:bg-gray-50"}`}
                                  >
                                    外部货源
                                  </button>
                                </div>
                              </div>

                              {variant.delivery_mode === "template" ? (
                                <TemplateVariantEditor
                                  index={index}
                                  variant={variant}
                                  cards={cards}
                                  deliveryTemplates={deliveryTemplates}
                                  updateVariant={updateVariant}
                                  onCreateCard={
                                    CardCreateDialog
                                      ? /* variableKey 是要回填的模板变量键。 */ (
                                          variableKey,
                                        ) =>
                                          setCardTarget({
                                            index,
                                            variableKey,
                                          })
                                      : undefined
                                  }
                                />
                              ) : variant.source_type === "external" ? (
                                <div className="space-y-3 rounded-xl border border-violet-100 bg-violet-50/40 p-4">
                                  <div className="grid gap-3 md:grid-cols-[1fr_1.3fr_auto]">
                                    <label className="text-xs font-bold text-gray-600">
                                      货源站 *
                                      <select
                                        value={variant.instance_id || 0}
                                        onChange={
                                          /* instanceChangeHandler 切换货源并清除旧校验结果。 */ (
                                            event,
                                          ) =>
                                            updateVariant(index, {
                                              instance_id: Number(
                                                event.target.value,
                                              ),
                                              product_verified: false,
                                            })
                                        }
                                        className="mt-2 w-full ios-input px-3 py-2.5 rounded-lg"
                                      >
                                        <option value={0}>请选择</option>
                                        {fulfillmentInstances
                                          .filter(
                                            /* enabledFulfillmentFilter 只展示已启用货源。 */ (
                                              instance,
                                            ) => instance.enabled,
                                          )
                                          .map(
                                            /* fulfillmentOptionMapper 渲染货源选项。 */ (
                                              instance,
                                            ) => (
                                              <option
                                                key={instance.id}
                                                value={instance.id}
                                              >
                                                {instance.name}
                                              </option>
                                            ),
                                          )}
                                      </select>
                                    </label>
                                    <label className="text-xs font-bold text-gray-600">
                                      商品 ID 或链接 *
                                      <input
                                        value={variant.goods_ref || ""}
                                        onChange={
                                          /* goodsRefChangeHandler 更新商品引用并要求重新校验。 */ (
                                            event,
                                          ) =>
                                            updateVariant(index, {
                                              goods_ref: event.target.value,
                                              goods_id: 0,
                                              product_verified: false,
                                            })
                                        }
                                        className="mt-2 w-full ios-input px-3 py-2.5 rounded-lg"
                                        placeholder="4366 或 goods?id=4366"
                                      />
                                    </label>
                                    <button
                                      type="button"
                                      disabled={validatingVariant === index}
                                      onClick={
                                        /* validateGoodsHandler 校验当前单个货源商品。 */ () =>
                                          void validateFulfillmentVariant(index)
                                      }
                                      className="min-h-11 self-end rounded-xl bg-violet-600 px-4 text-sm font-bold text-white disabled:opacity-60"
                                    >
                                      {validatingVariant === index
                                        ? "校验中…"
                                        : "校验商品"}
                                    </button>
                                  </div>
                                  {variant.product_verified && (
                                    <div
                                      role="status"
                                      className="rounded-xl border border-emerald-100 bg-emerald-50 px-3 py-2 text-sm text-emerald-800"
                                    >
                                      <span className="font-bold">
                                        {variant.goods_name}
                                      </span>
                                      <span className="ml-2">
                                        {variant.goods_type === 1
                                          ? "卡密"
                                          : "直充"}{" "}
                                        · 采购价 ¥{variant.goods_price || "—"}
                                      </span>
                                    </div>
                                  )}
                                  <div className="grid gap-3 md:grid-cols-2">
                                    <div className="grid grid-cols-3 gap-2 rounded-xl border border-violet-100 bg-white p-3 md:col-span-2">
                                      <div>
                                        <div className="text-[11px] font-medium text-gray-500">
                                          闲鱼现价
                                        </div>
                                        <div className="mt-1 text-base font-extrabold text-gray-900">
                                          ¥{selectedRuleItem?.item_price || "—"}
                                        </div>
                                      </div>
                                      <div>
                                        <div className="text-[11px] font-medium text-gray-500">
                                          采购价
                                        </div>
                                        <div className="mt-1 text-base font-extrabold text-gray-900">
                                          ¥{variant.goods_price || "—"}
                                        </div>
                                      </div>
                                      <div>
                                        <div className="text-[11px] font-medium text-gray-500">
                                          变更后
                                        </div>
                                        <div className="mt-1 text-base font-extrabold text-violet-700">
                                          ¥
                                          {externalSalePrice(
                                            variant.goods_price || "",
                                            variant.profit_rate || "2.00",
                                            variant.delivery_count || 1,
                                          ) || "—"}
                                        </div>
                                      </div>
                                    </div>
                                    <div className="space-y-4 rounded-xl border border-violet-100 bg-white p-3 md:col-span-2">
                                      <div>
                                        <label
                                          className="text-xs font-bold text-gray-600"
                                          htmlFor={`profit-rate-${index}`}
                                        >
                                          利润率
                                        </label>
                                        <div className="mt-2 flex items-center gap-2">
                                          <button
                                            type="button"
                                            aria-label="降低利润率"
                                            onClick={
                                              /* decreaseProfitRateHandler 每次把利润率降低 0.5 个百分点。 */ () =>
                                                updateVariant(index, {
                                                  profit_rate: Math.max(
                                                    0,
                                                    Number(
                                                      variant.profit_rate || 0,
                                                    ) - 0.5,
                                                  ).toFixed(2),
                                                })
                                            }
                                            className="h-11 w-11 rounded-xl border border-gray-200 bg-gray-50 text-lg font-bold text-gray-700"
                                          >
                                            −
                                          </button>
                                          <div className="relative flex-1">
                                            <input
                                              id={`profit-rate-${index}`}
                                              inputMode="decimal"
                                              value={variant.profit_rate || ""}
                                              onChange={
                                                /* profitRateChangeHandler 更新当前发货内容的利润率。 */ (
                                                  event,
                                                ) =>
                                                  updateVariant(index, {
                                                    profit_rate:
                                                      event.target.value,
                                                  })
                                              }
                                              className="h-11 w-full rounded-xl border border-gray-200 px-3 pr-9 text-center font-bold text-gray-900"
                                              placeholder="2.00"
                                            />
                                            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-gray-500">
                                              %
                                            </span>
                                          </div>
                                          <button
                                            type="button"
                                            aria-label="提高利润率"
                                            onClick={
                                              /* increaseProfitRateHandler 每次把利润率提高 0.5 个百分点。 */ () =>
                                                updateVariant(index, {
                                                  profit_rate: Math.min(
                                                    1000,
                                                    Number(
                                                      variant.profit_rate || 0,
                                                    ) + 0.5,
                                                  ).toFixed(2),
                                                })
                                            }
                                            className="h-11 w-11 rounded-xl border border-gray-200 bg-gray-50 text-lg font-bold text-gray-700"
                                          >
                                            ＋
                                          </button>
                                        </div>
                                      </div>
                                      <label className="flex cursor-pointer items-center justify-between gap-3 text-sm font-bold text-gray-800">
                                        <span>
                                          开启价格自动同步
                                          <span className="mt-1 block text-xs font-normal leading-5 text-gray-500">
                                            按实时采购价和利润率生成新售价；普通商品同步闲鱼售价，待付款订单仍会按最新价格改价。
                                          </span>
                                        </span>
                                        <input
                                          type="checkbox"
                                          checked={
                                            variant.price_sync_enabled === true
                                          }
                                          onChange={
                                            /* priceSyncToggleHandler 切换商品页和待付款订单价格同步。 */ (
                                              event,
                                            ) =>
                                              updateVariant(index, {
                                                price_sync_enabled:
                                                  event.target.checked,
                                                pending_price_enabled: false,
                                              })
                                          }
                                          className="h-5 w-5 accent-violet-600"
                                        />
                                      </label>
                                      <label className="flex cursor-pointer items-center justify-between gap-3 text-sm font-bold text-gray-800">
                                        <span>
                                          开启价格倒挂停止采购
                                          <span className="mt-1 block text-xs font-normal leading-5 text-gray-500">
                                            买家实付低于货源实时采购成本时，不调用货源站、不确认发货，并按已配置话术引导处理。
                                          </span>
                                        </span>
                                        <input
                                          type="checkbox"
                                          checked={
                                            variant.stop_purchase_on_inversion !==
                                            false
                                          }
                                          onChange={
                                            /* inversionProtectionToggleHandler 切换采购前价格倒挂保护。 */ (
                                              event,
                                            ) =>
                                              updateVariant(index, {
                                                stop_purchase_on_inversion:
                                                  event.target.checked,
                                              })
                                          }
                                          className="h-5 w-5 accent-violet-600"
                                        />
                                      </label>
                                      {isMultiSpecRule &&
                                        variant.price_sync_enabled && (
                                          <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-800">
                                            多规格商品暂不直接修改商品页规格价，系统仍会在买家拍下未付款后按实际规格自动改价。
                                          </p>
                                        )}
                                    </div>
                                    {variant.goods_type === 2 && (
                                      <div className="space-y-3 md:col-span-2">
                                        <div className="text-xs font-bold text-gray-600">
                                          直充字段映射
                                        </div>
                                        {(variant.attach_fields || []).map(
                                          /* attachFieldMapper 渲染货源字段与闲鱼订单字段的绑定。 */ (
                                            field,
                                          ) => {
                                            // attachValues、currentValue、selectedSource 是当前字段的保存值和数据来源选择。
                                            const attachValues =
                                              parseJSONObject(
                                                variant.attach_json,
                                              );
                                            const currentValue = String(
                                              attachValues[field.key] ?? "",
                                            );
                                            // fieldSourceOptions 优先提供与货源字段同名的闲鱼订单动态字段，再提供通用订单字段。
                                            const fieldSourceOptions = [
                                              {
                                                value: "{chat_input}",
                                                label: "聊天收集（确认后充值）",
                                              },
                                              {
                                                value: `{order_field:${field.name || field.key}}`,
                                                label: `闲鱼订单字段：${field.name || field.key}`,
                                              },
                                              ...attachSourceOptions,
                                            ];
                                            // selectedSource 是当前直充字段选择的数据来源。
                                            const selectedSource =
                                              fieldSourceOptions.some(
                                                /* sourceMatcher 判断当前值是否是已知订单变量。 */ (
                                                  option,
                                                ) =>
                                                  option.value === currentValue,
                                              )
                                                ? currentValue
                                                : "";
                                            return (
                                              <div
                                                key={field.key}
                                                className="grid gap-2 rounded-xl border border-violet-100 bg-white p-3 md:grid-cols-[1fr_190px_1.2fr] md:items-end"
                                              >
                                                <div>
                                                  <div className="text-sm font-bold text-gray-800">
                                                    {field.name || field.key}
                                                  </div>
                                                  <div className="mt-1 font-mono text-[11px] text-gray-400">
                                                    货源 key：{field.key}
                                                  </div>
                                                  {field.tip && (
                                                    <div className="mt-1 text-xs font-normal text-gray-500">
                                                      {field.tip}
                                                    </div>
                                                  )}
                                                </div>
                                                <label className="text-xs font-bold text-gray-600">
                                                  数据来源
                                                  <select
                                                    value={selectedSource}
                                                    onChange={
                                                      /* attachSourceChangeHandler 切换聊天收集或闲鱼订单字段。 */ (
                                                        event,
                                                      ) =>
                                                        updateAttachField(
                                                          index,
                                                          field.key,
                                                          event.target.value,
                                                        )
                                                    }
                                                    className="mt-2 w-full ios-input rounded-lg px-3 py-2.5"
                                                  >
                                                    <option value="">
                                                      请选择
                                                    </option>
                                                    {fieldSourceOptions.map(
                                                      /* attachSourceOptionMapper 渲染订单字段来源。 */ (
                                                        option,
                                                      ) => (
                                                        <option
                                                          key={option.value}
                                                          value={option.value}
                                                        >
                                                          {option.label}
                                                        </option>
                                                      ),
                                                    )}
                                                  </select>
                                                </label>
                                                {selectedSource ===
                                                "{chat_input}" ? (
                                                  <div className="rounded-lg bg-violet-50 px-3 py-2.5 text-xs font-bold leading-5 text-violet-700">
                                                    付款后自动索取，买家回复“确认”后才提交货源站。
                                                  </div>
                                                ) : selectedSource ? (
                                                  <div className="rounded-lg bg-blue-50 px-3 py-2.5 text-xs font-bold text-blue-700">
                                                    下单时自动读取：
                                                    {
                                                      fieldSourceOptions.find(
                                                        /* selectedAttachSourceFinder 查找当前订单字段的中文名称。 */ (
                                                          option,
                                                        ) =>
                                                          option.value ===
                                                          selectedSource,
                                                      )?.label
                                                    }
                                                  </div>
                                                ) : (
                                                  <div className="rounded-lg bg-amber-50 px-3 py-2.5 text-xs font-bold text-amber-700">
                                                    请选择账号来源
                                                  </div>
                                                )}
                                              </div>
                                            );
                                          },
                                        )}
                                        {(variant.attach_fields || [])
                                          .length === 0 && (
                                          <div className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-700">
                                            货源没有返回字段定义，请使用高级
                                            JSON 手工配置。
                                          </div>
                                        )}
                                        <details className="rounded-xl border border-gray-200 bg-white p-3">
                                          <summary className="cursor-pointer text-xs font-bold text-gray-600">
                                            高级 JSON
                                          </summary>
                                          <textarea
                                            rows={3}
                                            value={variant.attach_json || "{}"}
                                            onChange={
                                              /* attachChangeHandler 更新直充附加字段。 */ (
                                                event,
                                              ) =>
                                                updateVariant(index, {
                                                  attach_json:
                                                    event.target.value,
                                                })
                                            }
                                            className="mt-3 w-full ios-input rounded-lg px-3 py-2.5 font-mono text-xs"
                                            placeholder={
                                              '{"1":"{receiver_phone}"}'
                                            }
                                          />
                                        </details>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              ) : (
                                <div>
                                  <label className="block text-xs font-bold text-gray-600 mb-2">
                                    卡密库存
                                  </label>
                                  <SearchableSelect
                                    options={cards
                                      .filter(isDeliveryCardReady)
                                      .map(
                                        /* card 转换为可搜索选项，仅保留主键与名称。 */ (
                                          card,
                                        ) => ({
                                          value: card.id,
                                          label: card.name,
                                        }),
                                      )}
                                    value={variant.card_id}
                                    onChange={
                                      /* cardID 是用户选中的卡密库存主键，0 表示清空。 */ (
                                        cardID,
                                      ) =>
                                        updateVariant(index, {
                                          card_id: cardID,
                                        })
                                    }
                                    placeholder="请选择卡密库存"
                                    ariaLabel="卡密库存"
                                  />
                                  {CardCreateDialog && (
                                    <button
                                      type="button"
                                      aria-label="新建卡密库存"
                                      className="mt-2 text-xs font-bold text-brand hover:underline"
                                      onClick={
                                        /* 新建并回填到本行卡密库存。 */ () =>
                                          setCardTarget({ index })
                                      }
                                    >
                                      + 新建卡密
                                    </button>
                                  )}
                                </div>
                              )}

                              <div className="grid items-end gap-3 md:grid-cols-[140px_1fr_44px]">
                                <label className="text-xs font-bold text-gray-600">
                                  每件份数
                                  <input
                                    type="number"
                                    min="1"
                                    max="100"
                                    value={variant.delivery_count}
                                    onChange={
                                      /* deliveryCountChangeHandler 更新每件采购或发送份数。 */ (
                                        event,
                                      ) =>
                                        updateVariant(index, {
                                          delivery_count: Math.max(
                                            1,
                                            Number(event.target.value) || 1,
                                          ),
                                        })
                                    }
                                    className="mt-2 w-full ios-input px-3 py-2.5 rounded-lg"
                                  />
                                </label>
                                <div className="flex min-h-11 flex-wrap items-center gap-3 rounded-xl bg-gray-50 px-3 py-2">
                                  <label className="flex items-center gap-2 text-xs font-bold text-gray-600 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={variant.delay_override === true}
                                      onChange={
                                        /* 当前回调处理用户交互或异步状态变化。 */ (
                                          event,
                                        ) =>
                                          updateVariant(index, {
                                            delay_override:
                                              event.target.checked,
                                          })
                                      }
                                      className="accent-brand"
                                    />
                                    覆盖默认延时
                                  </label>
                                  {variant.delay_override && (
                                    <input
                                      type="number"
                                      min="0"
                                      max="3600"
                                      value={variant.delay_seconds || 0}
                                      onChange={
                                        /* 当前回调处理用户交互或异步状态变化。 */ (
                                          event,
                                        ) =>
                                          updateVariant(index, {
                                            delay_seconds: Math.max(
                                              0,
                                              Number(event.target.value) || 0,
                                            ),
                                          })
                                      }
                                      className="w-28 ios-input px-2 py-1.5 rounded-lg text-xs"
                                      aria-label="动作延时秒数"
                                    />
                                  )}
                                  <span className="text-xs text-gray-500">
                                    {variant.delay_override
                                      ? `本动作延时 ${variant.delay_seconds || 0} 秒`
                                      : variant.source_type === "external"
                                        ? "外部采购成功后立即发送"
                                        : "使用卡密默认延时"}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  disabled={displayVariants.length === 1}
                                  onClick={
                                    /* 当前回调处理用户交互或异步状态变化。 */ () =>
                                      setEditingAutomationRule({
                                        ...editingAutomationRule,
                                        variants: displayVariants.filter(
                                          /* 当前回调处理集合中的单个元素。 */ (
                                            _,
                                            variantIndex,
                                          ) => variantIndex !== index,
                                        ),
                                      })
                                  }
                                  className="w-10 h-10 flex items-center justify-center rounded-lg text-red-500 hover:bg-red-50 disabled:opacity-25"
                                  title="删除发货内容"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          ))}
                          {currentTrigger === "order_paid" &&
                            (hasExternalFulfillment ||
                              externalPriceMessageConfig.price_guidance_enabled ===
                                true ||
                              externalPriceMessageConfig.price_adjusted_notice_enabled ===
                                true ||
                              externalPriceMessageConfig.fulfillment_failure_notice_enabled ===
                                true) && (
                              <ExternalPriceMessageEditor
                                config={externalPriceMessageConfig}
                                hasExternalFulfillment={hasExternalFulfillment}
                                hasPendingPrice={hasExternalPendingPrice}
                                onChange={updateExternalPriceMessageConfig}
                              />
                            )}
                        </div>
                      </section>
                    ) : (
                      <section className="bg-white rounded-3xl border border-gray-100 p-5">
                        <div className="flex items-center gap-2 mb-4">
                          <Clock3 className="w-5 h-5 text-amber-600" />
                          <h4 className="font-black text-gray-900">
                            求评价计划
                          </h4>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                          <div className="md:col-span-3">
                            <label className="block text-sm font-bold text-gray-700 mb-2">
                              计时起点
                            </label>
                            <select
                              aria-label="计时起点"
                              value={
                                reviewConfig.basis === "completed"
                                  ? "completed"
                                  : "shipped"
                              }
                              onChange={
                                /* 当前回调切换求评价计时起点。 */ (event) =>
                                  setEditingAutomationRule({
                                    ...editingAutomationRule,
                                    config_json: buildReviewConfig(
                                      editingAutomationRule.config_json,
                                      {
                                        basis:
                                          event.target.value === "completed"
                                            ? "completed"
                                            : "shipped",
                                      },
                                    ),
                                  })
                              }
                              className="w-full ios-input px-4 py-3 rounded-xl"
                            >
                              <option value="shipped">发货后开始计时</option>
                              <option value="completed">
                                买家确认收货后开始计时
                              </option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-sm font-bold text-gray-700 mb-2">
                              {reviewConfig.basis === "completed"
                                ? "确认收货后等待小时"
                                : "发货后等待小时"}
                            </label>
                            <input
                              type="number"
                              min="1"
                              value={Number(
                                reviewConfig.after_shipped_hours || 72,
                              )}
                              onChange={
                                /* 当前回调处理用户交互或异步状态变化。 */ (
                                  event,
                                ) =>
                                  setEditingAutomationRule({
                                    ...editingAutomationRule,
                                    config_json: buildReviewConfig(
                                      editingAutomationRule.config_json,
                                      {
                                        after_shipped_hours: Math.max(
                                          1,
                                          Number(event.target.value) || 72,
                                        ),
                                      },
                                    ),
                                  })
                              }
                              className="w-full ios-input px-4 py-3 rounded-xl"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-bold text-gray-700 mb-2">
                              再次求评间隔小时
                            </label>
                            <input
                              type="number"
                              min="1"
                              value={Number(
                                reviewConfig.repeat_interval_hours || 24,
                              )}
                              onChange={
                                /* 当前回调处理用户交互或异步状态变化。 */ (
                                  event,
                                ) =>
                                  setEditingAutomationRule({
                                    ...editingAutomationRule,
                                    config_json: buildReviewConfig(
                                      editingAutomationRule.config_json,
                                      {
                                        repeat_interval_hours: Math.max(
                                          1,
                                          Number(event.target.value) || 24,
                                        ),
                                      },
                                    ),
                                  })
                              }
                              className="w-full ios-input px-4 py-3 rounded-xl"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-bold text-gray-700 mb-2">
                              最多求评次数
                            </label>
                            <input
                              type="number"
                              min="1"
                              value={Number(reviewConfig.max_attempts || 1)}
                              onChange={
                                /* 当前回调处理用户交互或异步状态变化。 */ (
                                  event,
                                ) =>
                                  setEditingAutomationRule({
                                    ...editingAutomationRule,
                                    config_json: buildReviewConfig(
                                      editingAutomationRule.config_json,
                                      {
                                        max_attempts: Math.max(
                                          1,
                                          Number(event.target.value) || 1,
                                        ),
                                      },
                                    ),
                                  })
                              }
                              className="w-full ios-input px-4 py-3 rounded-xl"
                            />
                          </div>
                          <div className="md:col-span-3">
                            <label className="block text-sm font-bold text-gray-700 mb-2">
                              仅处理最近 N 小时内
                              {reviewConfig.basis === "completed"
                                ? "确认收货"
                                : "发货"}
                              的订单
                            </label>
                            <input
                              type="number"
                              min="1"
                              value={reviewLookbackHours(
                                editingAutomationRule.config_json,
                              )}
                              onChange={
                                /* event 是用户修改历史求评窗口产生的输入事件，单位小时。 */ (
                                  event,
                                ) =>
                                  setEditingAutomationRule({
                                    ...editingAutomationRule,
                                    config_json: buildReviewConfig(
                                      editingAutomationRule.config_json,
                                      {
                                        max_lookback_hours: Math.max(
                                          1,
                                          Number(event.target.value) || 1,
                                        ),
                                      },
                                    ),
                                  })
                              }
                              className="w-full ios-input px-4 py-3 rounded-xl"
                            />
                            <p className="text-xs text-gray-500 mt-2">
                              计时起点早于该窗口的订单不会求评价，避免规则停用后重新启用时给历史订单补发消息。默认值为走完全部求评流程所需时长再加
                              24 小时；填写值不会小于「发货后等待小时」。
                            </p>
                          </div>
                          <ReviewPlanEditor
                            plan={parseReviewPlan(
                              editingAutomationRule.actions?.length
                                ? editingAutomationRule.actions
                                : cardActionsForTrigger(
                                    "review_missing_timeout",
                                  ),
                            )}
                            onChange={
                              /* 当前回调把三段消息编辑结果写回规则动作。 */ (
                                plan,
                              ) =>
                                setEditingAutomationRule({
                                  ...editingAutomationRule,
                                  actions: buildReviewActions(
                                    plan,
                                    editingAutomationRule.actions,
                                  ),
                                })
                            }
                          />
                        </div>
                      </section>
                    )}

                    <section className="bg-white rounded-3xl border border-gray-100 p-5">
                      <div className="grid grid-cols-1 md:grid-cols-[180px_1fr] gap-4 items-end">
                        <div>
                          <label className="block text-sm font-bold text-gray-700 mb-2">
                            优先级
                          </label>
                          <p className="text-xs text-gray-500 mb-2">
                            数字越小优先级越高；同一账号、商品和触发条件只执行优先级最高的一条规则；商品级规则存在时，账号级规则不会生效。
                          </p>
                          <input
                            type="number"
                            value={editingAutomationRule.priority || 100}
                            onChange={
                              /* 当前回调处理用户交互或异步状态变化。 */ (
                                event,
                              ) =>
                                setEditingAutomationRule({
                                  ...editingAutomationRule,
                                  priority: Number(event.target.value) || 100,
                                })
                            }
                            min="1"
                            className="w-full ios-input px-4 py-3 rounded-xl"
                          />
                        </div>
                        <label className="h-[48px] flex items-center gap-3 px-4 bg-gray-50 rounded-xl text-sm font-bold text-gray-800">
                          <input
                            type="checkbox"
                            checked={editingAutomationRule.enabled !== false}
                            onChange={
                              /* 当前回调处理用户交互或异步状态变化。 */ (
                                event,
                              ) =>
                                setEditingAutomationRule({
                                  ...editingAutomationRule,
                                  enabled: event.target.checked,
                                })
                            }
                            className="w-4 h-4 rounded"
                          />
                          启用规则
                        </label>
                      </div>
                    </section>
                  </div>
                </div>
              </div>

              <div className="px-6 py-4 border-t border-gray-100 bg-white flex gap-3">
                <button
                  onClick={
                    /* 当前回调处理用户交互或异步状态变化。 */ () =>
                      setShowAutomationModal(false)
                  }
                  className="flex-1 px-6 py-3 rounded-2xl font-bold bg-gray-100 text-gray-700 hover:bg-gray-200"
                >
                  取消
                </button>
                <button
                  onClick={handleSaveAutomationRule}
                  className="flex-1 ios-btn-primary px-6 py-3 rounded-2xl font-bold flex items-center justify-center gap-2"
                >
                  <Save className="w-4 h-4" />
                  保存自动化规则
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {showReplyModal && editingReplyRule && (
        <ReplyRuleEditor
          rule={editingReplyRule}
          setRule={setEditingReplyRule}
          items={replyModalItems}
          onClose={
            /* 当前回调关闭关键词回复编辑器。 */ () => setShowReplyModal(false)
          }
          onSave={/* 当前回调提交关键词回复规则。 */ handleSaveReplyRule}
          libraryImageChooser={libraryImageChooser}
        />
      )}

      {showDefaultModal &&
        createPortal(
          <div className="modal-overlay">
            <div className="modal-container">
              <div className="modal-header">
                <div className="flex items-center justify-between w-full">
                  <div>
                    <h3 className="text-2xl font-extrabold text-gray-900">
                      账号默认回复
                    </h3>
                    <p className="text-sm text-gray-500 mt-1">
                      关键词和 AI 都未处理时，才会使用默认回复。
                    </p>
                  </div>
                  <button
                    onClick={
                      /* 当前回调处理用户交互或异步状态变化。 */ () =>
                        setShowDefaultModal(false)
                    }
                    className="p-2 bg-gray-100 rounded-full hover:bg-gray-200 transition-colors"
                    title="关闭"
                  >
                    <X className="w-5 h-5 text-gray-600" />
                  </button>
                </div>
              </div>

              <div className="modal-body space-y-5">
                <div>
                  <label className="block text-sm font-bold text-gray-700 mb-2">
                    闲鱼账号
                  </label>
                  <select
                    value={defaultForm.cookie_id}
                    onChange={
                      /* 当前回调处理用户交互或异步状态变化。 */ (event) =>
                        setDefaultForm({
                          ...defaultForm,
                          cookie_id: event.target.value,
                        })
                    }
                    className="w-full ios-input px-4 py-3 rounded-xl"
                  >
                    <option value="">选择账号</option>
                    {accounts.map(
                      /* 当前回调处理集合中的单个元素。 */ (account) => (
                        <option key={account.id} value={account.id}>
                          {accountLabel(account)}
                        </option>
                      ),
                    )}
                  </select>
                </div>

                <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl">
                  <div>
                    <div className="font-bold text-gray-900">启用默认回复</div>
                    <div className="text-xs text-gray-500 mt-1">
                      启用后，未命中关键词时自动发送
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={
                      /* 当前回调处理用户交互或异步状态变化。 */ () =>
                        setDefaultForm({
                          ...defaultForm,
                          enabled: !defaultForm.enabled,
                        })
                    }
                    className={`w-14 h-8 rounded-full transition-colors duration-300 relative ${defaultForm.enabled ? "bg-brand" : "bg-gray-300"}`}
                  >
                    <span
                      className={`absolute top-1 w-6 h-6 bg-on-accent rounded-full shadow-md transition-transform duration-300 block ${defaultForm.enabled ? "translate-x-7" : "translate-x-1"}`}
                    />
                  </button>
                </div>

                <div>
                  <label className="block text-sm font-bold text-gray-700 mb-2">
                    回复内容
                  </label>
                  <textarea
                    value={defaultForm.reply_content}
                    onChange={
                      /* 当前回调处理用户交互或异步状态变化。 */ (event) =>
                        setDefaultForm({
                          ...defaultForm,
                          reply_content: event.target.value,
                        })
                    }
                    placeholder="输入默认回复内容"
                    className="w-full ios-input px-4 py-3 rounded-xl h-32 resize-none"
                  />
                </div>

                <div>
                  <label className="block text-sm font-bold text-gray-700 mb-2">
                    回复图片（可选）
                  </label>
                  <ImageSourceField
                    value={{
                      url: defaultForm.reply_image_url,
                      libraryImageId: defaultForm.reply_library_image_id,
                    }}
                    onChange={
                      /* source 是用户选择的互斥图片来源，保持图片库标识与外链同步。 */ (
                        source,
                      ) =>
                        setDefaultForm({
                          ...defaultForm,
                          reply_image_url: source.url,
                          reply_library_image_id: source.libraryImageId,
                        })
                    }
                    chooser={libraryImageChooser}
                  />
                </div>

                <label className="flex items-center justify-between p-4 bg-gray-50 rounded-xl text-sm font-bold text-gray-800">
                  <span>
                    只回复一次
                    <span className="block text-xs text-gray-500 font-medium mt-1">
                      同一会话只发送一次默认回复
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    checked={defaultForm.reply_once}
                    onChange={
                      /* 当前回调处理用户交互或异步状态变化。 */ (event) =>
                        setDefaultForm({
                          ...defaultForm,
                          reply_once: event.target.checked,
                        })
                    }
                    className="w-4 h-4 rounded"
                  />
                </label>

                <div className="flex gap-3 pt-4">
                  <button
                    onClick={
                      /* 当前回调处理用户交互或异步状态变化。 */ () =>
                        setShowDefaultModal(false)
                    }
                    className="flex-1 px-6 py-3 rounded-xl font-bold bg-gray-100 text-gray-700 hover:bg-gray-200 transition-colors"
                  >
                    取消
                  </button>
                  <button
                    onClick={handleSaveDefaultReply}
                    className="flex-1 ios-btn-primary px-6 py-3 rounded-xl font-bold flex items-center justify-center gap-2"
                  >
                    <Save className="w-4 h-4" />
                    保存默认回复
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {CardCreateDialog && cardTarget && (
        <Suspense fallback={null}>
          <CardCreateDialog
            libraryImageChooser={libraryImageChooser}
            onClose={
              /* 放弃新建，规则草稿保持不变。 */ () => setCardTarget(null)
            }
            onCreated={
              /* 创建成功后刷新并回填。 */ (card) =>
                void handleCardCreated(card)
            }
          />
        </Suspense>
      )}

      <Toast toast={toast} />
    </div>
  );
};

export default Rules;
