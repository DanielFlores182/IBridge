// src/App.jsx
import { useState, useEffect } from "react"
import { Zap } from "lucide-react"
import TitleBar from "./components/TitleBar.jsx"
import DropZone from "./components/DropZone.jsx"
import OutputConsole from "./components/OutputConsole.jsx"
import InfoSection from "./components/InfoSection.jsx"
import { parseDBSFile } from "./utils/dbsParser.js"
import { buildGenerationOrder } from "./utils/idiomsCoreMapper.js"
import { getEntityDetails } from "./utils/dbsEntityParser.js"
import { generateAllEntities } from "./utils/mainGenerator.js"
import "./App.css"

export default function App() {
  const [theme, setTheme] = useState("light")
  const [file, setFile] = useState(null)
  const [output, setOutput] = useState("")
  const [isGenerating, setIsGenerating] = useState(false)

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme)
  }, [theme])

  const toggleTheme = () => setTheme((t) => (t === "light" ? "dark" : "light"))

  const handleGenerate = async () => {
    if (!file) {
      alert("Por favor, selecciona un archivo .dbs primero en la zona de drop.")
      return
    }

    setIsGenerating(true)
    setOutput("> parsing schema ................\n> generating java entities ......... running")

    try {
      // 1. Recogemos el reporte inicial con la lista de entidades y relaciones de idioms
      const { report, jsonData: parsedData } = await parseDBSFile(file)
      const xmlText = await file.text()

      // 2. Resolver orden y perfiles
      const { generationOrder, entityProfiles } = buildGenerationOrder(parsedData)

      // 3. Extraer detalle atómico de cada entidad
      const fullEntitiesData = generationOrder.map((entityName) => {
        const details = getEntityDetails(xmlText, entityName)
        const profile = entityProfiles[entityName]
        return { entityName, details, profile }
      })

      // 4. Generar el código Java en texto plano pasando la lista de datos y el xmlText
const plainTextJavaCode = generateAllEntities(fullEntitiesData, xmlText);
      setTimeout(() => {
        
        // 5. Unimos el reporte inicial de idioms arriba y el código generado abajo
        const combinedOutput = `${report}\n\n` +
          `// ========================================================\n` +
          `// GENERATED JAVA ENTITIES CODE\n` +
          `// ========================================================\n\n` +
          plainTextJavaCode;

        setOutput(combinedOutput)
        setIsGenerating(false)
      }, 400)

    } catch (error) {
      setOutput(`> parsing schema ................ ERROR\n// Error details: ${error.message}`)
      setIsGenerating(false)
    }
  }

  return (
    <main className="app">
      <TitleBar theme={theme} onToggleTheme={toggleTheme} />

      <div className="headline">
        <h1>
          IDIOMS
          <br />
          BRIDGE
        </h1>
        <p className="blurb">
          browse a dbschema format project file, run the generator, and get plain-text JPA Java entity files.
        </p>
      </div>

      <div className="grid">
        <DropZone onFile={setFile} />
        <OutputConsole output={output} />
      </div>

      <button 
        type="button" 
        className="btn primary block" 
        style={{ fontSize: 16, padding: "16px" }}
        onClick={handleGenerate}
        disabled={isGenerating}
      >
        <Zap size={20} aria-hidden="true" />
        {isGenerating ? "generating..." : "generate result"}
      </button>

      <InfoSection />

      <p className="footer mono-caps">
        i-bridge v1.0 · {theme === "dark" ? "grey-amber build" : "matcha-light build"}
      </p>
    </main>
  )
}