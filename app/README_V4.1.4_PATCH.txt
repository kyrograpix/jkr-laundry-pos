KYRO GRAPIX POS V4.1.4 - DEVELOPMENT SOURCE PATCH

This source bundle is based on the uploaded KYRO_GRAPIX_DEV_SOURCE.zip.

Changes:
- package.json version set to 4.1.4
- Sidebar "More Options" renamed to "Quotation"
- App route connected to QuotationPage
- Added src/pages/QuotationPage.tsx
- Added Dexie database version 6 with quotations and quotationItems tables
- Added isolated quotation styles to src/App.css

Database safety:
- Dexie schema versions 1-5 are retained.
- Version 6 adds only two new tables.
- Existing products, salesTransactions, saleItems, and profitLogs are retained.
- This patch does not include or modify any business database file.

Important implementation note:
- The uploaded source did not contain a customer table/service, so quotation customer name and contact number are entered manually.
- Converting an approved quotation creates one Sales History transaction with payment method "Pending" and amountPaid 0. It does not record payment.
- Build/runtime verification has not yet been performed in the user's development environment because node_modules and the complete runtime environment were not included in the uploaded source archive.

Apply only to the DEVELOPMENT folder first. Do not copy to production until npm.cmd run build and the quotation tests pass.
