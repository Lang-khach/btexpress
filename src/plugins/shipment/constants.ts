import { CrudPermissionDefinition } from '@vendure/core';

export const SHIPMENT_PLUGIN_OPTIONS = Symbol('SHIPMENT_PLUGIN_OPTIONS');
export const loggerCtx = 'ShipmentPlugin';

/** Tạo các quyền CreateShipment / ReadShipment / UpdateShipment / DeleteShipment */
export const shipmentPermission = new CrudPermissionDefinition('Shipment');

export interface ShipmentPluginOptions {
    trackingRateLimit: {
        /** Số lần tra cứu tối đa mỗi IP trong một cửa sổ thời gian */
        maxRequests: number;
        windowMs: number;
    };
    /** Tạo dữ liệu mẫu khi bảng vận đơn còn trống */
    seedDemoData: boolean;
}
