import Dexie, { type Table } from 'dexie'

export interface Product {
  id?: number
  name: string
  category: string
  sellingPrice: number
  stockTracking: boolean
  inventoryItemId?: number
  inventoryDeductionQty?: number
  isActive: boolean
  image?: string
  createdAt: string
  updatedAt: string
}

export interface ProfitLog {
  id?: number
  date: string
  productName: string
  quantity: number
  amountPaid: number
  materialCost: number
  laborCost: number
  otherCost: number
  netProfit: number
  notes: string
  createdAt: string
  transactionId?: number
  saleItemId?: number
  source?: 'sales-history' | 'manual'
}

export interface SalesTransaction {
  id?: number
  receiptNumber: string
  date: string
  customerName: string
  contactNumber: string
  paymentMethod: string
  receivedBy: string
  subtotal: number
  discount: number
  total: number
  amountPaid: number
  change: number
  createdAt: string
  isVoided?: boolean
  voidedAt?: string
  voidReason?: string
  voidedBy?: string
}

export interface SalesVoidAudit {
  id?: number
  transactionId: number
  receiptNumber: string
  customerName: string
  total: number
  transactionDate: string
  voidedAt: string
  reason: string
  authorizedBy: string
}

export interface AppSetting {
  key: string
  value: string
  updatedAt: string
}

export type QuotationStatus =
  | 'Draft'
  | 'Sent'
  | 'Approved'
  | 'Rejected'
  | 'Expired'

export interface Quotation {
  id?: number
  quotationNumber: string
  date: string
  validUntil: string
  customerName: string
  contactNumber: string
  subtotal: number
  discount: number
  total: number
  status: QuotationStatus
  terms: string
  notes: string
  convertedTransactionId?: number
  createdAt: string
  updatedAt: string
}

export interface QuotationItem {
  id?: number
  quotationId: number
  productId?: number
  productName: string
  category: string
  quantity: number
  unitPrice: number
  lineTotal: number
}

export interface SaleItem {
  id?: number
  transactionId: number
  productId: number
  productName: string
  category: string
  sellingPrice: number
  quantity: number
  lineTotal: number
}

export type OrderStatus =
  'Pending' | 'Washing' | 'Drying' | 'Folding' | 'Ready for Pickup' | 'Claimed' | 'Completed' | 'Cancelled'
  | 'Layout'
  | 'Wash & Fold'
  | 'Ready for Pickup'
  | 'Completed'
  | 'Cancelled'

export interface JobOrder {
  id?: number
  orderNumber: string
  date: string
  customerName: string
  contactNumber: string
  serviceProduct: string
  productId?: number
  quantity: number
  unitPrice: number
  specifications: string
  deadline: string
  status: OrderStatus
  totalAmount: number
  downpayment: number
  balance: number
  convertedTransactionId?: number
  createdAt: string
  updatedAt: string
}

export interface InventoryItem {
  id?: number
  name: string
  category: string
  unit: string
  currentStock: number
  warningThreshold: number
  unitCost: number
  supplierNote: string
  createdAt: string
  updatedAt: string
}

class PosDatabase extends Dexie {
  products!: Table<Product, number>
  profitLogs!: Table<ProfitLog, number>
  salesTransactions!: Table<SalesTransaction, number>
  saleItems!: Table<SaleItem, number>
  quotations!: Table<Quotation, number>
  QuotationItems!: Table<QuotationItem, number>
  salesVoidAudits!: Table<SalesVoidAudit, number>
  appSettings!: Table<AppSetting, string>
  orders!: Table<JobOrder, number>
  inventoryItems!: Table<InventoryItem, number>

  constructor() {
    super('KyroGrapixPOSV4')

    this.version(1).stores({
      products: '++id, name, category, type, isActive',
    })

    this.version(2)
      .stores({
        products: '++id, name, category, isActive',
      })
      .upgrade(async (transaction) => {
        await transaction.table('products').toCollection().modify(
          (product) => {
            const legacyProduct = product as Product & {
              type?: string
              costPrice?: number
            }
            delete legacyProduct.type
            delete legacyProduct.costPrice
          }
        )
      })

    this.version(3).stores({
      products: '++id, name, category, isActive',
      profitLogs: '++id, date, productName, category, createdAt',
    })

    this.version(4).stores({
      products: '++id, name, category, isActive',
      profitLogs: '++id, date, productName, category, createdAt',
      salesTransactions:
        '++id, &receiptNumber, date, customerName, createdAt',
      saleItems: '++id, transactionId, productId, productName',
    })

    this.version(5).stores({
      products: '++id, name, category, isActive',
      profitLogs:
        '++id, date, productName, category, createdAt, source, &[transactionId+saleItemId]',
      salesTransactions:
        '++id, &receiptNumber, date, customerName, createdAt',
      saleItems: '++id, transactionId, productId, productName',
    })

    this.version(6).stores({
      products: '++id, name, category, isActive',
      profitLogs:
        '++id, date, productName, category, createdAt, source, &[transactionId+saleItemId]',
      salesTransactions:
        '++id, &receiptNumber, date, customerName, createdAt',
      saleItems: '++id, transactionId, productId, productName',
      quotations:
        '++id, &quotationNumber, date, customerName, status, createdAt, convertedTransactionId',
      QuotationItems: '++id, quotationId, productId, productName',
    })

    this.version(7).stores({
      products: '++id, name, category, isActive',
      profitLogs:
        '++id, date, productName, category, createdAt, source, &[transactionId+saleItemId]',
      salesTransactions:
        '++id, &receiptNumber, date, customerName, createdAt',
      saleItems: '++id, transactionId, productId, productName',
      quotations:
        '++id, &quotationNumber, date, customerName, status, createdAt, convertedTransactionId',
      QuotationItems: '++id, quotationId, productId, productName',
      salesVoidAudits:
        '++id, transactionId, receiptNumber, voidedAt',
      appSettings: '&key',
    })

    // VERSION 8 - Order Management (Job Orders)
    // Existing business tables and records are preserved.
    this.version(8).stores({
      products: '++id, name, category, isActive',
      profitLogs:
        '++id, date, productName, category, createdAt, source, &[transactionId+saleItemId]',
      salesTransactions:
        '++id, &receiptNumber, date, customerName, createdAt',
      saleItems: '++id, transactionId, productId, productName',
      quotations:
        '++id, &quotationNumber, date, customerName, status, createdAt, convertedTransactionId',
      QuotationItems: '++id, quotationId, productId, productName',
      salesVoidAudits:
        '++id, transactionId, receiptNumber, voidedAt',
      appSettings: '&key',
      orders:
        '++id, &orderNumber, date, customerName, deadline, status, createdAt, convertedTransactionId',
    })

    // VERSION 9 - Raw Materials & Consumables Inventory
    this.version(9).stores({
      products: '++id, name, category, isActive',
      profitLogs:
        '++id, date, productName, category, createdAt, source, &[transactionId+saleItemId]',
      salesTransactions:
        '++id, &receiptNumber, date, customerName, createdAt',
      saleItems: '++id, transactionId, productId, productName',
      quotations:
        '++id, &quotationNumber, date, customerName, status, createdAt, convertedTransactionId',
      QuotationItems: '++id, quotationId, productId, productName',
      salesVoidAudits:
        '++id, transactionId, receiptNumber, voidedAt',
      appSettings: '&key',
      orders:
        '++id, &orderNumber, date, customerName, deadline, status, createdAt, convertedTransactionId',
      inventoryItems: '++id, name, category, createdAt, updatedAt',
    })
  }
}

export const db = new PosDatabase()
