import { prisma } from "./prisma";
import { Prisma, EstadoTurnoServicio, ModoFacturacionPrograma } from "@prisma/client";
import { getConfiguracion } from "./payroll";
import { IVA_TARIFA_HORA_PCT } from "./planes";
import { esDiurno } from "./turnos";

const D = (v: Prisma.Decimal.Value) => new Prisma.Decimal(v);

// ─── Servicios por unidad: programas, turnos puntuales y cobro semanal ──────
//
// Fechas: los TurnoServicio guardan la fecha como 00:00 UTC del día, y todo
// este módulo trabaja en UTC (getUTC*), así un turno nunca se corre de día
// por zona horaria del servidor.

export const IVA_SERVICIOS_PCT = IVA_TARIFA_HORA_PCT;

// Mismo piso ámbar que usan las alertas de los planes (ver debeAlertarMargen
// en lib/planes.ts). Avisa, no bloquea.
export const MARGEN_MINIMO_PCT = 25;

// Estados que todavía cuentan como servicio a prestar/prestado.
export const ESTADOS_VIGENTES: EstadoTurnoServicio[] = ["PROGRAMADO", "REALIZADO"];

/** "YYYY-MM-DD" → Date 00:00 UTC. */
export function fechaUTC(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function isoDia(fecha: Date): string {
  return fecha.toISOString().slice(0, 10);
}

export function mesUTC(fecha: Date): string {
  return `${fecha.getUTCFullYear()}-${String(fecha.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** Lunes (00:00 UTC) de la semana de la fecha. Semana = lunes a domingo. */
export function lunesDe(fecha: Date): Date {
  const d = new Date(Date.UTC(fecha.getUTCFullYear(), fecha.getUTCMonth(), fecha.getUTCDate()));
  const dow = d.getUTCDay(); // 0 = domingo
  d.setUTCDate(d.getUTCDate() - (dow === 0 ? 6 : dow - 1));
  return d;
}

export function sumarDias(fecha: Date, dias: number): Date {
  const d = new Date(fecha);
  d.setUTCDate(d.getUTCDate() + dias);
  return d;
}

/** Mes al que se imputa una semana: el de su jueves (criterio ISO). */
export function mesDeSemana(lunes: Date): string {
  return mesUTC(sumarDias(lunes, 3));
}

type CfgCostos = { tarifaHoraDiurna: Prisma.Decimal.Value; tarifaHoraNocturna: Prisma.Decimal.Value };

type TurnoEconomia = {
  horas: Prisma.Decimal.Value;
  horaInicio: string;
  precioSinIva: Prisma.Decimal.Value;
  aplicaIva: boolean;
  requiereCuidador: boolean;
  trabajadorId: string | null;
  costoProfesional: Prisma.Decimal.Value | null;
};

/**
 * Economía de un turno. El costo del cuidador sale de las HORAS reales del
 * turno × costo hora de Configuración (diurno/nocturno según la hora de
 * inicio, igual que la liquidación); nunca del precio de venta. Si todavía no
 * hay cuidador asignado el costo es el mismo, pero queda marcado como
 * estimado.
 */
export function economiaTurno(t: TurnoEconomia, cfg: CfgCostos) {
  const precio = D(t.precioSinIva);
  const iva = t.aplicaIva ? precio.mul(IVA_SERVICIOS_PCT).div(100) : D(0);
  const tarifa = esDiurno(t.horaInicio) ? cfg.tarifaHoraDiurna : cfg.tarifaHoraNocturna;
  const costoCuidador = t.requiereCuidador ? D(t.horas).mul(tarifa) : D(0);
  const costoProfesional = D(t.costoProfesional ?? 0);
  const costo = costoCuidador.add(costoProfesional);
  const margen = precio.sub(costo);
  const margenPct = precio.gt(0) ? margen.div(precio).mul(100) : D(0);
  return {
    precio,
    iva,
    total: precio.add(iva),
    costoCuidador,
    costoProfesional,
    costo,
    margen,
    margenPct,
    costoEstimado: t.requiereCuidador && !t.trabajadorId,
    alertaMargen: margenPct.lt(MARGEN_MINIMO_PCT),
  };
}

function totalizar(
  turnos: TurnoEconomia[],
  cfg: CfgCostos
) {
  let subtotal = D(0);
  let iva = D(0);
  let costo = D(0);
  for (const t of turnos) {
    const e = economiaTurno(t, cfg);
    subtotal = subtotal.add(e.precio);
    iva = iva.add(e.iva);
    costo = costo.add(e.costo);
  }
  const margen = subtotal.sub(costo);
  const margenPct = subtotal.gt(0) ? margen.div(subtotal).mul(100) : D(0);
  return {
    unidades: turnos.length,
    subtotal,
    iva,
    total: Math.round(subtotal.add(iva).toNumber()),
    costo,
    margen,
    margenPct,
    alertaMargen: turnos.length > 0 && margenPct.lt(MARGEN_MINIMO_PCT),
  };
}

/** Detalle de unidades agrupado por servicio (para la factura semanal). */
export function detallePorServicio(
  turnos: { precioSinIva: Prisma.Decimal.Value; aplicaIva: boolean; servicio: { nombre: string } }[]
) {
  const map = new Map<string, { servicio: string; unidades: number; precioUnitario: Prisma.Decimal; subtotal: Prisma.Decimal }>();
  for (const t of turnos) {
    const key = `${t.servicio.nombre}|${t.precioSinIva}`;
    const fila = map.get(key) ?? { servicio: t.servicio.nombre, unidades: 0, precioUnitario: D(t.precioSinIva), subtotal: D(0) };
    fila.unidades += 1;
    fila.subtotal = fila.subtotal.add(t.precioSinIva);
    map.set(key, fila);
  }
  return Array.from(map.values());
}

/**
 * Programa completo con la economía de cada turno y los totales:
 * - vigente: todo lo que no está cancelado ni reprogramado (= "si se hacen
 *   todos los turnos").
 * - realizado: solo lo marcado como realizado (lo único que se factura en
 *   definitiva).
 */
export async function getProgramaDetalle(programaId: string) {
  const [programa, cfg] = await Promise.all([
    prisma.programaServicio.findUnique({
      where: { id: programaId },
      include: {
        cliente: true,
        turnos: {
          include: {
            servicio: true,
            trabajador: { select: { id: true, nombre: true, tipoTarifa: true } },
            profesional: { select: { id: true, nombre: true } },
          },
          orderBy: [{ fecha: "asc" }, { horaInicio: "asc" }],
        },
        cobros: { orderBy: { semanaInicio: "asc" } },
      },
    }),
    getConfiguracion(),
  ]);
  if (!programa) return null;

  const turnos = programa.turnos.map((t) => ({ ...t, economia: economiaTurno(t, cfg) }));
  const vigentes = programa.turnos.filter((t) => ESTADOS_VIGENTES.includes(t.estado));
  const realizados = programa.turnos.filter((t) => t.estado === "REALIZADO");

  const hoy = new Date();
  const sinMarcar = programa.turnos.filter(
    (t) => t.estado === "PROGRAMADO" && sumarDias(t.fecha, 1) <= hoy
  ).length;
  const sinCuidador = vigentes.filter((t) => t.requiereCuidador && !t.trabajadorId).length;

  return {
    programa: { ...programa, turnos: undefined },
    turnos,
    resumen: {
      vigente: totalizar(vigentes, cfg),
      realizado: totalizar(realizados, cfg),
      facturado: programa.cobros.reduce((acc, c) => acc.add(c.total), D(0)),
      porServicio: detallePorServicio(vigentes),
      sinMarcar,
      sinCuidador,
    },
    cfg: { tarifaHoraDiurna: cfg.tarifaHoraDiurna, tarifaHoraNocturna: cfg.tarifaHoraNocturna },
  };
}

/** Resumen liviano para el listado de programas. */
export async function resumenProgramas(where: Prisma.ProgramaServicioWhereInput = {}) {
  const [programas, cfg] = await Promise.all([
    prisma.programaServicio.findMany({
      where,
      include: { cliente: true, turnos: true },
      orderBy: { fechaInicio: "desc" },
    }),
    getConfiguracion(),
  ]);
  return programas.map(({ turnos, ...p }) => {
    const vigentes = turnos.filter((t) => ESTADOS_VIGENTES.includes(t.estado));
    return {
      ...p,
      totalTurnos: turnos.length,
      realizados: turnos.filter((t) => t.estado === "REALIZADO").length,
      sinCuidador: vigentes.filter((t) => t.requiereCuidador && !t.trabajadorId).length,
      vigente: totalizar(vigentes, cfg),
    };
  });
}

// ─── Cobro semanal ──────────────────────────────────────────────────────────

/**
 * Turnos que entran en la factura de una semana según el modo:
 * - AL_CIERRE: solo los REALIZADOS de la semana.
 * - ADELANTADO: los PROGRAMADOS y REALIZADOS de la semana (se factura antes
 *   de prestarlos; lo que después se cancela o reprograma se acredita en una
 *   factura posterior, así que al final solo queda pago lo realizado).
 */
function estadosFacturables(modo: ModoFacturacionPrograma): EstadoTurnoServicio[] {
  return modo === "ADELANTADO" ? ["PROGRAMADO", "REALIZADO"] : ["REALIZADO"];
}

/**
 * Genera o recalcula la factura de UNA semana de un programa. Idempotente.
 * Si ya está COBRADA o ATRASADA no se toca (igual que Cobro).
 *
 * Créditos: turnos facturados en una semana anterior ya cerrada (COBRADO /
 * ATRASADO) que después pasaron a CANCELADO o REPROGRAMADO y todavía no se
 * acreditaron en otra factura.
 */
export async function generarCobroSemanal(programaId: string, semana: Date) {
  const lunes = lunesDe(semana);
  const finSemana = sumarDias(lunes, 7);
  const programa = await prisma.programaServicio.findUniqueOrThrow({ where: { id: programaId } });

  const existente = await prisma.cobroSemanal.findUnique({
    where: { programaId_semanaInicio: { programaId, semanaInicio: lunes } },
  });
  if (existente && existente.estado !== "PENDIENTE") return existente;

  const facturablesCount = await prisma.turnoServicio.count({
    where: {
      programaId,
      fecha: { gte: lunes, lt: finSemana },
      estado: { in: estadosFacturables(programa.modoFacturacion) },
    },
  });
  const creditosCount = await prisma.turnoServicio.count({
    where: {
      programaId,
      estado: { in: ["CANCELADO", "REPROGRAMADO"] },
      cobroSemanal: { estado: { not: "PENDIENTE" }, semanaInicio: { lt: lunes } },
      acreditadoEnId: null,
    },
  });
  // Semana sin nada que facturar ni acreditar: no se crea una factura en $0.
  if (!existente && facturablesCount === 0 && creditosCount === 0) return null;

  return prisma.$transaction(async (tx) => {
    const cobro =
      existente ??
      (await tx.cobroSemanal.create({
        data: {
          programaId,
          semanaInicio: lunes,
          mes: mesDeSemana(lunes),
          modoFacturacion: programa.modoFacturacion,
          fechaVencimiento: programa.modoFacturacion === "ADELANTADO" ? lunes : finSemana,
        },
      }));

    const facturables = await tx.turnoServicio.findMany({
      where: {
        programaId,
        fecha: { gte: lunes, lt: finSemana },
        estado: { in: estadosFacturables(programa.modoFacturacion) },
      },
      include: { servicio: true },
    });

    const creditos = await tx.turnoServicio.findMany({
      where: {
        programaId,
        estado: { in: ["CANCELADO", "REPROGRAMADO"] },
        cobroSemanal: { estado: { not: "PENDIENTE" }, semanaInicio: { lt: lunes } },
        OR: [{ acreditadoEnId: null }, { acreditadoEnId: cobro.id }],
      },
    });

    // Re-vincular: lo que deja de corresponder a esta factura se libera.
    await tx.turnoServicio.updateMany({
      where: { cobroSemanalId: cobro.id, id: { notIn: facturables.map((t) => t.id) } },
      data: { cobroSemanalId: null },
    });
    await tx.turnoServicio.updateMany({
      where: { id: { in: facturables.map((t) => t.id) } },
      data: { cobroSemanalId: cobro.id },
    });
    await tx.turnoServicio.updateMany({
      where: { acreditadoEnId: cobro.id, id: { notIn: creditos.map((t) => t.id) } },
      data: { acreditadoEnId: null },
    });
    await tx.turnoServicio.updateMany({
      where: { id: { in: creditos.map((t) => t.id) } },
      data: { acreditadoEnId: cobro.id },
    });

    const subtotal = facturables.reduce((acc, t) => acc.add(t.precioSinIva), D(0));
    const credito = creditos.reduce((acc, t) => acc.add(t.precioSinIva), D(0));
    const baseIva = facturables
      .filter((t) => t.aplicaIva)
      .reduce((acc, t) => acc.add(t.precioSinIva), D(0))
      .sub(creditos.filter((t) => t.aplicaIva).reduce((acc, t) => acc.add(t.precioSinIva), D(0)));
    const iva = baseIva.mul(IVA_SERVICIOS_PCT).div(100);
    const total = Math.round(subtotal.sub(credito).add(iva).toNumber());

    const detalle = detallePorServicio(facturables)
      .map((f) => `${f.unidades} × ${f.servicio}`)
      .join(" · ");

    return tx.cobroSemanal.update({
      where: { id: cobro.id },
      data: {
        modoFacturacion: programa.modoFacturacion,
        unidades: facturables.length,
        subtotal,
        credito,
        iva,
        total,
        notas: [detalle || null, creditos.length > 0 ? `Crédito por ${creditos.length} turno(s) cancelado(s)/reprogramado(s) ya facturado(s).` : null]
          .filter(Boolean)
          .join(" — ") || null,
      },
    });
  });
}

/**
 * Genera/recalcula todas las semanas de un programa que ya corresponde
 * facturar a la fecha `hasta`:
 * - AL_CIERRE: semanas cuyo lunes ya llegó (la semana en curso queda
 *   PENDIENTE y se sigue recalculando hasta cerrarla).
 * - ADELANTADO: además, la semana siguiente (se factura antes de empezarla).
 * Las semanas sin nada que facturar ni acreditar no generan factura.
 */
export async function generarCobrosPrograma(programaId: string, hasta: Date = new Date()) {
  const programa = await prisma.programaServicio.findUniqueOrThrow({
    where: { id: programaId },
    include: { turnos: { select: { fecha: true } }, cobros: { select: { semanaInicio: true } } },
  });
  const limite = programa.modoFacturacion === "ADELANTADO" ? sumarDias(lunesDe(hasta), 7) : lunesDe(hasta);

  const semanas = new Set<string>();
  for (const t of programa.turnos) semanas.add(isoDia(lunesDe(t.fecha)));
  // Semanas que ya tenían factura (para poder recalcularlas aunque se hayan
  // quedado sin turnos facturables).
  for (const c of programa.cobros) semanas.add(isoDia(c.semanaInicio));

  const resultado = [];
  for (const s of Array.from(semanas).sort()) {
    const lunes = fechaUTC(s);
    if (lunes > limite) continue;
    const cobro = await generarCobroSemanal(programaId, lunes);
    if (cobro) resultado.push(cobro);
  }
  return resultado;
}

// ─── Bloqueo por liquidación ────────────────────────────────────────────────

/**
 * Un turno con cuidador cuyo mes ya fue liquidado (procesarMes) no puede
 * cambiar de estado, horario ni cuidador: alteraría horas ya pagadas.
 */
export async function mesLiquidado(trabajadorId: string | null, mes: string) {
  if (!trabajadorId) return false;
  const liq = await prisma.liquidacionMensual.findUnique({
    where: { trabajadorId_mes: { trabajadorId, mes } },
  });
  return !!liq;
}

// ─── Proyección de cobro del mes ────────────────────────────────────────────

/**
 * Lo que se va a cobrar por programas por unidad en un mes, semana por
 * semana, aunque todavía no se haya generado la factura semanal. Usa la misma
 * regla de imputación que CobroSemanal (la semana va al mes de su jueves).
 * - proyectado: turnos vigentes (programados + realizados) con IVA.
 * - realizado: solo los realizados (lo que, al cierre, se termina facturando).
 * - cobro: la factura semanal si ya se generó.
 */
export async function proyeccionMes(mes: string) {
  const [y, m] = mes.split("-").map(Number);
  const desde = sumarDias(new Date(Date.UTC(y, m - 1, 1)), -6);
  const hasta = sumarDias(new Date(Date.UTC(y, m, 0)), 7);

  const [turnos, cobros] = await Promise.all([
    prisma.turnoServicio.findMany({
      where: { fecha: { gte: desde, lt: hasta }, estado: { in: ESTADOS_VIGENTES } },
      include: { servicio: { select: { nombre: true } }, programa: { include: { cliente: true } } },
    }),
    prisma.cobroSemanal.findMany({ where: { mes } }),
  ]);

  type Fila = {
    programaId: string;
    programa: string;
    paciente: string;
    modoFacturacion: ModoFacturacionPrograma;
    semanaInicio: string;
    unidades: number;
    realizadas: number;
    detalle: string;
    proyectado: number;
    realizado: number;
    cobro: { id: string; total: Prisma.Decimal; estado: string } | null;
  };
  const filas = new Map<string, Fila & { _turnos: typeof turnos }>();
  for (const t of turnos) {
    const lunes = lunesDe(t.fecha);
    if (mesDeSemana(lunes) !== mes) continue;
    const key = `${t.programaId}|${isoDia(lunes)}`;
    const fila =
      filas.get(key) ??
      {
        programaId: t.programaId,
        programa: t.programa.nombre,
        paciente: t.programa.cliente.nombrePaciente,
        modoFacturacion: t.programa.modoFacturacion,
        semanaInicio: isoDia(lunes),
        unidades: 0,
        realizadas: 0,
        detalle: "",
        proyectado: 0,
        realizado: 0,
        cobro: null,
        _turnos: [],
      };
    fila._turnos.push(t);
    filas.set(key, fila);
  }
  // Semanas con factura pero sin turnos vigentes (ej. todo cancelado).
  for (const c of cobros) {
    const key = `${c.programaId}|${isoDia(c.semanaInicio)}`;
    if (!filas.has(key)) {
      const p = await prisma.programaServicio.findUnique({ where: { id: c.programaId }, include: { cliente: true } });
      if (!p) continue;
      filas.set(key, {
        programaId: p.id, programa: p.nombre, paciente: p.cliente.nombrePaciente, modoFacturacion: p.modoFacturacion,
        semanaInicio: isoDia(c.semanaInicio), unidades: 0, realizadas: 0, detalle: "", proyectado: 0, realizado: 0,
        cobro: null, _turnos: [],
      });
    }
  }

  const conIva = (ts: typeof turnos) =>
    Math.round(
      ts
        .reduce((acc, t) => acc.add(D(t.precioSinIva).mul(t.aplicaIva ? 1 + IVA_SERVICIOS_PCT / 100 : 1)), D(0))
        .toNumber()
    );
  const resultado = Array.from(filas.values())
    .map(({ _turnos, ...f }) => {
      const realizados = _turnos.filter((t) => t.estado === "REALIZADO");
      const cobro = cobros.find((c) => c.programaId === f.programaId && isoDia(c.semanaInicio) === f.semanaInicio);
      return {
        ...f,
        unidades: _turnos.length,
        realizadas: realizados.length,
        detalle: detallePorServicio(_turnos).map((d) => `${d.unidades} × ${d.servicio}`).join(" · "),
        proyectado: conIva(_turnos),
        realizado: conIva(realizados),
        cobro: cobro ? { id: cobro.id, total: cobro.total, estado: cobro.estado } : null,
      };
    })
    .sort((a, b) => a.paciente.localeCompare(b.paciente) || a.semanaInicio.localeCompare(b.semanaInicio));

  return {
    filas: resultado,
    totales: {
      proyectado: resultado.reduce((a, f) => a + f.proyectado, 0),
      realizado: resultado.reduce((a, f) => a + f.realizado, 0),
      facturado: cobros.reduce((a, c) => a + Number(c.total), 0),
      cobrado: cobros
        .filter((c) => c.estado === "COBRADO")
        .reduce((a, c) => a + Number(c.montoCobrado ?? c.total), 0),
    },
  };
}
