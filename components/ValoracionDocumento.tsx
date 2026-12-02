"use client";

import { useEffect } from "react";
import Link from "next/link";
import {
  PLAN_LABELS,
  FACTURACION_LABELS,
  TIPO_MOVILIDAD_LABELS,
  TIPO_CONTINENCIA_LABELS,
  TIPO_AYUDA_LABELS,
} from "@/lib/format";

// Valoración inicial lista para imprimir o guardar como PDF y compartir con
// la familia responsable y el cuidador. Se arma desde lo guardado en la base
// (no desde el formulario abierto) y deja afuera los datos internos de Vivam
// (lo que se le liquida al médico, etc.). Las secciones vacías no se muestran.

type Medicamento = { farmaco: string; dosis: string | null; horario: string | null; via: string | null };

export type ValoracionParaDocumento = {
  fecha: string;
  medico: { nombre: string; cajaProfesional?: string | null; firmaImagen?: string | null };
  cliente?: { nombrePaciente: string } | null;
  cedulaIdentidad: string | null;
  direccion: string | null;
  medicoTratanteHabitual: string | null;
  institucionSalud: string | null;
  contactoEmergencia: string | null;
  solicitanteNombre: string | null;
  solicitanteVinculo: string | null;
  solicitanteTelefono: string | null;
  solicitanteEmail: string | null;
  motivoConsulta: string | null;
  patologiasCronicas: string | null;
  cirugiasRecientes: string | null;
  alergias: string | null;
  caidasUltimoAnio: string | null;
  antecedentesPsiquiatricos: string | null;
  medicamentos: Medicamento[];
  movilidad: string | null;
  movilidadObs: string | null;
  continencia: string | null;
  continenciaObs: string | null;
  alimentacionTipo: string | null;
  alimentacionObs: string | null;
  higiene: string | null;
  higieneObs: string | null;
  orientacion: string | null;
  memoria: string | null;
  riesgoFugaCognitivo: string | null;
  capacidadComunicacion: string | null;
  riesgoCaidas: boolean;
  riesgoEscaras: boolean;
  riesgoAspiracion: boolean;
  riesgoFuga: boolean;
  riesgoDescompensacion: boolean;
  riesgoOtro: string | null;
  dietaEspecial: string | null;
  oxigenoDomiciliario: string | null;
  sonda: string | null;
  ostomia: string | null;
  otrosDispositivos: string | null;
  tipoVivienda: string | null;
  barrerasArquitectonicas: string | null;
  banoAdaptado: string | null;
  conviveConOtros: string | null;
  planRecomendado: string | null;
  facturacionRecomendada?: string | null;
  justificacionClinica: string | null;
  cupoProcederesRecomendado: number | null;
  observacionesCuidador: string | null;
};

type Fila = [string, string | null | undefined];

const conObs = (valor: string | null, labels: Record<string, string>, obs: string | null) =>
  [valor ? labels[valor] ?? valor : null, obs].filter(Boolean).join(" — ") || null;

function Seccion({ titulo, filas }: { titulo: string; filas: Fila[] }) {
  const visibles = filas.filter(([, v]) => v && String(v).trim());
  if (visibles.length === 0) return null;
  return (
    <section className="doc-seccion">
      <h2 className="font-display text-base text-navy border-b border-champagne/60 pb-1 mb-2">{titulo}</h2>
      <dl className="grid grid-cols-1 sm:grid-cols-[13rem_1fr] gap-x-4 gap-y-1.5 text-sm">
        {visibles.map(([label, valor]) => (
          <div key={label} className="contents">
            <dt className="text-navy/55">{label}</dt>
            <dd className="text-navy whitespace-pre-line">{valor}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function nombreArchivo(v: ValoracionParaDocumento) {
  const paciente = (v.cliente?.nombrePaciente ?? "paciente")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "-");
  return `Vivam-Valoracion-inicial-${paciente}-${v.fecha.slice(0, 10)}`;
}

export default function ValoracionDocumento({
  valoracion: v,
  volverHref,
}: {
  valoracion: ValoracionParaDocumento;
  volverHref: string;
}) {
  // El título de la página es el nombre que el navegador propone para el PDF.
  useEffect(() => {
    const anterior = document.title;
    document.title = nombreArchivo(v);
    return () => {
      document.title = anterior;
    };
  }, [v]);

  const fecha = new Date(v.fecha).toLocaleDateString("es-UY", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  const riesgos = [
    v.riesgoCaidas && "Caídas",
    v.riesgoEscaras && "Escaras / úlceras por presión",
    v.riesgoAspiracion && "Aspiración",
    v.riesgoFuga && "Fuga (deterioro cognitivo)",
    v.riesgoDescompensacion && "Descompensación cardiovascular o respiratoria",
    v.riesgoOtro,
  ].filter(Boolean) as string[];
  const recomendacion = v.planRecomendado
    ? `Plan ${PLAN_LABELS[v.planRecomendado] ?? v.planRecomendado}`
    : v.facturacionRecomendada === "POR_UNIDAD"
      ? `Servicios ${FACTURACION_LABELS.POR_UNIDAD.toLowerCase()}`
      : v.facturacionRecomendada === "POR_HORA"
        ? `Cuidado ${FACTURACION_LABELS.POR_HORA.toLowerCase()}`
        : null;

  return (
    <div className="space-y-4">
      <div className="print:hidden flex flex-wrap items-center justify-between gap-2">
        <Link href={volverHref} className="text-sm text-teal hover:underline">
          ← Volver
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-xs text-navy/50 max-w-sm">
            En la ventana que se abre elegí <strong>&quot;Guardar como PDF&quot;</strong> como destino. Desde el
            celular: Compartir → Imprimir → Guardar como PDF.
          </p>
          <button className="btn-primary text-sm" onClick={() => window.print()}>
            Descargar PDF
          </button>
        </div>
      </div>

      <article className="doc-valoracion bg-white mx-auto max-w-[210mm] rounded-xl shadow-sm border border-navy/10 p-8 sm:p-10 space-y-5 print:shadow-none print:border-0 print:rounded-none print:p-0 print:max-w-none">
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
            <p className="font-display text-xl text-navy">Valoración inicial</p>
            <p className="text-xs text-navy/60">Dirección médica · {fecha}</p>
          </div>
        </header>

        <div className="rounded-lg bg-crema border border-champagne/50 px-4 py-3 grid grid-cols-1 sm:grid-cols-3 gap-2 text-sm">
          <div>
            <p className="text-xs text-navy/55">Paciente</p>
            <p className="font-semibold text-navy">{v.cliente?.nombrePaciente ?? "—"}</p>
          </div>
          <div>
            <p className="text-xs text-navy/55">Fecha de la valoración</p>
            <p className="font-semibold text-navy">{fecha}</p>
          </div>
          <div>
            <p className="text-xs text-navy/55">Médico evaluador</p>
            <p className="font-semibold text-navy">{v.medico.nombre}</p>
          </div>
        </div>

        <Seccion
          titulo="1. Datos del paciente"
          filas={[
            ["Cédula de identidad", v.cedulaIdentidad],
            ["Domicilio", v.direccion],
            ["Médico tratante habitual", v.medicoTratanteHabitual],
            ["Institución de salud", v.institucionSalud],
            ["Contacto de emergencia", v.contactoEmergencia],
          ]}
        />
        <Seccion
          titulo="2. Quién solicita el servicio"
          filas={[
            ["Nombre", v.solicitanteNombre],
            ["Vínculo", v.solicitanteVinculo],
            ["Teléfono", v.solicitanteTelefono],
            ["Email", v.solicitanteEmail],
            ["Motivo de consulta", v.motivoConsulta],
          ]}
        />
        <Seccion
          titulo="3. Antecedentes médicos"
          filas={[
            ["Patologías crónicas", v.patologiasCronicas],
            ["Cirugías recientes", v.cirugiasRecientes],
            ["Alergias", v.alergias],
            ["Caídas en el último año", v.caidasUltimoAnio],
            ["Antecedentes psiquiátricos / cognitivos", v.antecedentesPsiquiatricos],
          ]}
        />

        {v.medicamentos.length > 0 && (
          <section className="doc-seccion">
            <h2 className="font-display text-base text-navy border-b border-champagne/60 pb-1 mb-2">
              4. Medicación habitual
            </h2>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-navy/55 border-b border-navy/10">
                  <th className="py-1 pr-2 font-normal">Fármaco</th>
                  <th className="py-1 pr-2 font-normal">Dosis</th>
                  <th className="py-1 pr-2 font-normal">Horario</th>
                  <th className="py-1 font-normal">Vía</th>
                </tr>
              </thead>
              <tbody>
                {v.medicamentos.map((m, i) => (
                  <tr key={i} className="border-b border-navy/5">
                    <td className="py-1 pr-2 font-semibold text-navy">{m.farmaco}</td>
                    <td className="py-1 pr-2">{m.dosis}</td>
                    <td className="py-1 pr-2">{m.horario}</td>
                    <td className="py-1">{m.via}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        <Seccion
          titulo="5. Evaluación funcional"
          filas={[
            ["Movilidad", conObs(v.movilidad, TIPO_MOVILIDAD_LABELS, v.movilidadObs)],
            ["Continencia", conObs(v.continencia, TIPO_CONTINENCIA_LABELS, v.continenciaObs)],
            ["Alimentación", conObs(v.alimentacionTipo, TIPO_AYUDA_LABELS, v.alimentacionObs)],
            ["Higiene", conObs(v.higiene, TIPO_AYUDA_LABELS, v.higieneObs)],
          ]}
        />
        <Seccion
          titulo="6. Evaluación cognitiva"
          filas={[
            ["Orientación", v.orientacion],
            ["Memoria", v.memoria],
            ["Riesgo de fuga", v.riesgoFugaCognitivo],
            ["Capacidad de comunicación", v.capacidadComunicacion],
          ]}
        />

        {riesgos.length > 0 && (
          <section className="doc-seccion">
            <h2 className="font-display text-base text-navy border-b border-champagne/60 pb-1 mb-2">
              7. Riesgos identificados
            </h2>
            <ul className="text-sm list-disc pl-5 space-y-0.5">
              {riesgos.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </section>
        )}

        <Seccion
          titulo="8. Necesidades especiales y dispositivos"
          filas={[
            ["Dieta especial", v.dietaEspecial],
            ["Oxígeno domiciliario", v.oxigenoDomiciliario],
            ["Sonda", v.sonda],
            ["Ostomía", v.ostomia],
            ["Otros dispositivos", v.otrosDispositivos],
          ]}
        />
        <Seccion
          titulo="9. Entorno domiciliario"
          filas={[
            ["Tipo de vivienda", v.tipoVivienda],
            ["Barreras arquitectónicas", v.barrerasArquitectonicas],
            ["Baño adaptado", v.banoAdaptado],
            ["Convive con", v.conviveConOtros],
          ]}
        />
        <Seccion
          titulo="10. Plan de cuidado sugerido"
          filas={[
            ["Modalidad recomendada", recomendacion],
            ["Justificación clínica", v.justificacionClinica],
            [
              "Procederes de enfermería recomendados",
              v.cupoProcederesRecomendado != null ? `${v.cupoProcederesRecomendado} por mes` : null,
            ],
          ]}
        />

        {v.observacionesCuidador && (
          <section className="doc-seccion rounded-lg border border-teal/40 bg-teal/5 px-4 py-3">
            <h2 className="font-display text-base text-navy mb-1">Indicaciones para el cuidador</h2>
            <p className="text-sm text-navy whitespace-pre-line">{v.observacionesCuidador}</p>
          </section>
        )}

        <footer className="pt-6 space-y-6">
          <div className="flex justify-end">
            <div className="text-center min-w-[16rem]">
              {v.medico.firmaImagen ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={v.medico.firmaImagen} alt={`Firma de ${v.medico.nombre}`} className="h-20 w-auto mx-auto -mb-2" />
              ) : (
                <div className="h-16" />
              )}
              <div className="border-t border-navy/40 pt-1 text-sm text-navy">{v.medico.nombre}</div>
              <p className="text-xs text-navy/55">Médico evaluador · Vivam</p>
              {v.medico.cajaProfesional && (
                <p className="text-xs text-navy/55">Caja de Profesionales N° {v.medico.cajaProfesional}</p>
              )}
            </div>
          </div>
          <p className="text-[11px] leading-snug text-navy/50 border-t border-navy/10 pt-2">
            Documento confidencial: contiene información de salud del paciente. Es para uso del equipo de cuidado y de
            la familia responsable; no lo reenvíes a terceros.
          </p>
        </footer>
      </article>
    </div>
  );
}
