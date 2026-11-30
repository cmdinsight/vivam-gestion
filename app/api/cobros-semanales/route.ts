import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { currentMonth } from "@/lib/format";
import { generarCobrosPrograma } from "@/lib/programas";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const mes = req.nextUrl.searchParams.get("mes") || currentMonth();
  const cobros = await prisma.cobroSemanal.findMany({
    where: { mes },
    include: { programa: { include: { cliente: true } } },
    orderBy: [{ semanaInicio: "asc" }],
  });
  return NextResponse.json(cobros);
}

// Genera / recalcula los cobros semanales de todos los programas activos.
export async function POST() {
  const programas = await prisma.programaServicio.findMany({ where: { estado: "ACTIVO" }, select: { id: true } });
  for (const p of programas) await generarCobrosPrograma(p.id);
  return NextResponse.json({ ok: true, programas: programas.length });
}
