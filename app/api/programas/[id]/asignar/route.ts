import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { mesLiquidado } from "@/lib/programas";

export const dynamic = "force-dynamic";

// Asigna (o quita, con trabajadorId vacío) un cuidador a todos los turnos
// PROGRAMADOS del programa que requieren cuidador. Con soloSinAsignar = true
// no pisa los que ya tienen otro cuidador. Saltea los turnos de meses ya
// liquidados (para el cuidador anterior o el nuevo) y los informa.
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const body = await req.json();
  const trabajadorId: string | null = body.trabajadorId || null;
  const turnos = await prisma.turnoServicio.findMany({
    where: {
      programaId: params.id,
      estado: "PROGRAMADO",
      requiereCuidador: true,
      ...(body.soloSinAsignar ? { trabajadorId: null } : {}),
    },
  });

  const ids: string[] = [];
  const salteados: string[] = [];
  for (const t of turnos) {
    if (t.trabajadorId === trabajadorId) continue;
    if ((await mesLiquidado(t.trabajadorId, t.mes)) || (await mesLiquidado(trabajadorId, t.mes))) {
      salteados.push(t.fecha.toISOString().slice(0, 10));
      continue;
    }
    ids.push(t.id);
  }
  if (ids.length > 0) {
    await prisma.turnoServicio.updateMany({ where: { id: { in: ids } }, data: { trabajadorId } });
  }
  return NextResponse.json({ asignados: ids.length, salteados });
}
