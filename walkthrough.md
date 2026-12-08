# Security Summary

**Reviewed Files**: 22
**Issues Resolved**: 12

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Hardcoded Signing Secret | `server/store.ts` | 5 | Token signing fell back to a static hardcoded string literal when environment variables were unset. | High | Fixed | Replaced the hardcoded fallback with a runtime-generated random 256-bit secret when no environment secret is provided, and enforced constant-time signature checks in `verifyToken`. |
| Unsalted Password Hashing | `server/store.ts` | 72 | User passwords were hashed with bare unsalted SHA-256. | High | Fixed | Switched to per-user random salted `scrypt` hashing (`scrypt$<salt>$<hash>`) with constant-time verification and automatic upgrade on sign-in. |
| Deleted Account Token Acceptance | `server/routes.ts` | 154 | `getBearerUser` returned the decoded token payload even when the matching user record did not exist. | High | Fixed | Updated `getBearerUser` and `/auth/refresh` to return `null` / `401` unless the user ID resolves to an active record in the store. |
| Negative & Fractional Order Quantities | `server/routes.ts` | 712 | Order line quantities were not validated as positive integers, allowing negative values to reduce totals and inflate stock. | High | Fixed | Enforced `Number.isInteger(qty) && qty > 0 && qty <= 500` in `priceOrderItems`, rejecting invalid quantities with a `400` validation error. |
| Guest Loyalty Point Redemption | `server/routes.ts` | 815 | Unauthenticated checkout allowed redeeming another customer's loyalty points using only an email address. | High | Fixed | Required matching customer email and normalized delivery phone digits (`phoneDigitsMatch`) whenever an unauthenticated order requests loyalty redemption. |
| Unsafe Image Uploads (SVG/HTML) | `server/routes.ts` | 38 | Uploaded files were trusted by client MIME header and converted into inline `data:` URIs, allowing active SVG scripts. | High | Fixed | Added binary magic-byte inspection (`detectImageMime`) and upload filtering to allow only verified JPEG, PNG, GIF, and WebP images. |
| Unsafe URL Links & Image Sources | `server/routes.ts`, `frontend/src/utils/safeUrl.js` | 62, 1 | External links (`website`, social links, payment references) and image URLs were stored and rendered without protocol checks, allowing `javascript:` or SVG `data:` URLs. | High | Fixed | Added server-side `sanitizeExternalUrl` / `sanitizeImageUrl` validation and client-side `safeExternalUrl` / `safeImageSrc` guards across `Storefront.jsx`, `Orders.jsx`, `Products.jsx`, `MarketingStudio.jsx`, and `HomemadeProductVisual.jsx`. |
| Cross-Tenant Bundle Item Inclusion | `server/routes.ts` | 2100 | Saving a custom bundle accepted arbitrary product IDs without checking that every product belonged to the active business. | Medium | Fixed | Added deduplication and strict business ownership checks (`p.business_id === bid`) for every product ID in a saved bundle. |
| Order Tracking Phone Bypass | `server/routes.ts` | 2499, 2530 | Public order tracking and review endpoints could bypass phone verification when an order had an empty phone field or mismatched formatting. | Medium | Fixed | Enforced `phoneDigitsMatch` against stored `delivery_phone` so public tracking and reviews always require matching customer phone digits. |
| Permissive CORS & Missing Headers | `server.ts` | 28, 69 | Express mirrored any request `Origin` with credentials enabled and exposed `X-Powered-By` without browser hardening headers. | Medium | Fixed | Replaced `origin: true` with an explicit same-host/localhost/configured allowlist (`isAllowedOrigin`), disabled `x-powered-by`, tightened JSON limits to `2mb`, and added `X-Content-Type-Options: nosniff` and `Referrer-Policy`. |
| Browser Storage Token Persistence | `frontend/src/context/AuthContext.jsx` | 10 | Custom session tokens were written to `localStorage`, increasing exposure if any client script ran unexpectedly. | Medium | Fixed | Kept custom bearer tokens strictly in React memory (`useState`) and cleared legacy `marketmate.session` entries on startup. |
| Vulnerable Third-Party Packages | `package.json` | 12 | `bun audit` flagged 13 advisories across `react-router`, `vite`, and `esbuild`. | High | Fixed | Upgraded `react-router-dom` (`^7.18.7`), `vite` (`^8.4.2`), and `@vitejs/plugin-react` (`^6.3.1`); re-running `bun audit` reported 0 vulnerabilities across 268 packages. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Business & Customer Isolation | `server/routes.ts` | Every authenticated management route verifies user session ownership of the target `business_id` via `requireBusiness` before reading or mutating records. |
| Server-Side Pricing & Loyalty Math | `server/routes.ts` | Order subtotals, taxes, stock deductions, and maximum loyalty redemptions are computed server-side from catalog records rather than trusting client-supplied prices. |
| Atomic Store Persistence | `server/store.ts` | `persistStore()` writes `.data/store.json` atomically via a temporary file rename with restrictive owner-only file permissions (`0o600`). |
| React Rendering & Navigation | `frontend/src/App.jsx`, `frontend/src/pages/BusinessProfile.jsx` | Dynamic copy is rendered safely via React text nodes with zero raw HTML injection, and external tab opens enforce `noopener,noreferrer` after URL protocol checks. |

---

## PoC Verification

### 1. Negative Order Quantity Price & Stock Manipulation
#### Summary
| Field | Value |
|---|---|
| Issue Type | Numeric Bounds & Server-Side Pricing |
| Impact | High |
| Affected File | `server/routes.ts:712` |
| Test Scenario | `POST /api/orders` with `items: [{ product_id: "<valid-id>", quantity: -2 }]` |

#### How It Was Fixed
`priceOrderItems` validates that every requested `quantity` is a positive integer between `1` and `500` before calculating subtotals or deducting stock.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Order request reaches `POST /api/orders` (`server/routes.ts:788`) | Request passes payload to `priceOrderItems` |
| 2 | `priceOrderItems` checks `Number.isInteger(qty) && qty > 0 && qty <= 500` (`server/routes.ts:721`) | `-2` fails validation and is pushed to `errors` |
| 3 | Handler sees `errors.length > 0` and responds with HTTP `400` (`Quantity must be a positive whole number (1–500)`) | **Handled Safely** |

#### Conclusion
**Fix Verified** - Negative or fractional quantities are rejected with HTTP `400` before any pricing calculation or inventory update runs.

---

### 2. Unauthenticated Loyalty Point Redemption Without Phone Verification
#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Ownership / Verification Check |
| Impact | High |
| Affected File | `server/routes.ts:815` |
| Test Scenario | `POST /api/orders` unauthenticated checkout using another customer's email, a mismatched phone (`+91 90000 00000`), and `redeem_points: 10` |

#### How It Was Fixed
When an unauthenticated guest checkout requests loyalty point redemption, the server matches both the normalized email address and normalized phone digits against the existing customer profile.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Unauthenticated order reaches `POST /api/orders` with `redeem_points: 10` (`server/routes.ts:793`) | `user` is `null`; server enters guest redemption check |
| 2 | Evaluates `!customer || !phoneDigitsMatch(customer.phone, deliveryPhone)` (`server/routes.ts:818`) | Mismatched phone digits fail verification |
| 3 | Server aborts checkout with HTTP `400` (`Matching customer email and phone are required to redeem loyalty points`) | **Handled Safely** |

#### Conclusion
**Fix Verified** - Guest checkouts cannot spend another customer's loyalty balance using only an email address.

---

### 3. Malicious SVG Upload Disguised as Product Image
#### Summary
| Field | Value |
|---|---|
| Issue Type | Unrestricted File Upload |
| Impact | High |
| Affected File | `server/routes.ts:38`, `server/routes.ts:699` |
| Test Scenario | `POST /api/products/:productId/image` uploading `<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>` |

#### How It Was Fixed
Both the upload middleware filter and `detectImageMime` inspect the uploaded file's binary magic bytes to permit only raster JPEG, PNG, GIF, and WebP images.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Multipart upload arrives at `POST /api/products/:productId/image` (`server/routes.ts:699`) | Buffer passes into `upload.single('file')` |
| 2 | `fileFilter` checks declared MIME type and `detectImageMime(req.file.buffer)` checks binary header bytes (`server/routes.ts:38`, `704`) | SVG XML payload fails raster signature check |
| 3 | Endpoint returns HTTP `400` (`Only JPEG, PNG, WebP or GIF images are allowed`) | **Handled Safely** |

#### Conclusion
**Fix Verified** - Active SVG or HTML files cannot be uploaded or stored as inline product or logo images.

---

### 4. Unsafe `javascript:` Link Injection on Storefront & Payment Fields
#### Summary
| Field | Value |
|---|---|
| Issue Type | Unsafe Link Protocol Handling |
| Impact | High |
| Affected File | `server/routes.ts:62`, `frontend/src/utils/safeUrl.js:1` |
| Test Scenario | `PUT /api/business/:businessId` with `{"social_instagram": "javascript:alert(1)"}` and client rendering via `Storefront.jsx` / `Orders.jsx` |

#### How It Was Fixed
Both server update handlers and client UI helpers (`safeExternalUrl`, `safeImageSrc`) parse URLs strictly and allow only `http:` and `https:` protocols for links and raster sources for images.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Request hits `PUT /api/business/:businessId` (`server/routes.ts:449`) | `sanitizeExternalUrl("javascript:alert(1)")` parses protocol |
| 2 | Protocol is not `http:` or `https:`; server rejects invalid URL with HTTP `400` (`server/routes.ts:450`) | Unsafe URL blocked before saving |
| 3 | On the browser, `Storefront.jsx:209` and `Orders.jsx:287` guard any rendered `href` / `window.open` via `safeExternalUrl` | **Handled Safely** |

#### Conclusion
**Fix Verified** - Scriptable link protocols are rejected at the API boundary and suppressed in browser rendering.

---

### 5. Forged Token & Cross-Origin Request Handling
#### Summary
| Field | Value |
|---|---|
| Issue Type | Token Integrity & CORS Boundary |
| Impact | High |
| Affected File | `server/store.ts:5`, `server/store.ts:34`, `server.ts:28` |
| Test Scenario | `GET /api/auth/me` with tampered Bearer token `eyJpZCI6InVzZXItMSJ9.invalid` and `GET /api/health` with `Origin: https://evil.example` |

#### How It Was Fixed
Tokens are verified in constant time against a cryptographically random runtime secret (or configured env secret) and cross-checked against active store users; CORS checks origins against `isAllowedOrigin`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Tampered token reaches `getBearerUser` -> `verifyToken` (`server/store.ts:34`) | Constant-time HMAC check fails and returns `null` |
| 2 | `requireAuth` rejects the request with HTTP `401` (`server/routes.ts:165`) | Unauthorized request blocked |
| 3 | Cross-origin request with `Origin: https://evil.example` hits `isAllowedOrigin` (`server.ts:28`) and omits `Access-Control-Allow-Origin` | **Handled Safely** |

#### Conclusion
**Fix Verified** - Tampered tokens fail authentication with `401` and untrusted external origins are excluded from CORS access.
