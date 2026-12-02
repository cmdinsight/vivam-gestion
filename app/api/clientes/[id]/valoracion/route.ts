import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { datosValoracion, medicamentosValidos } from "@/lib/valoracion";
import { mesDe, montoDeValoracion } from "@/lib/facturadores";
import { Prisma } from "@prisma/client";

export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const valoracion = await prisma.valoracionInicial.findUnique({
    where: { clienteId: params.id },
    include: {
      medicamentos: true,
      medico: { select: { id: true, nombre: true, cajaProfesional: true, firmaImagen: true } },
      cliente: { select: { nombrePaciente: true } },
    },
  });
  return NextResponse.json(valoracion);
}

// Crea o actualiza la valoración inicial de un cliente. El admin elige a qué
// médico atribuírsela (quien hizo la visita en la realidad), no tiene que ser
// quien está logueado — acá no hay sesión de profesional.
export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  const body = await req.json();
  if (!body.medicoId) {
    return NextResponse.json({ error: "Falta indicar qué médico hizo la valoración" }, { status: 400 });
  }

  const medicamentos = medicamentosValidos(body);
  const fecha = body.fecha ? new Date(body.fecha) : new Date();
  const data = {
    ...datosValoracion(body),
    medicoId: body.medicoId,
    fecha,
    mes: mesDe(fecha),
  };

  // "Valoración sin costo" (solo desde el panel admin): no se le liquida al
  // médico. Si ya existía, se cambia el monto solo cuando se tilda o destilda
  // la opción, y nunca sobre un mes ya liquidado para ese médico.
  const precio = await montoDeValoracion();
  const sinCosto = body.sinCosto === true;
  const montoLiquidado = sinCosto ? new Prisma.Decimal(0) : precio;
  const existente = await prisma.valoracionInicial.findUnique({
    where: { clienteId: params.id },
    select: { montoLiquidado: true, medicoId: true, mes: true },
  });
  let nuevoMonto: Prisma.Decimal | undefined;
  if (existente && typeof body.sinCosto === "boolean") {
    const eraCero = new Prisma.Decimal(existente.montoLiquidado).isZero();
    if (sinCosto && !eraCero) nuevoMonto = new Prisma.Decimal(0);
    if (!sinCosto && eraCero) nuevoMonto = precio;
  }
  if (nuevoMonto !== undefined) {
    const liquidada = await prisma.liquidacionFacturador.findUnique({
      where: { profesionalId_mes: { profesionalId: existente!.medicoId, mes: existente!.mes } },
    });
    if (liquidada) {
      return NextResponse.json(
        { error: `La liquidación de ${existente!.mes} de ese médico ya está procesada: no se puede cambiar si la valoración tiene costo.` },
        { status: 409 }
      );
    }
  }

  const valoracion = await prisma.$transaction(async (tx) => {
    const v = await tx.valoracionInicial.upsert({
      where: { clienteId: params.id },
      // montoLiquidado se fija en el `create`. Después solo cambia si se
      // tilda/destilda "sin costo" (nuevoMonto); un cambio del precio de
      // lista nunca lo recalcula.
      create: { clienteId: params.id, ...data, montoLiquidado },
      update: nuevoMonto !== undefined ? { ...data, montoLiquidado: nuevoMonto } : data,
    });
    await tx.medicamentoValoracion.deleteMany({ where: { valoracionId: v.id } });
    if (medicamentos.length > 0) {
      await tx.medicamentoValoracion.createMany({
        data: medicamentos.map((m) => ({ ...m, valoracionId: v.id })),
      });
    }
    return tx.valoracionInicial.findUniqueOrThrow({
      where: { id: v.id },
      include: { medicamentos: true, medico: { select: { id: true, nombre: true } } },
    });
  });

  return NextResponse.json(valoracion);
}
