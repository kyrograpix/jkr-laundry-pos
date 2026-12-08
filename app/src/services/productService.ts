
import { db, type Product } from '../database/posDatabase'

export async function getProducts(): Promise<Product[]> {
  return db.products.orderBy('name').toArray()
}

export async function addProduct(
  product: Omit<Product, 'id'>
): Promise<number> {
  return db.products.add(product)
}

export async function updateProduct(
  id: number,
  changes: Partial<Product>
): Promise<void> {
  await db.products.update(id, {
    ...changes,
    updatedAt: new Date().toISOString(),
  })
}

export async function deleteProduct(id: number): Promise<void> {
  await db.products.delete(id)
}
