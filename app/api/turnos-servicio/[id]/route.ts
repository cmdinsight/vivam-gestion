import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { calcularHoras } from "@/lib/turnos";
import { fechaUTC, mesUTC, mesLiquidado } from "@/lib/programas";
import { EstadoTurnoServicio } from "@prisma/client";

export const dynamic = "force-dynamic";

const ESTADOS: EstadoTurnoServicio[] = ["PROGRAMADO", "REALIZADO", "CANCELADO", "REPROGRAMADO"];

/**
 * Edita un turno de programa. Acciones:
 * - body.accion = "reprogramar" + nuevaFecha (+ horaInicio/horaFin opcionales):
 *   crea el turno nuevo (mismo servicio, precio congelado, cuidador e
 *   indicaciones) y marca este como REPROGRAMADO apuntando al nuevo.
 * - si no: actualiza estado / horario / cuidador / profesional / textos.
 */
export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  const body = await req.json();
  const turno = await prisma.turnoServicio.findUnique({
    where: { id: params.id },
    include: { programa: true },
  });
  if (!turno) return NextResponse.json({ error: "Turno no encontrado" }, { status: 404 });

  if (await mesLiquidado(turno.trabajadorId, turno.mes)) {
    return NextResponse.json(
      { error: `El mes ${turno.mes} ya fue liquidado para el cuidador de este turno; no se puede modificar.` },
      { status: 409 }
    );
  }

  if (body.accion === "reprogramar") {
    if (!body.nuevaFecha) return NextResponse.json({ error: "Falta la nueva fecha" }, { status: 400 });
    if (turno.estado === "REPROGRAMADO" || turno.estado === "REALIZADO") {
      return NextResponse.json({ error: "Solo se reprograma un turno programado o cancelado." }, { status: 400 });
    }
    const fecha = fechaUTC(body.nuevaFecha);
    if (fecha < turno.programa.fechaInicio || fecha > turno.programa.fechaFin) {
      return NextResponse.json({ error: "La nueva fecha queda fuera del programa." }, { status: 400 });
    }
    const horaInicio = body.horaInicio || turno.horaInicio;
    const horaFin = body.horaFin || turno.horaFin;
    const resultado = await prisma.$transaction(async (tx) => {
      const nuevo = await tx.turnoServicio.create({
        data: {
          programaId: turno.programaId,
          servicioId: turno.servicioId,
          fecha,
          mes: mesUTC(fecha),
          horaInicio,
          horaFin,
          horas: calcularHoras(horaInicio, horaFin),
          precioSinIva: turno.precioSinIva,
          aplicaIva: turno.aplicaIva,
          requiereCuidador: turno.requiereCuidador,
          trabajadorId: turno.trabajadorId,
          profesionalId: turno.profesionalId,
          costoProfesional: turno.costoProfesional,
          indicaciones: turno.indicaciones,
          notas: `Reprogramado desde el ${turno.fecha.toISOString().slice(0, 10)}.`,
        },
      });
      await tx.turnoServicio.update({
        where: { id: turno.id },
        data: { estado: "REPROGRAMADO", reprogramadoAId: nuevo.id, motivo: body.motivo || turno.motivo },
      });
      return nuevo;
    });
    return NextResponse.json(resultado);
  }

  if (body.estado !== undefined && !ESTADOS.includes(body.estado)) {
    return NextResponse.json({ error: "Estado inválido" }, { status: 400 });
  }
  if (body.estado === "REPROGRAMADO") {
    return NextResponse.json({ error: "Para reprogramar usá la acción Reprogramar (pide la nueva fecha)." }, { status: 400 });
  }

  const trabajadorId = body.trabajadorId !== undefined ? body.trabajadorId || null : turno.trabajadorId;
  if (trabajadorId !== turno.trabajadorId && (await mesLiquidado(trabajadorId, turno.mes))) {
    return NextResponse.json({ error: `El mes ${turno.mes} ya fue liquidado para ese cuidador.` }, { status: 409 });
  }

  const horaInicio = body.horaInicio || turno.horaInicio;
  const horaFin = body.horaFin || turno.horaFin;
  const actualizado = await prisma.turnoServicio.update({
    where: { id: turno.id },
    data: {
      estado: body.estado,
      horaInicio,
      horaFin,
      horas: calcularHoras(horaInicio, horaFin),
      trabajadorId,
      profesionalId: body.profesionalId !== undefined ? body.profesionalId || null : undefined,
      requiereCuidador: body.requiereCuidador,
      costoProfesional: body.costoProfesional !== undefined ? body.costoProfesional : undefined,
      motivo: body.motivo !== undefined ? body.motivo || null : undefined,
      indicaciones: body.indicaciones !== undefined ? body.indicaciones || null : undefined,
      notas: body.notas !== undefined ? body.notas || null : undefined,
    },
  });
  return NextResponse.json(actualizado);
}

// Solo se borra un turno cargado por error que nunca se facturó; si no, se cancela.
export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const turno = await prisma.turnoServicio.findUnique({ where: { id: params.id } });
  if (!turno) return NextResponse.json({ ok: true });
  if (turno.cobroSemanalId || turno.estado !== "PROGRAMADO") {
    return NextResponse.json(
      { error: "Este turno ya tiene historia (facturado o marcado). Cancelalo en vez de borrarlo." },
      { status: 409 }
    );
  }
  await prisma.turnoServicio.delete({ where: { id: params.id } });
  return NextResponse.json({ ok: true });
}
