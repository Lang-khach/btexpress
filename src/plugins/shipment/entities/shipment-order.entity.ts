import { DeepPartial, VendureEntity } from '@vendure/core';
import { Column, Entity, Index, OneToMany, ValueTransformer } from 'typeorm';

import type { ShipmentStatus } from '../shipment-state';
import { ShipmentStatusHistory } from './shipment-status-history.entity';

/** Postgres trả cột numeric dưới dạng chuỗi — chuyển về number. */
export const decimalTransformer: ValueTransformer = {
    to: (value?: number | null) => value,
    from: (value?: string | number | null) => (value === null || value === undefined ? 0 : Number(value)),
};

@Entity()
export class ShipmentOrder extends VendureEntity {
    constructor(input?: DeepPartial<ShipmentOrder>) {
        super(input);
    }

    /** Mã vận đơn (thường là mã vận chuyển nội địa Trung Quốc) */
    @Index({ unique: true })
    @Column({ type: 'varchar', length: 64 })
    trackingCode: string;

    @Index()
    @Column({ type: 'varchar', length: 64, default: '' })
    customerCode: string;

    @Column({ type: 'varchar', length: 255 })
    customerName: string;

    @Index()
    @Column({ type: 'varchar', length: 32, default: '' })
    customerPhone: string;

    @Column({ type: 'text', nullable: true })
    deliveryAddress: string | null;

    @Column({ type: 'text', nullable: true })
    description: string | null;

    @Column({ type: 'int', default: 1 })
    packageCount: number;

    @Column({ type: 'decimal', precision: 10, scale: 2, default: 0, transformer: decimalTransformer })
    weightKg: number;

    /** Phí vận chuyển, đơn vị VND */
    @Column({ type: 'bigint', default: 0, transformer: decimalTransformer })
    shippingFee: number;

    @Column({ type: 'text', nullable: true })
    note: string | null;

    @Index()
    @Column({ type: 'varchar', length: 32, default: 'CREATED' })
    status: ShipmentStatus;

    @OneToMany(() => ShipmentStatusHistory, history => history.shipment)
    history: ShipmentStatusHistory[];
}
