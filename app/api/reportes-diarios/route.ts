import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

const mesDe = (f: Date) => `${f.getUTCFullYear()}-${String(f.getUTCMonth() + 1).padStart(2, "0")}`;

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const clienteId = req.nextUrl.searchParams.get("clienteId") || undefined;
  const mes = req.nextUrl.searchParams.get("mes") || undefined;
  const reportes = await prisma.reporteDiario.findMany({
    where: { clienteId, mes },
    orderBy: { fecha: "desc" },
    include: { trabajador: { select: { id: true, nombre: true } } },
  });
  return NextResponse.json(reportes);
}

// Panel admin: crear o corregir el informe diario de un paciente (mismo
// registro que carga la cuidadora desde su portal: uno por
// paciente + cuidador + día; si ya existe, se actualiza).
export async function POST(req: NextRequest) {
  const body = await req.json();
  if (!body.clienteId || !body.trabajadorId || !body.fecha) {
    return NextResponse.json({ error: "Faltan paciente, cuidador o fecha" }, { status: 400 });
  }
  const fecha = new Date(String(body.fecha).slice(0, 10));
  const data = {
    estadoGeneral: body.estadoGeneral || null,
    animo: body.animo || null,
    alimentacion: body.alimentacion || null,
    medicacionAdministrada: body.medicacionAdministrada || null,
    movilidad: body.movilidad || null,
    higiene: body.higiene || null,
    observaciones: body.observaciones || null,
  };
  const reporte = await prisma.reporteDiario.upsert({
    where: {
      clienteId_trabajadorId_fecha: { clienteId: body.clienteId, trabajadorId: body.trabajadorId, fecha },
    },
    create: { clienteId: body.clienteId, trabajadorId: body.trabajadorId, fecha, mes: mesDe(fecha), ...data },
    update: data,
  });
  return NextResponse.json(reporte, { status: 201 });
}
