import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

// Un informe diario con lo necesario para el PDF: paciente, cuidador y quien
// firma por la dirección médica (el médico de la valoración inicial del
// paciente; si no tiene, el primer médico activo con firma cargada).
export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const reporte = await prisma.reporteDiario.findUnique({
    where: { id: params.id },
    include: {
      cliente: { select: { id: true, nombrePaciente: true } },
      trabajador: { select: { id: true, nombre: true } },
    },
  });
  if (!reporte) return NextResponse.json({ error: "No encontrado" }, { status: 404 });

  const sel = { nombre: true, cajaProfesional: true, firmaImagen: true } as const;
  const valoracion = await prisma.valoracionInicial.findUnique({
    where: { clienteId: reporte.clienteId },
    select: { medico: { select: sel } },
  });
  const medico =
    valoracion?.medico ??
    (await prisma.profesional.findFirst({
      where: { rol: "MEDICO", estado: "ACTIVO", firmaImagen: { not: null } },
      select: sel,
    }));

  return NextResponse.json({ ...reporte, medico });
}
