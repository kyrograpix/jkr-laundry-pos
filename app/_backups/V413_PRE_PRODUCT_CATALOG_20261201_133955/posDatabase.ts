
import Dexie, { type Table } from 'dexie'

export interface Product {
  id?: number
  name: string
  category: string
  sellingPrice: number
  stockTracking: boolean
  isActive: boolean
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

  // Actual Sales reference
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

class PosDatabase extends Dexie {
  products!: Table<Product, number>
  profitLogs!: Table<ProfitLog, number>
  salesTransactions!: Table<SalesTransaction, number>
  saleItems!: Table<SaleItem, number>

  constructor() {
    super('KyroGrapixPOSV4')

    // VERSION 1 - Original Products Database
    this.version(1).stores({
      products: '++id, name, category, type, isActive',
    })

    // VERSION 2 - Removed Type and Cost Price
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

    // VERSION 3 - Added Profit Logs
    this.version(3).stores({
      products: '++id, name, category, isActive',
      profitLogs: '++id, date, productName, category, createdAt',
    })

    // VERSION 4 - Added Sales Transactions and Sale Items
    this.version(4).stores({
      products: '++id, name, category, isActive',
      profitLogs: '++id, date, productName, category, createdAt',
      salesTransactions:
        '++id, &receiptNumber, date, customerName, createdAt',
      saleItems:
        '++id, transactionId, productId, productName',
    })

        // VERSION 5 - Sales Profit Analyzer
    this.version(5).stores({
      products: '++id, name, category, isActive',
      profitLogs:
        '++id, date, productName, category, createdAt, source, &[transactionId+saleItemId]',
      salesTransactions:
        '++id, &receiptNumber, date, customerName, createdAt',
      saleItems:
        '++id, transactionId, productId, productName',
    })
  }
}

export const db = new PosDatabase()
