import { NextRequest, NextResponse } from "next/server";
import { currentMonth } from "@/lib/format";
import { proyeccionMes } from "@/lib/programas";

export const dynamic = "force-dynamic";

// Lo que se va a cobrar por programas por unidad en el mes, semana a semana.
export async function GET(req: NextRequest) {
  const mes = req.nextUrl.searchParams.get("mes") || currentMonth();
  return NextResponse.json(await proyeccionMes(mes));
}
