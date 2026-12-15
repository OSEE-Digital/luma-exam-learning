# Pembayaran via Lynk.id

Integrasi Open API Lynk.id (`https://api.lynk.id`) untuk pembayaran pendaftaran. Kode: `server/lynk.js`, UI: `src/pages/Payment.jsx` (`#/payment`).

## Setup (dilakukan seller di dashboard Lynk.id)

1. **Buat produk/paket** di My Lynk (harga diatur di Lynk). Simpan `block_id`.
2. **Buat API key**: `Settings → Integrations → API Keys → Create API key` (key tampil sekali; maks 2 aktif). Pastikan API access aktif untuk akun seller.
3. **Set webhook**: `Settings → Integrations → Webhook` → isi URL publik `https://<domain>/api/payments/lynk/webhook` → **Test URL** (server balas 200) → **Save URL** → salin **Merchant Key**.

## Env (server-side, jangan di-commit)

- `LYNK_API_KEY` — `lynk_sk_...`
- `LYNK_BLOCK_ID` — product block pendaftaran
- `LYNK_MERCHANT_KEY` — untuk verifikasi signature webhook
- `LYNK_BASE_URL` — default `https://api.lynk.id`
- `LYNK_AUTO_ENROLL` — default aktif; set `off` untuk mematikan auto-enroll
- `LYNK_DEFAULT_TEACHER_ID` — opsional, guru default saat auto-enroll

## Alur

1. `POST /api/orders/checkout` (murid): membuat/memakai order `pending`; memanggil `GET /v1/blocks/{block_id}`; menghasilkan `checkoutUrl` = `checkout_url` Lynk + `?utm_source=luma&utm_content=<orderId>`; simpan ke `lynk_checkouts`.
2. `GET /api/orders/checkout` (murid): status order + info checkout + status enrollment.
3. Pembeli membayar di halaman Lynk. Lynk memanggil `POST /api/payments/lynk/webhook`:
   - `test_event` → 200 tanpa signature.
   - `payment.received` / `payment.expired` → verifikasi `X-Lynk-Signature` = `sha256(grandTotal + refId + message_id + LYNK_MERCHANT_KEY)`.
   - Cocokkan order via `items[].utm_params.utm_content` (atau `provider_ref = refId`).
   - Idempotent per `message_id` (tabel `sync_events`, prefix `lynk:`).
   - `payment.received` → order `paid`, `users.payment_status='paid'`, auto-enroll ke cycle Senin berikutnya (cutoff WIB) bila belum punya enrollment aktif.
   - `payment.expired` → order `pending` menjadi `failed`.

## Catatan

- Mode yang dipakai sekarang: **link** (pembeli diarahkan ke `checkout_url`). Mode in-chat (`POST /v1/checkouts` VA/QRIS) bisa ditambahkan menyusul.
- Webhook butuh URL **publik HTTPS** (localhost ditolak Lynk).
- Untuk pindah ke akun perusahaan: buat ulang produk + API key + webhook, lalu ganti env (`LYNK_API_KEY`, `LYNK_BLOCK_ID`, `LYNK_MERCHANT_KEY`).
