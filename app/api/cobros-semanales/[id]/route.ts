import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  const body = await req.json();
  const cobro = await prisma.cobroSemanal.update({
    where: { id: params.id },
    data: {
      estado: body.estado,
      montoCobrado: body.montoCobrado ?? null,
      fechaCobro: body.estado === "COBRADO" ? (body.fechaCobro ? new Date(body.fechaCobro) : new Date()) : null,
    },
  });
  return NextResponse.json(cobro);
}
