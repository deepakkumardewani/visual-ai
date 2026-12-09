import { describe, expect, it } from "vitest"

import { buildCheckoutReturnUrl, DEFAULT_RETURN_PATH } from "./returnUrl.js"

const WEB_BASE_URL = "https://staging.visual-ai.app/profile"
const FALLBACK_URL = `https://staging.visual-ai.app${DEFAULT_RETURN_PATH}`

describe("buildCheckoutReturnUrl", () => {
    it.each([
        ["/create/remove_bg", "https://staging.visual-ai.app/create/remove_bg"],
        ["/profile", "https://staging.visual-ai.app/profile"],
        ["/", "https://staging.visual-ai.app/"],
        ["/pricing/", "https://staging.visual-ai.app/pricing/"],
    ])("returns the web origin plus the requested path %s", (path, expected) => {
        expect(buildCheckoutReturnUrl(WEB_BASE_URL, path)).toBe(expected)
    })

    it("uses only the origin of the configured web URL", () => {
        expect(buildCheckoutReturnUrl("https://visual-ai.app/a/b?x=1#h", "/create")).toBe(
            "https://visual-ai.app/create",
        )
    })

    it("normalizes dot segments without leaving the origin", () => {
        expect(buildCheckoutReturnUrl(WEB_BASE_URL, "/create/../../profile")).toBe(
            "https://staging.visual-ai.app/profile",
        )
    })

    it.each([
        ["missing", undefined],
        ["null", null],
        ["empty", ""],
        ["number", 42],
        ["object", { path: "/create" }],
        ["array", ["/create"]],
    ])("falls back to /create when the path is %s", (_label, path) => {
        expect(buildCheckoutReturnUrl(WEB_BASE_URL, path)).toBe(FALLBACK_URL)
    })

    it.each([
        ["protocol-relative", "//evil.com"],
        ["protocol-relative with path", "//evil.com/create"],
        ["triple slash", "///evil.com"],
        ["backslash host", "/\\evil.com"],
        ["double backslash", "\\\\evil.com"],
        ["tab smuggling", "/\t/evil.com"],
        ["newline smuggling", "/\n/evil.com"],
        ["encoded backslash", "/%5Cevil.com"],
        ["encoded slash", "/%2F%2Fevil.com"],
        ["absolute https", "https://evil.com"],
        ["absolute http", "http://evil.com/create"],
        ["javascript scheme", "javascript:alert(1)"],
        ["data scheme", "data:text/html,<script>alert(1)</script>"],
        ["relative path", "create/remove_bg"],
        ["userinfo trick", "/@evil.com"],
        ["query string", "/create?next=https://evil.com"],
        ["fragment", "/create#https://evil.com"],
        ["leading space", " /create"],
        ["too long", `/${"a".repeat(300)}`],
    ])("rejects a %s path", (_label, path) => {
        expect(buildCheckoutReturnUrl(WEB_BASE_URL, path)).toBe(FALLBACK_URL)
    })
})
