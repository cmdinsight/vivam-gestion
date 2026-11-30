"use client";

import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { money, num, currentMonth, monthLabel, shiftMonth, dateInput, diaCorto, ESTADO_TURNO_SERVICIO_LABELS } from "@/lib/format";
import Link from "next/link";
import CalendarGrid from "@/components/CalendarGrid";

type Trabajador = {
  id: string;
  nombre: string;
  contacto: string | null;
  fechaIngreso: string;
  categoriaLaboral: string | null;
  tipoTarifa: string;
  tarifa: string;
  cuentaBancaria: string | null;
  diasLicenciaAnualesOverride: number | null;
  proximaFechaLicenciaEstimada: string | null;
  estado: string;
  notas: string | null;
};

type Cliente = { id: string; nombrePaciente: string };

type TurnoT = {
  id: string;
  fecha: string;
  horaInicio: string;
  horaFin: string;
  horas: string;
  estado: string;
  motivo: string | null;
  editado: boolean;
  origenManual: boolean;
  cliente: { nombrePaciente: string } | null;
};

type Resumen = {
  calculo: {
    horasTotales: string;
    sueldoNominal: string;
    bpsPatronal: string;
    bse: string;
    aguinaldoProvision: string;
    licenciaProvision: string;
    cargasCorrientes: string;
    costoTotalMes: string;
  };
  procesado: boolean;
  liquidacion?: {
    sueldoNominal: string;
    pagado: boolean;
    fechaPago: string | null;
    montoPagado: string | null;
  } | null;
  turnos: TurnoT[];
  // Turnos de programas por unidad (servicios por sesión/visita). Los
  // REALIZADOS suman sus horas a la liquidación de cuidadores por hora.
  turnosServicio?: {
    id: string;
    fecha: string;
    horaInicio: string;
    horaFin: string;
    horas: string;
    estado: string;
    servicio: { nombre: string };
    programa: { id: string; nombre: string; cliente: { nombrePaciente: string } };
  }[];
  saldoAguinaldo: string;
  saldoLicencia: string;
  movimientos: { id: string; tipo: string; mes: string; monto: string; esPago: boolean; descripcion: string | null; fecha: string }[];
};

const ESTADO_TURNO_LABELS: Record<string, string> = {
  PROGRAMADO: "Programado",
  TRABAJADO: "Trabajado",
  NO_TRABAJADO: "No trabajado",
};

export default function TrabajadorDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [trabajador, setTrabajador] = useState<Trabajador | null>(null);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [mes, setMes] = useState(currentMonth());
  const [resumen, setResumen] = useState<Resumen | null>(null);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");
  const [pagoMonto, setPagoMonto] = useState("");
  const [pagoFecha, setPagoFecha] = useState(dateInput(new Date()));

  const [showManual, setShowManual] = useState(false);
  const [manualForm, setManualForm] = useState({
    fecha: dateInput(new Date()),
    horaInicio: "08:00",
    horaFin: "16:00",
    clienteId: "",
  });

  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({ horaInicio: "", horaFin: "", estado: "PROGRAMADO", motivo: "" });

  function loadTrabajador() {
    fetch(`/api/trabajadores/${id}`)
      .then((r) => r.json())
      .then(setTrabajador);
  }

  // El Panel enlaza con ?mes=AAAA-MM#sueldo para ir directo a pagar.
  useEffect(() => {
    const m = new URLSearchParams(window.location.search).get("mes");
    if (m && /^\d{4}-\d{2}$/.test(m)) setMes(m);
  }, []);
  useEffect(() => {
    if (resumen && window.location.hash === "#sueldo") {
      document.getElementById("sueldo")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [resumen]);

  async function marcarSueldoPagado() {
    setMsg("");
    if (!resumen?.procesado && !confirm(`Para marcar el sueldo pagado se cierra (procesa) ${monthLabel(mes)}: después no se pueden cambiar sus turnos. ¿Seguir?`)) return;
    const res = await fetch("/api/liquidacion/sueldo-pagado", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ trabajadorId: id, mes, monto: pagoMonto || null, fechaPago: pagoFecha }),
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setMsg(d.error || "No se pudo registrar el pago.");
      return;
    }
    setPagoMonto("");
    loadResumen();
  }

  async function deshacerSueldoPagado() {
    if (!confirm("¿Desmarcar el pago del sueldo de este mes?")) return;
    await fetch("/api/liquidacion/sueldo-pagado", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ trabajadorId: id, mes, deshacer: true }),
    });
    loadResumen();
  }

  // Solo se aplica la respuesta del último pedido: al llegar con ?mes= desde
  // el Panel se piden dos meses casi a la vez y el primero podía pisar al otro.
  const ultimoPedido = useRef(0);
  function loadResumen() {
    const pedido = ++ultimoPedido.current;
    setLoading(true);
    fetch(`/api/trabajadores/${id}/resumen?mes=${mes}`)
      .then((r) => r.json())
      .then((d) => {
        if (pedido !== ultimoPedido.current) return;
        setResumen(d);
        setLoading(false);
      });
  }

  useEffect(() => {
    loadTrabajador();
    fetch("/api/clientes")
      .then((r) => r.json())
      .then((d) => setClientes(d.filter((c: { estado: string }) => c.estado === "ACTIVO")));
  }, [id]);

  useEffect(loadResumen, [id, mes]);

  async function agregarManual(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    const res = await fetch("/api/turnos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ trabajadorId: id, ...manualForm, clienteId: manualForm.clienteId || null }),
    });
    if (!res.ok) {
      const d = await res.json();
      setMsg(d.error);
      return;
    }
    setShowManual(false);
    loadResumen();
  }

  function empezarEdicion(t: TurnoT) {
    setEditandoId(t.id);
    setEditForm({ horaInicio: t.horaInicio, horaFin: t.horaFin, estado: t.estado, motivo: t.motivo || "" });
  }

  async function guardarEdicion() {
    await fetch(`/api/turnos/${editandoId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(editForm),
    });
    setEditandoId(null);
    loadResumen();
  }

  async function eliminarTurno(turnoId: string) {
    if (!confirm("¿Eliminar este turno?")) return;
    await fetch(`/api/turnos/${turnoId}`, { method: "DELETE" });
    loadResumen();
  }

  async function procesarMes() {
    setMsg("");
    const res = await fetch("/api/liquidacion/procesar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ trabajadorId: id, mes }),
    });
    if (!res.ok) {
      const d = await res.json();
      setMsg(d.error);
      return;
    }
    loadResumen();
  }

  async function pagar(tipo: "AGUINALDO" | "LICENCIA") {
    setMsg("");
    const res = await fetch("/api/liquidacion/pagar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ trabajadorId: id, tipo }),
    });
    if (!res.ok) {
      const d = await res.json();
      setMsg(d.error);
      return;
    }
    loadResumen();
  }

  async function guardarDatos(e: React.FormEvent) {
    e.preventDefault();
    if (!trabajador) return;
    await fetch(`/api/trabajadores/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...trabajador, tarifa: parseFloat(trabajador.tarifa) }),
    });
    setMsg("Datos guardados.");
  }

  if (!trabajador) return <p className="text-navy/60">Cargando…</p>;

  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl">{trabajador.nombre}</h1>
      {msg && <p className="text-sm text-teal">{msg}</p>}

      <form onSubmit={guardarDatos} className="card p-5 grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label className="label">Contacto</label>
          <input
            className="input"
            value={trabajador.contacto || ""}
            onChange={(e) => setTrabajador({ ...trabajador, contacto: e.target.value })}
          />
        </div>
        <div>
          <label className="label">Categoría laboral</label>
          <input
            className="input"
            value={trabajador.categoriaLaboral || ""}
            onChange={(e) => setTrabajador({ ...trabajador, categoriaLaboral: e.target.value })}
          />
        </div>
        <div>
          <label className="label">Cuenta bancaria</label>
          <input
            className="input"
            value={trabajador.cuentaBancaria || ""}
            onChange={(e) => setTrabajador({ ...trabajador, cuentaBancaria: e.target.value })}
          />
        </div>
        <div>
          <label className="label">Tipo de tarifa</label>
          <select
            className="input"
            value={trabajador.tipoTarifa}
            onChange={(e) => setTrabajador({ ...trabajador, tipoTarifa: e.target.value })}
          >
            <option value="HORA">Por hora</option>
            <option value="MENSUAL">Mensual fijo</option>
          </select>
        </div>
        {trabajador.tipoTarifa === "MENSUAL" ? (
          <div>
            <label className="label">Tarifa ($/mes)</label>
            <input
              className="input"
              type="number"
              step="0.01"
              value={trabajador.tarifa}
              onChange={(e) => setTrabajador({ ...trabajador, tarifa: e.target.value })}
            />
          </div>
        ) : (
          <div>
            <label className="label">Tarifa</label>
            <p className="text-sm text-navy/50 pt-2">
              Tarifa fija diurna/nocturna por turno (Configuración), no se edita por cuidador.
            </p>
          </div>
        )}
        <div>
          <label className="label">Estado</label>
          <select
            className="input"
            value={trabajador.estado}
            onChange={(e) => setTrabajador({ ...trabajador, estado: e.target.value })}
          >
            <option value="ACTIVO">Activo</option>
            <option value="INACTIVO">Inactivo</option>
          </select>
        </div>
        <div>
          <label className="label">Días de licencia/año (override, opcional)</label>
          <input
            className="input"
            type="number"
            value={trabajador.diasLicenciaAnualesOverride ?? ""}
            placeholder="Usa el valor global"
            onChange={(e) =>
              setTrabajador({
                ...trabajador,
                diasLicenciaAnualesOverride: e.target.value ? parseInt(e.target.value) : null,
              })
            }
          />
        </div>
        <div>
          <label className="label">Próxima fecha de licencia estimada</label>
          <input
            className="input"
            type="date"
            value={dateInput(trabajador.proximaFechaLicenciaEstimada)}
            onChange={(e) => setTrabajador({ ...trabajador, proximaFechaLicenciaEstimada: e.target.value || null })}
          />
        </div>
        <div className="sm:col-span-3">
          <button className="btn-primary" type="submit">
            Guardar datos
          </button>
        </div>
      </form>

      <div className="flex items-center gap-2 text-sm">
        <button className="btn-ghost px-2 py-1" onClick={() => setMes(shiftMonth(mes, -1))}>
          ←
        </button>
        <span className="font-semibold capitalize w-36 text-center">{monthLabel(mes)}</span>
        <button className="btn-ghost px-2 py-1" onClick={() => setMes(shiftMonth(mes, 1))}>
          →
        </button>
      </div>

      {loading || !resumen ? (
        <p className="text-navy/60">Cargando…</p>
      ) : (
        <>
          <div id="sueldo" className="card p-5 space-y-3 border-l-4 border-teal scroll-mt-24">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg capitalize">Sueldo de {monthLabel(mes)}</h2>
              {resumen.liquidacion?.pagado ? (
                <span className="badge bg-teal/15 text-teal">
                  Pagado {resumen.liquidacion.fechaPago ? new Date(resumen.liquidacion.fechaPago).toLocaleDateString("es-UY") : ""}
                </span>
              ) : resumen.procesado ? (
                <span className="badge bg-amber-100 text-amber-800">Procesado · falta pagar</span>
              ) : (
                <span className="badge bg-navy/10 text-navy">Mes abierto</span>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
              <div>
                <p className="label">Horas del mes</p>
                <p className="font-semibold">{num(resumen.calculo.horasTotales)} h</p>
              </div>
              <div>
                <p className="label">Sueldo nominal</p>
                <p className="font-semibold">{money(resumen.liquidacion?.sueldoNominal ?? resumen.calculo.sueldoNominal)}</p>
              </div>
              <div>
                <p className="label">Costo total para Vivam</p>
                <p className="font-semibold">{money(resumen.calculo.costoTotalMes)}</p>
              </div>
            </div>

            {resumen.liquidacion?.pagado ? (
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <span>
                  Pagado <span className="font-semibold">{money(resumen.liquidacion.montoPagado)}</span>
                  {resumen.liquidacion.fechaPago && <> el {new Date(resumen.liquidacion.fechaPago).toLocaleDateString("es-UY")}</>}.
                </span>
                <button className="text-navy/60 hover:underline text-xs" onClick={deshacerSueldoPagado}>
                  Desmarcar
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-end gap-2">
                {!resumen.procesado && (
                  <button className="btn-ghost text-sm" onClick={procesarMes}>
                    1. Procesar {monthLabel(mes)}
                  </button>
                )}
                <div>
                  <label className="label">Monto pagado</label>
                  <input
                    className="input max-w-[10rem]"
                    type="number"
                    step="0.01"
                    placeholder={Number(resumen.liquidacion?.sueldoNominal ?? resumen.calculo.sueldoNominal).toFixed(0)}
                    value={pagoMonto}
                    onChange={(e) => setPagoMonto(e.target.value)}
                  />
                </div>
                <div>
                  <label className="label">Fecha de pago</label>
                  <input className="input" type="date" value={pagoFecha} onChange={(e) => setPagoFecha(e.target.value)} />
                </div>
                <button className="btn-accent text-sm" onClick={marcarSueldoPagado}>
                  {resumen.procesado ? "Marcar sueldo pagado" : "2. Marcar sueldo pagado"}
                </button>
              </div>
            )}
            <p className="text-xs text-navy/50">
              Procesar cierra el cálculo del mes (después no se pueden cambiar sus turnos) y acredita la provisión de
              aguinaldo ({money(resumen.calculo.aguinaldoProvision)}) y licencia + salario vacacional (
              {money(resumen.calculo.licenciaProvision)}). Si marcás el pago sin procesar, se procesa solo. En
              &quot;Monto pagado&quot; poné lo que efectivamente le transferiste; vacío = sueldo nominal.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="card p-4">
              <p className="label">Horas del mes</p>
              <p className="font-display text-xl">{num(resumen.calculo.horasTotales)}</p>
            </div>
            <div className="card p-4">
              <p className="label">Sueldo nominal</p>
              <p className="font-display text-xl">{money(resumen.calculo.sueldoNominal)}</p>
            </div>
            <div className="card p-4">
              <p className="label">Cargas (BPS+BSE)</p>
              <p className="font-display text-xl">{money(resumen.calculo.cargasCorrientes)}</p>
            </div>
            <div className="card p-4">
              <p className="label">Costo total del mes</p>
              <p className="font-display text-xl text-navy">{money(resumen.calculo.costoTotalMes)}</p>
            </div>
          </div>


          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="card p-5">
              <p className="label">Saldo acumulado de aguinaldo</p>
              <p className="font-display text-2xl text-champagne mb-3">{money(resumen.saldoAguinaldo)}</p>
              <button
                className="btn-ghost text-sm"
                disabled={parseFloat(resumen.saldoAguinaldo) <= 0}
                onClick={() => pagar("AGUINALDO")}
              >
                Registrar pago de aguinaldo
              </button>
            </div>
            <div className="card p-5">
              <p className="label">Saldo acumulado de licencia + sal. vacacional</p>
              <p className="font-display text-2xl text-champagne mb-3">{money(resumen.saldoLicencia)}</p>
              <button
                className="btn-ghost text-sm"
                disabled={parseFloat(resumen.saldoLicencia) <= 0}
                onClick={() => pagar("LICENCIA")}
              >
                Registrar pago de licencia
              </button>
            </div>
          </div>

          <div className="card p-5">
            <h2 className="font-display text-lg mb-3">Calendario de turnos</h2>
            <CalendarGrid
              mes={mes}
              renderDay={(fecha) => {
                const delDia = resumen.turnos.filter((t) => t.fecha.slice(0, 10) === dateInput(fecha));
                const delDiaServicio = (resumen.turnosServicio ?? []).filter(
                  (t) => t.fecha.slice(0, 10) === dateInput(fecha) && (t.estado === "PROGRAMADO" || t.estado === "REALIZADO")
                );
                return (
                  <div className="space-y-0.5">
                    {delDiaServicio.map((t) => (
                      <Link
                        key={t.id}
                        href={`/programas/${t.programa.id}`}
                        className="block truncate rounded px-1 bg-amber-100 text-amber-800 hover:underline"
                        title={`${t.programa.cliente.nombrePaciente} · ${t.servicio.nombre} · ${t.horaInicio}-${t.horaFin}`}
                      >
                        {t.programa.cliente.nombrePaciente.split(" ")[0]}
                      </Link>
                    ))}
                    {delDia.map((t) => (
                      <div
                        key={t.id}
                        className={`truncate rounded px-1 ${
                          t.estado === "NO_TRABAJADO"
                            ? "bg-red-100 text-red-600 line-through"
                            : t.editado
                            ? "bg-champagne/20 text-champagne"
                            : "bg-teal/15 text-teal"
                        }`}
                        title={`${t.cliente?.nombrePaciente ?? "—"} ${t.horaInicio}-${t.horaFin}`}
                      >
                        {t.cliente?.nombrePaciente?.split(" ")[0] ?? "—"}
                      </div>
                    ))}
                  </div>
                );
              }}
            />
          </div>

          <div className="card p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-lg">Turnos del mes (detalle)</h2>
              <div className="flex gap-2">
                <a href={`/api/export/turnos?mes=${mes}`} className="btn-ghost text-sm">
                  Exportar CSV
                </a>
                {!resumen.procesado && (
                  <button className="btn-ghost text-sm" onClick={() => setShowManual(!showManual)}>
                    + Turno manual
                  </button>
                )}
              </div>
            </div>

            {showManual && (
              <form onSubmit={agregarManual} className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-end mb-4 border-b border-navy/10 pb-4">
                <div>
                  <label className="label">Fecha</label>
                  <input
                    className="input"
                    type="date"
                    required
                    value={manualForm.fecha}
                    onChange={(e) => setManualForm({ ...manualForm, fecha: e.target.value })}
                  />
                </div>
                <div>
                  <label className="label">Hora inicio</label>
                  <input
                    className="input"
                    type="time"
                    required
                    value={manualForm.horaInicio}
                    onChange={(e) => setManualForm({ ...manualForm, horaInicio: e.target.value })}
                  />
                </div>
                <div>
                  <label className="label">Hora fin</label>
                  <input
                    className="input"
                    type="time"
                    required
                    value={manualForm.horaFin}
                    onChange={(e) => setManualForm({ ...manualForm, horaFin: e.target.value })}
                  />
                </div>
                <div>
                  <label className="label">Cliente</label>
                  <select
                    className="input"
                    value={manualForm.clienteId}
                    onChange={(e) => setManualForm({ ...manualForm, clienteId: e.target.value })}
                  >
                    <option value="">—</option>
                    {clientes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nombrePaciente}
                      </option>
                    ))}
                  </select>
                </div>
                <button className="btn-primary" type="submit">
                  Agregar
                </button>
              </form>
            )}

            <table className="w-full text-sm">
              <thead>
                <tr className="text-left border-b border-navy/10 text-navy/60">
                  <th className="p-2">Fecha</th>
                  <th className="p-2">Cliente</th>
                  <th className="p-2">Horario</th>
                  <th className="p-2">Horas</th>
                  <th className="p-2">Estado</th>
                  <th className="p-2"></th>
                </tr>
              </thead>
              <tbody>
                {resumen.turnos.map((t) =>
                  editandoId === t.id ? (
                    <tr key={t.id} className="border-b border-navy/5 bg-navy/[0.02]">
                      <td className="p-2">{new Date(t.fecha).toLocaleDateString("es-UY")}</td>
                      <td className="p-2">{t.cliente?.nombrePaciente ?? "—"}</td>
                      <td className="p-2 flex gap-1">
                        <input
                          className="input"
                          type="time"
                          value={editForm.horaInicio}
                          onChange={(e) => setEditForm({ ...editForm, horaInicio: e.target.value })}
                        />
                        <input
                          className="input"
                          type="time"
                          value={editForm.horaFin}
                          onChange={(e) => setEditForm({ ...editForm, horaFin: e.target.value })}
                        />
                      </td>
                      <td className="p-2 text-navy/40">—</td>
                      <td className="p-2">
                        <select
                          className="input"
                          value={editForm.estado}
                          onChange={(e) => setEditForm({ ...editForm, estado: e.target.value })}
                        >
                          <option value="PROGRAMADO">Programado</option>
                          <option value="TRABAJADO">Trabajado</option>
                          <option value="NO_TRABAJADO">No trabajado</option>
                        </select>
                        {editForm.estado === "NO_TRABAJADO" && (
                          <input
                            className="input mt-1"
                            placeholder="Motivo (opcional)"
                            value={editForm.motivo}
                            onChange={(e) => setEditForm({ ...editForm, motivo: e.target.value })}
                          />
                        )}
                      </td>
                      <td className="p-2 text-right whitespace-nowrap">
                        <button className="text-teal hover:underline mr-2" onClick={guardarEdicion}>
                          Guardar
                        </button>
                        <button className="text-navy/50 hover:underline" onClick={() => setEditandoId(null)}>
                          Cancelar
                        </button>
                      </td>
                    </tr>
                  ) : (
                    <tr key={t.id} className="border-b border-navy/5">
                      <td className="p-2">{new Date(t.fecha).toLocaleDateString("es-UY")}</td>
                      <td className="p-2">{t.cliente?.nombrePaciente ?? "—"}</td>
                      <td className="p-2">
                        {t.horaInicio} - {t.horaFin}
                      </td>
                      <td className="p-2">{num(t.horas)}</td>
                      <td className="p-2">
                        <span
                          className={`badge ${
                            t.estado === "NO_TRABAJADO"
                              ? "bg-red-100 text-red-600"
                              : t.editado
                              ? "bg-champagne/20 text-champagne"
                              : "bg-teal/15 text-teal"
                          }`}
                        >
                          {ESTADO_TURNO_LABELS[t.estado]}
                          {t.editado ? " · editado" : ""}
                        </span>
                        {t.motivo && <p className="text-xs text-navy/50 mt-0.5">{t.motivo}</p>}
                      </td>
                      <td className="p-2 text-right whitespace-nowrap">
                        {!resumen.procesado && (
                          <>
                            <button className="text-teal hover:underline mr-3" onClick={() => empezarEdicion(t)}>
                              Editar
                            </button>
                            <button className="text-red-500 hover:underline" onClick={() => eliminarTurno(t.id)}>
                              Eliminar
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  )
                )}
                {resumen.turnos.length === 0 && (
                  <tr>
                    <td colSpan={6} className="p-4 text-center text-navy/50">
                      Sin turnos este mes. Se generan solos si el cuidador tiene una asignación fija, o agregalos
                      manualmente.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {resumen.turnosServicio && resumen.turnosServicio.length > 0 && (
            <div className="card p-5 overflow-x-auto">
              <h2 className="font-display text-lg mb-1">Turnos de programas por unidad</h2>
              <p className="text-xs text-navy/50 mb-3">
                Los realizados suman sus horas reales a la liquidación (solo cuidadores por hora), al mismo costo hora.
                Se marcan desde el programa.
              </p>
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left border-b border-navy/10 text-navy/60">
                    <th className="p-2">Fecha</th>
                    <th className="p-2">Horario</th>
                    <th className="p-2">Horas</th>
                    <th className="p-2">Paciente / servicio</th>
                    <th className="p-2">Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {resumen.turnosServicio.map((t) => (
                    <tr key={t.id} className="border-b border-navy/5">
                      <td className="p-2 whitespace-nowrap">{diaCorto(t.fecha)}</td>
                      <td className="p-2">
                        {t.horaInicio}–{t.horaFin}
                      </td>
                      <td className="p-2">{num(t.horas, 1)}</td>
                      <td className="p-2">
                        <Link href={`/programas/${t.programa.id}`} className="hover:text-teal">
                          {t.programa.cliente.nombrePaciente}
                        </Link>{" "}
                        · {t.servicio.nombre}
                      </td>
                      <td className="p-2">{ESTADO_TURNO_SERVICIO_LABELS[t.estado]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="card p-5">
            <h2 className="font-display text-lg mb-3">Movimientos de provisión (últimos)</h2>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left border-b border-navy/10 text-navy/60">
                  <th className="p-2">Fecha</th>
                  <th className="p-2">Tipo</th>
                  <th className="p-2">Mes</th>
                  <th className="p-2">Monto</th>
                  <th className="p-2">Detalle</th>
                </tr>
              </thead>
              <tbody>
                {resumen.movimientos.map((m) => (
                  <tr key={m.id} className="border-b border-navy/5">
                    <td className="p-2">{new Date(m.fecha).toLocaleDateString("es-UY")}</td>
                    <td className="p-2">{m.tipo === "AGUINALDO" ? "Aguinaldo" : "Licencia"}</td>
                    <td className="p-2">{m.mes}</td>
                    <td className={`p-2 ${m.esPago ? "text-red-600" : "text-teal"}`}>{money(m.monto)}</td>
                    <td className="p-2 text-navy/60">{m.descripcion}</td>
                  </tr>
                ))}
                {resumen.movimientos.length === 0 && (
                  <tr>
                    <td colSpan={5} className="p-4 text-center text-navy/50">
                      Sin movimientos todavía.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
