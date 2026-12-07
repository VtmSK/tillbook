// Database rows -> API objects. Staff never receive cost prices, margins or stock cost.
function roundMoney(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

function mapCompany(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    vatNumber: row.vat_number || '',
    address: row.address || '',
    city: row.city || '',
    contactPerson: row.contact_person || '',
    phone: row.phone || '',
    email: row.email || '',
    discount: Number(row.discount || 0),
    createdAt: row.created_at,
  };
}

function mapProduct(row) {
  if (!row) return null;
  const price = Number(row.price || 0);
  const costPrice = row.cost_price == null ? null : Number(row.cost_price);
  const quantity = Number(row.quantity || 0);
  const markup = row.profit_percent == null
    ? (costPrice > 0 ? roundMoney(((price - costPrice) / costPrice) * 100) : null)
    : Number(row.profit_percent);
  return {
    id: row.id,
    name: row.name,
    description: row.description || '',
    categoryId: row.category_id,
    categoryName: row.category_name || '',
    price,
    costPrice,
    profitPercent: markup,
    profitPerUnit: costPrice == null ? null : roundMoney(price - costPrice),
    quantity,
    unit: row.unit || 'pcs',
    minQuantity: Number(row.min_quantity || 0),
    stockCostValue: costPrice == null ? null : roundMoney(costPrice * quantity),
    stockSellValue: roundMoney(price * quantity),
    createdAt: row.created_at,
  };
}

function mapProductForViewer(row, owner) {
  const product = mapProduct(row);
  if (!product || owner) return product;
  return {
    id: product.id,
    name: product.name,
    description: product.description,
    categoryId: product.categoryId,
    categoryName: product.categoryName,
    price: product.price,
    quantity: product.quantity,
    unit: product.unit,
    minQuantity: product.minQuantity,
    createdAt: product.createdAt,
  };
}

function mapCategory(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    description: row.description || '',
    createdAt: row.created_at,
  };
}

function mapOrder(row, items = []) {
  if (!row) return null;
  return {
    id: row.id,
    customerName: row.customer_name,
    companyId: row.company_id,
    companyName: row.company_name || '',
    status: row.status,
    subtotal: Number(row.subtotal || 0),
    discountPercent: Number(row.discount_percent || 0),
    discountAmount: Number(row.discount_amount || 0),
    vatIncluded: Boolean(row.vat_included),
    vatRate: Number(row.vat_rate ?? 20),
    vatAmount: Number(row.vat_amount || 0),
    totalAmount: Number(row.total_amount || 0),
    vatNumber: row.vat_number || '',
    address: row.address || '',
    city: row.city || '',
    contactPerson: row.contact_person || '',
    phone: row.phone || '',
    email: row.email || '',
    notes: row.notes || '',
    createdByName: row.created_by_name || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at || null,
    items: items.map((item) => ({
      id: item.id,
      productId: item.product_id,
      name: item.name,
      unit: item.unit || '',
      quantity: Number(item.quantity || 0),
      price: Number(item.price || 0),
      costAtSale: item.cost_at_sale == null ? null : Number(item.cost_at_sale),
    })),
  };
}

function mapOrderForViewer(order, owner) {
  if (!order || owner) return order;
  return {
    ...order,
    items: order.items.map(({ costAtSale, ...item }) => item),
  };
}

module.exports = {
  roundMoney,
  mapCompany,
  mapProduct,
  mapProductForViewer,
  mapCategory,
  mapOrder,
  mapOrderForViewer,
};
