"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { money, currentMonth, monthLabel, shiftMonth, diaCorto, ESTADO_COBRO_LABELS } from "@/lib/format";

// Proyección de cobro de programas por unidad (servicios por sesión/visita),
// semana a semana. Ver proyeccionMes() en lib/programas.ts.
type FilaProyeccion = {
  programaId: string;
  programa: string;
  paciente: string;
  modoFacturacion: string;
  semanaInicio: string;
  unidades: number;
  realizadas: number;
  detalle: string;
  proyectado: number;
  realizado: number;
  cobro: { id: string; total: string; estado: string } | null;
};
type Proyeccion = {
  filas: FilaProyeccion[];
  totales: { proyectado: number; realizado: number; facturado: number; cobrado: number };
};

function estadoFila(f: FilaProyeccion): { label: string; color: string } {
  if (f.cobro) {
    if (f.cobro.estado === "COBRADO") return { label: "Cobrado", color: "bg-teal/15 text-teal" };
    if (f.cobro.estado === "ATRASADO") return { label: "Atrasado", color: "bg-red-100 text-red-600" };
    return { label: "Facturado · pendiente de cobro", color: "bg-navy/10 text-navy" };
  }
  const finSemana = new Date(f.semanaInicio);
  finSemana.setUTCDate(finSemana.getUTCDate() + 7);
  if (f.modoFacturacion === "ADELANTADO") return { label: "Por facturar (adelantado)", color: "bg-amber-100 text-amber-800" };
  if (finSemana <= new Date()) return { label: "Semana cerrada · generar factura", color: "bg-amber-100 text-amber-800" };
  return { label: "Programado · se factura al cierre", color: "bg-navy/5 text-navy/70" };
}

type Cobro = {
  id: string;
  mes: string;
  montoEsperado: string;
  montoProcederes: string;
  fechaVencimiento: string;
  estado: string;
  montoCobrado: string | null;
  fechaCobro: string | null;
  notas: string | null;
  cliente: { nombrePaciente: string; familiaResponsable: string };
};

const ESTADO_COLOR: Record<string, string> = {
  PENDIENTE: "bg-navy/10 text-navy",
  COBRADO: "bg-teal/15 text-teal",
  ATRASADO: "bg-red-100 text-red-600",
};

export default function CobrosPage() {
  const [mes, setMes] = useState(currentMonth());
  const [cobros, setCobros] = useState<Cobro[]>([]);
  const [loading, setLoading] = useState(true);

  function load(targetMes: string) {
    setLoading(true);
    fetch(`/api/cobros?mes=${targetMes}`)
      .then((r) => r.json())
      .then((d) => {
        setCobros(d);
        setLoading(false);
      });
  }

  const [proyeccion, setProyeccion] = useState<Proyeccion | null>(null);

  function loadProyeccion(targetMes: string) {
    fetch(`/api/cobros-semanales/proyeccion?mes=${targetMes}`)
      .then((r) => r.json())
      .then((d) => setProyeccion(d && Array.isArray(d.filas) ? d : null));
  }

  useEffect(() => load(mes), [mes]);
  useEffect(() => loadProyeccion(mes), [mes]);

  // Acciones directas en cada fila de programas, sin entrar al programa.
  async function accionFila(f: FilaProyeccion, accion: "facturar" | "cobrado" | "deshacer") {
    const hoy = new Date().toISOString().slice(0, 10);
    const res =
      accion === "facturar"
        ? await fetch(`/api/programas/${f.programaId}/cobros`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ hasta: hoy }),
          })
        : await fetch(`/api/cobros-semanales/${f.cobro!.id}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ estado: accion === "cobrado" ? "COBRADO" : "PENDIENTE" }),
          });
    if (!res.ok) alert("No se pudo actualizar. Probá de nuevo.");
    loadProyeccion(mes);
  }

  async function generarSemanales() {
    const res = await fetch("/api/cobros-semanales", { method: "POST" });
    if (!res.ok) alert("No se pudieron generar los cobros semanales.");
    loadProyeccion(mes);
  }

  async function generar() {
    setLoading(true);
    const res = await fetch("/api/cobros", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mes }),
    });
    const data = await res.json();
    if (!res.ok || !Array.isArray(data)) {
      setLoading(false);
      alert(data?.error || "No se pudieron generar los cobros. Probá de nuevo.");
      return;
    }
    setCobros(data);
    setLoading(false);
  }

  async function marcar(c: Cobro, estado: string) {
    const body: Record<string, unknown> = { estado };
    if (estado === "COBRADO") {
      body.montoCobrado = c.montoEsperado;
      body.fechaCobro = new Date().toISOString();
    }
    const res = await fetch(`/api/cobros/${c.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const actualizado = await res.json();
    // Si el servidor devuelve un error en vez del cobro actualizado, no lo
    // metemos en el estado — antes esto pisaba la fila con {error: "..."} y
    // la pantalla se rompía al intentar mostrar actualizado.cliente.nombrePaciente.
    if (!res.ok || !actualizado?.cliente) {
      alert(actualizado?.error || "No se pudo actualizar el cobro. Probá de nuevo.");
      return;
    }
    setCobros((prev) => prev.map((x) => (x.id === c.id ? actualizado : x)));
  }

  const totalEsperado = cobros.reduce((a, c) => a + parseFloat(c.montoEsperado), 0);
  const totalCobrado = cobros.reduce((a, c) => a + (c.estado === "COBRADO" ? parseFloat(c.montoCobrado ?? c.montoEsperado) : 0), 0);
  const pctAtraso = totalEsperado > 0 ? ((totalEsperado - totalCobrado) / totalEsperado) * 100 : 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-display text-2xl">Cobros a clientes</h1>
        <div className="flex items-center gap-2">
          <a href={`/api/export/cobros?mes=${mes}`} className="btn-ghost text-sm">
            Exportar CSV
          </a>
          <button className="btn-accent text-sm" onClick={generar}>
            Generar cobros del mes
          </button>
        </div>
      </div>

      <div className="flex items-center gap-2 text-sm">
        <button className="btn-ghost px-2 py-1" onClick={() => setMes(shiftMonth(mes, -1))}>
          ←
        </button>
        <span className="font-semibold capitalize w-36 text-center">{monthLabel(mes)}</span>
        <button className="btn-ghost px-2 py-1" onClick={() => setMes(shiftMonth(mes, 1))}>
          →
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="card p-4">
          <p className="label">Total facturado</p>
          <p className="font-display text-xl">{money(totalEsperado)}</p>
        </div>
        <div className="card p-4">
          <p className="label">Total cobrado</p>
          <p className="font-display text-xl text-teal">{money(totalCobrado)}</p>
        </div>
        <div className="card p-4">
          <p className="label">% de atraso</p>
          <p className="font-display text-xl text-red-600">{pctAtraso.toFixed(1)}%</p>
        </div>
      </div>

      {proyeccion && proyeccion.totales.proyectado > 0 && (
        <p className="text-sm text-navy/70">
          Total a cobrar en {monthLabel(mes)}:{" "}
          <span className="font-semibold text-navy">{money(totalEsperado + proyeccion.totales.proyectado)}</span>{" "}
          = planes mensuales {money(totalEsperado)} + programas por unidad {money(proyeccion.totales.proyectado)} (ver
          abajo).
        </p>
      )}

      {loading ? (
        <p className="text-navy/60">Cargando…</p>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left border-b border-navy/10 text-navy/60">
                <th className="p-3">Paciente</th>
                <th className="p-3">Familia</th>
                <th className="p-3">Monto esperado</th>
                <th className="p-3">Vencimiento</th>
                <th className="p-3">Estado</th>
                <th className="p-3"></th>
              </tr>
            </thead>
            <tbody>
              {cobros.map((c) => (
                <tr key={c.id} className="border-b border-navy/5">
                  <td className="p-3 font-semibold">{c.cliente.nombrePaciente}</td>
                  <td className="p-3">{c.cliente.familiaResponsable}</td>
                  <td className="p-3">
                    {money(c.montoEsperado)}
                    {parseFloat(c.montoProcederes) > 0 && (
                      <p className="text-xs text-navy/50 font-normal mt-0.5">
                        de los cuales {money(c.montoProcederes)} por procederes fuera de cupo
                      </p>
                    )}
                    {c.notas && <p className="text-xs text-champagne font-normal mt-0.5">{c.notas}</p>}
                  </td>
                  <td className="p-3">{new Date(c.fechaVencimiento).toLocaleDateString("es-UY")}</td>
                  <td className="p-3">
                    <span className={`badge ${ESTADO_COLOR[c.estado]}`}>{ESTADO_COBRO_LABELS[c.estado]}</span>
                  </td>
                  <td className="p-3 text-right whitespace-nowrap">
                    {c.estado !== "COBRADO" ? (
                      <button className="text-teal hover:underline mr-3" onClick={() => marcar(c, "COBRADO")}>
                        Marcar cobrado
                      </button>
                    ) : (
                      <button className="text-navy/60 hover:underline mr-3" onClick={() => marcar(c, "PENDIENTE")}>
                        Deshacer
                      </button>
                    )}
                    {c.estado === "PENDIENTE" && (
                      <button className="text-red-500 hover:underline" onClick={() => marcar(c, "ATRASADO")}>
                        Marcar atrasado
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {cobros.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-6 text-center text-navy/50">
                    No hay cobros cargados para este mes. Usá &quot;Generar cobros del mes&quot;.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="font-display text-lg">A cobrar por programas por unidad (sesiones / visitas)</h2>
            <p className="text-xs text-navy/50">
              Se cobran por semana (lunes a domingo), no con &quot;Generar cobros del mes&quot;. Acá ves todo lo programado
              para {monthLabel(mes)} aunque la factura de la semana todavía no se haya generado.
            </p>
          </div>
          <button className="btn-ghost text-sm" onClick={generarSemanales}>
            Generar / actualizar cobros semanales
          </button>
        </div>

        {proyeccion && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="card p-4">
              <p className="label">Proyectado del mes</p>
              <p className="font-display text-xl">{money(proyeccion.totales.proyectado)}</p>
              <p className="text-xs text-navy/50">si se hacen todos los turnos (c/IVA)</p>
            </div>
            <div className="card p-4">
              <p className="label">Realizado</p>
              <p className="font-display text-xl">{money(proyeccion.totales.realizado)}</p>
              <p className="text-xs text-navy/50">turnos marcados como realizados</p>
            </div>
            <div className="card p-4">
              <p className="label">Facturado</p>
              <p className="font-display text-xl">{money(proyeccion.totales.facturado)}</p>
              <p className="text-xs text-navy/50">facturas semanales generadas</p>
            </div>
            <div className="card p-4">
              <p className="label">Cobrado</p>
              <p className="font-display text-xl text-teal">{money(proyeccion.totales.cobrado)}</p>
            </div>
          </div>
        )}

        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left border-b border-navy/10 text-navy/60">
                <th className="p-3">Paciente</th>
                <th className="p-3">Semana</th>
                <th className="p-3">Detalle</th>
                <th className="p-3 text-right">A cobrar</th>
                <th className="p-3 text-right">Facturado</th>
                <th className="p-3">Estado</th>
              </tr>
            </thead>
            <tbody>
              {proyeccion?.filas.map((f) => {
                const est = estadoFila(f);
                return (
                  <tr key={f.programaId + f.semanaInicio} className="border-b border-navy/5 align-top">
                    <td className="p-3">
                      <span className="font-semibold">{f.paciente}</span>
                      <Link href={`/programas/${f.programaId}`} className="block text-xs text-teal hover:underline">
                        {f.programa}
                      </Link>
                    </td>
                    <td className="p-3 whitespace-nowrap">{diaCorto(f.semanaInicio)}</td>
                    <td className="p-3 text-xs">
                      {f.detalle}
                      <span className="block text-navy/50">
                        {f.realizadas}/{f.unidades} realizados
                      </span>
                    </td>
                    <td className="p-3 text-right font-semibold">{money(f.proyectado)}</td>
                    <td className="p-3 text-right">{f.cobro ? money(f.cobro.total) : "—"}</td>
                    <td className="p-3">
                      <span className={`badge ${est.color}`}>{est.label}</span>
                      <div className="mt-1 text-xs space-x-2">
                        {f.cobro && f.cobro.estado !== "COBRADO" && (
                          <button className="text-teal font-semibold hover:underline" onClick={() => accionFila(f, "cobrado")}>
                            Marcar cobrado
                          </button>
                        )}
                        {f.cobro?.estado === "COBRADO" && (
                          <button className="text-navy/60 hover:underline" onClick={() => accionFila(f, "deshacer")}>
                            Deshacer
                          </button>
                        )}
                        {!f.cobro && est.label.startsWith("Semana cerrada") && f.realizadas > 0 && (
                          <button className="text-teal font-semibold hover:underline" onClick={() => accionFila(f, "facturar")}>
                            Generar factura
                          </button>
                        )}
                        {!f.cobro && est.label.startsWith("Semana cerrada") && f.realizadas === 0 && (
                          <Link href={`/programas/${f.programaId}#turnos`} className="text-amber-800 hover:underline">
                            Marcar turnos realizados
                          </Link>
                        )}
                        {!f.cobro && f.modoFacturacion === "ADELANTADO" && (
                          <button className="text-teal font-semibold hover:underline" onClick={() => accionFila(f, "facturar")}>
                            Generar factura
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {proyeccion && proyeccion.filas.length > 0 && (
                <tr className="font-semibold">
                  <td className="p-3" colSpan={3}>
                    Total {monthLabel(mes)}
                  </td>
                  <td className="p-3 text-right">{money(proyeccion.totales.proyectado)}</td>
                  <td className="p-3 text-right">{money(proyeccion.totales.facturado)}</td>
                  <td className="p-3"></td>
                </tr>
              )}
              {(!proyeccion || proyeccion.filas.length === 0) && (
                <tr>
                  <td colSpan={6} className="p-4 text-center text-navy/50">
                    No hay turnos de programas en este mes.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
