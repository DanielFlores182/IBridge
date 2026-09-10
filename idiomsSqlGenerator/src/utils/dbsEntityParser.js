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

  // 3. Extraer el detalle de las columnas
  const columnsNodeList = targetTable.getElementsByTagName("column");
  const columns = [];
  const primaryKeyCols = [];

  Array.from(columnsNodeList).forEach(col => {
    const name = col.getAttribute("name");
    const type = col.getAttribute("type") || "VARCHAR";
    const length = col.getAttribute("length");
    const decimal = col.getAttribute("decimal");
    const mandatory = col.getAttribute("mandatory") === "y";
    const pk = col.getAttribute("pk") === "y"; // Marca de clave primaria en DbSchema

    if (pk) {
      primaryKeyCols.push(name);
    }

    columns.push({
      name,
      type,
      length: length ? parseInt(length, 10) : null,
      decimal: decimal ? parseInt(decimal, 10) : null,
      isNullable: !mandatory, // Si es mandatory 'y', no admite nulos
      isPk: pk
    });
  });

  // 4. Extraer claves foráneas (FK) locales si se necesitan directamente
  const fksNodeList = targetTable.getElementsByTagName("fk");
  const foreignKeys = [];

  Array.from(fksNodeList).forEach(fk => {
    const fkName = fk.getAttribute("name");
    const toTable = fk.getAttribute("to_table");
    const fkType = fk.getAttribute("type");
    
    // Mapear qué columnas locales componen esta FK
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
    isCompositePk: primaryKeyCols.length > 1, // Si tiene más de una PK (para @EmbeddedId)
    foreignKeys
  };
}