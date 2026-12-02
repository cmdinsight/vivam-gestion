"use client";

import { useEffect } from "react";
import Link from "next/link";
import { money, diaCorto } from "@/lib/format";

// Contrato de servicios por unidad (programa), listo para imprimir o guardar
// como PDF y firmar en papel. Se completa con los datos del programa; lo que
// el sistema no tiene (cédula del firmante, etc.) queda como línea en blanco
// para completar a mano.
//
// Datos de VIVAM: los mismos que publica la política de privacidad
// (vivam.uy/privacidad.html). Condiciones decididas por la dirección el
// 02/12/2026: firma el familiar responsable por el paciente; cancelar o
// reprogramar un turno nunca tiene costo; pago por transferencia dentro de
// 3 días hábiles de recibida la factura semanal.
// Es un modelo generado por el sistema: conviene que lo revise un abogado
// antes de usarlo como contrato tipo.

export const VIVAM = {
  titulares: "Gonzalez Guerrero Manuel Alejandro y Arredondo Diez Camila",
  rut: "220266830010",
  domicilio: "Montevideo, Uruguay",
  email: "hola@vivam.uy",
  telefono: "+598 98 052 210",
  firmante: "Manuel Alejandro González Guerrero",
  privacidad: "vivam.uy/privacidad.html",
};

const IVA_PCT = 10;

type Turno = {
  id: string;
  fecha: string;
  horaInicio: string;
  horaFin: string;
  precioSinIva: string;
  aplicaIva: boolean;
  estado: string;
  indicaciones: string | null;
  servicio: { nombre: string };
};

export type ContratoDatos = {
  programa: {
    nombre: string;
    cotizacion: string | null;
    fechaInicio: string;
    fechaFin: string;
    modoFacturacion: string;
    domicilio: string | null;
    lugarAtencion: string | null;
    contactoNombre: string | null;
    contactoTelefono: string | null;
    contactoEmail: string | null;
    indicaciones: string | null;
    cliente: { nombrePaciente: string; familiaResponsable: string };
  };
  turnos: Turno[];
  resumen: {
    vigente: { unidades: number; subtotal: string; iva: string; total: number };
    porServicio: { servicio: string; unidades: number; precioUnitario: string; subtotal: string }[];
  };
};

export type ValoracionBreve = {
  fecha: string;
  cedulaIdentidad: string | null;
  medico: { nombre: string };
  montoLiquidado?: string;
} | null;

function Blanco({ ancho = "10rem" }: { ancho?: string }) {
  return <span className="inline-block border-b border-navy/60 align-bottom" style={{ minWidth: ancho }}>&nbsp;</span>;
}

function Clausula({ n, titulo, children }: { n: string; titulo: string; children: React.ReactNode }) {
  return (
    <section className="doc-seccion space-y-1.5">
      <h2 className="text-sm font-bold text-navy uppercase tracking-wide">
        {n}. {titulo}
      </h2>
      <div className="text-sm text-navy leading-relaxed space-y-1.5 text-justify">{children}</div>
    </section>
  );
}

const fechaLarga = (iso: string) =>
  new Date(iso).toLocaleDateString("es-UY", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

function nombreArchivo(d: ContratoDatos) {
  const p = d.programa.cliente.nombrePaciente
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "-");
  return `Vivam-Contrato-${p}${d.programa.cotizacion ? "-" + d.programa.cotizacion : ""}`;
}

// Quién firma por VIVAM (el profesional con el nombre de VIVAM.firmante):
// su firma cargada en Profesionales y su N° de Caja Profesional.
export type FirmaVivam = { imagen: string | null; caja: string | null } | null;

export default function ContratoDocumento({
  datos,
  valoracion,
  volverHref,
  firmaVivam = null,
}: {
  datos: ContratoDatos;
  valoracion: ValoracionBreve;
  volverHref: string;
  firmaVivam?: FirmaVivam;
}) {
  useEffect(() => {
    const anterior = document.title;
    document.title = nombreArchivo(datos);
    return () => {
      document.title = anterior;
    };
  }, [datos]);

  const { programa: p, resumen } = datos;
  const turnos = datos.turnos.filter((t) => t.estado === "PROGRAMADO" || t.estado === "REALIZADO");
  const responsable = p.contactoNombre || p.cliente.familiaResponsable;
  const anio = new Date().getFullYear();
  const adelantado = p.modoFacturacion === "ADELANTADO";

  return (
    <div className="space-y-4">
      <div className="print:hidden space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link href={volverHref} className="text-sm text-teal hover:underline">
            ← Volver al programa
          </Link>
          <button className="btn-primary text-sm" onClick={() => window.print()}>
            Descargar PDF / Imprimir
          </button>
        </div>
        <p className="text-xs text-navy/60 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2">
          Modelo generado por el sistema con los datos del programa. Las líneas en blanco (cédula, fecha, firmas) se
          completan a mano al firmar. Antes de usarlo como contrato tipo para otros clientes, conviene que lo revise un
          abogado. En la ventana de impresión elegí &quot;Guardar como PDF&quot; o imprimilo directo, en dos copias.
        </p>
      </div>

      <article className="bg-white mx-auto max-w-[210mm] rounded-xl shadow-sm border border-navy/10 p-8 sm:p-10 space-y-4 print:shadow-none print:border-0 print:rounded-none print:p-0 print:max-w-none">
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
            <p className="font-display text-lg text-navy leading-tight">Contrato de servicios de cuidado domiciliario</p>
            {p.cotizacion && <p className="text-xs text-navy/60">Cotización {p.cotizacion}</p>}
          </div>
        </header>

        <p className="text-sm text-navy">
          En Montevideo, el día <Blanco ancho="2.5rem" /> de <Blanco ancho="7rem" /> de {anio}, entre:
        </p>

        <div className="text-sm text-navy leading-relaxed space-y-1.5 text-justify">
          <p>
            <strong>POR UNA PARTE:</strong> {VIVAM.titulares}, que giran bajo el nombre comercial{" "}
            <strong>&quot;Vivam&quot;</strong>, unidad de cuidados domiciliarios de Integra Medical Group, RUT{" "}
            {VIVAM.rut}, con domicilio en {VIVAM.domicilio}, correo electrónico {VIVAM.email} y teléfono{" "}
            {VIVAM.telefono} (en adelante, <strong>&quot;VIVAM&quot;</strong>); y
          </p>
          <p>
            <strong>POR OTRA PARTE:</strong> {responsable}, C.I. <Blanco ancho="8rem" />, teléfono{" "}
            {p.contactoTelefono || <Blanco ancho="7rem" />}, correo electrónico{" "}
            {p.contactoEmail || <Blanco ancho="10rem" />}, quien contrata en nombre y en beneficio de{" "}
            <strong>{p.cliente.nombrePaciente}</strong>, C.I.{" "}
            {valoracion?.cedulaIdentidad || <Blanco ancho="8rem" />} (en adelante, <strong>&quot;EL CLIENTE&quot;</strong>{" "}
            y <strong>&quot;LA PERSONA CUIDADA&quot;</strong>, respectivamente);
          </p>
          <p>convienen en celebrar el presente contrato, que se regirá por las siguientes cláusulas:</p>
        </div>

        <Clausula n="PRIMERO" titulo="Objeto">
          <p>
            VIVAM prestará a LA PERSONA CUIDADA servicios de cuidado domiciliario y de acompañamiento, cobrados por
            unidad (por sesión o por visita), en el domicilio sito en {p.domicilio || <Blanco ancho="16rem" />}
            {p.lugarAtencion && <> y en el acompañamiento a sus sesiones en {p.lugarAtencion}</>}, conforme al programa
            de turnos que se detalla en el <strong>Anexo I</strong>, que forma parte de este contrato.
          </p>
        </Clausula>

        <Clausula n="SEGUNDO" titulo="Plazo">
          <p>
            El servicio se prestará desde el {fechaLarga(p.fechaInicio)} hasta el {fechaLarga(p.fechaFin)}. Las partes
            podrán agregar, quitar o modificar turnos de común acuerdo, dejando constancia por escrito (incluido correo
            electrónico o WhatsApp), aplicándose a los nuevos turnos los precios de la cláusula tercera.
          </p>
        </Clausula>

        <Clausula n="TERCERO" titulo="Servicios y precios">
          <p>Los servicios contratados y sus precios unitarios son los siguientes:</p>
          <table className="w-full text-sm border border-navy/15">
            <thead>
              <tr className="bg-crema text-left text-navy/70">
                <th className="p-1.5 font-semibold">Servicio</th>
                <th className="p-1.5 font-semibold text-right">Unidades</th>
                <th className="p-1.5 font-semibold text-right">Precio unitario s/IVA</th>
                <th className="p-1.5 font-semibold text-right">Subtotal s/IVA</th>
              </tr>
            </thead>
            <tbody>
              {resumen.porServicio.map((f) => (
                <tr key={f.servicio + f.precioUnitario} className="border-t border-navy/10">
                  <td className="p-1.5">{f.servicio}</td>
                  <td className="p-1.5 text-right">{f.unidades}</td>
                  <td className="p-1.5 text-right">{money(f.precioUnitario)}</td>
                  <td className="p-1.5 text-right">{money(f.subtotal)}</td>
                </tr>
              ))}
              <tr className="border-t border-navy/20">
                <td className="p-1.5" colSpan={3}>
                  Subtotal
                </td>
                <td className="p-1.5 text-right">{money(resumen.vigente.subtotal)}</td>
              </tr>
              <tr>
                <td className="p-1.5" colSpan={3}>
                  IVA {IVA_PCT}%
                </td>
                <td className="p-1.5 text-right">{money(resumen.vigente.iva)}</td>
              </tr>
              <tr className="border-t border-navy/20 font-bold">
                <td className="p-1.5" colSpan={3}>
                  Total estimado si se realizan todos los turnos (IVA incluido)
                </td>
                <td className="p-1.5 text-right">{money(resumen.vigente.total)}</td>
              </tr>
            </tbody>
          </table>
          <p>
            Los precios se mantienen fijos durante el plazo del contrato. El total es estimado: se factura únicamente lo
            efectivamente realizado, según las cláusulas cuarta y quinta.
          </p>
        </Clausula>

        <Clausula n="CUARTO" titulo="Turnos, cancelaciones y reprogramaciones">
          <p>
            Cada turno quedará registrado como realizado, cancelado o reprogramado. <strong>Solo se facturan los turnos
            realizados.</strong> EL CLIENTE podrá cancelar o reprogramar cualquier turno <strong>sin costo</strong>,
            procurando avisar con la mayor anticipación posible para que VIVAM pueda reorganizar al personal. Los
            turnos reprogramados se facturan cuando se realicen.
          </p>
        </Clausula>

        <Clausula n="QUINTO" titulo="Facturación y forma de pago">
          <p>
            {adelantado ? (
              <>
                La facturación es semanal (de lunes a domingo). Al comienzo de cada semana VIVAM emitirá la factura de
                los turnos programados para esa semana; los turnos que luego se cancelen o reprogramen se descontarán
                en la factura siguiente.
              </>
            ) : (
              <>
                La facturación es semanal (de lunes a domingo). Al cierre de cada semana VIVAM emitirá la factura con el
                detalle de los turnos realizados en esa semana.
              </>
            )}{" "}
            EL CLIENTE abonará cada factura mediante <strong>transferencia bancaria</strong> a la cuenta que VIVAM le
            indique, dentro de los <strong>tres (3) días hábiles</strong> siguientes a su recepción.
          </p>
        </Clausula>

        <Clausula n="SEXTO" titulo="Personal">
          <p>
            Los cuidadores que prestan el servicio son personal de VIVAM, que asume respecto de ellos todas las
            obligaciones laborales y de seguridad social. No existe relación laboral alguna entre EL CLIENTE o LA
            PERSONA CUIDADA y dicho personal. VIVAM asigna al cuidador de cada turno y, de ser necesario, a su
            reemplazo, informándolo a EL CLIENTE.
          </p>
        </Clausula>

        <Clausula n="SÉPTIMO" titulo="Alcance del servicio e información de salud">
          <p>
            El servicio de cuidado y acompañamiento no sustituye la atención médica de la institución de salud de LA
            PERSONA CUIDADA ni los servicios de emergencia. Ante una urgencia, el cuidador dará aviso al servicio de
            emergencia correspondiente y a EL CLIENTE. EL CLIENTE se compromete a informar a VIVAM cualquier cambio en el
            estado de salud, la medicación o las indicaciones médicas de LA PERSONA CUIDADA
            {p.indicaciones && <> (indicación vigente: {p.indicaciones.replace(/\.$/, "")})</>}.
          </p>
          {valoracion && (
            <p>
              La valoración inicial fue realizada por {valoracion.medico.nombre} el {fechaLarga(valoracion.fecha)}, sin
              costo para EL CLIENTE.
            </p>
          )}
        </Clausula>

        <Clausula n="OCTAVO" titulo="Rescisión">
          <p>
            Cualquiera de las partes podrá dar por terminado este contrato en cualquier momento, comunicándolo por
            escrito a la otra. En ese caso se facturarán únicamente los turnos realizados hasta la fecha de terminación.
          </p>
        </Clausula>

        <Clausula n="NOVENO" titulo="Protección de datos personales">
          <p>
            VIVAM tratará los datos personales de EL CLIENTE y de LA PERSONA CUIDADA conforme a la Ley N° 18.331 y a su
            política de privacidad, publicada en {VIVAM.privacidad}. Los datos de salud de LA PERSONA CUIDADA son datos
            sensibles: solo acceden a ellos el equipo médico y los cuidadores asignados, y se usan únicamente para
            prestar y supervisar el servicio. El consentimiento para su tratamiento se otorga por separado, al pie de este
            contrato.
          </p>
        </Clausula>

        <Clausula n="DÉCIMO" titulo="Comunicaciones, ley aplicable y jurisdicción">
          <p>
            Las comunicaciones entre las partes serán válidas por correo electrónico o WhatsApp a los datos de contacto
            indicados en este contrato. Este contrato se rige por las leyes de la República Oriental del Uruguay; para
            cualquier controversia, las partes se someten a los tribunales de Montevideo.
          </p>
        </Clausula>

        <div className="doc-seccion space-y-0">
        <p className="text-sm text-navy">
          En prueba de conformidad, se firman dos ejemplares de un mismo tenor en el lugar y la fecha indicados.
        </p>

        <div className="grid grid-cols-2 gap-10 pt-4">
          <div className="text-center text-sm">
            <div className="h-20 flex items-end justify-center">
              {firmaVivam?.imagen && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={firmaVivam.imagen} alt={`Firma de ${VIVAM.firmante}`} className="max-h-20 w-auto -mb-2" />
              )}
            </div>
            <div className="border-t border-navy/60 pt-1">Por VIVAM</div>
            <p className="text-xs text-navy/60">{VIVAM.firmante}</p>
            {firmaVivam?.caja && <p className="text-xs text-navy/60">Caja de Profesionales N° {firmaVivam.caja}</p>}
          </div>
          <div className="text-center text-sm">
            <div className="h-20" />
            <div className="border-t border-navy/60 pt-1">EL CLIENTE</div>
            <p className="text-xs text-navy/60">
              {responsable}, en nombre de {p.cliente.nombrePaciente}
            </p>
          </div>
        </div>
        </div>

        <section className="doc-seccion rounded-lg border border-navy/20 p-4 space-y-2 mt-4">
          <h2 className="text-sm font-bold text-navy uppercase tracking-wide">
            Consentimiento para el tratamiento de datos de salud
          </h2>
          <p className="text-sm text-navy leading-relaxed text-justify">
            En los términos de los artículos 9, 18 y 23 de la Ley N° 18.331, otorgo mi consentimiento expreso,
            libre e informado para que VIVAM trate los datos de salud de {p.cliente.nombrePaciente} (antecedentes,
            medicación, valoración médica, reportes diarios y evolución) con la finalidad de prestar y supervisar el
            servicio, y para que esos datos se alojen en los sistemas que VIVAM utiliza para registrar el servicio, cuyos
            servidores se encuentran en Estados Unidos. Declaro haber sido informado/a de que puedo acceder a los datos,
            rectificarlos y retirar este consentimiento en cualquier momento escribiendo a {VIVAM.email}, sin que ello
            afecte el tratamiento realizado antes del retiro.
          </p>
          <div className="grid grid-cols-2 gap-10 pt-8">
            <div className="text-center text-sm">
              <div className="border-t border-navy/60 pt-1">Firma del responsable</div>
              <p className="text-xs text-navy/60">{responsable}</p>
            </div>
            <div className="text-center text-sm">
              <div className="border-t border-navy/60 pt-1">Firma de la persona cuidada (si puede firmar)</div>
              <p className="text-xs text-navy/60">{p.cliente.nombrePaciente}</p>
            </div>
          </div>
        </section>

        <section className="space-y-2 pt-4 print:break-before-page">
          <h2 className="font-display text-lg text-navy border-b border-champagne/60 pb-1">
            Anexo I — Programa de turnos
          </h2>
          <p className="text-xs text-navy/60">
            {p.nombre}
            {p.cotizacion && <> · Cotización {p.cotizacion}</>} · {turnos.length} turnos
          </p>
          <table className="w-full text-xs border border-navy/15">
            <thead>
              <tr className="bg-crema text-left text-navy/70">
                <th className="p-1.5 font-semibold">Fecha</th>
                <th className="p-1.5 font-semibold">Horario</th>
                <th className="p-1.5 font-semibold">Servicio</th>
                <th className="p-1.5 font-semibold text-right">Precio s/IVA</th>
                <th className="p-1.5 font-semibold text-right">Con IVA</th>
              </tr>
            </thead>
            <tbody>
              {turnos.map((t) => {
                const precio = Number(t.precioSinIva);
                const conIva = t.aplicaIva ? precio * (1 + IVA_PCT / 100) : precio;
                return (
                  <tr key={t.id} className="border-t border-navy/10 align-top">
                    <td className="p-1.5 whitespace-nowrap capitalize">{diaCorto(t.fecha)}</td>
                    <td className="p-1.5 whitespace-nowrap">
                      {t.horaInicio}–{t.horaFin}
                    </td>
                    <td className="p-1.5">
                      {t.servicio.nombre}
                      {t.indicaciones && <span className="block text-navy/60">{t.indicaciones}</span>}
                    </td>
                    <td className="p-1.5 text-right">{money(precio)}</td>
                    <td className="p-1.5 text-right">{money(conIva)}</td>
                  </tr>
                );
              })}
              <tr className="border-t border-navy/20 font-bold">
                <td className="p-1.5" colSpan={4}>
                  Total si se realizan todos los turnos (IVA incluido)
                </td>
                <td className="p-1.5 text-right">{money(resumen.vigente.total)}</td>
              </tr>
            </tbody>
          </table>
        </section>
      </article>
    </div>
  );
}
