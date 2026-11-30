import { prisma } from "./prisma";

// Catálogo espejo de la hoja Extras_y_Procederes de la Matriz Maestra.
// Si acá y en la matriz difieren, la matriz manda: hay que corregir esta lista.
const DEFAULTS_EXTRAS = [
  {
    nombre: "Proceder de enfermería fuera de cupo",
    precioSinIva: 1500,
    unidad: "POR_VISITA" as const,
    aplicaIva: true,
    descripcion:
      "Por cada proceder adicional al cupo del plan. De este monto se le paga al enfermero facturador el % definido en Configuración de facturadores (50% por defecto). Los procederes DENTRO del cupo no se cobran pero sí se pagan.",
  },
  {
    nombre: "Acompañamiento médico a consulta externa",
    precioSinIva: 2500,
    unidad: "POR_VISITA" as const,
    aplicaIva: true,
    descripcion: "El cuidador acompaña al paciente al centro de salud.",
  },
  {
    nombre: "Visita médica domiciliaria (Dr. González)",
    precioSinIva: 2000,
    unidad: "POR_VISITA" as const,
    aplicaIva: true,
    descripcion:
      "Evaluación clínica programada en el domicilio. No es urgencia ni reemplaza la guardia telefónica, que está incluida en el plan.",
  },
  {
    nombre: "Reporte semanal escrito (PDF) para familia",
    precioSinIva: 1200,
    unidad: "POR_MES" as const,
    aplicaIva: true,
    descripcion:
      "Servicio opcional, tarifa fija mensual. Incluye la sección de intervenciones de la dirección médica de la semana. El reporte diario escrito por WhatsApp ya está incluido en todos los planes.",
  },
];

// Servicios por unidad (por sesión o por visita): se programan como turnos
// dentro de un ProgramaServicio y se facturan por semana. Precios sin IVA,
// IVA 10%. horasReferencia es la duración típica, solo para el margen
// estimado del catálogo (el costo real sale de las horas de cada turno).
const DEFAULTS_SERVICIOS_UNIDAD = [
  { nombre: "Acompañamiento a sesión/consulta", precioSinIva: 2500, horasReferencia: 3 },
  {
    nombre: "Paquete sesión completa",
    precioSinIva: 3900,
    horasReferencia: 7,
    descripcion: "Acompañamiento a clínica + 4 h en domicilio.",
  },
  { nombre: "Acompañamiento domiciliario 4 h", precioSinIva: 1400, horasReferencia: 4 },
  { nombre: "Hora suelta", precioSinIva: 350, horasReferencia: 1 },
  { nombre: "Día extra de cuidado 4 h", precioSinIva: 1545, horasReferencia: 4 },
  { nombre: "Visita mañana 1,5 h", precioSinIva: 773, horasReferencia: 1.5 },
  { nombre: "Visita tarde 1 h", precioSinIva: 545, horasReferencia: 1 },
  { nombre: "Visita noche 1 h", precioSinIva: 591, horasReferencia: 1 },
].map((s) => ({
  ...s,
  unidad: "POR_VISITA" as const,
  aplicaIva: true,
  categoria: "SERVICIO_UNIDAD" as const,
  descripcion: "descripcion" in s ? s.descripcion : null,
}));

/**
 * Devuelve el catálogo de extras, creando los que falten.
 *
 * OJO: la versión anterior solo sembraba cuando la tabla estaba VACÍA, así que
 * agregar un extra nuevo a esta lista no lo daba de alta en una base que ya
 * tenía datos. Ahora se siembra por nombre, uno por uno.
 */
export async function getExtrasConfig() {
  const existentes = await prisma.extraServicio.findMany({ orderBy: { createdAt: "asc" } });
  const nombres = new Set(existentes.map((e) => e.nombre));
  const faltantes = [...DEFAULTS_EXTRAS, ...DEFAULTS_SERVICIOS_UNIDAD].filter((e) => !nombres.has(e.nombre));

  if (faltantes.length > 0) {
    await prisma.extraServicio.createMany({ data: faltantes });
    return prisma.extraServicio.findMany({ orderBy: { createdAt: "asc" } });
  }
  return existentes;
}
