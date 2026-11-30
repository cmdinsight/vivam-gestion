import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { calcularHoras } from "@/lib/turnos";
import { fechaUTC, mesUTC, mesLiquidado } from "@/lib/programas";
import { Prisma } from "@prisma/client";

export const dynamic = "force-dynamic";

// Alta en lote: un mismo servicio y horario para varias fechas concretas.
// body: { servicioId, fechas: ["YYYY-MM-DD", …], horaInicio, horaFin,
//         trabajadorId?, profesionalId?, requiereCuidador?, costoProfesional?,
//         indicaciones?, notas? }
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const body = await req.json();
  const fechas: string[] = Array.isArray(body.fechas) ? body.fechas.filter(Boolean) : [];
  if (!body.servicioId || fechas.length === 0 || !body.horaInicio || !body.horaFin) {
    return NextResponse.json({ error: "Faltan servicio, fechas u horario" }, { status: 400 });
  }

  const [programa, servicio] = await Promise.all([
    prisma.programaServicio.findUnique({ where: { id: params.id } }),
    prisma.extraServicio.findUnique({ where: { id: body.servicioId } }),
  ]);
  if (!programa) return NextResponse.json({ error: "Programa no encontrado" }, { status: 404 });
  if (!servicio) return NextResponse.json({ error: "Servicio no encontrado" }, { status: 404 });

  const fuera = fechas.filter((f) => {
    const d = fechaUTC(f);
    return d < programa.fechaInicio || d > programa.fechaFin;
  });
  if (fuera.length > 0) {
    return NextResponse.json(
      { error: `Fechas fuera del programa (${fuera.join(", ")}). Ampliá las fechas del programa primero.` },
      { status: 400 }
    );
  }

  const trabajadorId = body.trabajadorId || null;
  for (const f of fechas) {
    if (await mesLiquidado(trabajadorId, mesUTC(fechaUTC(f)))) {
      return NextResponse.json(
        { error: `El mes ${mesUTC(fechaUTC(f))} ya fue liquidado para ese cuidador.` },
        { status: 409 }
      );
    }
  }

  const horas = calcularHoras(body.horaInicio, body.horaFin);
  const data: Prisma.TurnoServicioCreateManyInput[] = fechas.map((f) => {
    const fecha = fechaUTC(f);
    return {
      programaId: programa.id,
      servicioId: servicio.id,
      fecha,
      mes: mesUTC(fecha),
      horaInicio: body.horaInicio,
      horaFin: body.horaFin,
      horas,
      precioSinIva: servicio.precioSinIva,
      aplicaIva: servicio.aplicaIva,
      requiereCuidador: body.requiereCuidador ?? true,
      trabajadorId,
      profesionalId: body.profesionalId || null,
      costoProfesional: body.costoProfesional ?? null,
      // Si no se indica nada, hereda la indicación general del programa.
      indicaciones: body.indicaciones ?? programa.indicaciones ?? null,
      notas: body.notas || null,
    };
  });
  const res = await prisma.turnoServicio.createMany({ data });
  return NextResponse.json({ creados: res.count }, { status: 201 });
}
