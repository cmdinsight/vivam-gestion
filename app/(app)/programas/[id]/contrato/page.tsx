"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import ContratoDocumento, {
  VIVAM,
  type ContratoDatos,
  type FirmaVivam,
  type ValoracionBreve,
} from "@/components/ContratoDocumento";

const normalizar = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

// Contrato del programa, listo para imprimir o guardar como PDF y firmar.
export default function ContratoProgramaPage() {
  const { id } = useParams<{ id: string }>();
  const [datos, setDatos] = useState<ContratoDatos | null | undefined>(undefined);
  const [valoracion, setValoracion] = useState<ValoracionBreve>(null);
  const [firmaVivam, setFirmaVivam] = useState<FirmaVivam>(null);

  // La firma de quien firma por VIVAM se carga en Profesionales.
  useEffect(() => {
    fetch("/api/profesionales")
      .then((r) => (r.ok ? r.json() : []))
      .then((lista: { id: string; nombre: string }[]) => {
        const firmante = Array.isArray(lista)
          ? lista.find((p) => normalizar(p.nombre) === normalizar(VIVAM.firmante))
          : undefined;
        if (!firmante) return;
        return fetch(`/api/profesionales/${firmante.id}/firma`)
          .then((r) => (r.ok ? r.json() : null))
          .then((f) => f && setFirmaVivam({ imagen: f.firmaImagen ?? null, caja: f.cajaProfesional ?? null }));
      })
      .catch(() => setFirmaVivam(null));
  }, []);

  useEffect(() => {
    fetch(`/api/programas/${id}`)
      .then((r) => (r.ok ? r.json() : null))
      .then(async (d) => {
        if (d?.programa?.clienteId) {
          const v = await fetch(`/api/clientes/${d.programa.clienteId}/valoracion`)
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null);
          setValoracion(v);
        }
        setDatos(d);
      })
      .catch(() => setDatos(null));
  }, [id]);

  if (datos === undefined) return <p className="text-navy/60">Cargando…</p>;
  if (!datos) return <p className="text-navy/60">No se encontró el programa.</p>;
  return (
    <ContratoDocumento datos={datos} valoracion={valoracion} volverHref={`/programas/${id}`} firmaVivam={firmaVivam} />
  );
}
