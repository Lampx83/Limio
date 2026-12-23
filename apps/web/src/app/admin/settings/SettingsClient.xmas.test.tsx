// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import SettingsClient from "./SettingsClient";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
afterEach(() => {
  act(() => root?.unmount());
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

function setup(ok: boolean) {
  const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => new Response("{}", { status: ok ? 200 : 500 }));
  vi.stubGlobal("fetch", fetchMock);
  root = createRoot(document.body.appendChild(document.createElement("div")));
  act(() =>
    root!.render(
      <SettingsClient
        part="general"
        initialPaymentEnabled={false}
        initialRegisterEnabled
        initialXmasMode="auto"
        initialFooterText=""
        initialFooterEnabled={false}
        initialBank={{ bankName: "", accountNumber: "", accountName: "" }}
        initialSignatureUrl={null}
        initialSignatureName=""
        initialSignatureTitle=""
      />,
    ),
  );
  return fetchMock;
}
const radio = (value: string) => document.querySelector<HTMLInputElement>(`input[name="xmas-mode"][value="${value}"]`)!;

it("chọn Tắt thì lưu theme.xmas = off", async () => {
  const fetchMock = setup(true);
  expect(radio("auto").checked).toBe(true);
  await act(async () => radio("off").click());
  expect(JSON.parse(String(fetchMock.mock.calls[0]![1]?.body))).toEqual({ "theme.xmas": "off" });
  expect(radio("off").checked).toBe(true);
});

it("lưu lỗi thì trả về lựa chọn cũ", async () => {
  setup(false);
  await act(async () => radio("on").click());
  expect(radio("auto").checked).toBe(true);
});
