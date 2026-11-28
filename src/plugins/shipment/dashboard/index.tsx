import { defineDashboardExtension } from '@vendure/dashboard';
import { Truck } from 'lucide-react';
import React from 'react';

import { ShipmentDetailPage } from './detail-page';
import { ShipmentImportPage } from './import-page';
import { ShipmentListPage } from './list-page';
import { ShipmentScanPage } from './scan-page';

defineDashboardExtension({
    navSections: [
        {
            id: 'logistics',
            title: 'Vận chuyển',
            icon: Truck,
            order: 50,
        },
    ],
    routes: [
        {
            path: '/shipments',
            component: () => <ShipmentListPage />,
            navMenuItem: { sectionId: 'logistics', id: 'shipments', title: 'Danh sách vận đơn' },
        },
        {
            path: '/shipments/scan',
            component: () => <ShipmentScanPage />,
            navMenuItem: { sectionId: 'logistics', id: 'shipment-scan', title: 'Quét mã kho' },
        },
        {
            path: '/shipments/import',
            component: () => <ShipmentImportPage />,
            navMenuItem: { sectionId: 'logistics', id: 'shipment-import', title: 'Nhập Excel' },
        },
        {
            // "/shipments/new" mở form tạo mới
            path: '/shipments/$id',
            component: route => <ShipmentDetailPage route={route} />,
        },
    ],
});
