import { Inject } from '@nestjs/common';
import { Args, Query, Resolver } from '@nestjs/graphql';
import { Ctx, RequestContext, UserInputError } from '@vendure/core';

import { SHIPMENT_PLUGIN_OPTIONS, ShipmentPluginOptions } from '../constants';
import { ShipmentService } from '../services/shipment.service';
import { SHIPMENT_STATUS_LABELS } from '../shipment-state';
import { normalizeTrackingCode, validateTrackingCode } from '../utils/excel';
import { maskName, maskPhone } from '../utils/mask';
import { FixedWindowRateLimiter } from '../utils/rate-limiter';

@Resolver()
export class ShipmentShopResolver {
    private limiter: FixedWindowRateLimiter;

    constructor(
        private shipmentService: ShipmentService,
        @Inject(SHIPMENT_PLUGIN_OPTIONS) options: ShipmentPluginOptions,
    ) {
        this.limiter = new FixedWindowRateLimiter(
            options.trackingRateLimit.maxRequests,
            options.trackingRateLimit.windowMs,
        );
    }

    @Query()
    async trackShipment(@Ctx() ctx: RequestContext, @Args() args: { trackingCode: string }) {
        const ip = ctx.req?.ip ?? 'unknown';
        const waitSeconds = this.limiter.consume(ip);
        if (waitSeconds > 0) {
            throw new UserInputError(`Bạn tra cứu quá nhiều lần. Vui lòng thử lại sau ${waitSeconds} giây.`);
        }
        const code = normalizeTrackingCode(args.trackingCode ?? '');
        if (validateTrackingCode(code)) {
            throw new UserInputError('Mã vận đơn không hợp lệ');
        }
        const shipment = await this.shipmentService.findByTrackingCode(ctx, code);
        if (!shipment) {
            return null;
        }
        const history = await this.shipmentService.getHistory(ctx, shipment.id);
        return {
            trackingCode: shipment.trackingCode,
            status: shipment.status,
            statusLabel: SHIPMENT_STATUS_LABELS[shipment.status],
            customerName: maskName(shipment.customerName),
            customerPhone: maskPhone(shipment.customerPhone),
            packageCount: shipment.packageCount,
            weightKg: shipment.weightKg,
            description: shipment.description,
            createdAt: shipment.createdAt,
            updatedAt: shipment.updatedAt,
            // Không trả ghi chú nội bộ và người thao tác ra ngoài
            events: history.map(h => ({
                status: h.toStatus,
                statusLabel: SHIPMENT_STATUS_LABELS[h.toStatus],
                createdAt: h.createdAt,
            })),
        };
    }
}
