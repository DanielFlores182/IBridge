import { toPascalCase, toCamelCase, mapSqlTypeToJava } from './stringFormatters.js';
import { getEntityDetails } from './dbsEntityParser.js';

/**
 * PASO 1: Determina el tipo/categoría de Idiom inspeccionando el 'profile'
 * generado por idiomsCoreMapper.js
 */
export function resolveEntityType(profile) {
  if (!profile) return 'BASIC';

  // 1. Verificación directa de flags explícitos
  if (profile.is_basic) return 'BASIC';
  if (profile.is_reflexive) return 'RECURSIVE';

  const strong = profile.strong_entities || {};
  const weak = profile.weak_entities || {};

  // 2. Inferencia según las relaciones Fuertes (strong) y Débiles (weak)
  if (strong.is_a && strong.is_a.length > 0) return 'SUBTYPE';
  if (strong.composed_by && strong.composed_by.length > 0) return 'JUNCTION';
  if (strong.detail_of && strong.detail_of.length > 0) return 'DETAIL';
  if (weak.master_of && weak.master_of.length > 0) return 'MASTER';
  if (
    (strong.classified_by && strong.classified_by.length > 0) || 
    (weak.classifier_of && weak.classifier_of.length > 0)
  ) {
    return 'LOOKUP';
  }

  return 'BASIC';
}

/**
 * PASO 2 (Módulo A): Generación de Atributos Básicos (Columnas directas)
 */
function buildBasicAttributes(columns, imports) {
  let attributesCode = '';
  let gettersSettersCode = '';
  let pkNameCamel = 'id';
  let pkType = 'Integer';

  columns.forEach(col => {
    const javaType = mapSqlTypeToJava(col.type);
    const attrName = toCamelCase(col.name);
    const pascalAttr = toPascalCase(col.name);

    if (javaType === 'Date') {
      imports.add('import java.util.Date;');
      imports.add('import jakarta.persistence.Temporal;');
      imports.add('import jakarta.persistence.TemporalType;');
    }

    if (col.isPk) {
      attributesCode += `    @Id\n`;
      pkNameCamel = attrName;
      pkType = javaType;
    }

    attributesCode += `    @Basic(optional = ${col.isNullable ? 'true' : 'false'})\n`;
    attributesCode += `    @Column(name = "${col.name}")\n`;

    if (javaType === 'Date') {
      attributesCode += `    @Temporal(TemporalType.TIMESTAMP)\n`;
    }

    attributesCode += `    private ${javaType} ${attrName};\n\n`;

    // Getters y Setters
    gettersSettersCode += `    public ${javaType} get${pascalAttr}() {\n        return ${attrName};\n    }\n\n`;
    gettersSettersCode += `    public void set${pascalAttr}(${javaType} ${attrName}) {\n        this.${attrName} = ${attrName};\n    }\n\n`;
  });

  return { attributesCode, gettersSettersCode, pkNameCamel, pkType };
}

/**
 * PASO 2 (Módulo B): Generación de Relaciones (@ManyToOne, @OneToMany, @ManyToMany)
 */
function buildRelationships(foreignKeys, profile, imports) {
  // TODO: Generar anotaciones de relación según el Idiom específico
  let relationsAttributes = '';
  let relationsGettersSetters = '';

  return { relationsAttributes, relationsGettersSetters };
}

// ===================================================================
// MANEJADORES DE LOS 7 CASOS DE IDIOMS
// ===================================================================

// CASO 1: Entidad Básica / Standalone (ACTIVO)
function processBasicEntity(details, profile, imports) {
  const { attributesCode, gettersSettersCode, pkNameCamel, pkType } = buildBasicAttributes(details.columns, imports);
  const { relationsAttributes, relationsGettersSetters } = buildRelationships(details.foreignKeys, profile, imports);

  return {
    attributes: attributesCode + relationsAttributes,
    gettersSetters: gettersSettersCode + relationsGettersSetters,
    pkNameCamel,
    pkType
  };
}

// CASO 2: Maestro / Fuerte (VACÍO - STUB)
function processMasterEntity(details, profile, imports) {
  return processBasicEntity(details, profile, imports);
}

// CASO 3: Detalle / Débil (VACÍO - STUB)
function processDetailEntity(details, profile, imports) {
  return processBasicEntity(details, profile, imports);
}

// CASO 4: Lookup / Catálogo (VACÍO - STUB)
function processLookupEntity(details, profile, imports) {
  return processBasicEntity(details, profile, imports);
}

// CASO 5: Tabla Puente / Junction (VACÍO - STUB)
function processJunctionEntity(details, profile, imports) {
  return processBasicEntity(details, profile, imports);
}

// CASO 6: Subtipo / Herencia (VACÍO - STUB)
function processSubtypeEntity(details, profile, imports) {
  return processBasicEntity(details, profile, imports);
}

// CASO 7: Autorreferenciada / Recursiva (VACÍO - STUB)
function processRecursiveEntity(details, profile, imports) {
  return processBasicEntity(details, profile, imports);
}

/**
 * Función principal para generar una sola entidad .java
 * @param {string} entityName - Nombre de la tabla/entidad
 * @param {Object} profile - Perfil de relaciones devuelto por idiomsCoreMapper
 * @param {Document|string} xmlInput - Documento XML .dbs
 */
export function generateJavaEntity(entityName, profile, xmlInput) {
  // 1. Determinar Idiom
  const entityType = resolveEntityType(profile);

  // 2. Consultar las propiedades y atributos a dbsEntityParser
  const details = getEntityDetails(xmlInput, entityName);

  if (!details || !details.columns) {
    return `// Error: No se pudieron obtener detalles de la entidad '${entityName}'\n`;
  }

  const { tableName } = details;
  const className = toPascalCase(tableName);

  const imports = new Set([
    'import jakarta.persistence.Basic;',
    'import jakarta.persistence.Column;',
    'import jakarta.persistence.Entity;',
    'import jakarta.persistence.Id;',
    'import jakarta.persistence.NamedQueries;',
    'import jakarta.persistence.NamedQuery;',
    'import jakarta.persistence.Table;',
    'import java.io.Serializable;'
  ]);

  let result;

  // 3. Evaluar caso de Idiom
  switch (entityType) {
    case 'BASIC':
      result = processBasicEntity(details, profile, imports);
      break;
    case 'MASTER':
      result = processMasterEntity(details, profile, imports);
      break;
    case 'DETAIL':
      result = processDetailEntity(details, profile, imports);
      break;
    case 'LOOKUP':
      result = processLookupEntity(details, profile, imports);
      break;
    case 'JUNCTION':
      result = processJunctionEntity(details, profile, imports);
      break;
    case 'SUBTYPE':
      result = processSubtypeEntity(details, profile, imports);
      break;
    case 'RECURSIVE':
      result = processRecursiveEntity(details, profile, imports);
      break;
    default:
      result = processBasicEntity(details, profile, imports);
      break;
  }

  const { attributes, gettersSetters, pkNameCamel, pkType } = result;
  const sortedImports = Array.from(imports).sort().join('\n');

  return `package ibridge;

${sortedImports}

@Entity
@Table(name = "${tableName}")
@NamedQueries({
    @NamedQuery(name = "${tableName}.findAll", query = "SELECT p FROM ${className} p"),
    @NamedQuery(name = "${tableName}.findBy${toPascalCase(pkNameCamel)}", query = "SELECT p FROM ${className} p WHERE p.${pkNameCamel} = :${pkNameCamel}")
})
public class ${className} implements Serializable {

    private static final long serialVersionUID = 1L;

    //
    //
    //seccion atributos a variables y relaciones (${entityType})
    //
    //
${attributes}    public ${className}() {
    }

    public ${className}(${pkType} ${pkNameCamel}) {
        this.${pkNameCamel} = ${pkNameCamel};
    }

    //
    //
    //seccion metodos getters y seters
    //
    //
${gettersSetters}    @Override
    public int hashCode() {
        int hash = 0;
        hash += (${pkNameCamel} != null ? ${pkNameCamel}.hashCode() : 0);
        return hash;
    }

    @Override
    public boolean equals(Object object) {
        if (!(object instanceof ${className})) {
            return false;
        }
        ${className} other = (${className}) object;
        if ((this.${pkNameCamel} == null && other.${pkNameCamel} != null) || (this.${pkNameCamel} != null && !this.${pkNameCamel}.equals(other.${pkNameCamel}))) {
            return false;
        }
        return true;
    }

    @Override
    public String toString() {
        return "ibridge.${className}[ ${pkNameCamel}=" + ${pkNameCamel} + " ]";
    }
}`;
}

/**
 * Recorre todas las entidades procesando cada una según su Idiom y XML
 */
export function generateAllEntities(fullEntitiesData, xmlInput) {
  return fullEntitiesData.map(({ entityName, details, profile }) => {
    const targetName = entityName || (details && details.tableName);
    if (!targetName) return '';

    const className = toPascalCase(targetName);
    const javaCode = generateJavaEntity(targetName, profile, xmlInput || details);

    return `// ========================================================\n` +
           `// FILE: ${className}.java\n` +
           `// ========================================================\n\n` +
           javaCode;
  }).join('\n\n');
}