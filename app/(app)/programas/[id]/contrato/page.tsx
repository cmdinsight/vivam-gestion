"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import ContratoDocumento, { type ContratoDatos, type ValoracionBreve } from "@/components/ContratoDocumento";

// Contrato del programa, listo para imprimir o guardar como PDF y firmar.
export default function ContratoProgramaPage() {
  const { id } = useParams<{ id: string }>();
  const [datos, setDatos] = useState<ContratoDatos | null | undefined>(undefined);
  const [valoracion, setValoracion] = useState<ValoracionBreve>(null);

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
  return <ContratoDocumento datos={datos} valoracion={valoracion} volverHref={`/programas/${id}`} />;
}
