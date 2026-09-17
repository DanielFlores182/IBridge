/**
 * Analiza una entidad específica en el XML de DbSchema (.dbs)
 * y extrae el detalle de sus columnas, claves primarias y atributos.
 * 
 * @param {Document|string} xmlInput - El Documento XML o el string con el XML completo
 * @param {string} tableName - El nombre de la tabla/entidad a buscar
 * @returns {Object|null} Información detallada de la entidad
 */
export function getEntityDetails(xmlInput, tableName) {
  if (!xmlInput || !tableName) return null;

  // 1. Obtener el DOM XML si pasaron un string
  let xmlDoc = xmlInput;
  if (typeof xmlInput === 'string') {
    const parser = new DOMParser();
    xmlDoc = parser.parseFromString(xmlInput, "text/xml");
  }

  // 2. Buscar la tabla específica por su atributo 'name'
  const tables = xmlDoc.getElementsByTagName("table");
  let targetTable = null;

  for (let i = 0; i < tables.length; i++) {
    if (tables[i].getAttribute("name") === tableName) {
      targetTable = tables[i];
      break;
    }
  }

  if (!targetTable) {
    console.error(`Entidad "${tableName}" no encontrada en el documento XML.`);
    return null;
  }

  // 3. Extraer Claves Primarias definidas en bloques <index unique="PRIMARY_KEY">
  const primaryKeyCols = [];
  const indexNodeList = targetTable.getElementsByTagName("index");

  Array.from(indexNodeList).forEach(index => {
    const uniqueAttr = index.getAttribute("unique");
    const nameAttr = index.getAttribute("name") || "";

    if (uniqueAttr === "PRIMARY_KEY" || nameAttr.toLowerCase().startsWith("pk_")) {
      const idxCols = index.getElementsByTagName("column");
      Array.from(idxCols).forEach(idxCol => {
        const colName = idxCol.getAttribute("name");
        if (colName && !primaryKeyCols.includes(colName)) {
          primaryKeyCols.push(colName);
        }
      });
    }
  });

  // 4. Extraer SOLO las columnas directas de la tabla (evitando las columnas de los índices)
  const allColumnsList = targetTable.getElementsByTagName("column");
  const columns = [];

  Array.from(allColumnsList).forEach(col => {
    // Filtrar: solo procesar nodos <column> que sean hijos directos de <table> (tienen 'type')
    if (col.parentNode !== targetTable && !col.hasAttribute("type")) {
      return;
    }

    const name = col.getAttribute("name");
    const type = col.getAttribute("type") || "VARCHAR";
    const length = col.getAttribute("length");
    const decimal = col.getAttribute("decimal");
    const mandatory = col.getAttribute("mandatory") === "y";
    const pkAttr = col.getAttribute("pk") === "y";

    const isPk = pkAttr || primaryKeyCols.includes(name);

    if (isPk && !primaryKeyCols.includes(name)) {
      primaryKeyCols.push(name);
    }

    columns.push({
      name,
      type,
      length: length ? parseInt(length, 10) : null,
      decimal: decimal ? parseInt(decimal, 10) : null,
      isNullable: !mandatory,
      isPk
    });
  });

  // 5. Extraer claves foráneas (FK) locales
  const fksNodeList = targetTable.getElementsByTagName("fk");
  const foreignKeys = [];

  Array.from(fksNodeList).forEach(fk => {
    const fkName = fk.getAttribute("name");
    const toTable = fk.getAttribute("to_table");
    const fkType = fk.getAttribute("type");
    
    const fkColumns = [];
    const fkColsList = fk.getElementsByTagName("fk_column");
    Array.from(fkColsList).forEach(fkCol => {
      fkColumns.push({
        name: fkCol.getAttribute("name"),
        pkTo: fkCol.getAttribute("pk_to")
      });
    });

    foreignKeys.push({
      name: fkName,
      toTable,
      type: fkType,
      columns: fkColumns
    });
  });

  return {
    tableName,
    columns,
    primaryKeys: primaryKeyCols,
    isCompositePk: primaryKeyCols.length > 1,
    foreignKeys
  };
}