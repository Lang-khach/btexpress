# BT Express — Quản lý vận đơn nhập khẩu Trung Quốc → Việt Nam

Hệ thống quản lý vận đơn chạy trên [Vendure](https://vendure.io) 3.8 (Node.js, NestJS, TypeORM, GraphQL), gồm:

- **Dashboard quản trị** (`/dashboard`): danh sách vận đơn có lọc theo trạng thái và tìm kiếm, tạo/sửa vận đơn, chuyển trạng thái từng vận đơn hoặc hàng loạt, lịch sử thao tác.
- **Quét mã kho** (`/dashboard/shipments/scan`): dùng máy quét mã vạch hoặc gõ mã rồi Enter để chuyển trạng thái nhanh, có tiếng bíp báo thành công/lỗi.
- **Nhập Excel** (`/dashboard/shipments/import`): upsert theo mã vận đơn (nhập lại cùng file không tạo trùng), báo lỗi theo từng dòng, có file mẫu.
- **Trang tra cứu cho khách** (`/tracking`): khách nhập mã vận đơn để xem hành trình. Tên và số điện thoại được che bớt, mỗi IP bị giới hạn số lần tra cứu.

## Vòng đời vận đơn (7 trạng thái)

```
Mới tạo → Đã nhập kho TQ → Đang vận chuyển về VN → Đã về kho VN → Đang giao hàng → Đã giao hàng
                                                        ▲                 │
                                                        └── giao thất bại ┘
Huỷ được ở mọi bước trước "Đang giao hàng".
```

Quy tắc chuyển trạng thái nằm trong `src/plugins/shipment/shipment-state.ts`.

## Chạy trên máy cá nhân

Cần Node.js 22 trở lên.

```bash
cp .env.example .env
npm install
npm run build
npm start
```

- Dashboard: http://localhost:3000/dashboard (đăng nhập bằng `SUPERADMIN_USERNAME` / `SUPERADMIN_PASSWORD` trong `.env`)
- Tra cứu: http://localhost:3000/tracking
- Không có `DATABASE_URL` thì dùng SQLite (`vendure.sqlite`), schema tự đồng bộ.
- `SEED_DEMO_DATA=true` tạo 12 vận đơn mẫu (`BTX20260001`…`BTX20260012`) khi bảng còn trống.

Chế độ phát triển có hot reload: `npm run dev`.

## Kiểm thử

```bash
npm test
```

Có 20 test cho máy trạng thái, nhập Excel (định dạng số kiểu Việt Nam, mã trùng, file rỗng, file sai định dạng, dòng lỗi), che thông tin và giới hạn tần suất.

## Triển khai Railway

Repo đã có `Dockerfile` và `railway.json` (health check `/health`). Container chạy migration, server và worker.

1. Tạo project trên Railway, thêm **PostgreSQL**.
2. Thêm service từ repo GitHub này.
3. Đặt biến môi trường cho service:

| Biến | Giá trị |
|---|---|
| `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` |
| `SUPERADMIN_USERNAME` | tài khoản quản trị |
| `SUPERADMIN_PASSWORD` | mật khẩu mạnh |
| `COOKIE_SECRET` | chuỗi ngẫu nhiên dài |
| `SEED_DEMO_DATA` | `true` để có dữ liệu mẫu, `false` khi chạy thật |

4. Tạo domain công khai cho service (Settings → Networking → Generate Domain).

> File upload (ảnh sản phẩm…) lưu trong container và sẽ mất khi deploy lại. Hệ thống vận đơn không dùng tới; nếu cần thì gắn Railway Volume vào `/app/static/assets`.

## Thay đổi CSDL

SQLite tự đồng bộ. Với PostgreSQL, sau khi sửa entity, sinh migration rồi commit:

```bash
DATABASE_URL=postgres://user:pass@localhost:5432/btexpress npm run migration:generate -- ten-thay-doi
```

## Cấu trúc

```
src/
  vendure-config.ts            Cấu hình Vendure
  db-config.ts                 Chọn SQLite / PostgreSQL
  start-all.ts                 Chạy migration + server + worker (dùng cho Docker/Railway)
  migrations/                  Migration PostgreSQL
  plugins/shipment/
    shipment-state.ts          Máy trạng thái 7 bước
    entities/                  ShipmentOrder, ShipmentStatusHistory
    services/                  Nghiệp vụ: CRUD, chuyển trạng thái, nhập Excel
    api/                       GraphQL Admin API & Shop API
    utils/                     Đọc/ghi Excel, che thông tin, giới hạn tần suất
    dashboard/                 Giao diện quản trị (React)
    tracking.controller.ts     Trang /tracking
static/tracking/index.html     Giao diện tra cứu cho khách
import-template.xlsx           File Excel mẫu
```

## GraphQL

Admin API (`/admin-api`): `shipmentOrders`, `shipmentOrder`, `shipmentByTrackingCode`, `shipmentStatuses`, `shipmentImportTemplate`, `createShipmentOrder`, `updateShipmentOrder`, `deleteShipmentOrders`, `transitionShipments`, `importShipments`.

Quyền: `CreateShipment`, `ReadShipment`, `UpdateShipment`, `DeleteShipment`, có thể gán cho từng vai trò trong Settings → Roles.

Shop API (`/shop-api`): `trackShipment(trackingCode)`.
