import prisma from "@/lib/prisma";

export function findOrderById(id, options = {}) { return prisma.order.findUnique({ where: { id }, ...options }); }
export function updateOrder(id, data) { return prisma.order.update({ where: { id }, data }); }
export function runOrderTransaction(work) { return prisma.$transaction(work); }
