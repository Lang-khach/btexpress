import gql from 'graphql-tag';

const statusEnum = gql`
    enum ShipmentStatus {
        CREATED
        RECEIVED_CN
        IN_TRANSIT
        ARRIVED_VN
        OUT_FOR_DELIVERY
        DELIVERED
        CANCELLED
    }
`;

export const adminApiExtensions = gql`
    ${statusEnum}

    type ShipmentStatusHistory implements Node {
        id: ID!
        createdAt: DateTime!
        fromStatus: ShipmentStatus
        toStatus: ShipmentStatus!
        toStatusLabel: String!
        note: String
        createdBy: String
    }

    type ShipmentOrder implements Node {
        id: ID!
        createdAt: DateTime!
        updatedAt: DateTime!
        trackingCode: String!
        customerCode: String!
        customerName: String!
        customerPhone: String!
        deliveryAddress: String
        description: String
        packageCount: Int!
        weightKg: Float!
        shippingFee: Float!
        note: String
        status: ShipmentStatus!
        statusLabel: String!
        nextStatuses: [ShipmentStatus!]!
        history: [ShipmentStatusHistory!]!
    }

    type ShipmentOrderList implements PaginatedList {
        items: [ShipmentOrder!]!
        totalItems: Int!
    }

    type ShipmentStatusInfo {
        status: ShipmentStatus!
        label: String!
        count: Int!
        nextStatuses: [ShipmentStatus!]!
    }

    type ShipmentTransitionResult {
        trackingCode: String!
        success: Boolean!
        message: String
        shipment: ShipmentOrder
    }

    type ShipmentImportError {
        row: Int!
        trackingCode: String
        message: String!
    }

    type ShipmentImportResult {
        totalRows: Int!
        created: Int!
        updated: Int!
        unchanged: Int!
        failed: Int!
        errors: [ShipmentImportError!]!
    }

    input CreateShipmentOrderInput {
        trackingCode: String!
        customerCode: String
        customerName: String!
        customerPhone: String
        deliveryAddress: String
        description: String
        packageCount: Int
        weightKg: Float
        shippingFee: Float
        note: String
    }

    input UpdateShipmentOrderInput {
        id: ID!
        customerCode: String
        customerName: String
        customerPhone: String
        deliveryAddress: String
        description: String
        packageCount: Int
        weightKg: Float
        shippingFee: Float
        note: String
    }

    input TransitionShipmentsInput {
        ids: [ID!]
        trackingCodes: [String!]
        toStatus: ShipmentStatus!
        note: String
    }

    extend type Query {
        shipmentOrders(skip: Int, take: Int, search: String, status: ShipmentStatus): ShipmentOrderList!
        shipmentOrder(id: ID!): ShipmentOrder
        shipmentByTrackingCode(trackingCode: String!): ShipmentOrder
        "Thống kê số vận đơn theo trạng thái, kèm nhãn tiếng Việt và các bước chuyển hợp lệ"
        shipmentStatuses: [ShipmentStatusInfo!]!
        "File Excel mẫu, mã hoá base64"
        shipmentImportTemplate: String!
    }

    extend type Mutation {
        createShipmentOrder(input: CreateShipmentOrderInput!): ShipmentOrder!
        updateShipmentOrder(input: UpdateShipmentOrderInput!): ShipmentOrder!
        deleteShipmentOrders(ids: [ID!]!): Int!
        transitionShipments(input: TransitionShipmentsInput!): [ShipmentTransitionResult!]!
        "Nhập vận đơn từ file .xlsx mã hoá base64 (upsert theo mã vận đơn)"
        importShipments(fileBase64: String!): ShipmentImportResult!
    }
`;

export const shopApiExtensions = gql`
    ${statusEnum}

    type PublicShipmentEvent {
        status: ShipmentStatus!
        statusLabel: String!
        createdAt: DateTime!
    }

    "Thông tin tra cứu công khai — tên và số điện thoại đã được che bớt"
    type PublicShipmentTracking {
        trackingCode: String!
        status: ShipmentStatus!
        statusLabel: String!
        customerName: String!
        customerPhone: String!
        packageCount: Int!
        weightKg: Float!
        description: String
        createdAt: DateTime!
        updatedAt: DateTime!
        events: [PublicShipmentEvent!]!
    }

    extend type Query {
        trackShipment(trackingCode: String!): PublicShipmentTracking
    }
`;
