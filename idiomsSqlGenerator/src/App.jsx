// src/App.jsx
import { useState, useEffect } from "react"
import { Zap } from "lucide-react"
import TitleBar from "./components/TitleBar.jsx"
import DropZone from "./components/DropZone.jsx"
import OutputConsole from "./components/OutputConsole.jsx"
import ZipConsole from "./components/ZipConsole.jsx"
import InfoSection from "./components/InfoSection.jsx"
import DemoBanner from "./components/DemoBanner.jsx"
import { parseDBSFile } from "./utils/dbsParser.js"
import { buildGenerationOrder } from "./utils/idiomsCoreMapper.js"
import { getEntityDetails } from "./utils/dbsEntityParser.js"
import { generateAllEntities } from "./utils/mainGenerator.js"
import "./App.css"

export default function App() {
  const [theme, setTheme] = useState("light")
  const [file, setFile] = useState(null)
  const [reportOutput, setReportOutput] = useState("")
  const [generatedFiles, setGeneratedFiles] = useState([])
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
    setReportOutput("> parsing schema ................\n> generating java entities ......... running")
    setGeneratedFiles([])

    try {
      //Obtencion del reporte inicial con la lista de entidades y relaciones de idioms
      const { report, jsonData: parsedData } = await parseDBSFile(file)
      const xmlText = await file.text()

      //Resolver orden y perfiles
      const { generationOrder, entityProfiles } = buildGenerationOrder(parsedData)

      //Extraer detalle atómico de cada entidad
      const fullEntitiesData = generationOrder.map((entityName) => {
        const details = getEntityDetails(xmlText, entityName)
        const profile = entityProfiles[entityName]
        return { entityName, details, profile }
      })

      //Generacion de los archivos Java (Retorna un arreglo de objetos: [{ filename, content }])
      const javaFiles = generateAllEntities(fullEntitiesData, xmlText)

      setTimeout(() => {
        // Asignacion del reporte únicamente a la consola de output.txt
        setReportOutput(report)
        // Asignacion de los archivos generados a la consola de .zip
        setGeneratedFiles(javaFiles)
        setIsGenerating(false)
      }, 400)

    } catch (error) {
      setReportOutput(`> parsing schema ................ ERROR\n// Error details: ${error.message}`)
      setGeneratedFiles([])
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
          browse a dbschema format project file, run the generator, and get a zip archive with JPA Java entity files.
        </p>
      </div>

      <div className="grid">
        <DropZone onFile={setFile} />
        
        <div>
          <OutputConsole output={reportOutput} />
          <ZipConsole javaFiles={generatedFiles} />
        </div>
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
      <div className="headline">
        <h1>
          For JPA ORMs
          <br />
        </h1>
        <p className="blurb">
          Output code ready for Hibernate, but fully compatible with any JPA-based ORM like EclipseLink, ObjectDB, OpenJPA, DataNucleus, etc.
        </p>
      </div>


      <InfoSection />
      <DemoBanner/>
      <p className="footer mono-caps">
        i-bridge v1.0 · {theme === "dark" ? "grey-amber build" : "matcha-light build"}
      </p>
    </main>
  )
}