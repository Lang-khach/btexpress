import { OnApplicationBootstrap } from '@nestjs/common';
import {
    Logger,
    PluginCommonModule,
    ProcessContext,
    RequestContextService,
    Type,
    VendurePlugin,
} from '@vendure/core';

import {
    ShipmentAdminResolver,
    ShipmentHistoryEntityResolver,
    ShipmentOrderEntityResolver,
} from './api/admin.resolver';
import { adminApiExtensions, shopApiExtensions } from './api/api-extensions';
import { ShipmentShopResolver } from './api/shop.resolver';
import { loggerCtx, SHIPMENT_PLUGIN_OPTIONS, shipmentPermission, ShipmentPluginOptions } from './constants';
import { ShipmentOrder } from './entities/shipment-order.entity';
import { ShipmentStatusHistory } from './entities/shipment-status-history.entity';
import { ShipmentService } from './services/shipment.service';
import { TrackingPageController } from './tracking.controller';

/**
 * Plugin quản lý vận đơn nhập khẩu Trung Quốc → Việt Nam.
 * - Admin API: CRUD, chuyển trạng thái hàng loạt, nhập Excel
 * - Shop API: tra cứu công khai (giới hạn tần suất, che thông tin cá nhân)
 * - Dashboard: danh sách, chi tiết, quét mã kho, nhập Excel
 * - Trang /tracking cho khách hàng
 */
@VendurePlugin({
    imports: [PluginCommonModule],
    entities: [ShipmentOrder, ShipmentStatusHistory],
    providers: [
        ShipmentService,
        { provide: SHIPMENT_PLUGIN_OPTIONS, useFactory: () => ShipmentPlugin.options },
    ],
    controllers: [TrackingPageController],
    configuration: config => {
        config.authOptions.customPermissions.push(shipmentPermission);
        return config;
    },
    adminApiExtensions: {
        schema: adminApiExtensions,
        resolvers: [ShipmentAdminResolver, ShipmentOrderEntityResolver, ShipmentHistoryEntityResolver],
    },
    shopApiExtensions: {
        schema: shopApiExtensions,
        resolvers: [ShipmentShopResolver],
    },
    dashboard: './dashboard/index.tsx',
    compatibility: '^3.0.0',
})
export class ShipmentPlugin implements OnApplicationBootstrap {
    static options: ShipmentPluginOptions = {
        trackingRateLimit: { maxRequests: 30, windowMs: 60_000 },
        seedDemoData: false,
    };

    constructor(
        private shipmentService: ShipmentService,
        private requestContextService: RequestContextService,
        private processContext: ProcessContext,
    ) {}

    static init(options: Partial<ShipmentPluginOptions>): Type<ShipmentPlugin> {
        this.options = { ...this.options, ...options };
        return ShipmentPlugin;
    }

    async onApplicationBootstrap() {
        if (!this.processContext.isServer) {
            return;
        }
        try {
            const ctx = await this.requestContextService.create({ apiType: 'admin' });
            await this.shipmentService.seedDemoData(ctx);
        } catch (e: any) {
            Logger.error(`Không tạo được dữ liệu mẫu: ${e.message}`, loggerCtx);
        }
    }
}
