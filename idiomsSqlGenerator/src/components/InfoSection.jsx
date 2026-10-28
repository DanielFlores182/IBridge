import { FileTerminal, Users } from "lucide-react"

export default function InfoSection() {
  return (
    <section className="info-grid">
      <article className="panel info-panel about">
        <div className="bar">
          <FileTerminal size={14} aria-hidden="true" />
          <span>readme.md</span>
        </div>
        <div className="body">
          <p>
            <span className="prompt">$</span> i-bridge is a rough, offline-first code generator. drop in a database schema
            file, run the generator, and it emits a plain text idioms description and a 'ibridge' folder that you can pipe straight 
            into your project with orm-postgres databases.
          </p>
          <p>
            no accounts, no cloud round-trips, no telemetry. everything runs local in your pc. built for developers
            who like their tools fast, ugly, and honest.
          </p>
          <p>
            This product was developed as part of the developer's thesis for a degree in Informatic Engineering, 
            specializing in languages ​​and databases.
          </p>
          <p>
           web demo view
          </p>
          
          <div className="stack-row">
            <span className="tag">vite</span>
            <span className="tag">react</span>
            <span className="tag">javascript</span>
            <span className="tag">zero-deps</span>
          </div>
        </div>
      </article>

      <article className="panel info-panel">
        <div className="bar">
          <Users size={14} aria-hidden="true" />
          <span>developers</span>
        </div>
        <div className="body">
          <div className="dev-list">
            <div className="dev-row">
              <span className="k">author</span>
              <span className="v">Daniel Marcelo Flores Olmos</span>
            </div>
            <div className="dev-row">
              <span className="k">role</span>
              <span className="v">backend / frontend</span>
            </div>
            <div className="dev-row">
              <span className="k">contact</span>
              <span className="v">corpsoda@gmail.com</span>
            </div>
            
            <div className="dev-row">
              <span className="k">license</span>
              <span className="v">All Rights Reserved</span>
            </div>
          </div>
        </div>
      </article>
    </section>
  )
}
