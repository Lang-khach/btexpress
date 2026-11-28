import {
    DefaultJobQueuePlugin,
    DefaultSchedulerPlugin,
    DefaultSearchPlugin,
    dummyPaymentHandler,
    LanguageCode,
    VendureConfig,
} from '@vendure/core';
import { AssetServerPlugin } from '@vendure/asset-server-plugin';
import { DashboardPlugin } from '@vendure/dashboard/plugin';
import { defaultEmailHandlers, EmailPlugin, FileBasedTemplateLoader } from '@vendure/email-plugin';
import { GraphiqlPlugin } from '@vendure/graphiql-plugin';
import 'dotenv/config';
import path from 'path';

import { getDbConnectionOptions } from './db-config';
import { ShipmentPlugin } from './plugins/shipment/shipment.plugin';

const IS_DEV = process.env.APP_ENV === 'dev';
// Railway (và các nền tảng khác) cấp PORT lúc chạy, nên PORT phải được ưu tiên.
const serverPort = +process.env.PORT || +process.env.VENDURE_SERVER_PORT || 3000;
// URL công khai của ứng dụng, ví dụ https://btexpress.up.railway.app
// Railway tự cấp RAILWAY_PUBLIC_DOMAIN khi service có domain.
const publicUrl =
    process.env.PUBLIC_URL ||
    (process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}` : undefined);

export const config: VendureConfig = {
    apiOptions: {
        port: serverPort,
        adminApiPath: 'admin-api',
        shopApiPath: 'shop-api',
        trustProxy: IS_DEV ? false : 1,
        cors: {
            origin: IS_DEV
                ? true
                : (process.env.CORS_ORIGINS?.split(',').map(o => o.trim()).filter(Boolean) ?? []),
            credentials: true,
        },
    },
    authOptions: {
        tokenMethod: ['bearer', 'cookie'],
        superadminCredentials: {
            identifier: process.env.SUPERADMIN_USERNAME || 'superadmin',
            password: process.env.SUPERADMIN_PASSWORD || 'superadmin',
        },
        cookieOptions: {
            secret: process.env.COOKIE_SECRET || 'dev-cookie-secret',
        },
    },
    defaultLanguageCode: LanguageCode.vi,
    dbConnectionOptions: getDbConnectionOptions(),
    paymentOptions: {
        paymentMethodHandlers: [dummyPaymentHandler],
    },
    customFields: {},
    plugins: [
        ...(IS_DEV ? [GraphiqlPlugin.init()] : []),
        AssetServerPlugin.init({
            route: 'assets',
            assetUploadDir: path.join(__dirname, '../static/assets'),
            assetUrlPrefix: IS_DEV || !publicUrl ? undefined : `${publicUrl}/assets/`,
        }),
        DefaultSchedulerPlugin.init(),
        DefaultJobQueuePlugin.init({ useDatabaseForBuffer: true }),
        DefaultSearchPlugin.init({ bufferUpdates: false, indexStockStatus: true }),
        EmailPlugin.init({
            ...(IS_DEV
                ? {
                      devMode: true,
                      outputPath: path.join(__dirname, '../static/email/test-emails'),
                      route: 'mailbox',
                  }
                : {
                      // Chưa cấu hình SMTP: email được ghi ra file thay vì gửi đi.
                      transport: {
                          type: 'file',
                          outputPath: path.join(__dirname, '../static/email/test-emails'),
                      },
                  }),
            handlers: defaultEmailHandlers,
            templateLoader: new FileBasedTemplateLoader(path.join(__dirname, '../static/email/templates')),
            globalTemplateVars: {
                fromAddress: '"BT Express" <noreply@btexpress.vn>',
                verifyEmailAddressUrl: `${publicUrl ?? 'http://localhost:3000'}/verify`,
                passwordResetUrl: `${publicUrl ?? 'http://localhost:3000'}/reset-password`,
                changeEmailAddressUrl: `${publicUrl ?? 'http://localhost:3000'}/verify-email`,
                adminPasswordResetUrl: `${publicUrl ?? `http://localhost:${serverPort}`}/dashboard/reset-password`,
            },
        }),
        ShipmentPlugin.init({
            trackingRateLimit: {
                maxRequests: +(process.env.TRACKING_RATE_LIMIT ?? 30),
                windowMs: 60_000,
            },
            seedDemoData: process.env.SEED_DEMO_DATA === 'true',
        }),
        DashboardPlugin.init({
            route: 'dashboard',
            appDir: IS_DEV
                ? path.join(__dirname, '../dist/dashboard')
                : path.join(__dirname, 'dashboard'),
        }),
    ],
};
