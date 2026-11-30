import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { procesarMes } from "@/lib/payroll";

export const dynamic = "force-dynamic";

/**
 * Registra (o deshace) el pago del sueldo de un mes a un cuidador.
 * body: { trabajadorId, mes, monto?, fechaPago?, deshacer? }
 * Si el mes todavía no estaba procesado, lo procesa primero (procesarMes es
 * idempotente): no se puede pagar un sueldo cuyo cálculo sigue abierto.
 */
export async function POST(req: NextRequest) {
  const body = await req.json();
  const { trabajadorId, mes } = body;
  if (!trabajadorId || !mes) {
    return NextResponse.json({ error: "Falta trabajadorId o mes" }, { status: 400 });
  }

  if (body.deshacer) {
    const liq = await prisma.liquidacionMensual.findUnique({ where: { trabajadorId_mes: { trabajadorId, mes } } });
    if (!liq) return NextResponse.json({ error: "Ese mes no está procesado" }, { status: 404 });
    const out = await prisma.liquidacionMensual.update({
      where: { id: liq.id },
      data: { pagado: false, fechaPago: null, montoPagado: null },
    });
    return NextResponse.json(out);
  }

  const liq = await procesarMes(trabajadorId, mes);
  const monto = body.monto != null && body.monto !== "" ? Number(body.monto) : Number(liq.sueldoNominal);
  if (!(monto >= 0)) return NextResponse.json({ error: "Monto inválido" }, { status: 400 });
  const out = await prisma.liquidacionMensual.update({
    where: { id: liq.id },
    data: {
      pagado: true,
      montoPagado: monto,
      fechaPago: body.fechaPago ? new Date(body.fechaPago) : new Date(),
    },
  });
  return NextResponse.json(out);
}
