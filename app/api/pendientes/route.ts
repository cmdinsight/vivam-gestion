import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { lunesDe, sumarDias, isoDia } from "@/lib/programas";

export const dynamic = "force-dynamic";

type Pendiente = {
  tipo: string;
  prioridad: "alta" | "media";
  titulo: string;
  detalle?: string;
  href: string;
  accion: string;
};

const ddmm = (d: Date) => `${isoDia(d).slice(8, 10)}/${isoDia(d).slice(5, 7)}`;
const pesos = (n: unknown) => `$${Number(n).toLocaleString("es-UY", { maximumFractionDigits: 0 })}`;

/**
 * Lista de "Para hacer" del Panel: cosas que hay que marcar, facturar,
 * cobrar o pagar, cada una con el enlace a donde se resuelve.
 */
export async function GET() {
  const ahora = new Date();
  const hoy = new Date(Date.UTC(ahora.getFullYear(), ahora.getMonth(), ahora.getDate()));
  const pendientes: Pendiente[] = [];
  const plural = (n: number, s: string, p = s + "s") => `${n} ${n === 1 ? s : p}`;

  // 1. Turnos de programas ya pasados que siguen "Programado".
  const sinMarcar = await prisma.turnoServicio.groupBy({
    by: ["programaId"],
    where: { estado: "PROGRAMADO", fecha: { lt: hoy } },
    _count: true,
  });
  // 2. Turnos de los próximos 14 días sin cuidador.
  const sinCuidador = await prisma.turnoServicio.groupBy({
    by: ["programaId"],
    where: {
      estado: "PROGRAMADO",
      requiereCuidador: true,
      trabajadorId: null,
      fecha: { gte: hoy, lt: sumarDias(hoy, 14) },
    },
    _count: true,
  });
  // 3. Turnos que ya corresponde facturar y no están en ninguna factura:
  //    al cierre = realizados de semanas terminadas; por adelantado =
  //    programados o realizados hasta la semana que viene.
  const sinFacturar = await prisma.turnoServicio.findMany({
    where: {
      cobroSemanalId: null,
      OR: [
        { estado: "REALIZADO", fecha: { lt: lunesDe(hoy) }, programa: { modoFacturacion: "AL_CIERRE" } },
        {
          estado: { in: ["PROGRAMADO", "REALIZADO"] },
          fecha: { lt: sumarDias(lunesDe(hoy), 14) },
          programa: { modoFacturacion: "ADELANTADO" },
        },
      ],
    },
    select: { programaId: true, fecha: true },
  });

  const idsProgramas = Array.from(
    new Set([...sinMarcar.map((x) => x.programaId), ...sinCuidador.map((x) => x.programaId), ...sinFacturar.map((t) => t.programaId)])
  );
  const programas = await prisma.programaServicio.findMany({
    where: { id: { in: idsProgramas } },
    include: { cliente: { select: { nombrePaciente: true } } },
  });
  const nombre = (id: string) => programas.find((p) => p.id === id)?.cliente.nombrePaciente ?? "Programa";

  for (const x of sinMarcar) {
    pendientes.push({
      tipo: "turnosSinMarcar",
      prioridad: "alta",
      titulo: `${nombre(x.programaId)}: ${plural(x._count, "turno pasado", "turnos pasados")} sin marcar`,
      detalle: "Marcalos como realizados o cancelados: solo lo realizado se factura y se le paga al cuidador.",
      href: `/programas/${x.programaId}#turnos`,
      accion: "Marcar turnos",
    });
  }

  const semanasPorPrograma = new Map<string, Set<string>>();
  for (const t of sinFacturar) {
    const set = semanasPorPrograma.get(t.programaId) ?? new Set<string>();
    set.add(isoDia(lunesDe(t.fecha)));
    semanasPorPrograma.set(t.programaId, set);
  }
  for (const [programaId, semanas] of Array.from(semanasPorPrograma.entries())) {
    const lista = Array.from(semanas).sort().map((s) => `${s.slice(8, 10)}/${s.slice(5, 7)}`);
    pendientes.push({
      tipo: "semanasSinFacturar",
      prioridad: "alta",
      titulo: `${nombre(programaId)}: ${plural(semanas.size, "semana")} para facturar`,
      detalle: `Semana del ${lista.join(", ")}.`,
      href: `/programas/${programaId}#facturacion`,
      accion: "Generar factura",
    });
  }

  for (const x of sinCuidador) {
    pendientes.push({
      tipo: "turnosSinCuidador",
      prioridad: "media",
      titulo: `${nombre(x.programaId)}: ${plural(x._count, "turno")} de los próximos 14 días sin cuidador`,
      href: `/programas/${x.programaId}#turnos`,
      accion: "Asignar cuidador",
    });
  }

  // 4. Facturas semanales emitidas sin cobrar.
  const semanalesPendientes = await prisma.cobroSemanal.findMany({
    where: { estado: { in: ["PENDIENTE", "ATRASADO"] }, total: { gt: 0 } },
    include: { programa: { include: { cliente: { select: { nombrePaciente: true } } } } },
    orderBy: { semanaInicio: "asc" },
  });
  for (const c of semanalesPendientes) {
    pendientes.push({
      tipo: "cobroSemanal",
      prioridad: c.estado === "ATRASADO" ? "alta" : "media",
      titulo: `${c.programa.cliente.nombrePaciente}: cobrar semana del ${ddmm(c.semanaInicio)} — ${pesos(c.total)}`,
      detalle: c.estado === "ATRASADO" ? "Marcado como atrasado." : undefined,
      href: `/programas/${c.programaId}#facturacion`,
      accion: "Marcar cobrado",
    });
  }

  // 5. Cobros mensuales vencidos sin cobrar.
  const vencidos = await prisma.cobro.findMany({
    where: { estado: { not: "COBRADO" }, fechaVencimiento: { lt: hoy } },
    include: { cliente: { select: { nombrePaciente: true } } },
  });
  for (const c of vencidos) {
    pendientes.push({
      tipo: "cobroMensual",
      prioridad: "alta",
      titulo: `${c.cliente.nombrePaciente}: cobro de ${c.mes} vencido — ${pesos(c.montoEsperado)}`,
      href: `/cobros`,
      accion: "Ir a Cobros",
    });
  }

  // 6. Sueldos de los dos meses anteriores sin marcar como pagados
  //    (cuidadores con horas trabajadas ese mes, o con sueldo mensual fijo).
  const mesesAnteriores = [1, 2].map((n) => {
    const f = new Date(ahora.getFullYear(), ahora.getMonth() - n, 1);
    return {
      mes: `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, "0")}`,
      label: f.toLocaleDateString("es-UY", { month: "long", year: "numeric" }),
    };
  });
  const trabajadores = await prisma.trabajador.findMany({
    where: { estado: "ACTIVO" },
    include: { liquidaciones: { where: { mes: { in: mesesAnteriores.map((m) => m.mes) } } } },
  });
  for (const t of trabajadores) {
    for (const { mes, label } of mesesAnteriores) {
      if (t.liquidaciones.find((l) => l.mes === mes)?.pagado) continue;
      if (t.tipoTarifa === "HORA") {
        const [fijos, programa] = await Promise.all([
          prisma.turno.count({ where: { trabajadorId: t.id, mes, estado: { not: "NO_TRABAJADO" } } }),
          prisma.turnoServicio.count({ where: { trabajadorId: t.id, mes, estado: "REALIZADO" } }),
        ]);
        if (fijos + programa === 0) continue;
      } else if (t.fechaIngreso > new Date(`${mes}-28`)) {
        continue; // todavía no trabajaba ese mes
      }
      pendientes.push({
        tipo: "sueldo",
        prioridad: "media",
        titulo: `${t.nombre}: sueldo de ${label} sin marcar como pagado`,
        href: `/trabajadores/${t.id}?mes=${mes}#sueldo`,
        accion: "Pagar sueldo",
      });
    }
  }
  const mesPasado = mesesAnteriores[0].mes;

  pendientes.sort((a, b) => (a.prioridad === b.prioridad ? 0 : a.prioridad === "alta" ? -1 : 1));
  return NextResponse.json({ pendientes, mesPasado });
}
