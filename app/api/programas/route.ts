import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { fechaUTC, resumenProgramas } from "@/lib/programas";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const clienteId = req.nextUrl.searchParams.get("clienteId") || undefined;
  return NextResponse.json(await resumenProgramas(clienteId ? { clienteId } : {}));
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  if (!body.clienteId || !body.nombre || !body.fechaInicio || !body.fechaFin) {
    return NextResponse.json({ error: "Faltan cliente, nombre o fechas" }, { status: 400 });
  }
  const fechaInicio = fechaUTC(body.fechaInicio);
  const fechaFin = fechaUTC(body.fechaFin);
  if (fechaFin < fechaInicio) {
    return NextResponse.json({ error: "La fecha de fin es anterior a la de inicio" }, { status: 400 });
  }
  const programa = await prisma.programaServicio.create({
    data: {
      clienteId: body.clienteId,
      nombre: body.nombre,
      cotizacion: body.cotizacion || null,
      fechaInicio,
      fechaFin,
      modoFacturacion: body.modoFacturacion === "ADELANTADO" ? "ADELANTADO" : "AL_CIERRE",
      domicilio: body.domicilio || null,
      lugarAtencion: body.lugarAtencion || null,
      contactoNombre: body.contactoNombre || null,
      contactoTelefono: body.contactoTelefono || null,
      contactoEmail: body.contactoEmail || null,
      indicaciones: body.indicaciones || null,
      notas: body.notas || null,
    },
  });
  return NextResponse.json(programa, { status: 201 });
}
