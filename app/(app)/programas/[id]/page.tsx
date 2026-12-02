"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  money,
  num,
  diaCorto,
  dateInput,
  MODO_FACTURACION_PROGRAMA_LABELS,
  ESTADO_TURNO_SERVICIO_LABELS,
  ESTADO_PROGRAMA_LABELS,
  ESTADO_COBRO_LABELS,
} from "@/lib/format";

// Igual que MARGEN_MINIMO_PCT / IVA_SERVICIOS_PCT en lib/programas.ts.
const MARGEN_MINIMO_PCT = 25;
const IVA_PCT = 10;

type Economia = {
  precio: string;
  iva: string;
  total: string;
  costo: string;
  costoCuidador: string;
  costoProfesional: string;
  margen: string;
  margenPct: string;
  costoEstimado: boolean;
  alertaMargen: boolean;
};

type Turno = {
  id: string;
  fecha: string;
  horaInicio: string;
  horaFin: string;
  horas: string;
  precioSinIva: string;
  requiereCuidador: boolean;
  trabajadorId: string | null;
  trabajador: { id: string; nombre: string; tipoTarifa: string } | null;
  profesional: { id: string; nombre: string } | null;
  costoProfesional: string | null;
  estado: string;
  motivo: string | null;
  indicaciones: string | null;
  notas: string | null;
  cobroSemanalId: string | null;
  servicio: { id: string; nombre: string };
  economia: Economia;
};

type Totales = {
  unidades: number;
  subtotal: string;
  iva: string;
  total: number;
  costo: string;
  margen: string;
  margenPct: string;
  alertaMargen: boolean;
};

type CobroSemanal = {
  id: string;
  semanaInicio: string;
  modoFacturacion: string;
  unidades: number;
  subtotal: string;
  credito: string;
  iva: string;
  total: string;
  estado: string;
  fechaVencimiento: string;
  notas: string | null;
};

type Detalle = {
  programa: {
    id: string;
    nombre: string;
    cotizacion: string | null;
    fechaInicio: string;
    fechaFin: string;
    modoFacturacion: string;
    estado: string;
    domicilio: string | null;
    lugarAtencion: string | null;
    contactoNombre: string | null;
    contactoTelefono: string | null;
    contactoEmail: string | null;
    indicaciones: string | null;
    notas: string | null;
    cliente: { id: string; nombrePaciente: string };
    cobros: CobroSemanal[];
  };
  turnos: Turno[];
  resumen: {
    vigente: Totales;
    realizado: Totales;
    facturado: string;
    porServicio: { servicio: string; unidades: number; precioUnitario: string; subtotal: string }[];
    sinMarcar: number;
    sinCuidador: number;
  };
  cfg: { tarifaHoraDiurna: string; tarifaHoraNocturna: string };
};

type Servicio = { id: string; nombre: string; precioSinIva: string; categoria: string; activo: boolean; horasReferencia: string | null };
type Persona = { id: string; nombre: string; estado: string; rol?: string };

const ESTADO_COLOR: Record<string, string> = {
  PROGRAMADO: "bg-navy/10 text-navy",
  REALIZADO: "bg-teal/15 text-teal",
  CANCELADO: "bg-red-100 text-red-600",
  REPROGRAMADO: "bg-amber-100 text-amber-700",
};

const COBRO_COLOR: Record<string, string> = {
  PENDIENTE: "bg-navy/10 text-navy",
  COBRADO: "bg-teal/15 text-teal",
  ATRASADO: "bg-red-100 text-red-600",
};

const DIAS = [
  { label: "Lun", value: 1 },
  { label: "Mar", value: 2 },
  { label: "Mié", value: 3 },
  { label: "Jue", value: 4 },
  { label: "Vie", value: 5 },
  { label: "Sáb", value: 6 },
  { label: "Dom", value: 0 },
];

/** Lunes (UTC) de la fecha, como "YYYY-MM-DD". */
function lunesIso(fecha: string): string {
  const d = new Date(fecha);
  const dow = d.getUTCDay();
  d.setUTCDate(d.getUTCDate() - (dow === 0 ? 6 : dow - 1));
  return d.toISOString().slice(0, 10);
}

const NUEVO_TURNO = {
  servicioId: "",
  fechas: [] as string[],
  fechaSuelta: "",
  dias: [] as number[],
  horaInicio: "09:00",
  horaFin: "13:00",
  trabajadorId: "",
  requiereCuidador: true,
  profesionalId: "",
  costoProfesional: "",
  indicaciones: "",
};

export default function ProgramaDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<Detalle | null>(null);
  const [servicios, setServicios] = useState<Servicio[]>([]);
  const [trabajadores, setTrabajadores] = useState<Persona[]>([]);
  const [profesionales, setProfesionales] = useState<Persona[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(NUEVO_TURNO);
  const [hasta, setHasta] = useState(dateInput(new Date()));
  const [msg, setMsg] = useState("");
  const [cuidadorLote, setCuidadorLote] = useState("");
  const [msgLote, setMsgLote] = useState("");

  function load() {
    fetch(`/api/programas/${id}`)
      .then((r) => r.json())
      .then(setData);
  }

  useEffect(() => {
    load();
    fetch("/api/extras")
      .then((r) => r.json())
      .then((xs: Servicio[]) => setServicios(xs.filter((x) => x.categoria === "SERVICIO_UNIDAD" && x.activo)));
    fetch("/api/trabajadores")
      .then((r) => r.json())
      .then((xs: Persona[]) => setTrabajadores(xs.filter((x) => x.estado === "ACTIVO")));
    fetch("/api/profesionales")
      .then((r) => r.json())
      .then((xs: Persona[]) => setProfesionales(Array.isArray(xs) ? xs.filter((x) => x.estado === "ACTIVO") : []));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // Los enlaces del Panel llegan con #turnos o #facturacion: el contenido se
  // carga después, así que se hace el scroll cuando ya hay datos.
  const [scrollHecho, setScrollHecho] = useState(false);
  useEffect(() => {
    if (!data || scrollHecho) return;
    const destino = window.location.hash.slice(1);
    if (destino) document.getElementById(destino)?.scrollIntoView({ behavior: "smooth", block: "start" });
    setScrollHecho(true);
  }, [data, scrollHecho]);

  async function api(url: string, method: string, body?: unknown) {
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok) {
      alert(out.error || "No se pudo guardar.");
      return null;
    }
    load();
    return out;
  }

  if (!data) return <p className="text-navy/50">Cargando…</p>;
  const { programa, turnos, resumen } = data;

  // ── Alta de turnos ──
  function rellenarPorDias() {
    if (!data) return;
    const fechas: string[] = [];
    const d = new Date(data.programa.fechaInicio);
    const fin = new Date(data.programa.fechaFin);
    for (; d <= fin; d.setUTCDate(d.getUTCDate() + 1)) {
      if (form.dias.includes(d.getUTCDay())) fechas.push(d.toISOString().slice(0, 10));
    }
    setForm({ ...form, fechas: Array.from(new Set([...form.fechas, ...fechas])).sort() });
  }

  async function crearTurnos(e: React.FormEvent) {
    e.preventDefault();
    const ok = await api(`/api/programas/${id}/turnos`, "POST", {
      servicioId: form.servicioId,
      fechas: form.fechas,
      horaInicio: form.horaInicio,
      horaFin: form.horaFin,
      trabajadorId: form.trabajadorId || null,
      requiereCuidador: form.requiereCuidador,
      profesionalId: form.profesionalId || null,
      costoProfesional: form.costoProfesional ? parseFloat(form.costoProfesional) : null,
      indicaciones: form.indicaciones || undefined,
    });
    if (ok) {
      setForm(NUEVO_TURNO);
      setShowForm(false);
    }
  }

  // ── Acciones por turno ──
  const marcar = (t: Turno, estado: string) => {
    const motivo = estado === "CANCELADO" ? prompt("Motivo de la cancelación (opcional):") ?? undefined : undefined;
    return api(`/api/turnos-servicio/${t.id}`, "PUT", { estado, motivo });
  };
  const reprogramar = (t: Turno) => {
    const nuevaFecha = prompt("Nueva fecha (AAAA-MM-DD):", t.fecha.slice(0, 10));
    if (!nuevaFecha) return;
    const horaInicio = prompt("Hora de inicio:", t.horaInicio) || t.horaInicio;
    const horaFin = prompt("Hora de fin:", t.horaFin) || t.horaFin;
    const motivo = prompt("Motivo (opcional):") || undefined;
    return api(`/api/turnos-servicio/${t.id}`, "PUT", { accion: "reprogramar", nuevaFecha, horaInicio, horaFin, motivo });
  };
  const asignar = (t: Turno, trabajadorId: string) => api(`/api/turnos-servicio/${t.id}`, "PUT", { trabajadorId });

  async function asignarTodos(soloSinAsignar: boolean) {
    if (!cuidadorLote && !confirm("¿Quitar el cuidador de todos los turnos programados de este programa?")) return;
    const out = await api(`/api/programas/${id}/asignar`, "POST", { trabajadorId: cuidadorLote, soloSinAsignar });
    if (out) {
      setMsgLote(
        `${out.asignados} turno(s) actualizados.` +
          (out.salteados.length > 0 ? ` Salteados por mes ya liquidado: ${out.salteados.join(", ")}.` : "")
      );
    }
  }

  async function generarCobros() {
    const out = await api(`/api/programas/${id}/cobros`, "POST", { hasta });
    if (out) setMsg(`Cobros semanales actualizados (${out.length} semana/s).`);
  }

  // Agrupar por semana (lunes a domingo)
  const semanas = new Map<string, Turno[]>();
  for (const t of turnos) {
    const k = lunesIso(t.fecha);
    semanas.set(k, [...(semanas.get(k) ?? []), t]);
  }

  const v = resumen.vigente;
  const r = resumen.realizado;

  return (
    <div className="space-y-5">
      <div>
        <Link href="/programas" className="text-sm text-teal hover:underline">
          ← Programas
        </Link>
        <div className="flex flex-wrap items-end justify-between gap-2 mt-1">
          <div>
            <h1 className="font-display text-2xl">{programa.nombre}</h1>
            <p className="text-sm text-navy/60">
              <Link href={`/clientes/${programa.cliente.id}`} className="hover:text-teal font-semibold">
                {programa.cliente.nombrePaciente}
              </Link>
              {programa.cotizacion && <> · Cotización {programa.cotizacion}</>} · {diaCorto(programa.fechaInicio)} →{" "}
              {diaCorto(programa.fechaFin)} · {MODO_FACTURACION_PROGRAMA_LABELS[programa.modoFacturacion]}
            </p>
          </div>
          <select
            className="input max-w-[10rem]"
            value={programa.estado}
            onChange={(e) => api(`/api/programas/${id}`, "PUT", { ...programa, estado: e.target.value, fechaInicio: undefined, fechaFin: undefined })}
          >
            {Object.entries(ESTADO_PROGRAMA_LABELS).map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <a href="#turnos" className="btn-ghost text-sm py-1">
          Turnos y cuidador ↓
        </a>
        <a href="#facturacion" className="btn-ghost text-sm py-1">
          Facturación semanal y cobros ↓
        </a>
        <Link href={`/programas/${id}/contrato`} className="btn-accent text-sm py-1">
          Contrato para firmar (PDF)
        </Link>
      </div>

      {/* Ficha */}
      <div className="card p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
        <div>
          <p className="label">Contacto</p>
          <p>{programa.contactoNombre || "—"}</p>
          <p className="text-navy/60">
            {[programa.contactoTelefono, programa.contactoEmail].filter(Boolean).join(" · ")}
          </p>
        </div>
        <div>
          <p className="label">Domicilio</p>
          <p>{programa.domicilio || "—"}</p>
        </div>
        <div>
          <p className="label">Lugar de atención</p>
          <p>{programa.lugarAtencion || "—"}</p>
        </div>
        {programa.indicaciones && (
          <div className="sm:col-span-3 rounded-lg bg-amber-50 border border-amber-200 p-3 text-amber-900">
            <span className="font-semibold">Indicación: </span>
            {programa.indicaciones}
          </div>
        )}
      </div>

      {/* Resumen económico */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="card p-4">
          <p className="text-xs text-navy/60">Total si se hacen todos los turnos</p>
          <p className="font-display text-2xl">{money(v.total)}</p>
          <p className="text-xs text-navy/50">
            {v.unidades} unidades · {money(v.subtotal)} + IVA {IVA_PCT}% {money(v.iva)}
          </p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-navy/60">Realizado (facturable)</p>
          <p className="font-display text-2xl text-teal">{money(r.total)}</p>
          <p className="text-xs text-navy/50">{r.unidades} unidades realizadas</p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-navy/60">Margen del programa (sobre precio sin IVA)</p>
          <p className={`font-display text-2xl ${v.alertaMargen ? "text-amber-700" : "text-teal"}`}>
            {num(v.margenPct, 1)}% {v.alertaMargen && "⚠️"}
          </p>
          <p className="text-xs text-navy/50">
            {money(v.margen)} · costo cuidadores {money(v.costo)}
          </p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-navy/60">Facturado (cobros semanales)</p>
          <p className="font-display text-2xl">{money(resumen.facturado)}</p>
          <p className="text-xs text-navy/50">{programa.cobros.length} semana/s</p>
        </div>
      </div>

      {(v.alertaMargen || resumen.sinCuidador > 0 || resumen.sinMarcar > 0) && (
        <div className="space-y-2">
          {v.alertaMargen && (
            <p className="rounded-lg bg-amber-50 border border-amber-200 p-3 text-sm text-amber-900">
              ⚠️ El margen del programa queda por debajo del {MARGEN_MINIMO_PCT}%. No bloquea, pero revisá precio u horas.
            </p>
          )}
          {resumen.sinCuidador > 0 && (
            <p className="rounded-lg bg-amber-50 border border-amber-200 p-3 text-sm text-amber-900">
              {resumen.sinCuidador} turno(s) sin cuidador asignado: el costo y el margen son estimados con la tarifa
              hora de Configuración.
            </p>
          )}
          {resumen.sinMarcar > 0 && (
            <p className="rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700">
              {resumen.sinMarcar} turno(s) ya pasados siguen como &quot;Programado&quot;: marcalos como realizado o cancelado.
            </p>
          )}
        </div>
      )}

      {/* Detalle de unidades */}
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left border-b border-navy/10 text-navy/60">
              <th className="p-2">Servicio</th>
              <th className="p-2 text-right">Unidades</th>
              <th className="p-2 text-right">Precio unit. s/IVA</th>
              <th className="p-2 text-right">Subtotal s/IVA</th>
              <th className="p-2 text-right">Con IVA</th>
            </tr>
          </thead>
          <tbody>
            {resumen.porServicio.map((f) => (
              <tr key={f.servicio + f.precioUnitario} className="border-b border-navy/5">
                <td className="p-2">{f.servicio}</td>
                <td className="p-2 text-right">{f.unidades}</td>
                <td className="p-2 text-right">{money(f.precioUnitario)}</td>
                <td className="p-2 text-right">{money(f.subtotal)}</td>
                <td className="p-2 text-right">{money(parseFloat(f.subtotal) * (1 + IVA_PCT / 100))}</td>
              </tr>
            ))}
            <tr className="font-semibold">
              <td className="p-2">Total</td>
              <td className="p-2 text-right">{v.unidades}</td>
              <td className="p-2"></td>
              <td className="p-2 text-right">{money(v.subtotal)}</td>
              <td className="p-2 text-right">{money(v.total)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Turnos */}
      <section id="turnos" className="space-y-3 scroll-mt-28">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg">Turnos</h2>
          <button className="btn-ghost text-sm" onClick={() => setShowForm(!showForm)}>
            + Agregar turnos
          </button>
        </div>

        <div className="card p-4 flex flex-wrap items-end gap-2">
          <div>
            <label className="label">Asignar cuidador a los turnos programados</label>
            <select className="input min-w-[14rem]" value={cuidadorLote} onChange={(e) => setCuidadorLote(e.target.value)}>
              <option value="">Sin asignar (quitar)</option>
              {trabajadores.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nombre}
                </option>
              ))}
            </select>
          </div>
          <button className="btn-primary text-sm" type="button" onClick={() => asignarTodos(true)} disabled={!cuidadorLote}>
            Asignar a los sin cuidador
          </button>
          <button className="btn-ghost text-sm" type="button" onClick={() => asignarTodos(false)}>
            Asignar a todos
          </button>
          <p className="text-xs text-navy/50 w-full">
            Solo afecta turnos programados que requieren cuidador. Para un turno puntual, usá el selector de cada fila.
          </p>
          {msgLote && <p className="text-sm text-teal w-full">{msgLote}</p>}
        </div>

        {showForm && (
          <form onSubmit={crearTurnos} className="card p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
            <div className="sm:col-span-2">
              <label className="label">Servicio</label>
              <select
                className="input"
                required
                value={form.servicioId}
                onChange={(e) => setForm({ ...form, servicioId: e.target.value })}
              >
                <option value="">Elegir…</option>
                {servicios.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nombre} — {money(s.precioSinIva)} + IVA
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Desde</label>
              <input className="input" type="time" value={form.horaInicio} onChange={(e) => setForm({ ...form, horaInicio: e.target.value })} />
            </div>
            <div>
              <label className="label">Hasta</label>
              <input className="input" type="time" value={form.horaFin} onChange={(e) => setForm({ ...form, horaFin: e.target.value })} />
            </div>

            <div className="sm:col-span-4">
              <label className="label">Fechas</label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  className="input max-w-[11rem]"
                  type="date"
                  value={form.fechaSuelta}
                  min={programa.fechaInicio.slice(0, 10)}
                  max={programa.fechaFin.slice(0, 10)}
                  onChange={(e) => setForm({ ...form, fechaSuelta: e.target.value })}
                />
                <button
                  type="button"
                  className="btn-ghost text-sm"
                  onClick={() =>
                    form.fechaSuelta &&
                    setForm({ ...form, fechas: Array.from(new Set([...form.fechas, form.fechaSuelta])).sort(), fechaSuelta: "" })
                  }
                >
                  Agregar fecha
                </button>
                <span className="text-navy/40 text-sm">o todos los</span>
                {DIAS.map((d) => (
                  <label key={d.value} className="text-sm flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={form.dias.includes(d.value)}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          dias: e.target.checked ? [...form.dias, d.value] : form.dias.filter((x) => x !== d.value),
                        })
                      }
                    />
                    {d.label}
                  </label>
                ))}
                <button type="button" className="btn-ghost text-sm" onClick={rellenarPorDias}>
                  del programa
                </button>
              </div>
              {form.fechas.length > 0 && (
                <div className="flex flex-wrap gap-1 mt-2">
                  {form.fechas.map((f) => (
                    <button
                      type="button"
                      key={f}
                      className="badge bg-teal/15 text-teal"
                      title="Quitar"
                      onClick={() => setForm({ ...form, fechas: form.fechas.filter((x) => x !== f) })}
                    >
                      {diaCorto(f)} ✕
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label className="label">Cuidador</label>
              <select className="input" value={form.trabajadorId} onChange={(e) => setForm({ ...form, trabajadorId: e.target.value })}>
                <option value="">Sin asignar</option>
                {trabajadores.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nombre}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Profesional (opcional)</label>
              <select className="input" value={form.profesionalId} onChange={(e) => setForm({ ...form, profesionalId: e.target.value })}>
                <option value="">—</option>
                {profesionales.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nombre}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Costo profesional ($)</label>
              <input
                className="input"
                type="number"
                step="0.01"
                value={form.costoProfesional}
                onChange={(e) => setForm({ ...form, costoProfesional: e.target.value })}
              />
            </div>
            <label className="text-sm flex items-center gap-2 pb-2">
              <input
                type="checkbox"
                checked={form.requiereCuidador}
                onChange={(e) => setForm({ ...form, requiereCuidador: e.target.checked })}
              />
              Requiere cuidador
            </label>
            <div className="sm:col-span-4">
              <label className="label">Indicaciones del turno (vacío = las del programa)</label>
              <input className="input" value={form.indicaciones} onChange={(e) => setForm({ ...form, indicaciones: e.target.value })} />
            </div>
            <div className="sm:col-span-4 flex gap-2">
              <button className="btn-primary text-sm" type="submit" disabled={form.fechas.length === 0}>
                Crear {form.fechas.length} turno(s)
              </button>
              <button className="btn-ghost text-sm" type="button" onClick={() => setShowForm(false)}>
                Cancelar
              </button>
            </div>
          </form>
        )}

        {Array.from(semanas.entries()).map(([lunes, ts]) => (
          <div key={lunes} className="card overflow-x-auto">
            <p className="px-3 pt-3 text-xs font-semibold text-navy/60 uppercase tracking-wide">Semana del {diaCorto(lunes)}</p>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left border-b border-navy/10 text-navy/60">
                  <th className="p-2">Fecha</th>
                  <th className="p-2">Horario</th>
                  <th className="p-2">Servicio</th>
                  <th className="p-2">Cuidador</th>
                  <th className="p-2">Estado</th>
                  <th className="p-2 text-right">Precio c/IVA</th>
                  <th className="p-2 text-right">Costo</th>
                  <th className="p-2 text-right">Margen</th>
                  <th className="p-2"></th>
                </tr>
              </thead>
              <tbody>
                {ts.map((t) => {
                  const e = t.economia;
                  const anulado = t.estado === "CANCELADO" || t.estado === "REPROGRAMADO";
                  return (
                    <tr key={t.id} className={`border-b border-navy/5 align-top ${anulado ? "opacity-50" : ""}`}>
                      <td className="p-2 whitespace-nowrap font-semibold">{diaCorto(t.fecha)}</td>
                      <td className="p-2 whitespace-nowrap">
                        {t.horaInicio}–{t.horaFin}
                        <span className="block text-xs text-navy/50">{num(t.horas, 1)} h</span>
                      </td>
                      <td className="p-2">
                        {t.servicio.nombre}
                        {t.indicaciones && <span className="block text-xs text-amber-800">⚠ {t.indicaciones}</span>}
                        {t.notas && <span className="block text-xs text-navy/50">{t.notas}</span>}
                        {t.motivo && <span className="block text-xs text-red-600">Motivo: {t.motivo}</span>}
                      </td>
                      <td className="p-2">
                        {t.requiereCuidador ? (
                          <select
                            className="input text-xs py-1"
                            value={t.trabajadorId ?? ""}
                            disabled={anulado}
                            onChange={(ev) => asignar(t, ev.target.value)}
                          >
                            <option value="">Sin asignar</option>
                            {trabajadores.map((w) => (
                              <option key={w.id} value={w.id}>
                                {w.nombre}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-xs text-navy/60">No requiere cuidador</span>
                        )}
                        {t.profesional && <span className="block text-xs text-navy/60">Profesional: {t.profesional.nombre}</span>}
                      </td>
                      <td className="p-2">
                        <span className={`badge ${ESTADO_COLOR[t.estado]}`}>{ESTADO_TURNO_SERVICIO_LABELS[t.estado]}</span>
                      </td>
                      <td className="p-2 text-right">{money(e.total)}</td>
                      <td className="p-2 text-right" title={e.costoEstimado ? "Estimado: sin cuidador asignado" : undefined}>
                        {money(e.costo)}
                        {e.costoEstimado && <span className="text-navy/40">*</span>}
                      </td>
                      <td className={`p-2 text-right whitespace-nowrap ${e.alertaMargen ? "text-amber-700 font-semibold" : "text-teal"}`}>
                        {num(e.margenPct, 0)}% {e.alertaMargen && <span title={`Margen por debajo del ${MARGEN_MINIMO_PCT}%`}>⚠️</span>}
                      </td>
                      <td className="p-2 text-right whitespace-nowrap text-xs space-x-2">
                        {t.estado === "PROGRAMADO" && (
                          <>
                            <button className="text-teal hover:underline" onClick={() => marcar(t, "REALIZADO")}>
                              Realizado
                            </button>
                            <button className="text-amber-700 hover:underline" onClick={() => reprogramar(t)}>
                              Reprogramar
                            </button>
                            <button className="text-red-500 hover:underline" onClick={() => marcar(t, "CANCELADO")}>
                              Cancelar
                            </button>
                          </>
                        )}
                        {(t.estado === "REALIZADO" || t.estado === "CANCELADO") && (
                          <button className="text-navy/60 hover:underline" onClick={() => marcar(t, "PROGRAMADO")}>
                            Deshacer
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ))}
        {turnos.length === 0 && <p className="text-sm text-navy/50">Todavía no hay turnos cargados.</p>}
        <p className="text-xs text-navy/40">
          Costo = horas reales del turno × costo hora de Configuración (diurna {money(data.cfg.tarifaHoraDiurna)} /
          nocturna {money(data.cfg.tarifaHoraNocturna)}), más el costo de profesional si se cargó. Margen sobre el
          precio sin IVA. * = estimado, sin cuidador asignado.
        </p>
      </section>

      {/* Facturación semanal */}
      <section id="facturacion" className="space-y-3 scroll-mt-28">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="font-display text-lg">Facturación semanal</h2>
            <p className="text-xs text-navy/50">
              {programa.modoFacturacion === "ADELANTADO"
                ? "Por adelantado: se factura lo programado de la semana; lo que después se cancela o reprograma se acredita en la factura siguiente."
                : "Al cierre: cada semana (lunes a domingo) se factura solo lo realizado."}
            </p>
          </div>
          <div className="flex items-end gap-2">
            <div>
              <label className="label">Facturar hasta</label>
              <input className="input" type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} />
            </div>
            <button className="btn-accent text-sm" onClick={generarCobros}>
              Generar / actualizar
            </button>
          </div>
        </div>
        {msg && <p className="text-sm text-teal">{msg}</p>}
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left border-b border-navy/10 text-navy/60">
                <th className="p-2">Semana</th>
                <th className="p-2">Detalle</th>
                <th className="p-2 text-right">Subtotal</th>
                <th className="p-2 text-right">Crédito</th>
                <th className="p-2 text-right">IVA</th>
                <th className="p-2 text-right">Total</th>
                <th className="p-2">Estado</th>
                <th className="p-2"></th>
              </tr>
            </thead>
            <tbody>
              {programa.cobros.map((c) => (
                <tr key={c.id} className="border-b border-navy/5">
                  <td className="p-2 whitespace-nowrap">{diaCorto(c.semanaInicio)}</td>
                  <td className="p-2 text-xs">{c.notas || `${c.unidades} unidades`}</td>
                  <td className="p-2 text-right">{money(c.subtotal)}</td>
                  <td className="p-2 text-right">{parseFloat(c.credito) > 0 ? `− ${money(c.credito)}` : "—"}</td>
                  <td className="p-2 text-right">{money(c.iva)}</td>
                  <td className="p-2 text-right font-semibold">{money(c.total)}</td>
                  <td className="p-2">
                    <span className={`badge ${COBRO_COLOR[c.estado]}`}>{ESTADO_COBRO_LABELS[c.estado]}</span>
                  </td>
                  <td className="p-2 text-right text-xs whitespace-nowrap space-x-2">
                    {c.estado !== "COBRADO" && (
                      <button className="text-teal hover:underline" onClick={() => api(`/api/cobros-semanales/${c.id}`, "PUT", { estado: "COBRADO" })}>
                        Cobrado
                      </button>
                    )}
                    {c.estado === "PENDIENTE" && (
                      <button className="text-red-500 hover:underline" onClick={() => api(`/api/cobros-semanales/${c.id}`, "PUT", { estado: "ATRASADO" })}>
                        Atrasado
                      </button>
                    )}
                    {c.estado !== "PENDIENTE" && (
                      <button className="text-navy/60 hover:underline" onClick={() => api(`/api/cobros-semanales/${c.id}`, "PUT", { estado: "PENDIENTE" })}>
                        Reabrir
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {programa.cobros.length === 0 && (
                <tr>
                  <td colSpan={8} className="p-4 text-center text-navy/50">
                    Sin cobros semanales todavía.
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
