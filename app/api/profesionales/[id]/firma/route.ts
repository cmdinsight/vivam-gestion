import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

// Firma del profesional para los documentos. Solo panel admin (el middleware
// no deja entrar a /api/profesionales desde el portal).
const MAX_BYTES = 400_000;

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const p = await prisma.profesional.findUnique({
    where: { id: params.id },
    select: { firmaImagen: true, cajaProfesional: true, nombre: true },
  });
  if (!p) return NextResponse.json({ error: "No encontrado" }, { status: 404 });
  return NextResponse.json(p);
}

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  const { firmaImagen } = await req.json();
  if (typeof firmaImagen !== "string" || !/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(firmaImagen)) {
    return NextResponse.json({ error: "La firma tiene que ser una imagen PNG o JPG." }, { status: 400 });
  }
  if (firmaImagen.length > MAX_BYTES) {
    return NextResponse.json({ error: "La imagen de la firma es demasiado grande." }, { status: 400 });
  }
  await prisma.profesional.update({ where: { id: params.id }, data: { firmaImagen } });
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  await prisma.profesional.update({ where: { id: params.id }, data: { firmaImagen: null } });
  return NextResponse.json({ ok: true });
}
