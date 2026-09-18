import prisma from './prisma';
import { publicProductWhere } from './publicProductVisibility';

export const productSelection = {
  id: true,
  name: true,
  price: true,
  mrp: true,
  images: true,
  category: true,
  type: true,
  description: true,
  isAvailable: true,
  store: { select: { id: true, name: true, username: true } },
  rating: { select: { rating: true } },
  createdAt: true,
};

export async function fetchProductsByCategory(slug, { page = 1, pageSize = 24 } = {}) {
  const skip = (page - 1) * pageSize;

  const rows = await prisma.product.findMany({
    where: { isAvailable: true, ...publicProductWhere },
    skip,
    take: pageSize,
    select: productSelection,
    orderBy: { createdAt: 'desc' },
  });

  // Normalize category slug for matching
  const norm = (s) => (s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return rows.filter((p) => (p.category ? norm(p.category) === slug : false));
}

const products = { fetchProductsByCategory };

export default products;
