"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { dateInput } from "@/lib/format";

// Panel admin: escribir o corregir el informe diario de un paciente (el mismo
// registro que la cuidadora carga desde su portal). Al guardar, abre el PDF.
type Reporte = {
  id: string;
  fecha: string;
  trabajadorId: string;
  estadoGeneral: string | null;
  animo: string | null;
  alimentacion: string | null;
  medicacionAdministrada: string | null;
  movilidad: string | null;
  higiene: string | null;
  observaciones: string | null;
};
type Trabajador = { id: string; nombre: string; estado: string };

const CAMPOS: { k: keyof Omit<Reporte, "id" | "fecha" | "trabajadorId">; label: string; ayuda: string }[] = [
  { k: "estadoGeneral", label: "Estado general", ayuda: "Cómo estuvo en general. Si hubo sesión o no." },
  { k: "animo", label: "Estado de ánimo", ayuda: "Ánimo, llanto, ansiedad, cómo se vinculó." },
  { k: "alimentacion", label: "Alimentación", ayuda: "Qué y cuánto comió; comparado con días anteriores." },
  { k: "medicacionAdministrada", label: "Medicación administrada", ayuda: "Solo si corresponde." },
  { k: "movilidad", label: "Movilidad", ayuda: "Desplazamientos, caídas o riesgo." },
  { k: "higiene", label: "Higiene", ayuda: "Solo si corresponde." },
  { k: "observaciones", label: "Actividades y observaciones del día", ayuda: "Lo que hizo, logros, avisos para la familia." },
];

const VACIO = {
  estadoGeneral: "",
  animo: "",
  alimentacion: "",
  medicacionAdministrada: "",
  movilidad: "",
  higiene: "",
  observaciones: "",
};

export default function NuevoInformeDiarioPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [nombre, setNombre] = useState("");
  const [trabajadores, setTrabajadores] = useState<Trabajador[]>([]);
  const [reportes, setReportes] = useState<Reporte[]>([]);
  const [fecha, setFecha] = useState(dateInput(new Date()));
  const [trabajadorId, setTrabajadorId] = useState("");
  const [campos, setCampos] = useState(VACIO);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch(`/api/clientes/${id}`)
      .then((r) => r.json())
      .then((c) => setNombre(c?.nombrePaciente ?? ""));
    fetch("/api/trabajadores")
      .then((r) => r.json())
      .then((d: Trabajador[]) => setTrabajadores(Array.isArray(d) ? d.filter((t) => t.estado === "ACTIVO") : []));
    fetch(`/api/reportes-diarios?clienteId=${id}`)
      .then((r) => r.json())
      .then((d) => setReportes(Array.isArray(d) ? d : []));
    // Cuidador por defecto: el del turno de programa de ese paciente, si hay.
    fetch(`/api/turnos-servicio?clienteId=${id}&mes=${dateInput(new Date()).slice(0, 7)}`)
      .then((r) => r.json())
      .then((ts: { trabajadorId: string | null }[]) => {
        const t = Array.isArray(ts) ? ts.find((x) => x.trabajadorId) : undefined;
        if (t?.trabajadorId) setTrabajadorId((v) => v || t.trabajadorId!);
      });
  }, [id]);

  // Si ya hay un informe de ese día y cuidador, se edita ese.
  const existente = useMemo(
    () => reportes.find((r) => r.fecha.slice(0, 10) === fecha && r.trabajadorId === trabajadorId) ?? null,
    [reportes, fecha, trabajadorId]
  );
  useEffect(() => {
    if (!existente) return;
    setCampos({
      estadoGeneral: existente.estadoGeneral ?? "",
      animo: existente.animo ?? "",
      alimentacion: existente.alimentacion ?? "",
      medicacionAdministrada: existente.medicacionAdministrada ?? "",
      movilidad: existente.movilidad ?? "",
      higiene: existente.higiene ?? "",
      observaciones: existente.observaciones ?? "",
    });
  }, [existente]);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setGuardando(true);
    try {
      const res = await fetch("/api/reportes-diarios", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clienteId: id, trabajadorId, fecha, ...campos }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(d.error || "No se pudo guardar el informe.");
        return;
      }
      router.push(`/clientes/${id}/informes/${d.id}`);
    } catch {
      setError("Sin conexión: el informe NO se guardó. Revisá internet y tocá Guardar de nuevo.");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <form onSubmit={guardar} className="space-y-4">
      <div>
        <Link href={`/clientes/${id}/historia`} className="text-sm text-teal hover:underline">
          ← {nombre || "Historia clínica"}
        </Link>
        <h1 className="font-display text-2xl mt-1">Informe diario{nombre && ` — ${nombre}`}</h1>
        <p className="text-sm text-navy/60">
          Al guardar se abre el informe en PDF con el logo y la firma, listo para mandar a la familia. Las secciones que
          dejes vacías no salen en el PDF.
        </p>
      </div>

      <div className="card p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="label">Día</label>
          <input className="input" type="date" required value={fecha} onChange={(e) => setFecha(e.target.value)} />
        </div>
        <div>
          <label className="label">Cuidadora / cuidador</label>
          <select className="input" required value={trabajadorId} onChange={(e) => setTrabajadorId(e.target.value)}>
            <option value="">Elegir…</option>
            {trabajadores.map((t) => (
              <option key={t.id} value={t.id}>
                {t.nombre}
              </option>
            ))}
          </select>
        </div>
        {existente && (
          <p className="sm:col-span-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
            Ya hay un informe de ese día con esa cuidadora: lo estás corrigiendo.
          </p>
        )}
      </div>

      <div className="card p-5 space-y-4">
        {CAMPOS.map((c) => (
          <div key={c.k}>
            <label className="label">{c.label}</label>
            <textarea
              className="input"
              rows={c.k === "observaciones" ? 4 : 2}
              placeholder={c.ayuda}
              value={campos[c.k]}
              onChange={(e) => setCampos({ ...campos, [c.k]: e.target.value })}
            />
          </div>
        ))}
      </div>

      {error && <p className="text-sm text-red-700 rounded-lg bg-red-50 border border-red-200 px-3 py-2">{error}</p>}
      <button className="btn-primary" type="submit" disabled={guardando || !trabajadorId}>
        {guardando ? "Guardando…" : "Guardar y ver el PDF"}
      </button>
    </form>
  );
}
