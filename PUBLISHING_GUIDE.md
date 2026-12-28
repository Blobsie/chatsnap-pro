# Hướng dẫn đưa ChatSnap Pro lên kệ (100% 0đ — ~10 phút làm 1 lần)

Mọi file `.zip`, trang giới thiệu, Privacy Policy và ảnh bìa đã được build sẵn. Bạn chỉ cần thực hiện 3 bước sau:

---

## Bước 1: Tạo sản phẩm trên Gumroad (0đ, rút thẳng VND về MBBank)
1. Vào https://gumroad.com → tạo tài khoản → vào **Settings → Payments** nối tài khoản **MBBank VN** (tên chủ tài khoản viết **không dấu**, khớp CCCD).
2. Bấm **New Product** → chọn **Digital product**:
   - **Name:** `ChatSnap Pro — Lifetime License`
   - **Price:** `$9` (one-time)
   - **URL slug:** `chatsnap-pro` (để khớp `https://blobsie.gumroad.com/l/chatsnap-pro`)
   - **Cover:** tải lên `assets/cover.jpg` (ảnh raster 16:9 chuẩn Gumroad)
3. Sang tab **Content**:
   - Bấm **Insert → License key** (bật sinh key tự động cho người mua).
   - Copy **Product ID** hiển thị ngay trong khung License key.
   - Đính kèm file `dist/chatsnap-pro-gumroad-bundle.zip`.
4. **Nhanh nhất:** dán thẳng `Product ID` vừa copy vào khung chat này — mình sẽ tự điền vào `src/core/config.js`, rebuild lại cả 3 file `.zip` và cập nhật GitHub Release cho bạn. *(Hoặc tự dán vào `GUMROAD_PRODUCT_ID` rồi chạy `npm.cmd run build`.)*

---

## Bước 2: Đăng miễn phí lên Microsoft Edge Add-ons (0đ)
1. Vào https://partner.microsoft.com/dashboard/microsoftedge/overview → đăng ký tài khoản Developer cá nhân (miễn phí).
2. Bấm **Create new extension** → tải lên `dist/chatsnap-pro-edge-chrome.zip` (bản mới build sau Bước 1).
3. Copy-paste thông tin:
   - **Store Logo (300×300 PNG):** `assets/logo-300x300.png`
   - **Promotional / Cover Image (16:9):** `assets/cover.jpg`
   - **Summary:** `Export ChatGPT, Claude, Gemini, DeepSeek & Perplexity chats to clean Markdown, Obsidian notes, Print PDF/HTML, Code Bundles & JSON. 100% local.`
   - **Privacy Policy URL:** `https://blobsie.github.io/chatsnap-pro/privacy.html`
   - **Website:** `https://blobsie.github.io/chatsnap-pro/`
   - **Category:** Productivity

---

## Bước 3: Đăng miễn phí lên Firefox Add-ons (AMO — 0đ)
1. Vào https://addons.mozilla.org/developers/ → đăng nhập bằng Mozilla Account (miễn phí).
2. Bấm **Submit a New Add-on** → chọn **On this site** → tải lên `dist/chatsnap-pro-firefox.zip`.
3. Điền mô tả & Privacy Policy URL giống Bước 2 → bấm Submit.

---

### Lưu ý khi bạn muốn cập nhật hoặc hỏi giá
- Đổi giá Pro: sửa ở Gumroad và dòng `PRO_PRICE` trong `src/core/config.js` rồi chạy `npm.cmd run build`.
- Khi cần đẩy bản sửa lên Edge/Firefox: tăng `version` trong `src/extension/manifest.base.json`, chạy `npm.cmd run build` rồi tải file `.zip` mới lên.
