"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { dateInput, currentMonth, monthLabel, shiftMonth, PLAN_LABELS, ESTADO_CLIENTE_LABELS } from "@/lib/format";
import CalendarGrid from "@/components/CalendarGrid";

const DIAS_CHECKBOX = [
  { label: "Lun", value: 1 },
  { label: "Mar", value: 2 },
  { label: "Mié", value: 3 },
  { label: "Jue", value: 4 },
  { label: "Vie", value: 5 },
  { label: "Sáb", value: 6 },
  { label: "Dom", value: 0 },
];

type Cliente = {
  id: string;
  nombrePaciente: string;
  familiaResponsable: string;
  plan: string | null;
  estado: string;
};

type Trabajador = { id: string; nombre: string; estado: string };

type Asignacion = {
  id: string;
  trabajadorId: string;
  trabajador: { nombre: string };
  diasSemana: number[];
  horaInicio: string;
  horaFin: string;
  fechaInicio: string;
  fechaFin: string | null;
  activa: boolean;
};

type Turno = {
  id: string;
  fecha: string;
  horaInicio: string;
  horaFin: string;
  estado: string;
  trabajadorId: string;
};

// Turno / programa por unidad (servicios por sesión/visita).
type TurnoServicio = {
  id: string;
  fecha: string;
  horaInicio: string;
  horaFin: string;
  trabajadorId: string | null;
  requiereCuidador: boolean;
  servicio: { nombre: string };
  trabajador: { nombre: string } | null;
  profesional: { nombre: string } | null;
  programa: { id: string };
};
type ProgramaResumen = {
  id: string;
  nombre: string;
  cotizacion: string | null;
  fechaInicio: string;
  fechaFin: string;
  totalTurnos: number;
  sinCuidador: number;
};

const EMPTY_FORM = {
  trabajadorId: "",
  diasSemana: [] as number[],
  horaInicio: "08:00",
  horaFin: "16:00",
  fechaInicio: dateInput(new Date()),
  fechaFin: "",
  notas: "",
};

export default function ClienteDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [cliente, setCliente] = useState<Cliente | null>(null);
  const [trabajadores, setTrabajadores] = useState<Trabajador[]>([]);
  const [asignaciones, setAsignaciones] = useState<Asignacion[]>([]);
  const [mes, setMes] = useState(currentMonth());
  const [turnos, setTurnos] = useState<Turno[]>([]);
  const [turnosServicio, setTurnosServicio] = useState<TurnoServicio[]>([]);
  const [programas, setProgramas] = useState<ProgramaResumen[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [nombresPorTrabajador, setNombresPorTrabajador] = useState<Record<string, string>>({});

  function loadCliente() {
    fetch(`/api/clientes/${id}`)
      .then((r) => r.json())
      .then(setCliente);
  }

  function loadAsignaciones() {
    fetch(`/api/asignaciones?clienteId=${id}`)
      .then((r) => r.json())
      .then((d) => {
        setAsignaciones(d);
        const map: Record<string, string> = {};
        d.forEach((a: Asignacion) => (map[a.trabajadorId] = a.trabajador.nombre));
        setNombresPorTrabajador(map);
      });
  }

  function loadTurnos() {
    fetch(`/api/turnos?clienteId=${id}&mes=${mes}`)
      .then((r) => r.json())
      .then(setTurnos);
    fetch(`/api/turnos-servicio?clienteId=${id}&mes=${mes}`)
      .then((r) => r.json())
      .then((d) => setTurnosServicio(Array.isArray(d) ? d : []));
  }

  useEffect(() => {
    loadCliente();
    loadAsignaciones();
    fetch(`/api/programas?clienteId=${id}`)
      .then((r) => r.json())
      .then((d) => setProgramas(Array.isArray(d) ? d : []));
    fetch("/api/trabajadores")
      .then((r) => r.json())
      .then((d) => setTrabajadores(d.filter((t: Trabajador) => t.estado === "ACTIVO")));
  }, [id]);

  useEffect(loadTurnos, [id, mes]);

  function toggleDia(dia: number) {
    setForm((f) => ({
      ...f,
      diasSemana: f.diasSemana.includes(dia) ? f.diasSemana.filter((d) => d !== dia) : [...f.diasSemana, dia],
    }));
  }

  async function crearAsignacion(e: React.FormEvent) {
    e.preventDefault();
    if (editId) {
      await fetch(`/api/asignaciones/${editId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, fechaFin: form.fechaFin || null, activa: true }),
      });
    } else {
      await fetch("/api/asignaciones", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, clienteId: id, fechaFin: form.fechaFin || null }),
      });
    }
    setShowForm(false);
    setEditId(null);
    setForm(EMPTY_FORM);
    loadAsignaciones();
    loadTurnos();
  }

  function startEditAsignacion(a: Asignacion) {
    setEditId(a.id);
    setForm({
      trabajadorId: a.trabajadorId,
      diasSemana: a.diasSemana,
      horaInicio: a.horaInicio,
      horaFin: a.horaFin,
      fechaInicio: dateInput(a.fechaInicio),
      fechaFin: a.fechaFin ? dateInput(a.fechaFin) : "",
      notas: "",
    });
    setShowForm(true);
  }

  function cancelarForm() {
    setShowForm(false);
    setEditId(null);
    setForm(EMPTY_FORM);
  }

  async function finalizarAsignacion(asignacionId: string) {
    if (!confirm("¿Finalizar esta asignación? Los turnos ya generados quedan como historial.")) return;
    await fetch(`/api/asignaciones/${asignacionId}`, { method: "DELETE" });
    loadAsignaciones();
  }

  if (!cliente) return <p className="text-navy/60">Cargando…</p>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="font-display text-2xl">{cliente.nombrePaciente}</h1>
          <p className="text-navy/60 text-sm">
            {cliente.familiaResponsable} · {cliente.plan ? PLAN_LABELS[cliente.plan] : "Por hora (sin plan)"} ·{" "}
            <span className="font-semibold">{ESTADO_CLIENTE_LABELS[cliente.estado]}</span>
          </p>
        </div>
        <div className="flex gap-2">
          <Link href={`/clientes/${id}/valoracion`} className="btn-ghost text-sm">
            Ficha médica
          </Link>
          <Link href={`/clientes/${id}/historia`} className="btn-ghost text-sm">
            Ver historia clínica
          </Link>
          <Link href={`/clientes/${id}/informes/nuevo`} className="btn-accent text-sm">
            + Informe diario
          </Link>
        </div>
      </div>

      {programas.length > 0 && (
        <div className="card p-5 space-y-2">
          <h2 className="font-display text-lg">Programas por unidad (sesiones / visitas)</h2>
          <p className="text-xs text-navy/50">
            Los turnos de estos programas se gestionan dentro de cada programa: ahí se asigna el cuidador, se marcan
            realizados y se factura por semana.
          </p>
          {programas.map((p) => (
            <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-navy/5 pt-2">
              <div className="text-sm">
                <span className="font-semibold">{p.nombre}</span>
                {p.cotizacion && <span className="text-navy/50"> · Cotización {p.cotizacion}</span>}
                <span className="text-navy/50">
                  {" "}
                  · {p.totalTurnos} turnos
                  {p.sinCuidador > 0 && <span className="text-red-600"> · {p.sinCuidador} sin cuidador</span>}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link href={`/programas/${p.id}/contrato`} className="btn-ghost text-sm">
                  Contrato (PDF)
                </Link>
                <Link href={`/programas/${p.id}`} className="btn-accent text-sm">
                  Ver turnos y asignar cuidador
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="card p-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-display text-lg">Cuidadores asignados (fijo)</h2>
          <button
            className="btn-primary text-sm"
            onClick={() => (showForm ? cancelarForm() : setShowForm(true))}
          >
            + Nueva asignación
          </button>
        </div>

        {showForm && (
          <form onSubmit={crearAsignacion} className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4 border-b border-navy/10 pb-4">
            {editId && (
              <div className="sm:col-span-2 rounded-lg bg-champagne/10 border border-champagne/30 p-2 text-sm text-navy/70">
                Editando asignación de <strong>{nombresPorTrabajador[form.trabajadorId]}</strong>. El cuidador y la
                fecha de inicio no se pueden cambiar acá — si hay que cambiarlos, finalizá esta y creá una nueva.
              </div>
            )}
            <div>
              <label className="label">Cuidador</label>
              {editId ? (
                <div className="input bg-navy/5 text-navy/70">{nombresPorTrabajador[form.trabajadorId]}</div>
              ) : (
                <select
                  className="input"
                  required
                  value={form.trabajadorId}
                  onChange={(e) => setForm({ ...form, trabajadorId: e.target.value })}
                >
                  <option value="">Seleccionar…</option>
                  {trabajadores.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nombre}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div>
              <label className="label">Días de la semana</label>
              <div className="flex gap-2 flex-wrap">
                {DIAS_CHECKBOX.map((d) => (
                  <button
                    type="button"
                    key={d.value}
                    onClick={() => toggleDia(d.value)}
                    className={`px-2.5 py-1 rounded-full text-xs font-semibold border ${
                      form.diasSemana.includes(d.value)
                        ? "bg-teal text-white border-teal"
                        : "border-navy/20 text-navy/60"
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="label">Hora inicio</label>
              <input
                className="input"
                type="time"
                required
                value={form.horaInicio}
                onChange={(e) => setForm({ ...form, horaInicio: e.target.value })}
              />
            </div>
            <div>
              <label className="label">Hora fin</label>
              <input
                className="input"
                type="time"
                required
                value={form.horaFin}
                onChange={(e) => setForm({ ...form, horaFin: e.target.value })}
              />
            </div>
            <div>
              <label className="label">Vigencia desde</label>
              {editId ? (
                <div className="input bg-navy/5 text-navy/70">{form.fechaInicio}</div>
              ) : (
                <input
                  className="input"
                  type="date"
                  required
                  value={form.fechaInicio}
                  onChange={(e) => setForm({ ...form, fechaInicio: e.target.value })}
                />
              )}
            </div>
            <div>
              <label className="label">Vigencia hasta (opcional)</label>
              <input
                className="input"
                type="date"
                value={form.fechaFin}
                onChange={(e) => setForm({ ...form, fechaFin: e.target.value })}
              />
              <p className="text-xs text-navy/40 mt-1">
                Dejalo vacío para cobertura indefinida/continua. Solo poné fecha si de verdad se sabe que termina un
                día puntual.
              </p>
            </div>
            <div className="sm:col-span-2 flex gap-2">
              <button className="btn-primary" type="submit" disabled={form.diasSemana.length === 0}>
                {editId ? "Guardar cambios" : "Crear y generar turnos"}
              </button>
              <button className="btn-ghost" type="button" onClick={cancelarForm}>
                Cancelar
              </button>
            </div>
          </form>
        )}

        <table className="w-full text-sm">
          <thead>
            <tr className="text-left border-b border-navy/10 text-navy/60">
              <th className="p-2">Cuidador</th>
              <th className="p-2">Días</th>
              <th className="p-2">Horario</th>
              <th className="p-2">Vigencia</th>
              <th className="p-2">Estado</th>
              <th className="p-2"></th>
            </tr>
          </thead>
          <tbody>
            {asignaciones.map((a) => (
              <tr key={a.id} className="border-b border-navy/5">
                <td className="p-2 font-semibold">{a.trabajador.nombre}</td>
                <td className="p-2">
                  {a.diasSemana
                    .slice()
                    .sort()
                    .map((d) => DIAS_CHECKBOX.find((x) => x.value === d)?.label)
                    .join(", ")}
                </td>
                <td className="p-2">
                  {a.horaInicio} - {a.horaFin}
                </td>
                <td className="p-2">
                  {new Date(a.fechaInicio).toLocaleDateString("es-UY")}
                  {a.fechaFin ? ` → ${new Date(a.fechaFin).toLocaleDateString("es-UY")}` : ""}
                </td>
                <td className="p-2">
                  <span className={`badge ${a.activa ? "bg-teal/15 text-teal" : "bg-navy/10 text-navy"}`}>
                    {a.activa ? "Activa" : "Finalizada"}
                  </span>
                </td>
                <td className="p-2 text-right whitespace-nowrap">
                  {a.activa && (
                    <>
                      <button className="text-teal hover:underline mr-3" onClick={() => startEditAsignacion(a)}>
                        Editar
                      </button>
                      <button className="text-red-500 hover:underline" onClick={() => finalizarAsignacion(a.id)}>
                        Finalizar
                      </button>
                    </>
                  )}
                </td>
              </tr>
            ))}
            {asignaciones.length === 0 && (
              <tr>
                <td colSpan={6} className="p-4 text-center text-navy/50">
                  Sin asignaciones fijas todavía.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="card p-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-display text-lg">Cobertura del mes</h2>
          <div className="flex items-center gap-2 text-sm">
            <button className="btn-ghost px-2 py-1" onClick={() => setMes(shiftMonth(mes, -1))}>
              ←
            </button>
            <span className="font-semibold capitalize w-32 text-center">{monthLabel(mes)}</span>
            <button className="btn-ghost px-2 py-1" onClick={() => setMes(shiftMonth(mes, 1))}>
              →
            </button>
          </div>
        </div>
        <CalendarGrid
          mes={mes}
          renderDay={(fecha) => {
            const delDia = turnos.filter((t) => t.fecha.slice(0, 10) === dateInput(fecha));
            const delDiaServicio = turnosServicio.filter((t) => t.fecha.slice(0, 10) === dateInput(fecha));
            return (
              <div className="space-y-0.5">
                {delDiaServicio.map((t) => {
                  const quien = t.trabajador?.nombre ?? (t.requiereCuidador ? "Sin asignar" : t.profesional?.nombre ?? "Profesional");
                  return (
                    <Link
                      key={t.id}
                      href={`/programas/${t.programa.id}`}
                      className={`block truncate rounded px-1 hover:underline ${
                        t.requiereCuidador && !t.trabajadorId ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-800"
                      }`}
                      title={`${t.servicio.nombre} · ${quien} · ${t.horaInicio}-${t.horaFin}`}
                    >
                      {t.horaInicio} {quien.split(" ")[0]}
                    </Link>
                  );
                })}
                {delDia.map((t) => (
                  <div
                    key={t.id}
                    className={`truncate rounded px-1 ${
                      t.estado === "NO_TRABAJADO" ? "bg-red-100 text-red-600 line-through" : "bg-teal/15 text-teal"
                    }`}
                    title={`${nombresPorTrabajador[t.trabajadorId] ?? ""} ${t.horaInicio}-${t.horaFin}`}
                  >
                    {nombresPorTrabajador[t.trabajadorId]?.split(" ")[0]}
                  </div>
                ))}
              </div>
            );
          }}
        />
      </div>
    </div>
  );
}
