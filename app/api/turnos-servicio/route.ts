import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { currentMonth } from "@/lib/format";

export const dynamic = "force-dynamic";

// Turnos de programas por unidad de un mes, para los calendarios (general,
// del cliente y del cuidador). Excluye cancelados y reprogramados.
export async function GET(req: NextRequest) {
  const mes = req.nextUrl.searchParams.get("mes") || currentMonth();
  const clienteId = req.nextUrl.searchParams.get("clienteId") || undefined;
  const trabajadorId = req.nextUrl.searchParams.get("trabajadorId") || undefined;
  const turnos = await prisma.turnoServicio.findMany({
    where: {
      mes,
      trabajadorId,
      estado: { in: ["PROGRAMADO", "REALIZADO"] },
      programa: clienteId ? { clienteId } : undefined,
    },
    include: {
      servicio: { select: { nombre: true } },
      trabajador: { select: { id: true, nombre: true } },
      profesional: { select: { id: true, nombre: true } },
      programa: { select: { id: true, nombre: true, clienteId: true, cliente: { select: { nombrePaciente: true } } } },
    },
    orderBy: [{ fecha: "asc" }, { horaInicio: "asc" }],
  });
  return NextResponse.json(turnos);
}
