// src/components/ZipConsole.jsx
import React, { useState } from "react"
import { Archive, Download, Check } from "lucide-react"
import JSZip from "jszip"

const escapeHtml = (text) => {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;")
}

const getHighlightedTree = (text) => {
  if (!text) return { __html: "" }

  let safeText = escapeHtml(text)

  let html = safeText
    .replace(/(\.zip)/g, '<span style="color: #3b82f6; font-weight: bold;">$1</span>')
    .replace(/(\.java)/g, '<span style="color: #ef4444; font-weight: bold;">$1</span>')

  return { __html: html }
}

function buildTreeText(javaFiles) {
  if (!javaFiles || javaFiles.length === 0) {
    return `ibridge.zip\n└── ibridge/\n    └── (no .java files generated yet)`
  }

  const lines = [`ibridge.zip`, `└── ibridge/`]
  javaFiles.forEach((file, index) => {
    const isLast = index === javaFiles.length - 1
    const prefix = isLast ? "    └── " : "    ├── "
    lines.push(`${prefix}${file.filename}`)
  })

  return lines.join("\n")
}

export default function ZipConsole({ javaFiles }) {
  const [downloaded, setDownloaded] = useState(false)
  const treeText = buildTreeText(javaFiles)
  const hasFiles = javaFiles && javaFiles.length > 0

  const handleDownloadZip = async () => {
    if (!hasFiles) return

    const zip = new JSZip()
    const folder = zip.folder("ibridge")

    // add cada archivo .java a la carpeta ibridge/ dentro del .zip
    javaFiles.forEach(({ filename, content }) => {
      folder.file(filename, content)
    })

    // Genera el blob y desencadenar la descarga
    const zipBlob = await zip.generateAsync({ type: "blob" })
    const url = URL.createObjectURL(zipBlob)

    const a = document.createElement("a")
    a.href = url
    a.download = "ibridge.zip"
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)

    // Activar estado temporal de "Code Downloaded"
    setDownloaded(true)
    setTimeout(() => {
      setDownloaded(false)
    }, 5000) // Regresa a su estado original después de 2.5 segundos
  }

  return (
    <section className="panel console" style={{ marginTop: "16px" }}>
      <div className="bar">
        <Archive size={15} aria-hidden="true" />
        <span>ibridge.zip</span>
        <span className="status">{hasFiles ? "READY" : "IDLE"}</span>
      </div>

      <pre>
        <span dangerouslySetInnerHTML={getHighlightedTree(treeText)} />
        <span className="caret" aria-hidden="true" />
      </pre>

      <div style={{ padding: 16, borderTop: "var(--border-w) solid var(--ink)" }}>
        <button
          type="button"
          className="btn primary block"
          onClick={handleDownloadZip}
          disabled={!hasFiles}
        >
          {downloaded ? (
            <>
              <Check size={18} aria-hidden="true" />
              Code Downloaded
            </>
          ) : (
            <>
              <Download size= {18} aria-hidden="true" />
              download code .zip
            </>
          )}
        </button>
      </div>
    </section>
  )
}