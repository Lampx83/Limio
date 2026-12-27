// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { signIn, query } = vi.hoisted(() => ({ signIn: vi.fn(), query: { value: "" } }));
vi.mock("next-auth/react", () => ({ signIn, getSession: vi.fn(async () => null) }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(query.value),
}));

import SignInForm from "./SignInForm";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  query.value = "";
  signIn.mockReset();
  signIn.mockResolvedValue({ error: "CredentialsSignin" });
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

async function mount(ssoEmailDomains: string[]) {
  await act(async () =>
    root.render(
      <SignInForm
        ssoProviders={["microsoft-entra-id"]}
        ssoEmailDomains={ssoEmailDomains}
        registerEnabled
      />,
    ),
  );
}
const emailInput = () => host.querySelector("#email") as HTMLInputElement;

/** inputType có giá trị = người dùng gõ; undefined = trình duyệt tự điền. */
async function setEmail(value: string, inputType?: string) {
  await act(async () => {
    const el = emailInput();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, value);
    el.dispatchEvent(
      inputType
        ? new InputEvent("input", { bubbles: true, inputType })
        : new Event("input", { bubbles: true }),
    );
  });
}
async function submit() {
  await act(async () => {
    host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });
}
const calledSso = (email: string, callbackUrl = "/") =>
  expect(signIn.mock.calls).toEqual([["microsoft-entra-id", { callbackUrl }, { login_hint: email }]]);

describe("email thuộc tên miền của trường", () => {
  it("gõ xong @hust.edu.vn thì chuyển thẳng sang SSO, kèm email và đích quay về", async () => {
    query.value = "callbackUrl=/enroll/ABC";
    await mount(["hust.edu.vn"]);
    await setEmail("an@hust.edu.v", "insertText");
    expect(signIn).not.toHaveBeenCalled();
    await setEmail("An@HUST.edu.vn", "insertText");
    calledSso("An@HUST.edu.vn", "/enroll/ABC");
    expect(host.textContent).toContain("Đang chuyển sang đăng nhập bằng Email BK");
  });

  it("email do trình duyệt tự điền: không tự chuyển lúc mở trang, bấm Đăng nhập mới chuyển", async () => {
    await mount(["hust.edu.vn"]);
    await setEmail("an@hust.edu.vn");
    expect(signIn).not.toHaveBeenCalled();
    await submit();
    calledSso("an@hust.edu.vn");
  });

  it("rời ô email cũng chuyển, và chỉ chuyển một lần", async () => {
    await mount(["hust.edu.vn"]);
    signIn.mockReturnValue(new Promise(() => {}));
    await setEmail("an@hust.edu.vn");
    await act(async () => {
      emailInput().dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
    });
    await submit();
    calledSso("an@hust.edu.vn");
  });

  it("chuyển không được thì báo lỗi và cho thử lại", async () => {
    await mount(["hust.edu.vn"]);
    signIn.mockRejectedValueOnce(new Error("mất mạng"));
    await setEmail("an@hust.edu.vn", "insertText");
    expect(host.textContent).toContain("Chưa mở được trang đăng nhập Email BK");
    await submit();
    expect(signIn).toHaveBeenCalledTimes(2);
  });
});

describe("vẫn đăng nhập bằng mật khẩu", () => {
  const password = (email: string) =>
    expect(signIn.mock.calls).toEqual([["credentials", { email, password: "", redirect: false }]]);

  it.each(["an@gmail.com", "an@nothust.edu.vn", "an@hust.edu.vn.example.com"])("email %s", async (email) => {
    await mount(["hust.edu.vn"]);
    await setEmail(email, "insertText");
    await submit();
    password(email);
  });

  it("server không khai báo tên miền", async () => {
    await mount([]);
    await setEmail("an@hust.edu.vn", "insertText");
    await submit();
    password("an@hust.edu.vn");
  });

  it("lối vào dành cho quản trị ?method=password", async () => {
    query.value = "method=password";
    await mount(["hust.edu.vn"]);
    await setEmail("an@hust.edu.vn", "insertText");
    await submit();
    password("an@hust.edu.vn");
  });
});
