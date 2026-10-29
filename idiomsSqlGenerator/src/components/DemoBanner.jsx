import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";

// Muestra "te quedan X días". La comprobación real vive en Rust:
// si la demo expira, el proceso se cierra solo.
export default function DemoBanner() {
  const [days, setDays] = useState(null);

  useEffect(() => {
    const check = () =>
      invoke("demo_status")
        .then(setDays)
        .catch(() => {}); // fuera de Tauri (navegador) no hace nada
    check();
    const id = setInterval(check, 60_000);
    return () => clearInterval(id);
  }, []);

  if (days === null) return null; // build normal: no se muestra nada

  return (
    <div style={{ background: "#fef3c7", padding: 6, textAlign: "center", fontSize: 13 }}>
      Versión de prueba: te quedan {days} día(s)
    </div>
  );
}
