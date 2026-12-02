"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import ValoracionDocumento, { type ValoracionParaDocumento } from "@/components/ValoracionDocumento";

// Valoración inicial en formato documento, para guardar como PDF y compartir.
export default function ValoracionPdfAdminPage() {
  const { id } = useParams<{ id: string }>();
  const [valoracion, setValoracion] = useState<ValoracionParaDocumento | null | undefined>(undefined);

  useEffect(() => {
    fetch(`/api/clientes/${id}/valoracion`)
      .then((r) => (r.ok ? r.json() : null))
      .then(setValoracion)
      .catch(() => setValoracion(null));
  }, [id]);

  if (valoracion === undefined) return <p className="text-navy/60">Cargando…</p>;
  if (!valoracion) {
    return <p className="text-navy/60">Este paciente todavía no tiene una valoración inicial guardada.</p>;
  }
  return <ValoracionDocumento valoracion={valoracion} volverHref={`/clientes/${id}/valoracion`} />;
}
