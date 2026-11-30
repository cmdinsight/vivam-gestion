import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  // Liquidación del mes pasado: el listado muestra si ya se pagó ese sueldo.
  const d = new Date();
  const p = new Date(d.getFullYear(), d.getMonth() - 1, 1);
  const mesPasado = `${p.getFullYear()}-${String(p.getMonth() + 1).padStart(2, "0")}`;
  const trabajadores = await prisma.trabajador.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      acceso: { select: { usuario: true } },
      liquidaciones: { where: { mes: mesPasado }, select: { mes: true, pagado: true, fechaPago: true } },
    },
  });
  return NextResponse.json(trabajadores);
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const trabajador = await prisma.trabajador.create({
    data: {
      nombre: body.nombre,
      contacto: body.contacto || null,
      fechaIngreso: new Date(body.fechaIngreso),
      categoriaLaboral: body.categoriaLaboral || null,
      tipoTarifa: body.tipoTarifa,
      tarifa: body.tarifa,
      cuentaBancaria: body.cuentaBancaria || null,
      diasLicenciaAnualesOverride: body.diasLicenciaAnualesOverride || null,
      estado: body.estado || "ACTIVO",
      notas: body.notas || null,
    },
  });
  return NextResponse.json(trabajador, { status: 201 });
}
