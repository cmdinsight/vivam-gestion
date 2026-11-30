import { NextRequest, NextResponse } from "next/server";
import { fechaUTC, generarCobrosPrograma } from "@/lib/programas";

export const dynamic = "force-dynamic";

// Genera / recalcula las facturas semanales que ya corresponde emitir.
// body: { hasta?: "YYYY-MM-DD" } (por defecto, hoy).
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const body = await req.json().catch(() => ({}));
  const hasta = body.hasta ? fechaUTC(body.hasta) : new Date();
  const cobros = await generarCobrosPrograma(params.id, hasta);
  return NextResponse.json(cobros);
}
