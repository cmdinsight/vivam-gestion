/**
 * Carga el primer programa por unidad real: cotización 2026-091 (Mariela Moll).
 *
 * Uso:  node prisma/cargar-cotizacion-2026-091.mjs
 *       CLIENTE_ID=<id> node prisma/cargar-cotizacion-2026-091.mjs
 * (necesita DATABASE_URL en el entorno, igual que la app)
 *
 * Con CLIENTE_ID se usa ese cliente ya existente (el que se ve en la URL
 * /clientes/<id>) y se lo pasa a facturación "Por unidad" — sin plan ni
 * precio mensual, para que "Generar cobros del mes" no le cree un cobro
 * mensual. Sin CLIENTE_ID se busca por nombre "Mariela Moll" y, si no
 * existe, se crea.
 *
 * Idempotente: si el cliente, los servicios del catálogo o el programa ya
 * existen, los reutiliza; los turnos solo se crean si el programa no tiene
 * ninguno. No modifica nada más de la base.
 *
 * Al final verifica que el total "si se hacen todos los turnos" dé $50.600
 * con IVA, el número de la cotización.
 */
import { PrismaClient, Prisma } from "@prisma/client";

const prisma = new PrismaClient();
const D = (v) => new Prisma.Decimal(v);

const TOTAL_ESPERADO_CON_IVA = 50600;
const IVA_PCT = 10;

// Mismos valores que DEFAULTS_SERVICIOS_UNIDAD en lib/extras.ts: si la app
// todavía no sembró el catálogo, se crean acá con esos datos.
const SERVICIOS = {
  sesion: { nombre: "Acompañamiento a sesión/consulta", precioSinIva: 2500, horasReferencia: 3 },
  paquete: {
    nombre: "Paquete sesión completa",
    precioSinIva: 3900,
    horasReferencia: 7,
    descripcion: "Acompañamiento a clínica + 4 h en domicilio.",
  },
  domiciliario: { nombre: "Acompañamiento domiciliario 4 h", precioSinIva: 1400, horasReferencia: 4 },
};

const AYUNO = "8 h de ayuno antes de la sesión.";

// Fechas de la cotización (diciembre 2026).
const TURNOS = [
  { servicio: "sesion", fechas: ["2026-12-02"], horaInicio: "11:30", horaFin: "14:30", primerDia: true },
  {
    servicio: "paquete",
    fechas: ["04", "07", "09", "11", "14", "16", "18", "21", "23"].map((d) => `2026-12-${d}`),
    horaInicio: "11:30",
    horaFin: "18:30",
  },
  {
    servicio: "domiciliario",
    fechas: ["03", "08", "10", "15", "17", "22"].map((d) => `2026-12-${d}`),
    horaInicio: "09:30",
    horaFin: "13:30",
  },
];

const fechaUTC = (iso) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};
const mesUTC = (f) => `${f.getUTCFullYear()}-${String(f.getUTCMonth() + 1).padStart(2, "0")}`;
const horas = (a, b) => {
  const [h1, m1] = a.split(":").map(Number);
  const [h2, m2] = b.split(":").map(Number);
  return D(h2 * 60 + m2 - (h1 * 60 + m1)).div(60);
};

async function servicio(def) {
  const existente = await prisma.extraServicio.findFirst({ where: { nombre: def.nombre } });
  if (existente) return existente;
  return prisma.extraServicio.create({
    data: {
      nombre: def.nombre,
      precioSinIva: def.precioSinIva,
      unidad: "POR_VISITA",
      aplicaIva: true,
      categoria: "SERVICIO_UNIDAD",
      horasReferencia: def.horasReferencia,
      descripcion: def.descripcion ?? null,
    },
  });
}

async function main() {
  // 1. Cliente
  const clienteId = process.env.CLIENTE_ID;
  let cliente = clienteId
    ? await prisma.cliente.findUnique({ where: { id: clienteId } })
    : await prisma.cliente.findFirst({ where: { nombrePaciente: "Mariela Moll" } });
  if (clienteId && !cliente) throw new Error(`No existe un cliente con id ${clienteId}`);
  if (cliente && cliente.facturacion !== "POR_UNIDAD") {
    cliente = await prisma.cliente.update({
      where: { id: cliente.id },
      data: {
        facturacion: "POR_UNIDAD",
        plan: null,
        modalidad: null,
        precioMensual: 0,
        contacto: cliente.contacto || "José María Ibáñez · 094 225 502 · josmiba@gmail.com",
      },
    });
    console.log(`✓ Cliente "${cliente.nombrePaciente}" pasado a facturación "Por unidad"`);
  }
  if (cliente) {
    // No se borra nada: solo se avisa si ya tenía cobros mensuales cargados.
    const cobrosMensuales = await prisma.cobro.findMany({ where: { clienteId: cliente.id } });
    if (cobrosMensuales.length > 0) {
      console.log(
        `⚠ Tiene ${cobrosMensuales.length} cobro(s) mensual(es) ya generado(s) (${cobrosMensuales.map((c) => `${c.mes} ${c.estado}`).join(", ")}). Revisalos en Cobros: este programa se factura por semana.`
      );
    }
  }
  if (!cliente) {
    cliente = await prisma.cliente.create({
      data: {
        nombrePaciente: "Mariela Moll",
        familiaResponsable: "José María Ibáñez",
        contacto: "José María Ibáñez · 094 225 502 · josmiba@gmail.com",
        facturacion: "POR_UNIDAD",
        fechaInicio: fechaUTC("2026-12-02"),
        precioMensual: 0,
        estado: "ACTIVO",
        notas: "Cotización 2026-091: programa de servicios por unidad (diciembre 2026).",
      },
    });
    console.log("✓ Cliente creado: Mariela Moll");
  } else {
    console.log(`· Cliente ya existía: ${cliente.nombrePaciente} (${cliente.id})`);
  }

  // 2. Servicios del catálogo
  const srv = {};
  for (const [k, def] of Object.entries(SERVICIOS)) srv[k] = await servicio(def);

  // 3. Programa
  let programa = await prisma.programaServicio.findFirst({ where: { cotizacion: "2026-091" } });
  if (!programa) {
    programa = await prisma.programaServicio.create({
      data: {
        clienteId: cliente.id,
        nombre: "Acompañamiento a sesiones — diciembre 2026",
        cotizacion: "2026-091",
        fechaInicio: fechaUTC("2026-12-02"),
        fechaFin: fechaUTC("2026-12-23"),
        modoFacturacion: "AL_CIERRE", // semanal, por sesiones realizadas
        domicilio: "Magariños Cervantes 1363 Apto 204, entre Galarza y Rivera",
        lugarAtencion: "Dr. Otegui, Urquiza 2512",
        contactoNombre: "José María Ibáñez",
        contactoTelefono: "094 225 502",
        contactoEmail: "josmiba@gmail.com",
        indicaciones: "8 h de ayuno antes de cada sesión.",
      },
    });
    console.log("✓ Programa creado: cotización 2026-091");
  } else {
    console.log("· Programa ya existía: cotización 2026-091");
  }

  // 4. Turnos (sin cuidador asignado por ahora)
  const yaHay = await prisma.turnoServicio.count({ where: { programaId: programa.id } });
  if (yaHay === 0) {
    const medico = await prisma.profesional.findFirst({
      where: { rol: "MEDICO", nombre: { contains: "González", mode: "insensitive" } },
    });
    const data = [];
    for (const grupo of TURNOS) {
      const s = srv[grupo.servicio];
      for (const iso of grupo.fechas) {
        const fecha = fechaUTC(iso);
        data.push({
          programaId: programa.id,
          servicioId: s.id,
          fecha,
          mes: mesUTC(fecha),
          horaInicio: grupo.horaInicio,
          horaFin: grupo.horaFin,
          horas: horas(grupo.horaInicio, grupo.horaFin),
          precioSinIva: s.precioSinIva,
          aplicaIva: s.aplicaIva,
          // Primer día lo acompaña el médico, no un cuidador.
          requiereCuidador: !grupo.primerDia,
          profesionalId: grupo.primerDia && medico ? medico.id : null,
          // Ayuno solo en los días de sesión (no en los domiciliarios).
          indicaciones: grupo.servicio === "domiciliario" ? null : AYUNO,
          notas: grupo.primerDia ? "Primer día: va el Dr. González." : null,
        });
      }
    }
    await prisma.turnoServicio.createMany({ data });
    console.log(`✓ ${data.length} turnos creados${medico ? ` (primer día vinculado a ${medico.nombre})` : ""}`);
  } else {
    console.log(`· El programa ya tenía ${yaHay} turnos: no se crean de nuevo`);
  }

  // 5. Verificación del total
  const turnos = await prisma.turnoServicio.findMany({
    where: { programaId: programa.id, estado: { in: ["PROGRAMADO", "REALIZADO"] } },
  });
  const subtotal = turnos.reduce((a, t) => a.add(t.precioSinIva), D(0));
  const iva = turnos.filter((t) => t.aplicaIva).reduce((a, t) => a.add(t.precioSinIva), D(0)).mul(IVA_PCT).div(100);
  const total = Math.round(subtotal.add(iva).toNumber());
  console.log(`\n${turnos.length} turnos · subtotal $${subtotal} + IVA $${iva} = $${total} con IVA`);
  if (total !== TOTAL_ESPERADO_CON_IVA) {
    console.error(`✗ El total no coincide con la cotización ($${TOTAL_ESPERADO_CON_IVA}).`);
    process.exitCode = 1;
  } else {
    console.log(`✓ Coincide con la cotización 2026-091 ($${TOTAL_ESPERADO_CON_IVA})`);
  }
  console.log(`\nVer en la app: /programas/${programa.id}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
