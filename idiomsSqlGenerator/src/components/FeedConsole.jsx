//Error: dependencia ciclica
//Warning: entidad sin atributos no se lo tomara en cuenta
//Warning: entidad sin pk se le asignara uno por defecto
//Suggest: atributo tiempo en reflexivo_historico
//Suggest: atributo tiempo en composicion
//Suggest: composicion con id puede ser clasificacion
//Conceptual: existe mucha propagacion de llaves
//Conceptual: un clasificado es mejor evitar que sea clasificador tambien
//Conceptual: is_a weak entity deberia tener atributos distintos/extras a su strong entity
//Coceptual: relaciones many to many seran implemetadas como composiciones 

//Error: dependency loop
//Warning: entity without attributes will not be processed
//Warning: entity without primary key, will be asigned a default one 
//Suggest: time attribute in historical reflexive 
//Suggest: time attribute in composition
//Suggest: composition with id could be classified 
//Conceptual: a lot of key propagations 
//Conceptual: classified should not be classifier at the same time   
//Conceptual: is_a weak entity should have more attributes  strong entity
//Coceptual & warning : many to many reltionship will be implemeted as composition 

// src/components/OutputConsole.jsx
import { useState } from "react"
import { Download, Terminal, Check } from "lucide-react"

const SAMPLE = `> waiting for input ............. idle`

const escapeHtml = (text) => {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;")
}

const getHighlightedText = (text) => {
  if (!text) return { __html: "" }

  let safeText = escapeHtml(text)

  let html = safeText
    .replace(/(Conceptual)/g, '<span style="color: #3b82f6; font-weight: bold;">$1</span>')
    .replace(/(Error)/g, '<span style="color: #ff0000; font-weight: bold;">$1</span>')
    .replace(/(waring)/g, '<span style="color: #ef9a44; font-weight: bold;">$1</span>')
    .replace(/(Suggest)/g, '<span style="color: #00ff40; font-weight: bold;">$1</span>')

  return { __html: html }
}

export default function FeedConsole({ output }) {
  const [downloaded, setDownloaded] = useState(false)
  const displayContent = output || SAMPLE

  const handleDownload = () => {
    if (!output) return

    const blob = new Blob([output], { type: "text/plain" })
    const url = URL.createObjectURL(blob)

    const a = document.createElement("a")
    a.href = url
    a.download = "output.txt"
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)

    // Activar estado temporal de descarga exitosa
    setDownloaded(true)
    setTimeout(() => {
      setDownloaded(false)
    }, 5000) // Regresa al estado original tras 2.5 segundos
  }

  return (
    <section className="panel console">
      <div className="bar">
        <Terminal size={15} aria-hidden="true" />
        <span>output.txt</span>
        <span className="status">{output ? "DONE" : "READY"}</span>
      </div>

      <pre>
        <span dangerouslySetInnerHTML={getHighlightedText(displayContent)} />
        <span className="caret" aria-hidden="true" />
      </pre>

      <div style={{ padding: 16, borderTop: "var(--border-w) solid var(--ink)" }}>
      </div>
    </section>
  )
}