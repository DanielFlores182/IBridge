import { toPascalCase, toCamelCase, mapSqlTypeToJava } from './stringFormatters.js';
import { getEntityDetails } from './dbsEntityParser.js';

// Determina el Idiom inspeccionando 'strong_entities', 'weak_entities' e 'is_reflexive'
export function resolveEntityType(profile) {
  if (!profile) return 'BASIC';

  if (profile.is_reflexive) return 'RECURSIVE';
  if (profile.is_basic) return 'BASIC';

  const strong = profile.strong_entities || {};
  const weak = profile.weak_entities || {};

  if (strong.is_a && strong.is_a.length > 0) return 'IS_A_W';
  if (strong.classified_by && strong.classified_by.length > 0) return 'CLASSIFIED';
  if (strong.detail_of && strong.detail_of.length > 0) return 'DETAIL';
  if (strong.composed_by && strong.composed_by.length > 0) return 'COMPOSED';
  if (strong.historical_reflexive_main && strong.historical_reflexive_main.length > 0) return 'HISTORICAL';

  if (weak.parent_of && weak.parent_of.length > 0) return 'IS_A_S';
  if (weak.classifier_of && weak.classifier_of.length > 0) return 'CLASSIFIER';
  if (weak.master_of && weak.master_of.length > 0) return 'MASTER';
  if (weak.composer_of && weak.composer_of.length > 0) return 'COMPOSER';
  if (weak.component_of && weak.component_of.length > 0) return 'COMPOSER';
  if (weak.historical_entity && weak.historical_entity.length > 0) return 'HISTORICAL_MAIN';

  return 'BASIC';
}

// Detecta la información de la FK autoreferenciada para entidades reflexivas
function getReflexiveFkInfo(details, profile) {
  if (!profile?.is_reflexive && resolveEntityType(profile) !== 'RECURSIVE') {
    return null;
  }

  if (profile.reflexive_fk) {
    return profile.reflexive_fk;
  }

  if (details.foreignKeys && details.foreignKeys.length > 0) {
    const selfFk = details.foreignKeys.find(
      fk => fk.referencedTable?.toLowerCase() === details.tableName?.toLowerCase()
    );
    if (selfFk) {
      return {
        fk_column: selfFk.column || selfFk.fk_column,
        ref_column: selfFk.referencedColumn || selfFk.ref_column || details.primaryKeys?.[0]
      };
    }
  }

  const pkCol = details.primaryKeys?.[0] || details.columns?.find(c => c.isPk)?.name;
  const fkCol = details.columns?.find(c => !c.isPk && (c.isFk || c.name.toLowerCase().includes('supervisado') || c.name.toLowerCase().includes('padre') || c.name.toLowerCase().includes('parent')))?.name;

  if (fkCol && pkCol) {
    return { fk_column: fkCol, ref_column: pkCol };
  }

  return null;
}

// Auxiliar para verificar si una columna es parte de la clave primaria (PK o EmbeddedId)
function isColumnInPk(details, colName) {
  if (!details || !colName) return false;
  const colLow = colName.toLowerCase();
  if (details.primaryKeys && details.primaryKeys.some(pk => pk.toLowerCase() === colLow)) {
    return true;
  }
  if (details.columns) {
    const found = details.columns.find(c => c.name.toLowerCase() === colLow);
    if (found && found.isPk) return true;
  }
  return false;
}

// Auxiliar para coincidir columnas de PK compuestas con columnas reales en la tabla actual
function findMatchingColumn(detailsColumns, targetEntityName, targetPkName) {
  if (!detailsColumns || detailsColumns.length === 0) return null;
  const targetPkLow = targetPkName.toLowerCase();
  const targetEntityLow = targetEntityName.toLowerCase();

  let match = detailsColumns.find(c => c.name.toLowerCase() === targetPkLow);
  if (match) return match.name;

  const prefixed = `${targetEntityLow}_${targetPkLow}`;
  match = detailsColumns.find(c => c.name.toLowerCase() === prefixed);
  if (match) return match.name;

  const cleanPk = targetPkLow.replace(new RegExp(`^${targetEntityLow}_`), '');
  const prefixedClean = `${targetEntityLow}_${cleanPk}`;
  match = detailsColumns.find(c => c.name.toLowerCase() === prefixedClean);
  if (match) return match.name;

  match = detailsColumns.find(c => c.name.toLowerCase().endsWith(`_${cleanPk}`) || c.name.toLowerCase().endsWith(`_${targetPkLow}`));
  if (match) return match.name;

  match = detailsColumns.find(c => c.name.toLowerCase().includes(cleanPk));
  if (match) return match.name;

  return null;
}

// Auxiliar para coincidir una FK simple con las columnas reales de la tabla
function findSingleMatchingFkColumn(detailsColumns, targetEntityName) {
  if (!detailsColumns || detailsColumns.length === 0) return null;
  const targetEntityLow = targetEntityName.toLowerCase();

  let match = detailsColumns.find(c => {
    const nameLow = c.name.toLowerCase();
    return nameLow === `id_${targetEntityLow}` ||
           nameLow === `${targetEntityLow}_id` ||
           nameLow === targetEntityLow;
  });
  if (match) return match.name;

  match = detailsColumns.find(c => c.name.toLowerCase().includes(targetEntityLow));
  if (match) return match.name;

  const cleanTarget = targetEntityLow.replace(/[^a-z0-9]/g, '');
  match = detailsColumns.find(c => {
    const cleanCol = c.name.toLowerCase().replace(/^id_|^fk_|_id$/g, '').replace(/[^a-z0-9]/g, '');
    if (!cleanCol) return false;
    return cleanTarget.startsWith(cleanCol) || cleanCol.startsWith(cleanTarget);
  });
  if (match) return match.name;

  return null;
}

function resolveJoinColumns(details, targetEntityName, item, xmlInput) {
  if (typeof item === 'object' && item.join_columns && Array.isArray(item.join_columns) && item.join_columns.length > 0) {
    return item.join_columns.map(jc => ({
      name: jc.name || jc.fk_column || jc.column,
      referencedColumnName: jc.referencedColumnName || jc.ref_column || jc.referenced_column || null
    }));
  }

  if (typeof item === 'object' && item.fk_columns && Array.isArray(item.fk_columns) && item.fk_columns.length > 0) {
    return item.fk_columns.map(col => ({
      name: typeof col === 'string' ? col : (col.name || col.fk_column || col.column),
      referencedColumnName: typeof col === 'object' ? (col.referencedColumnName || col.ref_column || col.referenced_column || null) : null
    }));
  }

  if (typeof item === 'object' && (item.fk_column || item.column || item.fk)) {
    return [{
      name: item.fk_column || item.column || item.fk,
      referencedColumnName: item.referenced_column || item.ref_column || item.referencedColumnName || null
    }];
  }

  if (details.foreignKeys && details.foreignKeys.length > 0) {
    const matchingFks = details.foreignKeys.filter(
      fk => (fk.referencedTable || fk.ref_table || '').toLowerCase() === targetEntityName.toLowerCase()
    );
    if (matchingFks.length > 0) {
      return matchingFks.map(fk => ({
        name: fk.column || fk.fk_column,
        referencedColumnName: fk.referencedColumn || fk.ref_column || null
      }));
    }
  }

  const targetDetails = xmlInput ? getEntityDetails(xmlInput, targetEntityName) : null;
  if (targetDetails && targetDetails.columns) {
    const targetPkCols = targetDetails.columns.filter(c => c.isPk || (targetDetails.primaryKeys && targetDetails.primaryKeys.includes(c.name)));
    if (targetPkCols.length > 1) {
      return targetPkCols.map(targetPk => {
        const matchedName = findMatchingColumn(details.columns, targetEntityName, targetPk.name);
        return {
          name: matchedName || targetPk.name,
          referencedColumnName: targetPk.name // Asignación de referencedColumnName de la entidad destino
        };
      });
    } else if (targetPkCols.length === 1) {
      const matchedSingleCol = findSingleMatchingFkColumn(details.columns, targetEntityName);
      if (matchedSingleCol) {
        return [{
          name: matchedSingleCol,
          referencedColumnName: targetPkCols[0].name
        }];
      }
    }
  }

  const matchedSingleCol = findSingleMatchingFkColumn(details.columns, targetEntityName);
  if (matchedSingleCol) {
    return [{
      name: matchedSingleCol,
      referencedColumnName: null
    }];
  }

  return [{
    name: `id_${targetEntityName}`,
    referencedColumnName: null
  }];
}

// Obtiene la lista completa de columnas FK asociadas a relaciones para omitir en atributos simples
function getFkColumnsToSkip(details, profile, xmlInput) {
  const fkColumns = new Set();
  if (!profile) return fkColumns;

  const strong = profile.strong_entities || {};

  const relationshipLists = [
    strong.classified_by,
    strong.is_a,
    strong.detail_of,
    strong.composed_by
  ];

  relationshipLists.forEach(list => {
    if (list && Array.isArray(list)) {
      list.forEach(item => {
        const targetEntityName = typeof item === 'object' ? (item.entity || item.target_entity || item.name) : item;
        if (targetEntityName) {
          const joinCols = resolveJoinColumns(details, targetEntityName, item, xmlInput);
          if (joinCols && Array.isArray(joinCols)) {
            joinCols.forEach(jc => {
              if (jc && jc.name) {
                fkColumns.add(jc.name.toLowerCase());
              }
            });
          }
        }
      });
    }
  });

  if (strong.historical_reflexive_main && Array.isArray(strong.historical_reflexive_main)) {
    strong.historical_reflexive_main.forEach(item => {
      let fk1 = `id_${typeof item === 'object' ? (item.entity || item.target_entity || item.name) : item}`;
      let fk2 = `id_copiloto`;

      if (details.primaryKeys && details.primaryKeys.length >= 2) {
        fk1 = details.primaryKeys[0];
        fk2 = details.primaryKeys[1];
      } else if (details.columns && details.columns.filter(c => c.isPk).length >= 2) {
        const pkCols = details.columns.filter(c => c.isPk);
        fk1 = pkCols[0].name;
        fk2 = pkCols[1].name;
      }

      if (typeof item === 'object' && item.fk_columns && item.fk_columns.length >= 2) {
        fk1 = typeof item.fk_columns[0] === 'string' ? item.fk_columns[0] : item.fk_columns[0].name;
        fk2 = typeof item.fk_columns[1] === 'string' ? item.fk_columns[1] : item.fk_columns[1].name;
      }

      fkColumns.add(fk1.toLowerCase());
      fkColumns.add(fk2.toLowerCase());
    });
  }

  const reflexiveInfo = getReflexiveFkInfo(details, profile);
  if (reflexiveInfo && reflexiveInfo.fk_column) {
    fkColumns.add(reflexiveInfo.fk_column.toLowerCase());
  }

  if (details.foreignKeys && Array.isArray(details.foreignKeys)) {
    details.foreignKeys.forEach(fk => {
      const colName = fk.column || fk.fk_column;
      if (colName) fkColumns.add(colName.toLowerCase());
    });
  }

  return fkColumns;
}

// Genera la clase de Clave Primaria Compuesta ({ClassName}PK.java)
export function generateJavaEntityPK(details) {
  const { tableName, columns = [], primaryKeys = [] } = details;
  const className = toPascalCase(tableName);
  const pkClassName = `${className}PK`;

  const pkColumns = columns.filter(col => col.isPk || primaryKeys.includes(col.name));

  const imports = new Set([
    'import jakarta.persistence.Basic;',
    'import jakarta.persistence.Column;',
    'import jakarta.persistence.Embeddable;',
    'import java.io.Serializable;'
  ]);

  let attributesCode = '';
  let gettersSettersCode = '';
  let constructorParams = [];
  let constructorAssignments = [];

  pkColumns.forEach(col => {
    const javaType = mapSqlTypeToJava(col.type);
    const attrName = toCamelCase(col.name);
    const pascalAttr = toPascalCase(col.name);

    if (javaType === 'Date') {
      imports.add('import java.util.Date;');
    }

    attributesCode += `    @Basic(optional = false)\n`;
    attributesCode += `    @Column(name = "${col.name}")\n`;
    attributesCode += `    private ${javaType} ${attrName};\n\n`;

    gettersSettersCode += `    public ${javaType} get${pascalAttr}() {\n        return ${attrName};\n    }\n\n`;
    gettersSettersCode += `    public void set${pascalAttr}(${javaType} ${attrName}) {\n        this.${attrName} = ${attrName};\n    }\n\n`;

    constructorParams.push(`${javaType} ${attrName}`);
    constructorAssignments.push(`        this.${attrName} = ${attrName};`);
  });

  const sortedImports = Array.from(imports).sort().join('\n');
  const paramsStr = constructorParams.join(', ');
  const assignmentsStr = constructorAssignments.join('\n');

  const equalsChecks = pkColumns.map(c => {
    const name = toCamelCase(c.name);
    return `if ((this.${name} == null && other.${name} != null) || (this.${name} != null && !this.${name}.equals(other.${name}))) return false;`;
  }).join('\n        ');

  return `//This code was generated thanks to the study of idioms.
  package ibridge;

${sortedImports}

@Embeddable
public class ${pkClassName} implements Serializable {

${attributesCode}    public ${pkClassName}() {
    }

    public ${pkClassName}(${paramsStr}) {
${assignmentsStr}
    }

${gettersSettersCode}    @Override
    public int hashCode() {
        int hash = 0;
        ${pkColumns.map(c => `hash += (${toCamelCase(c.name)} != null ? ${toCamelCase(c.name)}.hashCode() : 0);`).join('\n        ')}
        return hash;
    }

    @Override
    public boolean equals(Object object) {
        if (!(object instanceof ${pkClassName})) {
            return false;
        }
        ${pkClassName} other = (${pkClassName}) object;
        ${equalsChecks}
        return true;
    }

    @Override
    public String toString() {
        return "ibridge.${pkClassName}[ ${pkColumns.map(c => `${toCamelCase(c.name)}=" + ${toCamelCase(c.name)}`).join(' + ", ')} + " ]";
    }
}`;
}

// Generación de Atributos Básicos
function buildBasicAttributes(details, profile, imports, xmlInput) {
  const { columns = [], primaryKeys = [], isCompositePk } = details;
  const fkColumnsToSkip = getFkColumnsToSkip(details, profile, xmlInput);

  let attributesCode = '';
  let gettersSettersCode = '';
  let pkNameCamel = null;
  let pkType = 'Integer';

  const mandatoryFields = [];

  if (isCompositePk) {
    const className = toPascalCase(details.tableName);
    const pkClassName = `${className}PK`;
    const pkVarName = `${toCamelCase(details.tableName)}PK`;

    imports.add('import jakarta.persistence.EmbeddedId;');

    attributesCode += `    @EmbeddedId\n`;
    attributesCode += `    protected ${pkClassName} ${pkVarName};\n\n`;

    gettersSettersCode += `    public ${pkClassName} get${pkClassName}() {\n        return ${pkVarName};\n    }\n\n`;
    gettersSettersCode += `    public void set${pkClassName}(${pkClassName} ${pkVarName}) {\n        this.${pkVarName} = ${pkVarName};\n    }\n\n`;
  }

  columns.forEach(col => {
    const javaType = mapSqlTypeToJava(col.type);

    if (javaType === 'Date') {
      imports.add('import java.util.Date;');
    }

    const isPk = col.isPk || primaryKeys.includes(col.name);

    if (isCompositePk && isPk) return;

    if (!isPk && fkColumnsToSkip.has(col.name.toLowerCase())) return;

    const attrName = toCamelCase(col.name);
    const pascalAttr = toPascalCase(col.name);

    if (!col.isNullable && !isPk) {
      mandatoryFields.push({ name: attrName, javaType });
    }

    const isLobType = javaType === 'byte[]' || (col.type && (col.type.toLowerCase().includes('lob') || col.type.toLowerCase().includes('text') || col.type.toLowerCase().includes('blob') || col.type.toLowerCase().includes('bytea') || col.type.toLowerCase().includes('binary')));

    if (isLobType) {
      imports.add('import jakarta.persistence.Lob;');
    }

    if (isPk && !isCompositePk) {
      imports.add('import jakarta.persistence.Id;');
      attributesCode += `    @Id\n`;
      pkNameCamel = attrName;
      pkType = javaType;
    }

    attributesCode += `    @Basic(optional = ${col.isNullable ? 'true' : 'false'})\n`;
    if (isLobType) {
      attributesCode += `    @Lob\n`;
    }
    attributesCode += `    @Column(name = "${col.name}")\n`;

    attributesCode += `    private ${javaType} ${attrName};\n\n`;

    gettersSettersCode += `    public ${javaType} get${pascalAttr}() {\n        return ${attrName};\n    }\n\n`;
    gettersSettersCode += `    public void set${pascalAttr}(${javaType} ${attrName}) {\n        this.${attrName} = ${attrName};\n    }\n\n`;
  });

  if (!isCompositePk && !pkNameCamel && columns.length > 0) {
    pkNameCamel = toCamelCase(columns[0].name);
    pkType = mapSqlTypeToJava(columns[0].type);
  }

  return { attributesCode, gettersSettersCode, pkNameCamel, pkType, mandatoryFields };
}

// Generación de Relaciones
function buildRelationships(details, profile, imports, xmlInput) {
  let relationsAttributes = '';
  let relationsGettersSetters = '';

  const weak = profile?.weak_entities || {};
  const strong = profile?.strong_entities || {};
  const isReflexive = profile?.is_reflexive || resolveEntityType(profile) === 'RECURSIVE';

  // Caso 1: IS_A_W
  if (strong.is_a && strong.is_a.length > 0) {
    imports.add('import jakarta.persistence.OneToOne;');

    strong.is_a.forEach(item => {
      const targetEntityName = typeof item === 'object' ? (item.entity || item.target_entity || item.name) : item;
      const targetClassName = toPascalCase(targetEntityName);
      const joinCols = resolveJoinColumns(details, targetEntityName, item, xmlInput);

      if (joinCols.length > 1) {
        imports.add('import jakarta.persistence.JoinColumns;');
        imports.add('import jakarta.persistence.JoinColumn;');

        relationsAttributes += `    @JoinColumns({\n`;
        joinCols.forEach((col, idx) => {
          const isLast = idx === joinCols.length - 1;
          const refAttr = col.referencedColumnName ? `, referencedColumnName = "${col.referencedColumnName}"` : '';
          const inPk = isColumnInPk(details, col.name);
          const readOnlyAttr = inPk ? ', insertable = false, updatable = false' : '';
          relationsAttributes += `        @JoinColumn(name = "${col.name}"${refAttr}${readOnlyAttr})${isLast ? '' : ','}\n`;
        });
        relationsAttributes += `    })\n`;
      } else {
        imports.add('import jakarta.persistence.JoinColumn;');
        const refAttr = joinCols[0].referencedColumnName ? `, referencedColumnName = "${joinCols[0].referencedColumnName}"` : '';
        const inPk = isColumnInPk(details, joinCols[0].name);
        const readOnlyAttr = inPk ? ', insertable = false, updatable = false' : '';
        relationsAttributes += `    @JoinColumn(name = "${joinCols[0].name}"${refAttr}${readOnlyAttr})\n`;
      }

      const attrName = toCamelCase(targetEntityName);
      const pascalAttr = toPascalCase(targetEntityName);

      relationsAttributes += `    @OneToOne(optional = false)\n`;
      relationsAttributes += `    private ${targetClassName} ${attrName};\n\n`;

      relationsGettersSetters += `    public ${targetClassName} get${pascalAttr}() {\n        return ${attrName};\n    }\n\n`;
      relationsGettersSetters += `    public void set${pascalAttr}(${targetClassName} ${attrName}) {\n        this.${attrName} = ${attrName};\n    }\n\n`;
    });
  }

  // Caso 2: IS_A_S
  if (weak.parent_of && weak.parent_of.length > 0) {
    imports.add('import jakarta.persistence.OneToOne;');
    imports.add('import jakarta.persistence.CascadeType;');

    weak.parent_of.forEach(item => {
      const targetEntityName = typeof item === 'object' ? (item.entity || item.target_entity || item.name) : item;
      const targetClassName = toPascalCase(targetEntityName);
      const attrName = toCamelCase(targetEntityName);
      const pascalAttr = toPascalCase(targetEntityName);
      const mappedByProp = toCamelCase(details.tableName);

      relationsAttributes += `    @OneToOne(cascade = CascadeType.ALL, mappedBy = "${mappedByProp}")\n`;
      relationsAttributes += `    private ${targetClassName} ${attrName};\n\n`;

      relationsGettersSetters += `    public ${targetClassName} get${pascalAttr}() {\n        return ${attrName};\n    }\n\n`;
      relationsGettersSetters += `    public void set${pascalAttr}(${targetClassName} ${attrName}) {\n        this.${attrName} = ${attrName};\n    }\n\n`;
    });
  }

  // Caso 3: CLASSIFIER
  if (weak.classifier_of && weak.classifier_of.length > 0) {
    imports.add('import jakarta.persistence.OneToMany;');
    imports.add('import jakarta.persistence.CascadeType;');
    imports.add('import java.util.Collection;');

    weak.classifier_of.forEach(item => {
      const targetEntityName = typeof item === 'object' ? (item.entity || item.target_entity || item.name) : item;
      const targetClassName = toPascalCase(targetEntityName);

      const collectionAttrName = `${toCamelCase(targetEntityName)}Collection`;
      const pascalCollectionAttr = `${toPascalCase(targetEntityName)}Collection`;
      const mappedByProp = toCamelCase(details.tableName);

      relationsAttributes += `    @OneToMany(cascade = CascadeType.ALL, mappedBy = "${mappedByProp}")\n`;
      relationsAttributes += `    private Collection<${targetClassName}> ${collectionAttrName};\n\n`;

      relationsGettersSetters += `    public Collection<${targetClassName}> get${pascalCollectionAttr}() {\n        return ${collectionAttrName};\n    }\n\n`;
      relationsGettersSetters += `    public void set${pascalCollectionAttr}(Collection<${targetClassName}> ${collectionAttrName}) {\n        this.${collectionAttrName} = ${collectionAttrName};\n    }\n\n`;
    });
  }

  // Caso 4: MASTER
  if (weak.master_of && weak.master_of.length > 0) {
    imports.add('import jakarta.persistence.OneToMany;');
    imports.add('import jakarta.persistence.CascadeType;');
    imports.add('import java.util.Collection;');

    weak.master_of.forEach(item => {
      const targetEntityName = typeof item === 'object' ? (item.entity || item.target_entity || item.name) : item;
      const targetClassName = toPascalCase(targetEntityName);

      const collectionAttrName = `${toCamelCase(targetEntityName)}Collection`;
      const pascalCollectionAttr = `${toPascalCase(targetEntityName)}Collection`;
      const mappedByProp = toCamelCase(details.tableName);

      relationsAttributes += `    @OneToMany(cascade = CascadeType.ALL, mappedBy = "${mappedByProp}")\n`;
      relationsAttributes += `    private Collection<${targetClassName}> ${collectionAttrName};\n\n`;

      relationsGettersSetters += `    public Collection<${targetClassName}> get${pascalCollectionAttr}() {\n        return ${collectionAttrName};\n    }\n\n`;
      relationsGettersSetters += `    public void set${pascalCollectionAttr}(Collection<${targetClassName}> ${collectionAttrName}) {\n        this.${collectionAttrName} = ${collectionAttrName};\n    }\n\n`;
    });
  }

  // Caso 5: COMPOSER
  const composerList = weak.composer_of || weak.component_of;
  if (composerList && composerList.length > 0) {
    imports.add('import jakarta.persistence.OneToMany;');
    imports.add('import jakarta.persistence.CascadeType;');
    imports.add('import java.util.Collection;');

    composerList.forEach(item => {
      const targetEntityName = typeof item === 'object' ? (item.entity || item.target_entity || item.name) : item;
      const targetClassName = toPascalCase(targetEntityName);

      const collectionAttrName = `${toCamelCase(targetEntityName)}Collection`;
      const pascalCollectionAttr = `${toPascalCase(targetEntityName)}Collection`;
      const mappedByProp = toCamelCase(details.tableName);

      relationsAttributes += `    @OneToMany(cascade = CascadeType.ALL, mappedBy = "${mappedByProp}")\n`;
      relationsAttributes += `    private Collection<${targetClassName}> ${collectionAttrName};\n\n`;

      relationsGettersSetters += `    public Collection<${targetClassName}> get${pascalCollectionAttr}() {\n        return ${collectionAttrName};\n    }\n\n`;
      relationsGettersSetters += `    public void set${pascalCollectionAttr}(Collection<${targetClassName}> ${collectionAttrName}) {\n        this.${collectionAttrName} = ${collectionAttrName};\n    }\n\n`;
    });
  }

  // Caso 6: HISTORICAL_MAIN
  if (weak.historical_entity && weak.historical_entity.length > 0) {
    imports.add('import jakarta.persistence.OneToMany;');
    imports.add('import jakarta.persistence.CascadeType;');
    imports.add('import java.util.Collection;');

    weak.historical_entity.forEach(item => {
      const targetEntityName = typeof item === 'object' ? (item.entity || item.target_entity || item.name) : item;
      const targetClassName = toPascalCase(targetEntityName);

      const mappedBy1 = toCamelCase(details.tableName);
      const mappedBy2 = `${mappedBy1}1`;

      const collection1 = `${toCamelCase(targetEntityName)}Collection`;
      const collection2 = `${collection1}1`;

      const pascalCollection1 = `${toPascalCase(targetEntityName)}Collection`;
      const pascalCollection2 = `${pascalCollection1}1`;

      relationsAttributes += `    @OneToMany(cascade = CascadeType.ALL, mappedBy = "${mappedBy1}")\n`;
      relationsAttributes += `    private Collection<${targetClassName}> ${collection1};\n`;
      relationsAttributes += `    @OneToMany(cascade = CascadeType.ALL, mappedBy = "${mappedBy2}")\n`;
      relationsAttributes += `    private Collection<${targetClassName}> ${collection2};\n\n`;

      relationsGettersSetters += `    public Collection<${targetClassName}> get${pascalCollection1}() {\n        return ${collection1};\n    }\n\n`;
      relationsGettersSetters += `    public void set${pascalCollection1}(Collection<${targetClassName}> ${collection1}) {\n        this.${collection1} = ${collection1};\n    }\n\n`;

      relationsGettersSetters += `    public Collection<${targetClassName}> get${pascalCollection2}() {\n        return ${collection2};\n    }\n\n`;
      relationsGettersSetters += `    public void set${pascalCollection2}(Collection<${targetClassName}> ${collection2}) {\n        this.${collection2} = ${collection2};\n    }\n\n`;
    });
  }

  // Caso 7: HISTORICAL
  if (strong.historical_reflexive_main && strong.historical_reflexive_main.length > 0) {
    imports.add('import jakarta.persistence.ManyToOne;');
    imports.add('import jakarta.persistence.JoinColumn;');

    strong.historical_reflexive_main.forEach(item => {
      const targetEntityName = typeof item === 'object' ? (item.entity || item.target_entity || item.name) : item;
      const targetClassName = toPascalCase(targetEntityName);

      let fk1 = `id_${targetEntityName}`;
      let fk2 = `id_copiloto`;

      if (details.primaryKeys && details.primaryKeys.length >= 2) {
        fk1 = details.primaryKeys[0];
        fk2 = details.primaryKeys[1];
      } else if (details.columns && details.columns.filter(c => c.isPk).length >= 2) {
        const pkCols = details.columns.filter(c => c.isPk);
        fk1 = pkCols[0].name;
        fk2 = pkCols[1].name;
      }

      if (typeof item === 'object') {
        if (item.fk_columns && item.fk_columns.length >= 2) {
          fk1 = typeof item.fk_columns[0] === 'string' ? item.fk_columns[0] : item.fk_columns[0].name;
          fk2 = typeof item.fk_columns[1] === 'string' ? item.fk_columns[1] : item.fk_columns[1].name;
        }
      }

      const attr1 = toCamelCase(targetEntityName);
      const attr2 = `${attr1}1`;
      const pascalAttr1 = toPascalCase(targetEntityName);
      const pascalAttr2 = `${pascalAttr1}1`;

      const readOnly1 = isColumnInPk(details, fk1) ? ', insertable = false, updatable = false' : '';
      const readOnly2 = isColumnInPk(details, fk2) ? ', insertable = false, updatable = false' : '';

      relationsAttributes += `    @JoinColumn(name = "${fk1}"${readOnly1})\n`;
      relationsAttributes += `    @ManyToOne(optional = false)\n`;
      relationsAttributes += `    private ${targetClassName} ${attr1};\n`;

      relationsAttributes += `    @JoinColumn(name = "${fk2}"${readOnly2})\n`;
      relationsAttributes += `    @ManyToOne(optional = false)\n`;
      relationsAttributes += `    private ${targetClassName} ${attr2};\n\n`;

      relationsGettersSetters += `    public ${targetClassName} get${pascalAttr1}() {\n        return ${attr1};\n    }\n\n`;
      relationsGettersSetters += `    public void set${pascalAttr1}(${targetClassName} ${attr1}) {\n        this.${attr1} = ${attr1};\n    }\n\n`;

      relationsGettersSetters += `    public ${targetClassName} get${pascalAttr2}() {\n        return ${attr2};\n    }\n\n`;
      relationsGettersSetters += `    public void set${pascalAttr2}(${targetClassName} ${attr2}) {\n        this.${attr2} = ${attr2};\n    }\n\n`;
    });
  }

  // Caso 8: DETAIL
  if (strong.detail_of && strong.detail_of.length > 0) {
    imports.add('import jakarta.persistence.ManyToOne;');

    strong.detail_of.forEach(item => {
      const targetEntityName = typeof item === 'object' ? (item.entity || item.target_entity || item.name) : item;
      const targetClassName = toPascalCase(targetEntityName);
      const attrName = toCamelCase(targetEntityName);
      const pascalAttr = toPascalCase(targetEntityName);

      const joinCols = resolveJoinColumns(details, targetEntityName, item, xmlInput);

      if (joinCols.length > 1) {
        imports.add('import jakarta.persistence.JoinColumns;');
        imports.add('import jakarta.persistence.JoinColumn;');

        relationsAttributes += `    @JoinColumns({\n`;
        joinCols.forEach((col, idx) => {
          const isLast = idx === joinCols.length - 1;
          const refAttr = col.referencedColumnName ? `, referencedColumnName = "${col.referencedColumnName}"` : '';
          const inPk = isColumnInPk(details, col.name);
          const readOnlyAttr = inPk ? ', insertable = false, updatable = false' : '';
          relationsAttributes += `        @JoinColumn(name = "${col.name}"${refAttr}${readOnlyAttr})${isLast ? '' : ','}\n`;
        });
        relationsAttributes += `    })\n`;
      } else {
        imports.add('import jakarta.persistence.JoinColumn;');
        const refAttr = joinCols[0].referencedColumnName ? `, referencedColumnName = "${joinCols[0].referencedColumnName}"` : '';
        const inPk = isColumnInPk(details, joinCols[0].name);
        const readOnlyAttr = inPk ? ', insertable = false, updatable = false' : '';
        relationsAttributes += `    @JoinColumn(name = "${joinCols[0].name}"${refAttr}${readOnlyAttr})\n`;
      }

      relationsAttributes += `    @ManyToOne(optional = false)\n`;
      relationsAttributes += `    private ${targetClassName} ${attrName};\n\n`;

      relationsGettersSetters += `    public ${targetClassName} get${pascalAttr}() {\n        return ${attrName};\n    }\n\n`;
      relationsGettersSetters += `    public void set${pascalAttr}(${targetClassName} ${attrName}) {\n        this.${attrName} = ${attrName};\n    }\n\n`;
    });
  }

  // Caso 9: COMPOSED
  if (strong.composed_by && strong.composed_by.length > 0) {
    imports.add('import jakarta.persistence.ManyToOne;');

    strong.composed_by.forEach(item => {
      const targetEntityName = typeof item === 'object' ? (item.entity || item.target_entity || item.name) : item;
      const targetClassName = toPascalCase(targetEntityName);
      const attrName = toCamelCase(targetEntityName);
      const pascalAttr = toPascalCase(targetEntityName);

      const joinCols = resolveJoinColumns(details, targetEntityName, item, xmlInput);

      if (joinCols.length > 1) {
        imports.add('import jakarta.persistence.JoinColumns;');
        imports.add('import jakarta.persistence.JoinColumn;');

        relationsAttributes += `    @JoinColumns({\n`;
        joinCols.forEach((col, idx) => {
          const isLast = idx === joinCols.length - 1;
          const refAttr = col.referencedColumnName ? `, referencedColumnName = "${col.referencedColumnName}"` : '';
          const inPk = isColumnInPk(details, col.name);
          const readOnlyAttr = inPk ? ', insertable = false, updatable = false' : '';
          relationsAttributes += `        @JoinColumn(name = "${col.name}"${refAttr}${readOnlyAttr})${isLast ? '' : ','}\n`;
        });
        relationsAttributes += `    })\n`;
      } else {
        imports.add('import jakarta.persistence.JoinColumn;');
        const refAttr = joinCols[0].referencedColumnName ? `, referencedColumnName = "${joinCols[0].referencedColumnName}"` : '';
        const inPk = isColumnInPk(details, joinCols[0].name);
        const readOnlyAttr = inPk ? ', insertable = false, updatable = false' : '';
        relationsAttributes += `    @JoinColumn(name = "${joinCols[0].name}"${refAttr}${readOnlyAttr})\n`;
      }

      relationsAttributes += `    @ManyToOne(optional = false)\n`;
      relationsAttributes += `    private ${targetClassName} ${attrName};\n\n`;

      relationsGettersSetters += `    public ${targetClassName} get${pascalAttr}() {\n        return ${attrName};\n    }\n\n`;
      relationsGettersSetters += `    public void set${pascalAttr}(${targetClassName} ${attrName}) {\n        this.${attrName} = ${attrName};\n    }\n\n`;
    });
  }

  // Caso 10: CLASSIFIED
  if (strong.classified_by && strong.classified_by.length > 0) {
    imports.add('import jakarta.persistence.ManyToOne;');

    strong.classified_by.forEach(item => {
      const targetEntityName = typeof item === 'object' ? (item.entity || item.target_entity || item.name) : item;
      const targetClassName = toPascalCase(targetEntityName);
      const isOptional = typeof item === 'object' && item.optional !== undefined ? item.optional : false;

      const attrName = (typeof item === 'object' && item.attribute_name) ? toCamelCase(item.attribute_name) : toCamelCase(targetEntityName);
      const pascalAttr = (typeof item === 'object' && item.attribute_name) ? toPascalCase(item.attribute_name) : toPascalCase(targetEntityName);

      const joinCols = resolveJoinColumns(details, targetEntityName, item, xmlInput);

      if (joinCols.length > 1) {
        imports.add('import jakarta.persistence.JoinColumns;');
        imports.add('import jakarta.persistence.JoinColumn;');

        relationsAttributes += `    @JoinColumns({\n`;
        joinCols.forEach((col, idx) => {
          const isLast = idx === joinCols.length - 1;
          const refAttr = col.referencedColumnName ? `, referencedColumnName = "${col.referencedColumnName}"` : '';
          const inPk = isColumnInPk(details, col.name);
          const readOnlyAttr = inPk ? ', insertable = false, updatable = false' : '';
          relationsAttributes += `        @JoinColumn(name = "${col.name}"${refAttr}${readOnlyAttr})${isLast ? '' : ','}\n`;
        });
        relationsAttributes += `    })\n`;
      } else {
        imports.add('import jakarta.persistence.JoinColumn;');
        const refAttr = joinCols[0].referencedColumnName ? `, referencedColumnName = "${joinCols[0].referencedColumnName}"` : '';
        const inPk = isColumnInPk(details, joinCols[0].name);
        const readOnlyAttr = inPk ? ', insertable = false, updatable = false' : '';
        relationsAttributes += `    @JoinColumn(name = "${joinCols[0].name}"${refAttr}${readOnlyAttr})\n`;
      }

      relationsAttributes += `    @ManyToOne(optional = ${isOptional ? 'true' : 'false'})\n`;
      relationsAttributes += `    private ${targetClassName} ${attrName};\n\n`;

      relationsGettersSetters += `    public ${targetClassName} get${pascalAttr}() {\n        return ${attrName};\n    }\n\n`;
      relationsGettersSetters += `    public void set${pascalAttr}(${targetClassName} ${attrName}) {\n        this.${attrName} = ${attrName};\n    }\n\n`;
    });
  }

  // Caso 11: RECURSIVE / REFLEXIVE
  if (isReflexive) {
    const reflexiveInfo = getReflexiveFkInfo(details, profile);
    if (reflexiveInfo) {
      const className = toPascalCase(details.tableName);
      const fkColumn = reflexiveInfo.fk_column;
      const refColumn = reflexiveInfo.ref_column;

      const fkAttr = toCamelCase(fkColumn);
      const pascalFkAttr = toPascalCase(fkColumn);

      const collectionAttr = `${toCamelCase(details.tableName)}Collection`;
      const pascalCollectionAttr = `${toPascalCase(details.tableName)}Collection`;

      const refAttr = refColumn ? `, referencedColumnName = "${refColumn}"` : '';

      imports.add('import jakarta.persistence.OneToMany;');
      imports.add('import jakarta.persistence.ManyToOne;');
      imports.add('import jakarta.persistence.JoinColumn;');
      imports.add('import jakarta.persistence.CascadeType;');
      imports.add('import java.util.Collection;');

      relationsAttributes += `    @OneToMany(cascade = CascadeType.ALL, mappedBy = "${fkAttr}")\n`;
      relationsAttributes += `    private Collection<${className}> ${collectionAttr};\n`;
      relationsAttributes += `    @JoinColumn(name = "${fkColumn}"${refAttr})\n`;
      relationsAttributes += `    @ManyToOne(optional = true)\n`;
      relationsAttributes += `    private ${className} ${fkAttr};\n\n`;

      relationsGettersSetters += `    public Collection<${className}> get${pascalCollectionAttr}() {\n        return ${collectionAttr};\n    }\n\n`;
      relationsGettersSetters += `    public void set${pascalCollectionAttr}(Collection<${className}> ${collectionAttr}) {\n        this.${collectionAttr} = ${collectionAttr};\n    }\n\n`;

      relationsGettersSetters += `    public ${className} get${pascalFkAttr}() {\n        return ${fkAttr};\n    }\n\n`;
      relationsGettersSetters += `    public void set${pascalFkAttr}(${className} ${fkAttr}) {\n        this.${fkAttr} = ${fkAttr};\n    }\n\n`;
    }
  }

  return { relationsAttributes, relationsGettersSetters };
}

function processEntityByIdiom(details, profile, imports, xmlInput) {
  const { attributesCode, gettersSettersCode, pkNameCamel, pkType, mandatoryFields } = buildBasicAttributes(details, profile, imports, xmlInput);
  const { relationsAttributes, relationsGettersSetters } = buildRelationships(details, profile, imports, xmlInput);

  return {
    attributes: attributesCode + relationsAttributes,
    gettersSetters: gettersSettersCode + relationsGettersSetters,
    pkNameCamel,
    pkType,
    mandatoryFields
  };
}

// Genera el código Java de la Entidad principal
export function generateJavaEntity(entityName, profile, xmlInput, entityDetails = null) {
  const entityType = resolveEntityType(profile);
  const details = entityDetails || (xmlInput && xmlInput.tableName ? xmlInput : getEntityDetails(xmlInput, entityName));

  if (!details || !details.columns) {
    return `// Error: No se pudieron obtener detalles de la entidad '${entityName}'\n`;
  }

  const { tableName, isCompositePk, columns = [], primaryKeys = [] } = details;
  const className = toPascalCase(tableName);
  const pkVarName = `${toCamelCase(tableName)}PK`;
  const pkClassName = `${className}PK`;

  const imports = new Set([
    'import jakarta.persistence.Basic;',
    'import jakarta.persistence.Column;',
    'import jakarta.persistence.Entity;',
    'import jakarta.persistence.NamedQueries;',
    'import jakarta.persistence.NamedQuery;',
    'import jakarta.persistence.Table;',
    'import java.io.Serializable;'
  ]);

  const result = processEntityByIdiom(details, profile, imports, xmlInput);

  // NamedQueries
  let namedQueriesStr = `//here you can implement superQuerys
    @NamedQuery(name = "${className}.findAll", query = "SELECT p FROM ${className} p")`;
  if (isCompositePk) {
    const pkCols = columns.filter(c => c.isPk || primaryKeys.includes(c.name));
    const pkQueries = pkCols.map(c => {
      const attr = toCamelCase(c.name);
      return `@NamedQuery(name = "${className}.findBy${toPascalCase(c.name)}", query = "SELECT p FROM ${className} p WHERE p.${pkVarName}.${attr} = :${attr}")`;
    });
    namedQueriesStr += `,\n    ` + pkQueries.join(`,\n    `);
  } else {
    columns.forEach(col => {
      const isPk = col.isPk || primaryKeys.includes(col.name);
      const fkColsToSkip = getFkColumnsToSkip(details, profile, xmlInput);

      if (!isPk && fkColsToSkip.has(col.name.toLowerCase())) return;

      const attr = toCamelCase(col.name);
      const pascalAttr = toPascalCase(col.name);
      namedQueriesStr += `,\n    @NamedQuery(name = "${className}.findBy${pascalAttr}", query = "SELECT p FROM ${className} p WHERE p.${attr} = :${attr}")`;
    });
  }

  // Constructores
  let constructorsStr = `    public ${className}() {\n    }\n\n`;
  if (isCompositePk) {
    const pkCols = columns.filter(c => c.isPk || primaryKeys.includes(c.name));
    const paramsStr = pkCols.map(c => `${mapSqlTypeToJava(c.type)} ${toCamelCase(c.name)}`).join(', ');
    const argsStr = pkCols.map(c => toCamelCase(c.name)).join(', ');

    constructorsStr += `    public ${className}(${pkClassName} ${pkVarName}) {\n        this.${pkVarName} = ${pkVarName};\n    }\n\n`;

    if (result.mandatoryFields && result.mandatoryFields.length > 0) {
      const mandatoryParams = result.mandatoryFields.map(f => `${f.javaType} ${f.name}`).join(', ');
      const mandatoryAssignments = result.mandatoryFields.map(f => `        this.${f.name} = ${f.name};`).join('\n');

      constructorsStr += `    public ${className}(${pkClassName} ${pkVarName}, ${mandatoryParams}) {\n        this.${pkVarName} = ${pkVarName};\n${mandatoryAssignments}\n    }\n\n`;
    }

    constructorsStr += `    public ${className}(${paramsStr}) {\n        this.${pkVarName} = new ${pkClassName}(${argsStr});\n    }`;
  } else {
    constructorsStr += `    public ${className}(${result.pkType} ${result.pkNameCamel}) {\n        this.${result.pkNameCamel} = ${result.pkNameCamel};\n    }`;

    if (result.mandatoryFields && result.mandatoryFields.length > 0) {
      const allMandatoryParams = [{ javaType: result.pkType, name: result.pkNameCamel }, ...result.mandatoryFields]
        .map(f => `${f.javaType} ${f.name}`).join(', ');
      const assignments = [{ name: result.pkNameCamel }, ...result.mandatoryFields]
        .map(f => `        this.${f.name} = ${f.name};`).join('\n');

      constructorsStr += `\n\n    public ${className}(${allMandatoryParams}) {\n${assignments}\n    }`;
    }
  }

  // equals, hashCode, toString
  let equalsHashCodeStr = '';
  if (isCompositePk) {
    equalsHashCodeStr = `    @Override
    public int hashCode() {
        int hash = 0;
        hash += (${pkVarName} != null ? ${pkVarName}.hashCode() : 0);
        return hash;
    }

    @Override
    public boolean equals(Object object) {
        if (!(object instanceof ${className})) {
            return false;
        }
        ${className} other = (${className}) object;
        if ((this.${pkVarName} == null && other.${pkVarName} != null) || (this.${pkVarName} != null && !this.${pkVarName}.equals(other.${pkVarName}))) {
            return false;
        }
        return true;
    }

    @Override
    public String toString() {
        return "ibridge.${className}[ ${pkVarName}=" + ${pkVarName} + " ]";
    }`;
  } else {
    equalsHashCodeStr = `    @Override
    public int hashCode() {
        int hash = 0;
        hash += (${result.pkNameCamel} != null ? ${result.pkNameCamel}.hashCode() : 0);
        return hash;
    }

    @Override
    public boolean equals(Object object) {
        if (!(object instanceof ${className})) {
            return false;
        }
        ${className} other = (${className}) object;
        if ((this.${result.pkNameCamel} == null && other.${result.pkNameCamel} != null) || (this.${result.pkNameCamel} != null && !this.${result.pkNameCamel}.equals(other.${result.pkNameCamel}))) {
            return false;
        }
        return true;
    }

    @Override
    public String toString() {
        return "ibridge.${className}[ ${result.pkNameCamel}=" + ${result.pkNameCamel} + " ]";
    }`;
  }

  const sortedImports = Array.from(imports).sort().join('\n');

  return `//This code was generated thanks to the study of idioms.
  package ibridge;

${sortedImports}

@Entity
@Table(name = "${tableName}")
@NamedQueries({
    ${namedQueriesStr}
})
public class ${className} implements Serializable {

    private static final long serialVersionUID = 1L;

    //
    //attributes to variables and relationships in a ${entityType} entity
    //
${result.attributes}${constructorsStr}

    //
    //getters & seters section
    //
${result.gettersSetters}${equalsHashCodeStr}
}`;
}

// Procesa todas las entidades según su Idiom y XML
export function generateAllEntities(fullEntitiesData, xmlInput) {
  const generatedFiles = [];

  fullEntitiesData.forEach(({ entityName, details, profile }) => {
    const targetName = entityName || (details && details.tableName);
    if (!targetName) return;

    const entityDetails = details || getEntityDetails(xmlInput, targetName);
    const className = toPascalCase(targetName);

    if (entityDetails && entityDetails.isCompositePk) {
      const pkClassName = `${className}PK`;
      const pkJavaCode = generateJavaEntityPK(entityDetails);

      generatedFiles.push({
        filename: `${pkClassName}.java`,
        content: pkJavaCode
      });
    }

    const mainJavaCode = generateJavaEntity(targetName, profile, xmlInput, entityDetails);

    generatedFiles.push({
      filename: `${className}.java`,
      content: mainJavaCode
    });
  });

  return generatedFiles;
}