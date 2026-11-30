import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { fechaUTC, getProgramaDetalle } from "@/lib/programas";

export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const detalle = await getProgramaDetalle(params.id);
  if (!detalle) return NextResponse.json({ error: "No encontrado" }, { status: 404 });
  return NextResponse.json(detalle);
}

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  const body = await req.json();
  const programa = await prisma.programaServicio.update({
    where: { id: params.id },
    data: {
      nombre: body.nombre,
      cotizacion: body.cotizacion || null,
      fechaInicio: body.fechaInicio ? fechaUTC(body.fechaInicio) : undefined,
      fechaFin: body.fechaFin ? fechaUTC(body.fechaFin) : undefined,
      modoFacturacion: body.modoFacturacion,
      estado: body.estado,
      domicilio: body.domicilio || null,
      lugarAtencion: body.lugarAtencion || null,
      contactoNombre: body.contactoNombre || null,
      contactoTelefono: body.contactoTelefono || null,
      contactoEmail: body.contactoEmail || null,
      indicaciones: body.indicaciones || null,
      notas: body.notas || null,
    },
  });
  return NextResponse.json(programa);
}

// No se borra un programa que ya tiene facturas: se marca CANCELADO/FINALIZADO.
export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const cobros = await prisma.cobroSemanal.count({ where: { programaId: params.id } });
  if (cobros > 0) {
    return NextResponse.json(
      { error: "El programa ya tiene cobros semanales. Marcalo como finalizado o cancelado en vez de borrarlo." },
      { status: 409 }
    );
  }
  await prisma.programaServicio.delete({ where: { id: params.id } });
  return NextResponse.json({ ok: true });
}
