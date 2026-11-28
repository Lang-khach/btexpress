import { Args, Mutation, Parent, Query, ResolveField, Resolver } from '@nestjs/graphql';
import { Allow, Ctx, ID, RequestContext, Transaction, UserInputError } from '@vendure/core';

import { shipmentPermission } from '../constants';
import { ShipmentOrder } from '../entities/shipment-order.entity';
import { ShipmentStatusHistory } from '../entities/shipment-status-history.entity';
import { ShipmentInput, ShipmentListArgs, ShipmentService } from '../services/shipment.service';
import { getNextStatuses, SHIPMENT_STATUS_LABELS, ShipmentStatus } from '../shipment-state';
import { buildImportTemplate } from '../utils/excel';

const MAX_IMPORT_BYTES = 10 * 1024 * 1024;

@Resolver()
export class ShipmentAdminResolver {
    constructor(private shipmentService: ShipmentService) {}

    @Query()
    @Allow(shipmentPermission.Read)
    shipmentOrders(@Ctx() ctx: RequestContext, @Args() args: ShipmentListArgs) {
        return this.shipmentService.findAll(ctx, args);
    }

    @Query()
    @Allow(shipmentPermission.Read)
    shipmentOrder(@Ctx() ctx: RequestContext, @Args() args: { id: ID }) {
        return this.shipmentService.findOne(ctx, args.id);
    }

    @Query()
    @Allow(shipmentPermission.Read)
    shipmentByTrackingCode(@Ctx() ctx: RequestContext, @Args() args: { trackingCode: string }) {
        return this.shipmentService.findByTrackingCode(ctx, args.trackingCode);
    }

    @Query()
    @Allow(shipmentPermission.Read)
    async shipmentStatuses(@Ctx() ctx: RequestContext) {
        const counts = await this.shipmentService.statusCounts(ctx);
        return counts.map(c => ({
            ...c,
            label: SHIPMENT_STATUS_LABELS[c.status],
            nextStatuses: getNextStatuses(c.status),
        }));
    }

    @Query()
    @Allow(shipmentPermission.Read)
    async shipmentImportTemplate() {
        return (await buildImportTemplate()).toString('base64');
    }

    @Transaction()
    @Mutation()
    @Allow(shipmentPermission.Create)
    createShipmentOrder(@Ctx() ctx: RequestContext, @Args() args: { input: ShipmentInput }) {
        return this.shipmentService.create(ctx, args.input);
    }

    @Transaction()
    @Mutation()
    @Allow(shipmentPermission.Update)
    updateShipmentOrder(@Ctx() ctx: RequestContext, @Args() args: { input: ShipmentInput & { id: ID } }) {
        const { id, ...input } = args.input;
        return this.shipmentService.update(ctx, id, input);
    }

    @Transaction()
    @Mutation()
    @Allow(shipmentPermission.Delete)
    deleteShipmentOrders(@Ctx() ctx: RequestContext, @Args() args: { ids: ID[] }) {
        return this.shipmentService.delete(ctx, args.ids);
    }

    @Transaction()
    @Mutation()
    @Allow(shipmentPermission.Update)
    transitionShipments(
        @Ctx() ctx: RequestContext,
        @Args()
        args: {
            input: { ids?: ID[]; trackingCodes?: string[]; toStatus: ShipmentStatus; note?: string };
        },
    ) {
        return this.shipmentService.transitionMany(ctx, args.input);
    }

    @Transaction()
    @Mutation()
    @Allow(shipmentPermission.Create)
    importShipments(@Ctx() ctx: RequestContext, @Args() args: { fileBase64: string }) {
        const base64 = args.fileBase64.replace(/^data:[^;]+;base64,/, '');
        const buffer = Buffer.from(base64, 'base64');
        if (!buffer.length) {
            throw new UserInputError('File rỗng');
        }
        if (buffer.length > MAX_IMPORT_BYTES) {
            throw new UserInputError('File quá lớn (tối đa 10MB)');
        }
        return this.shipmentService.importFromExcel(ctx, buffer);
    }
}

@Resolver('ShipmentOrder')
export class ShipmentOrderEntityResolver {
    constructor(private shipmentService: ShipmentService) {}

    @ResolveField()
    statusLabel(@Parent() shipment: ShipmentOrder) {
        return SHIPMENT_STATUS_LABELS[shipment.status] ?? shipment.status;
    }

    @ResolveField()
    nextStatuses(@Parent() shipment: ShipmentOrder) {
        return getNextStatuses(shipment.status);
    }

    @ResolveField()
    history(@Ctx() ctx: RequestContext, @Parent() shipment: ShipmentOrder) {
        return shipment.history ?? this.shipmentService.getHistory(ctx, shipment.id);
    }
}

@Resolver('ShipmentStatusHistory')
export class ShipmentHistoryEntityResolver {
    @ResolveField()
    toStatusLabel(@Parent() history: ShipmentStatusHistory) {
        return SHIPMENT_STATUS_LABELS[history.toStatus] ?? history.toStatus;
    }
}
