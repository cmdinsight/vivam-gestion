"use client";

import { useEffect } from "react";
import Link from "next/link";

// Informe diario para la familia, listo para guardar como PDF: identidad de
// Vivam, lo que reportó el día la cuidadora (o la dirección médica) y la
// firma del médico responsable. Las secciones vacías no se muestran.

export type InformeDiario = {
  id: string;
  fecha: string;
  estadoGeneral: string | null;
  animo: string | null;
  alimentacion: string | null;
  medicacionAdministrada: string | null;
  movilidad: string | null;
  higiene: string | null;
  observaciones: string | null;
  cliente: { id: string; nombrePaciente: string };
  trabajador: { nombre: string };
  medico: { nombre: string; cajaProfesional: string | null; firmaImagen: string | null } | null;
};

const SECCIONES: [keyof InformeDiario, string][] = [
  ["estadoGeneral", "Estado general"],
  ["animo", "Estado de ánimo"],
  ["alimentacion", "Alimentación"],
  ["medicacionAdministrada", "Medicación administrada"],
  ["movilidad", "Movilidad"],
  ["higiene", "Higiene"],
  ["observaciones", "Actividades y observaciones del día"],
];

function nombreArchivo(r: InformeDiario) {
  const p = r.cliente.nombrePaciente
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "-");
  return `Vivam-Informe-diario-${p}-${r.fecha.slice(0, 10)}`;
}

export default function InformeDiarioDocumento({ informe: r, volverHref }: { informe: InformeDiario; volverHref: string }) {
  useEffect(() => {
    const anterior = document.title;
    document.title = nombreArchivo(r);
    return () => {
      document.title = anterior;
    };
  }, [r]);

  const fecha = new Date(r.fecha).toLocaleDateString("es-UY", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  const fechaTexto = fecha.charAt(0).toUpperCase() + fecha.slice(1);
  const secciones = SECCIONES.filter(([k]) => r[k] && String(r[k]).trim());

  return (
    <div className="space-y-4">
      <div className="print:hidden flex flex-wrap items-center justify-between gap-2">
        <Link href={volverHref} className="text-sm text-teal hover:underline">
          ← Volver
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-xs text-navy/50 max-w-sm">
            En la ventana que se abre elegí <strong>&quot;Guardar como PDF&quot;</strong>. Desde el iPad o el celular:
            Compartir → Imprimir → Guardar como PDF (o compartirlo directo por WhatsApp).
          </p>
          <button className="btn-primary text-sm" onClick={() => window.print()}>
            Descargar PDF
          </button>
        </div>
      </div>

      <article className="bg-white mx-auto max-w-[210mm] rounded-xl shadow-sm border border-navy/10 p-8 sm:p-10 space-y-5 print:shadow-none print:border-0 print:rounded-none print:p-0 print:max-w-none">
        <header className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-navy pb-3">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/vivam-emblema.png" alt="" aria-hidden="true" className="h-12 w-12 shrink-0" />
            <div>
              <p className="font-display text-3xl text-navy leading-none">Vivam</p>
              <p className="text-xs text-navy/60 tracking-wide mt-1">Cuidados domiciliarios</p>
            </div>
          </div>
          <div className="text-right">
            <p className="font-display text-xl text-navy">Informe diario</p>
            <p className="text-xs text-navy/60">{fechaTexto}</p>
          </div>
        </header>

        <div className="rounded-lg bg-crema border border-champagne/50 px-4 py-3 grid grid-cols-1 sm:grid-cols-3 gap-2 text-sm">
          <div>
            <p className="text-xs text-navy/55">Paciente</p>
            <p className="font-semibold text-navy">{r.cliente.nombrePaciente}</p>
          </div>
          <div>
            <p className="text-xs text-navy/55">Día</p>
            <p className="font-semibold text-navy">{fechaTexto}</p>
          </div>
          <div>
            <p className="text-xs text-navy/55">Cuidadora</p>
            <p className="font-semibold text-navy">{r.trabajador.nombre}</p>
          </div>
        </div>

        {secciones.map(([k, titulo]) => (
          <section key={k} className="doc-seccion">
            <h2 className="font-display text-base text-navy border-b border-champagne/60 pb-1 mb-2">{titulo}</h2>
            <p className="text-sm text-navy leading-relaxed whitespace-pre-line">{String(r[k])}</p>
          </section>
        ))}

        <footer className="pt-4 space-y-6">
          {r.medico && (
            <div className="flex justify-end">
              <div className="text-center min-w-[16rem]">
                {r.medico.firmaImagen ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={r.medico.firmaImagen} alt={`Firma de ${r.medico.nombre}`} className="h-20 w-auto mx-auto -mb-2" />
                ) : (
                  <div className="h-16" />
                )}
                <div className="border-t border-navy/40 pt-1 text-sm text-navy">{r.medico.nombre}</div>
                <p className="text-xs text-navy/55">Dirección médica · Vivam</p>
                {r.medico.cajaProfesional && (
                  <p className="text-xs text-navy/55">Caja de Profesionales N° {r.medico.cajaProfesional}</p>
                )}
              </div>
            </div>
          )}
          <p className="text-[11px] leading-snug text-navy/50 border-t border-navy/10 pt-2">
            Documento confidencial: contiene información de salud del paciente. Es para uso del equipo de cuidado y de
            la familia responsable; no lo reenvíes a terceros.
          </p>
        </footer>
      </article>
    </div>
  );
}
