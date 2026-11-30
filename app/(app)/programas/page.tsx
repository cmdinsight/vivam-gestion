"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  money,
  num,
  dateInput,
  diaCorto,
  MODO_FACTURACION_PROGRAMA_LABELS,
  ESTADO_PROGRAMA_LABELS,
} from "@/lib/format";

// Misma constante que MARGEN_MINIMO_PCT en lib/programas.ts (no se importa
// para no arrastrar Prisma al bundle del navegador).
const MARGEN_MINIMO_PCT = 25;

type Totales = { unidades: number; subtotal: string; total: number; margen: string; margenPct: string; alertaMargen: boolean };

type Programa = {
  id: string;
  nombre: string;
  cotizacion: string | null;
  fechaInicio: string;
  fechaFin: string;
  modoFacturacion: string;
  estado: string;
  cliente: { id: string; nombrePaciente: string };
  totalTurnos: number;
  realizados: number;
  sinCuidador: number;
  vigente: Totales;
};

type Cliente = { id: string; nombrePaciente: string; facturacion: string; estado: string };

const EMPTY = {
  clienteId: "",
  nombre: "",
  cotizacion: "",
  fechaInicio: dateInput(new Date()),
  fechaFin: dateInput(new Date()),
  modoFacturacion: "AL_CIERRE",
  domicilio: "",
  lugarAtencion: "",
  contactoNombre: "",
  contactoTelefono: "",
  contactoEmail: "",
  indicaciones: "",
  notas: "",
};

export default function ProgramasPage() {
  const router = useRouter();
  const [programas, setProgramas] = useState<Programa[]>([]);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState("");

  function load() {
    fetch("/api/programas")
      .then((r) => r.json())
      .then(setProgramas);
  }

  useEffect(() => {
    load();
    fetch("/api/clientes")
      .then((r) => r.json())
      .then(setClientes);
  }, []);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const res = await fetch("/api/programas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "No se pudo crear el programa.");
      return;
    }
    router.push(`/programas/${data.id}`);
  }

  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm({ ...form, [k]: e.target.value });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="font-display text-2xl">Programas por unidad</h1>
          <p className="text-sm text-navy/60">
            Servicios por sesión o por visita, con turnos en fechas concretas y facturación semanal. Aparte de los
            planes mensuales.
          </p>
        </div>
        <button className="btn-primary text-sm" onClick={() => setShowForm(!showForm)}>
          + Nuevo programa
        </button>
      </div>

      {showForm && (
        <form onSubmit={onSubmit} className="card p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="label">Cliente / paciente</label>
            <select className="input" required value={form.clienteId} onChange={set("clienteId")}>
              <option value="">Elegir…</option>
              {clientes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombrePaciente}
                  {c.facturacion !== "POR_UNIDAD" ? " (no está como 'por unidad')" : ""}
                </option>
              ))}
            </select>
            <p className="text-xs text-navy/50 mt-1">
              Si el cliente no existe, crealo primero en Clientes con modo de facturación &quot;Por unidad&quot;.
            </p>
          </div>
          <div>
            <label className="label">Nombre del programa</label>
            <input className="input" required value={form.nombre} onChange={set("nombre")} />
          </div>
          <div>
            <label className="label">Nº de cotización</label>
            <input className="input" value={form.cotizacion} onChange={set("cotizacion")} />
          </div>
          <div>
            <label className="label">Facturación</label>
            <select className="input" value={form.modoFacturacion} onChange={set("modoFacturacion")}>
              {Object.entries(MODO_FACTURACION_PROGRAMA_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Fecha de inicio</label>
            <input className="input" type="date" required value={form.fechaInicio} onChange={set("fechaInicio")} />
          </div>
          <div>
            <label className="label">Fecha de fin</label>
            <input className="input" type="date" required value={form.fechaFin} onChange={set("fechaFin")} />
          </div>
          <div>
            <label className="label">Domicilio</label>
            <input className="input" value={form.domicilio} onChange={set("domicilio")} />
          </div>
          <div>
            <label className="label">Lugar de atención (clínica)</label>
            <input className="input" value={form.lugarAtencion} onChange={set("lugarAtencion")} />
          </div>
          <div>
            <label className="label">Contacto</label>
            <input className="input" value={form.contactoNombre} onChange={set("contactoNombre")} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label">Teléfono</label>
              <input className="input" value={form.contactoTelefono} onChange={set("contactoTelefono")} />
            </div>
            <div>
              <label className="label">Email</label>
              <input className="input" type="email" value={form.contactoEmail} onChange={set("contactoEmail")} />
            </div>
          </div>
          <div className="sm:col-span-2">
            <label className="label">Indicaciones (se copian a cada turno nuevo)</label>
            <textarea className="input" rows={2} value={form.indicaciones} onChange={set("indicaciones")} />
          </div>
          {error && <p className="text-sm text-red-600 sm:col-span-2">{error}</p>}
          <div className="sm:col-span-2 flex gap-2">
            <button className="btn-primary" type="submit">
              Crear programa
            </button>
            <button className="btn-ghost" type="button" onClick={() => setShowForm(false)}>
              Cancelar
            </button>
          </div>
        </form>
      )}

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left border-b border-navy/10 text-navy/60">
              <th className="p-3">Programa</th>
              <th className="p-3">Cliente</th>
              <th className="p-3">Período</th>
              <th className="p-3">Turnos</th>
              <th className="p-3">Total c/IVA</th>
              <th className="p-3">Margen</th>
              <th className="p-3">Facturación</th>
              <th className="p-3">Estado</th>
            </tr>
          </thead>
          <tbody>
            {programas.map((p) => (
              <tr key={p.id} className="border-b border-navy/5 hover:bg-navy/[0.02]">
                <td className="p-3 font-semibold">
                  <Link href={`/programas/${p.id}`} className="hover:text-teal">
                    {p.nombre}
                  </Link>
                  {p.cotizacion && <span className="block text-xs text-navy/50">Cotización {p.cotizacion}</span>}
                </td>
                <td className="p-3">{p.cliente.nombrePaciente}</td>
                <td className="p-3 whitespace-nowrap">
                  {diaCorto(p.fechaInicio)} → {diaCorto(p.fechaFin)}
                </td>
                <td className="p-3">
                  {p.realizados}/{p.vigente.unidades} realizados
                  {p.sinCuidador > 0 && <span className="block text-xs text-amber-700">{p.sinCuidador} sin cuidador</span>}
                </td>
                <td className="p-3">{money(p.vigente.total)}</td>
                <td className={`p-3 ${p.vigente.alertaMargen ? "text-amber-700 font-semibold" : "text-teal"}`}>
                  {num(p.vigente.margenPct, 1)}%{" "}
                  {p.vigente.alertaMargen && <span title={`Margen por debajo del ${MARGEN_MINIMO_PCT}%`}>⚠️</span>}
                </td>
                <td className="p-3 text-xs">{MODO_FACTURACION_PROGRAMA_LABELS[p.modoFacturacion]}</td>
                <td className="p-3">{ESTADO_PROGRAMA_LABELS[p.estado]}</td>
              </tr>
            ))}
            {programas.length === 0 && (
              <tr>
                <td colSpan={8} className="p-6 text-center text-navy/50">
                  Todavía no hay programas.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
