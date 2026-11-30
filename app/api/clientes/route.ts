import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { calcularPrecioCliente } from "@/lib/planes";

export const dynamic = "force-dynamic";

export async function GET() {
  const clientes = await prisma.cliente.findMany({ orderBy: { createdAt: "desc" } });
  return NextResponse.json(clientes);
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  // POR_UNIDAD (servicios por sesión/visita) no tiene plan ni precio mensual,
  // igual que POR_HORA: se factura por semana desde su ProgramaServicio.
  const porUnidad = body.facturacion === "POR_UNIDAD";
  const porHora = body.facturacion === "POR_HORA" || porUnidad;
  const precio = porHora ? 0 : (await calcularPrecioCliente(body.plan, body.modalidad)).precio;
  const cliente = await prisma.cliente.create({
    data: {
      nombrePaciente: body.nombrePaciente,
      familiaResponsable: body.familiaResponsable,
      contacto: body.contacto || null,
      zona: body.zona || null,
      facturacion: porUnidad ? "POR_UNIDAD" : porHora ? "POR_HORA" : "PLAN_MENSUAL",
      plan: porHora ? null : body.plan,
      fechaInicio: new Date(body.fechaInicio),
      modalidad: porHora ? null : body.modalidad,
      precioMensual: precio,
      estado: body.estado || "PROSPECTO",
      notas: body.notas || null,
    },
  });
  return NextResponse.json(cliente, { status: 201 });
}
