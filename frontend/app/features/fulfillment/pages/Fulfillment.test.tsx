// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createFulfillmentInstance, listFulfillmentInstances, listFulfillmentOrders, updateFulfillmentInstance, type FulfillmentInstance } from "../api";
import Fulfillment from "./Fulfillment";

vi.mock("../api", /* 当前回调隔离货源读写请求。 */ () => ({
  createFulfillmentInstance: vi.fn(),
  listFulfillmentInstances: vi.fn(),
  listFulfillmentOrders: vi.fn(),
  updateFulfillmentInstance: vi.fn(),
}));
vi.mock("../components/CatalogBatchPanel", /* 当前回调排除无关的批量上架交互。 */ () => ({
  CatalogBatchPanel: /* 当前替身仅隔离选品区。 */ () => null,
}));

// first 是已配置密钥并保存了供应商能力的卡易信货源。
const first: FulfillmentInstance = {
  id: 1, public_id: "supplier-one", name: "货源一", provider: "kayixin_v3",
  base_url: "https://one.example", merchant_user_id: "123", has_api_key: true, enabled: true,
  capabilities: { order_list: true, order_callback: false, cancel_callback: false, cancel_request_mode: "callback_url", card_show_type: false },
  created_at: "", updated_at: "",
};

// second 是用于验证切换时清除表单密钥的另一协议货源。
const second: FulfillmentInstance = { ...first, id: 2, public_id: "supplier-two", name: "货源二", provider: "mifeng_v1", merchant_user_id: "456" };

beforeEach(/* 当前回调重置请求并填入两个模拟货源。 */ () => {
  vi.resetAllMocks();
  vi.mocked(listFulfillmentInstances).mockResolvedValue([first, second]);
  vi.mocked(listFulfillmentOrders).mockResolvedValue([]);
});
afterEach(cleanup);

it("编辑预填配置、保留已有密钥并刷新已保存行", /* 当前回调验证编辑只更新原实例。 */ async () => {
  vi.mocked(updateFulfillmentInstance).mockResolvedValue({ ...first, name: "新名称", enabled: false });
  render(<Fulfillment />);
  fireEvent.click(await screen.findByRole("button", { name: "编辑 货源一" }));
  // name 是预填已有货源名称的可编辑字段。
  const name = screen.getByLabelText(/实例名称/);
  expect(name).toHaveProperty("value", "货源一");
  expect(screen.getByLabelText(/AppSecret/i)).toHaveProperty("value", "");
  expect(screen.getByLabelText(/货源协议/)).toHaveProperty("disabled", true);
  fireEvent.change(name, { target: { value: "新名称" } });
  fireEvent.click(screen.getByRole("checkbox", { name: "启用货源" }));
  fireEvent.click(screen.getByRole("button", { name: "保存实例" }));
  expect(await screen.findByRole("button", { name: "编辑 新名称" })).toBeTruthy();
  expect(updateFulfillmentInstance).toHaveBeenCalledWith(1, {
    name: "新名称", provider: first.provider, base_url: first.base_url, merchant_user_id: first.merchant_user_id,
    enabled: false, capabilities: first.capabilities, api_key: undefined,
  }, expect.any(AbortSignal));
  expect(createFulfillmentInstance).not.toHaveBeenCalled();
  expect(screen.getByText("已停用")).toBeTruthy();
});

it("保存失败时保留草稿，切换或关闭时丢弃输入的密钥", /* 当前回调验证失败重试和跨货源隔离。 */ async () => {
  vi.mocked(updateFulfillmentInstance).mockRejectedValue(new Error("保存失败，请重试"));
  render(<Fulfillment />);
  fireEvent.click(await screen.findByRole("button", { name: "编辑 货源一" }));
  fireEvent.change(screen.getByLabelText(/AppSecret/i), { target: { value: "fixture-replacement" } });
  fireEvent.click(screen.getByRole("button", { name: "保存实例" }));
  expect(await screen.findByText("保存失败，请重试")).toBeTruthy();
  expect(updateFulfillmentInstance).toHaveBeenCalledWith(1, expect.objectContaining({ api_key: "fixture-replacement" }), expect.any(AbortSignal));
  expect(screen.getByLabelText(/AppSecret/i)).toHaveProperty("value", "fixture-replacement");
  fireEvent.click(screen.getByRole("button", { name: "编辑 货源二" }));
  expect(screen.getByLabelText(/实例名称/)).toHaveProperty("value", "货源二");
  expect(screen.getByLabelText(/AppSecret/i)).toHaveProperty("value", "");
  fireEvent.click(screen.getByRole("button", { name: "关闭货源表单" }));
  fireEvent.click(screen.getByRole("button", { name: "添加货源" }));
  expect(screen.getByLabelText(/实例名称/)).toHaveProperty("value", "");
  expect(screen.getByLabelText(/API Key/i)).toHaveProperty("required", true);
});

it("保存期间锁定表单，离开页面后取消并忽略迟到结果", /* 当前回调控制一次延迟保存，确保请求不串行。 */ async () => {
  // finish 保存模拟后端响应的完成函数，以便在页面卸载后才返回。
  let finish: (result: FulfillmentInstance) => void = /* 默认回调等待下方 Promise 替换。 */ () => {};
  vi.mocked(updateFulfillmentInstance).mockReturnValue(new Promise(/* resolve 用于模拟提交完成。 */ resolve => { finish = resolve; }));
  // unmount 模拟用户离开货源管理页面。
  const { unmount } = render(<Fulfillment />);
  fireEvent.click(await screen.findByRole("button", { name: "编辑 货源一" }));
  fireEvent.click(screen.getByRole("button", { name: "保存实例" }));
  await waitFor(/* 当前回调等待请求登记。 */ () => expect(updateFulfillmentInstance).toHaveBeenCalledTimes(1));
  expect(screen.getByRole("button", { name: "编辑 货源二" })).toHaveProperty("disabled", true);
  expect(screen.getByRole("button", { name: "关闭货源表单" })).toHaveProperty("disabled", true);
  // signal 是页面绑定到此次提交的取消信号。
  const signal = vi.mocked(updateFulfillmentInstance).mock.calls[0][2];
  unmount();
  expect(signal?.aborted).toBe(true);
  await act(/* 当前回调模拟卸载后才到达的响应。 */ async () => finish(first));
  expect(listFulfillmentInstances).toHaveBeenCalledTimes(1);
});

it("从编辑切到新增时使用空白配置并创建独立实例", /* 当前回调验证添加入口不复用正在编辑的实例 ID。 */ async () => {
  // created 是服务端接受新增请求后返回的独立货源。
  const created: FulfillmentInstance = { ...first, id: 3, name: "新增货源", provider: "kasushou_v2", public_id: "supplier-three" };
  vi.mocked(createFulfillmentInstance).mockResolvedValue(created);
  render(<Fulfillment />);
  fireEvent.click(await screen.findByRole("button", { name: "编辑 货源一" }));
  fireEvent.click(screen.getByRole("button", { name: "添加货源" }));
  fireEvent.change(screen.getByLabelText(/实例名称/), { target: { value: created.name } });
  fireEvent.change(screen.getByLabelText(/站点地址/), { target: { value: created.base_url } });
  fireEvent.change(screen.getByLabelText(/UserId/i), { target: { value: created.merchant_user_id } });
  fireEvent.change(screen.getByLabelText(/API Key/i), { target: { value: "fixture-new" } });
  fireEvent.click(screen.getByRole("button", { name: "保存实例" }));
  expect(await screen.findByRole("button", { name: "编辑 新增货源" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "编辑 货源一" })).toBeTruthy();
  expect(createFulfillmentInstance).toHaveBeenCalledWith(expect.objectContaining({ name: created.name, api_key: "fixture-new" }), expect.any(AbortSignal));
  expect(updateFulfillmentInstance).not.toHaveBeenCalled();
});
