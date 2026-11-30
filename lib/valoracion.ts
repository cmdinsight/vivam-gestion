import type { TipoMovilidad, TipoContinencia, TipoAyuda, PlanContratado, TipoFacturacion } from "@prisma/client";

// El formulario usa un solo desplegable para "Plan recomendado": o un plan
// mensual, o una modalidad sin plan (por hora / por unidad). Acá se separa en
// los dos campos de ValoracionInicial.
const MODALIDADES_SIN_PLAN = ["POR_HORA", "POR_UNIDAD"];

function recomendacion(valor: string | null): {
  planRecomendado: PlanContratado | null;
  facturacionRecomendada: TipoFacturacion | null;
} {
  if (!valor) return { planRecomendado: null, facturacionRecomendada: null };
  if (MODALIDADES_SIN_PLAN.includes(valor)) {
    return { planRecomendado: null, facturacionRecomendada: valor as TipoFacturacion };
  }
  return { planRecomendado: valor as PlanContratado, facturacionRecomendada: "PLAN_MENSUAL" };
}

/** Valor del desplegable a partir de lo guardado (inverso de recomendacion()). */
export function valorRecomendacion(v: { planRecomendado: string | null; facturacionRecomendada?: string | null }): string {
  if (v.planRecomendado) return v.planRecomendado;
  if (v.facturacionRecomendada && MODALIDADES_SIN_PLAN.includes(v.facturacionRecomendada)) return v.facturacionRecomendada;
  return "";
}

// Mapea el body del formulario (mismo shape en el portal del médico y en el
// panel admin) a los datos de ValoracionInicial. Corresponde 1 a 1 con el
// formulario en papel "Vivam_Valoracion_Inicial_Paciente.docx". No incluye
// clienteId/medicoId/fecha: esos los resuelve cada ruta según quién llama.
export function datosValoracion(body: Record<string, unknown>) {
  const s = (v: unknown) => (v === "" || v == null ? null : String(v));
  const n = (v: unknown) => (v === "" || v == null ? null : Number(v));
  return {
    cedulaIdentidad: s(body.cedulaIdentidad),
    direccion: s(body.direccion),
    medicoTratanteHabitual: s(body.medicoTratanteHabitual),
    institucionSalud: s(body.institucionSalud),
    contactoEmergencia: s(body.contactoEmergencia),

    solicitanteNombre: s(body.solicitanteNombre),
    solicitanteVinculo: s(body.solicitanteVinculo),
    solicitanteTelefono: s(body.solicitanteTelefono),
    solicitanteEmail: s(body.solicitanteEmail),
    motivoConsulta: s(body.motivoConsulta),

    patologiasCronicas: s(body.patologiasCronicas),
    cirugiasRecientes: s(body.cirugiasRecientes),
    alergias: s(body.alergias),
    caidasUltimoAnio: s(body.caidasUltimoAnio),
    antecedentesPsiquiatricos: s(body.antecedentesPsiquiatricos),

    movilidad: s(body.movilidad) as TipoMovilidad | null,
    movilidadObs: s(body.movilidadObs),
    continencia: s(body.continencia) as TipoContinencia | null,
    continenciaObs: s(body.continenciaObs),
    alimentacionTipo: s(body.alimentacionTipo) as TipoAyuda | null,
    alimentacionObs: s(body.alimentacionObs),
    higiene: s(body.higiene) as TipoAyuda | null,
    higieneObs: s(body.higieneObs),

    orientacion: s(body.orientacion),
    memoria: s(body.memoria),
    riesgoFugaCognitivo: s(body.riesgoFugaCognitivo),
    capacidadComunicacion: s(body.capacidadComunicacion),

    riesgoCaidas: !!body.riesgoCaidas,
    riesgoEscaras: !!body.riesgoEscaras,
    riesgoAspiracion: !!body.riesgoAspiracion,
    riesgoFuga: !!body.riesgoFuga,
    riesgoDescompensacion: !!body.riesgoDescompensacion,
    riesgoOtro: s(body.riesgoOtro),

    dietaEspecial: s(body.dietaEspecial),
    oxigenoDomiciliario: s(body.oxigenoDomiciliario),
    sonda: s(body.sonda),
    ostomia: s(body.ostomia),
    otrosDispositivos: s(body.otrosDispositivos),

    tipoVivienda: s(body.tipoVivienda),
    barrerasArquitectonicas: s(body.barrerasArquitectonicas),
    banoAdaptado: s(body.banoAdaptado),
    conviveConOtros: s(body.conviveConOtros),

    ...recomendacion(s(body.planRecomendado)),
    justificacionClinica: s(body.justificacionClinica),
    cupoProcederesRecomendado: n(body.cupoProcederesRecomendado),
    observacionesCuidador: s(body.observacionesCuidador),
  };
}

export type Medicamento = { farmaco: string; dosis?: string; horario?: string; via?: string };

export function medicamentosValidos(body: Record<string, unknown>): Medicamento[] {
  const lista = Array.isArray(body.medicamentos) ? (body.medicamentos as Medicamento[]) : [];
  return lista.filter((m) => m && typeof m.farmaco === "string" && m.farmaco.trim() !== "");
}
