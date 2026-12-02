"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import ValoracionDocumento, { type ValoracionParaDocumento } from "@/components/ValoracionDocumento";

// Misma valoración en formato documento, desde el portal de cuidadores y
// profesionales (que ya tienen acceso de lectura a la ficha médica).
export default function ValoracionPdfPortalPage() {
  const { clienteId } = useParams<{ clienteId: string }>();
  const [valoracion, setValoracion] = useState<ValoracionParaDocumento | null | undefined>(undefined);

  useEffect(() => {
    fetch(`/api/portal/ficha-medica?clienteId=${clienteId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then(setValoracion)
      .catch(() => setValoracion(null));
  }, [clienteId]);

  if (valoracion === undefined) return <p className="text-navy/60">Cargando…</p>;
  if (!valoracion) {
    return <p className="text-navy/60">Este paciente todavía no tiene una valoración inicial cargada.</p>;
  }
  return <ValoracionDocumento valoracion={valoracion} volverHref={`/portal/ficha-medica/${clienteId}`} />;
}
