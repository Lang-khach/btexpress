import { DeepPartial, EntityId, ID, VendureEntity } from '@vendure/core';
import { Column, Entity, ManyToOne } from 'typeorm';

import type { ShipmentStatus } from '../shipment-state';
import { ShipmentOrder } from './shipment-order.entity';

@Entity()
export class ShipmentStatusHistory extends VendureEntity {
    constructor(input?: DeepPartial<ShipmentStatusHistory>) {
        super(input);
    }

    @ManyToOne(() => ShipmentOrder, shipment => shipment.history, { onDelete: 'CASCADE' })
    shipment: ShipmentOrder;

    @EntityId()
    shipmentId: ID;

    /** null với bản ghi tạo mới */
    @Column({ type: 'varchar', length: 32, nullable: true })
    fromStatus: ShipmentStatus | null;

    @Column({ type: 'varchar', length: 32 })
    toStatus: ShipmentStatus;

    @Column({ type: 'text', nullable: true })
    note: string | null;

    /** Tài khoản admin thực hiện thao tác */
    @Column({ type: 'varchar', length: 255, nullable: true })
    createdBy: string | null;
}
