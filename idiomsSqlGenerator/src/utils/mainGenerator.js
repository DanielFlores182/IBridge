import { toPascalCase, toCamelCase, mapSqlTypeToJava } from './stringFormatters.js';
import { getEntityDetails } from './dbsEntityParser.js';

/**
 * PASO 1: Determina el Idiom inspeccionando 'strong_entities', 'weak_entities' e 'is_reflexive'
 */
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

/**
 * Detecta la información de la FK autoreferenciada para entidades reflexivas
 */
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

/**
 * Obtiene la lista de columnas FK asociadas a relaciones para omitir en atributos simples
 */
function getFkColumnsToSkip(details, profile) {
  const fkColumns = new Set();
  const strong = profile?.strong_entities || {};

  if (strong.classified_by && strong.classified_by.length > 0) {
    strong.classified_by.forEach(item => {
      if (typeof item === 'object') {
        const col = item.fk_column || item.column || item.fk;
        if (col) fkColumns.add(col.toLowerCase());
      }
    });
  }

  if (strong.detail_of && strong.detail_of.length > 0) {
    strong.detail_of.forEach(item => {
      if (typeof item === 'object' && item.fk_column) {
        fkColumns.add(item.fk_column.toLowerCase());
      }
    });
  }

  if (strong.composed_by && strong.composed_by.length > 0) {
    strong.composed_by.forEach(item => {
      if (typeof item === 'object') {
        if (item.fk_columns && Array.isArray(item.fk_columns)) {
          item.fk_columns.forEach(col => fkColumns.add(col.toLowerCase()));
        } else if (item.fk_column) {
          fkColumns.add(item.fk_column.toLowerCase());
        }
      }
    });
  }

  if (strong.historical_reflexive_main && strong.historical_reflexive_main.length > 0) {
    strong.historical_reflexive_main.forEach(item => {
      if (typeof item === 'object') {
        if (item.fk_columns && Array.isArray(item.fk_columns)) {
          item.fk_columns.forEach(col => fkColumns.add(col.toLowerCase()));
        } else if (item.fk_column) {
          fkColumns.add(item.fk_column.toLowerCase());
        }
      }
    });
  }

  const reflexiveInfo = getReflexiveFkInfo(details, profile);
  if (reflexiveInfo && reflexiveInfo.fk_column) {
    fkColumns.add(reflexiveInfo.fk_column.toLowerCase());
  }

  return fkColumns;
}

/**
 * Genera la clase de Clave Primaria Compuesta ({ClassName}PK.java)
 */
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
      imports.add('import jakarta.persistence.Temporal;');
      imports.add('import jakarta.persistence.TemporalType;');
    }

    attributesCode += `    @Basic(optional = false)\n`;
    attributesCode += `    @Column(name = "${col.name}")\n`;
    if (javaType === 'Date') {
      attributesCode += `    @Temporal(TemporalType.TIMESTAMP)\n`;
    }
    attributesCode += `    private ${javaType} ${attrName};\n\n`;

    gettersSettersCode += `    public ${javaType} get${pascalAttr}() {\n        return ${attrName};\n    }\n\n`;
    gettersSettersCode += `    public void set${pascalAttr}(${javaType} ${attrName}) {\n        this.${attrName} = ${attrName};\n    }\n\n`;

    constructorParams.push(`${javaType} ${attrName}`);
    constructorAssignments.push(`        this.${attrName} = ${attrName};`);
  });

  const sortedImports = Array.from(imports).sort().join('\n');
  const paramsStr = constructorParams.join(', ');
  const assignmentsStr = constructorAssignments.join('\n');

  return `package ibridge;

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
        ${pkColumns.map(c => {
          const name = toCamelCase(c.name);
          return `if ((this.${name} == null && other.${name} != null) \vert{}\vert{} (this.${name} != null && !this.${name}.equals(other.${name}))) return false;`;
        }).join('\n        ')}
        return true;
    }

    @Override
    public String toString() {
        return "ibridge.${pkClassName}[ ${pkColumns.map(c => `${toCamelCase(c.name)}=" + ${toCamelCase(c.name)}`).join(' + ", ')} + " ]";
    }
}`;
}

/**
 * PASO 2 (Módulo A): Generación de Atributos Básicos
 */
function buildBasicAttributes(details, profile, imports) {
  const { columns = [], primaryKeys = [], isCompositePk } = details;
  const fkColumnsToSkip = getFkColumnsToSkip(details, profile);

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
    const isPk = col.isPk || primaryKeys.includes(col.name);

    if (isCompositePk && isPk) return;
    if (fkColumnsToSkip.has(col.name.toLowerCase())) return;

    const javaType = mapSqlTypeToJava(col.type);
    const attrName = toCamelCase(col.name);
    const pascalAttr = toPascalCase(col.name);

    if (!col.isNullable) {
      mandatoryFields.push({ name: attrName, javaType });
    }

    if (col.type && (col.type.toLowerCase().includes('lob') || col.type.toLowerCase().includes('text') || col.type.toLowerCase().includes('blob') || col.type.toLowerCase().includes('bytea'))) {
      imports.add('import jakarta.persistence.Lob;');
    }

    if (javaType === 'Date') {
      imports.add('import java.util.Date;');
      imports.add('import jakarta.persistence.Temporal;');
      imports.add('import jakarta.persistence.TemporalType;');
    }

    if (isPk && !isCompositePk) {
      attributesCode += `    @Id\n`;
      pkNameCamel = attrName;
      pkType = javaType;
    }

    attributesCode += `    @Basic(optional = ${col.isNullable ? 'true' : 'false'})\n`;
    if (col.type && (col.type.toLowerCase().includes('lob') || col.type.toLowerCase().includes('text') || col.type.toLowerCase().includes('blob') || col.type.toLowerCase().includes('bytea'))) {
      attributesCode += `    @Lob\n`;
    }
    attributesCode += `    @Column(name = "${col.name}")\n`;

    if (javaType === 'Date') {
      attributesCode += `    @Temporal(TemporalType.TIMESTAMP)\n`;
    }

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

/**
 * PASO 2 (Módulo B): Generación de Relaciones
 */
function buildRelationships(details, profile, imports) {
  let relationsAttributes = '';
  let relationsGettersSetters = '';

  const weak = profile?.weak_entities || {};
  const strong = profile?.strong_entities || {};
  const isReflexive = profile?.is_reflexive || resolveEntityType(profile) === 'RECURSIVE';

  // Caso 1: IS_A_W (strong.is_a -> @OneToOne)
  if (strong.is_a && strong.is_a.length > 0) {
    imports.add('import jakarta.persistence.OneToOne;');
    imports.add('import jakarta.persistence.JoinColumn;');

    strong.is_a.forEach(item => {
      const targetEntityName = typeof item === 'object' ? (item.entity || item.target_entity || item.name) : item;
      const targetClassName = toPascalCase(targetEntityName);

      const fkColumn = typeof item === 'object' ? (item.fk_column || item.column || `id_${targetEntityName}`) : `id_${targetEntityName}`;
      const refColumn = typeof item === 'object' ? (item.referenced_column || item.ref_column || `id_${targetEntityName}`) : `id_${targetEntityName}`;

      const attrName = toCamelCase(targetEntityName);
      const pascalAttr = toPascalCase(attrName);

      relationsAttributes += `    @JoinColumn(name = "${fkColumn}", referencedColumnName = "${refColumn}", insertable = false, updatable = false)\n`;
      relationsAttributes += `    @OneToOne(optional = false)\n`;
      relationsAttributes += `    private ${targetClassName} ${attrName};\n\n`;

      relationsGettersSetters += `    public ${targetClassName} get${pascalAttr}() {\n`;
      relationsGettersSetters += `        return ${attrName};\n    }\n\n`;
      relationsGettersSetters += `    public void set${pascalAttr}(${targetClassName} ${attrName}) {\n`;
      relationsGettersSetters += `        this.${attrName} = ${attrName};\n    }\n\n`;
    });
  }

  // Caso 2: IS_A_S (weak.parent_of -> @OneToOne)
  if (weak.parent_of && weak.parent_of.length > 0) {
    imports.add('import jakarta.persistence.OneToOne;');
    imports.add('import jakarta.persistence.CascadeType;');

    weak.parent_of.forEach(item => {
      const targetEntityName = typeof item === 'object' ? (item.entity || item.target_entity || item.name) : item;
      const targetClassName = toPascalCase(targetEntityName);
      const attrName = toCamelCase(targetEntityName);
      const pascalAttr = toPascalCase(attrName);
      const mappedByProp = toCamelCase(details.tableName);

      relationsAttributes += `    @OneToOne(cascade = CascadeType.ALL, mappedBy = "${mappedByProp}")\n`;
      relationsAttributes += `    private ${targetClassName} ${attrName};\n\n`;

      relationsGettersSetters += `    public ${targetClassName} get${pascalAttr}() {\n`;
      relationsGettersSetters += `        return ${attrName};\n    }\n\n`;
      relationsGettersSetters += `    public void set${pascalAttr}(${targetClassName} ${attrName}) {\n`;
      relationsGettersSetters += `        this.${attrName} = ${attrName};\n    }\n\n`;
    });
  }

  // Caso 3: CLASSIFIER (weak.classifier_of -> @OneToMany)
  if (weak.classifier_of && weak.classifier_of.length > 0) {
    imports.add('import jakarta.persistence.OneToMany;');
    imports.add('import jakarta.persistence.CascadeType;');
    imports.add('import java.util.Collection;');

    weak.classifier_of.forEach(item => {
      const targetEntityName = typeof item === 'object' ? (item.entity || item.target_entity || item.name) : item;
      const targetClassName = toPascalCase(targetEntityName);

      const collectionAttrName = `${toCamelCase(targetEntityName)}Collection`;
      const pascalCollectionAttr = toPascalCase(collectionAttrName);
      const mappedByProp = toCamelCase(details.tableName);

      relationsAttributes += `    @OneToMany(cascade = CascadeType.ALL, mappedBy = "${mappedByProp}")\n`;
      relationsAttributes += `    private Collection<${targetClassName}> ${collectionAttrName};\n\n`;

      relationsGettersSetters += `    public Collection<${targetClassName}> get${pascalCollectionAttr}() {\n`;
      relationsGettersSetters += `        return ${collectionAttrName};\n    }\n\n`;
      relationsGettersSetters += `    public void set${pascalCollectionAttr}(Collection<${targetClassName}> ${collectionAttrName}) {\n`;
      relationsGettersSetters += `        this.${collectionAttrName} = ${collectionAttrName};\n    }\n\n`;
    });
  }

  // Caso 4: MASTER (weak.master_of -> @OneToMany)
  if (weak.master_of && weak.master_of.length > 0) {
    imports.add('import jakarta.persistence.OneToMany;');
    imports.add('import jakarta.persistence.CascadeType;');
    imports.add('import java.util.Collection;');

    weak.master_of.forEach(item => {
      const targetEntityName = typeof item === 'object' ? (item.entity || item.target_entity || item.name) : item;
      const targetClassName = toPascalCase(targetEntityName);

      const collectionAttrName = `${toCamelCase(targetEntityName)}Collection`;
      const pascalCollectionAttr = toPascalCase(collectionAttrName);
      const mappedByProp = toCamelCase(details.tableName);

      relationsAttributes += `    @OneToMany(cascade = CascadeType.ALL, mappedBy = "${mappedByProp}")\n`;
      relationsAttributes += `    private Collection<${targetClassName}> ${collectionAttrName};\n\n`;

      relationsGettersSetters += `    public Collection<${targetClassName}> get${pascalCollectionAttr}() {\n`;
      relationsGettersSetters += `        return ${collectionAttrName};\n    }\n\n`;
      relationsGettersSetters += `    public void set${pascalCollectionAttr}(Collection<${targetClassName}> ${collectionAttrName}) {\n`;
      relationsGettersSetters += `        this.${collectionAttrName} = ${collectionAttrName};\n    }\n\n`;
    });
  }

  // Caso 5: COMPOSER (weak.composer_of / weak.component_of -> @OneToMany)
  const composerList = weak.composer_of || weak.component_of;
  if (composerList && composerList.length > 0) {
    imports.add('import jakarta.persistence.OneToMany;');
    imports.add('import jakarta.persistence.CascadeType;');
    imports.add('import java.util.Collection;');

    composerList.forEach(item => {
      const targetEntityName = typeof item === 'object' ? (item.entity || item.target_entity || item.name) : item;
      const targetClassName = toPascalCase(targetEntityName);

      const collectionAttrName = `${toCamelCase(targetEntityName)}Collection`;
      const pascalCollectionAttr = toPascalCase(collectionAttrName);
      const mappedByProp = toCamelCase(details.tableName);

      relationsAttributes += `    @OneToMany(cascade = CascadeType.ALL, mappedBy = "${mappedByProp}")\n`;
      relationsAttributes += `    private Collection<${targetClassName}> ${collectionAttrName};\n\n`;

      relationsGettersSetters += `    public Collection<${targetClassName}> get${pascalCollectionAttr}() {\n`;
      relationsGettersSetters += `        return ${collectionAttrName};\n    }\n\n`;
      relationsGettersSetters += `    public void set${pascalCollectionAttr}(Collection<${targetClassName}> ${collectionAttrName}) {\n`;
      relationsGettersSetters += `        this.${collectionAttrName} = ${collectionAttrName};\n    }\n\n`;
    });
  }

  // Caso 6: HISTORICAL_MAIN (weak.historical_entity -> 2x @OneToMany)
  if (weak.historical_entity && weak.historical_entity.length > 0) {
    imports.add('import jakarta.persistence.OneToMany;');
    imports.add('import jakarta.persistence.CascadeType;');
    imports.add('import java.util.Collection;');

    weak.historical_entity.forEach(item => {
      const targetEntityName = typeof item === 'object' ? (item.entity || item.target_entity || item.name) : item;
      const targetClassName = toPascalCase(targetEntityName);

      const mappedBy1 = toCamelCase(details.tableName);
      const mappedBy2 = `${mappedBy1}1`;

      const collectionBase = `${toCamelCase(targetEntityName)}Collection`;
      const collection1 = collectionBase;
      const collection2 = `${collectionBase}1`;

      const pascalCollection1 = toPascalCase(collection1);
      const pascalCollection2 = toPascalCase(collection2);

      relationsAttributes += `    @OneToMany(cascade = CascadeType.ALL, mappedBy = "${mappedBy1}")\n`;
      relationsAttributes += `    private Collection<${targetClassName}> ${collection1};\n`;
      relationsAttributes += `    @OneToMany(cascade = CascadeType.ALL, mappedBy = "${mappedBy2}")\n`;
      relationsAttributes += `    private Collection<${targetClassName}> ${collection2};\n\n`;

      relationsGettersSetters += `    public Collection<${targetClassName}> get${pascalCollection1}() {\n`;
      relationsGettersSetters += `        return ${collection1};\n    }\n\n`;
      relationsGettersSetters += `    public void set${pascalCollection1}(Collection<${targetClassName}> ${collection1}) {\n`;
      relationsGettersSetters += `        this.${collection1} = ${collection1};\n    }\n\n`;

      relationsGettersSetters += `    public Collection<${targetClassName}> get${pascalCollection2}() {\n`;
      relationsGettersSetters += `        return ${collection2};\n    }\n\n`;
      relationsGettersSetters += `    public void set${pascalCollection2}(Collection<${targetClassName}> ${collection2}) {\n`;
      relationsGettersSetters += `        this.${collection2} = ${collection2};\n    }\n\n`;
    });
  }

  // Caso 7: HISTORICAL (strong.historical_reflexive_main -> 2x @ManyToOne)
  if (strong.historical_reflexive_main && strong.historical_reflexive_main.length > 0) {
    imports.add('import jakarta.persistence.ManyToOne;');
    imports.add('import jakarta.persistence.JoinColumn;');

    strong.historical_reflexive_main.forEach(item => {
      const targetEntityName = typeof item === 'object' ? (item.entity || item.target_entity || item.name) : item;
      const targetClassName = toPascalCase(targetEntityName);

      let fk1 = `id_${targetEntityName}`;
      let fk2 = `id_copiloto`;
      let refCol = `id_${targetEntityName}`;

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
          fk1 = item.fk_columns[0];
          fk2 = item.fk_columns[1];
        }
        if (item.referenced_column) refCol = item.referenced_column;
      }

      const attr1 = toCamelCase(targetEntityName);
      const attr2 = `${attr1}1`;
      const pascalAttr1 = toPascalCase(attr1);
      const pascalAttr2 = toPascalCase(attr2);

      relationsAttributes += `    @JoinColumn(name = "${fk1}", referencedColumnName = "${refCol}", insertable = false, updatable = false)\n`;
      relationsAttributes += `    @ManyToOne(optional = false)\n`;
      relationsAttributes += `    private ${targetClassName} ${attr1};\n`;

      relationsAttributes += `    @JoinColumn(name = "${fk2}", referencedColumnName = "${refCol}", insertable = false, updatable = false)\n`;
      relationsAttributes += `    @ManyToOne(optional = false)\n`;
      relationsAttributes += `    private ${targetClassName} ${attr2};\n\n`;

      relationsGettersSetters += `    public ${targetClassName} get${pascalAttr1}() {\n`;
      relationsGettersSetters += `        return ${attr1};\n    }\n\n`;
      relationsGettersSetters += `    public void set${pascalAttr1}(${targetClassName} ${attr1}) {\n`;
      relationsGettersSetters += `        this.${attr1} = ${attr1};\n    }\n\n`;

      relationsGettersSetters += `    public ${targetClassName} get${pascalAttr2}() {\n`;
      relationsGettersSetters += `        return ${attr2};\n    }\n\n`;
      relationsGettersSetters += `    public void set${pascalAttr2}(${targetClassName} ${attr2}) {\n`;
      relationsGettersSetters += `        this.${attr2} = ${attr2};\n    }\n\n`;
    });
  }

  // Caso 8: DETAIL (strong.detail_of -> @ManyToOne)
  if (strong.detail_of && strong.detail_of.length > 0) {
    imports.add('import jakarta.persistence.ManyToOne;');

    strong.detail_of.forEach(item => {
      const targetEntityName = typeof item === 'object' ? (item.entity || item.target_entity || item.name) : item;
      const targetClassName = toPascalCase(targetEntityName);
      const attrName = toCamelCase(targetEntityName);
      const pascalAttr = toPascalCase(attrName);

      let joinCols = [];
      if (typeof item === 'object' && item.join_columns) {
        joinCols = item.join_columns;
      } else if (typeof item === 'object' && item.fk_column) {
        joinCols = [{
          name: item.fk_column || item.column,
          referencedColumnName: item.referenced_column || item.ref_column
        }];
      } else if (details.foreignKeys && details.foreignKeys.length > 0) {
        const matchingFks = details.foreignKeys.filter(
          fk => (fk.referencedTable || fk.ref_table || '').toLowerCase() === targetEntityName.toLowerCase()
        );
        if (matchingFks.length > 0) {
          joinCols = matchingFks.map(fk => ({
            name: fk.column || fk.fk_column,
            referencedColumnName: fk.referencedColumn || fk.ref_column
          }));
        }
      }

      if (joinCols.length === 0) {
        const pkCols = details.columns?.filter(c => c.isPk || details.primaryKeys?.includes(c.name)) || [];
        const matchingFkCols = pkCols.filter(c => c.name.toLowerCase().startsWith(targetEntityName.toLowerCase()));

        if (matchingFkCols.length > 0) {
          joinCols = matchingFkCols.map(c => ({
            name: c.name,
            referencedColumnName: c.name.replace(new RegExp(`^${targetEntityName}_?`, 'i'), '') || c.name
          }));
        } else {
          joinCols = [{
            name: `${targetEntityName}_id`,
            referencedColumnName: `id_${targetEntityName}`
          }];
        }
      }

      if (joinCols.length > 1) {
        imports.add('import jakarta.persistence.JoinColumns;');
        imports.add('import jakarta.persistence.JoinColumn;');

        relationsAttributes += `    @JoinColumns({\n`;
        joinCols.forEach((col, idx) => {
          const isLast = idx === joinCols.length - 1;
          relationsAttributes += `        @JoinColumn(name = "${col.name}", referencedColumnName = "${col.referencedColumnName}", insertable = false, updatable = false)${isLast ? '' : ','}\n`;
        });
        relationsAttributes += `    })\n`;
      } else {
        imports.add('import jakarta.persistence.JoinColumn;');
        relationsAttributes += `    @JoinColumn(name = "${joinCols[0].name}", referencedColumnName = "${joinCols[0].referencedColumnName}", insertable = false, updatable = false)\n`;
      }

      relationsAttributes += `    @ManyToOne(optional = false)\n`;
      relationsAttributes += `    private ${targetClassName} ${attrName};\n\n`;

      relationsGettersSetters += `    public ${targetClassName} get${pascalAttr}() {\n`;
      relationsGettersSetters += `        return ${attrName};\n    }\n\n`;
      relationsGettersSetters += `    public void set${pascalAttr}(${targetClassName} ${attrName}) {\n`;
      relationsGettersSetters += `        this.${attrName} = ${attrName};\n    }\n\n`;
    });
  }

  // Caso 9: COMPOSED (strong.composed_by -> @ManyToOne para cada entidad fuerte de la composición)
  if (strong.composed_by && strong.composed_by.length > 0) {
    imports.add('import jakarta.persistence.ManyToOne;');

    strong.composed_by.forEach(item => {
      const targetEntityName = typeof item === 'object' ? (item.entity || item.target_entity || item.name) : item;
      const targetClassName = toPascalCase(targetEntityName);
      const attrName = toCamelCase(targetEntityName);
      const pascalAttr = toPascalCase(attrName);

      let joinCols = [];
      if (typeof item === 'object' && item.join_columns) {
        joinCols = item.join_columns;
      } else if (typeof item === 'object' && item.fk_column) {
        joinCols = [{
          name: item.fk_column || item.column,
          referencedColumnName: item.referenced_column || item.ref_column || `id_${targetEntityName}`
        }];
      } else if (details.foreignKeys && details.foreignKeys.length > 0) {
        const matchingFks = details.foreignKeys.filter(
          fk => (fk.referencedTable || fk.ref_table || '').toLowerCase() === targetEntityName.toLowerCase()
        );
        if (matchingFks.length > 0) {
          joinCols = matchingFks.map(fk => ({
            name: fk.column || fk.fk_column,
            referencedColumnName: fk.referencedColumn || fk.ref_column
          }));
        }
      }

      if (joinCols.length === 0) {
        const pkCols = details.columns?.filter(c => c.isPk || details.primaryKeys?.includes(c.name)) || [];
        const matchingFkCols = pkCols.filter(c => c.name.toLowerCase().includes(targetEntityName.toLowerCase()));

        if (matchingFkCols.length > 0) {
          joinCols = matchingFkCols.map(c => ({
            name: c.name,
            referencedColumnName: c.name.replace(new RegExp(`^${targetEntityName}_?`, 'i'), '') || c.name
          }));
        } else {
          joinCols = [{
            name: `${targetEntityName}_id`,
            referencedColumnName: `id_${targetEntityName}`
          }];
        }
      }

      if (joinCols.length > 1) {
        imports.add('import jakarta.persistence.JoinColumns;');
        imports.add('import jakarta.persistence.JoinColumn;');

        relationsAttributes += `    @JoinColumns({\n`;
        joinCols.forEach((col, idx) => {
          const isLast = idx === joinCols.length - 1;
          relationsAttributes += `        @JoinColumn(name = "${col.name}", referencedColumnName = "${col.referencedColumnName}", insertable = false, updatable = false)${isLast ? '' : ','}\n`;
        });
        relationsAttributes += `    })\n`;
      } else {
        imports.add('import jakarta.persistence.JoinColumn;');
        relationsAttributes += `    @JoinColumn(name = "${joinCols[0].name}", referencedColumnName = "${joinCols[0].referencedColumnName}", insertable = false, updatable = false)\n`;
      }

      relationsAttributes += `    @ManyToOne(optional = false)\n`;
      relationsAttributes += `    private ${targetClassName} ${attrName};\n\n`;

      relationsGettersSetters += `    public ${targetClassName} get${pascalAttr}() {\n`;
      relationsGettersSetters += `        return ${attrName};\n    }\n\n`;
      relationsGettersSetters += `    public void set${pascalAttr}(${targetClassName} ${attrName}) {\n`;
      relationsGettersSetters += `        this.${attrName} = ${attrName};\n    }\n\n`;
    });
  }

  // Caso 10: CLASSIFIED (strong.classified_by -> @ManyToOne)
  if (strong.classified_by && strong.classified_by.length > 0) {
    imports.add('import jakarta.persistence.ManyToOne;');
    imports.add('import jakarta.persistence.JoinColumn;');

    strong.classified_by.forEach(item => {
      const targetEntityName = typeof item === 'object' ? (item.entity || item.target_entity || item.name) : item;
      const targetClassName = toPascalCase(targetEntityName);

      const fkColumn = typeof item === 'object' ? (item.fk_column || item.column || `id_${targetEntityName}`) : `id_${targetEntityName}`;
      const refColumn = typeof item === 'object' ? (item.referenced_column || item.ref_column || `id_${targetEntityName}`) : `id_${targetEntityName}`;
      const isOptional = typeof item === 'object' && item.optional !== undefined ? item.optional : false;

      const attrName = toCamelCase(fkColumn) || toCamelCase(targetEntityName);
      const pascalAttr = toPascalCase(attrName);

      relationsAttributes += `    @JoinColumn(name = "${fkColumn}", referencedColumnName = "${refColumn}")\n`;
      relationsAttributes += `    @ManyToOne(optional = ${isOptional ? 'true' : 'false'})\n`;
      relationsAttributes += `    private ${targetClassName} ${attrName};\n\n`;

      relationsGettersSetters += `    public ${targetClassName} get${pascalAttr}() {\n`;
      relationsGettersSetters += `        return ${attrName};\n    }\n\n`;
      relationsGettersSetters += `    public void set${pascalAttr}(${targetClassName} ${attrName}) {\n`;
      relationsGettersSetters += `        this.${attrName} = ${attrName};\n    }\n\n`;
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
      const pascalFkAttr = toPascalCase(fkAttr);

      const collectionAttr = `${toCamelCase(details.tableName)}Collection`;
      const pascalCollectionAttr = toPascalCase(collectionAttr);

      imports.add('import jakarta.persistence.OneToMany;');
      imports.add('import jakarta.persistence.ManyToOne;');
      imports.add('import jakarta.persistence.JoinColumn;');
      imports.add('import jakarta.persistence.CascadeType;');
      imports.add('import java.util.Collection;');

      relationsAttributes += `    @OneToMany(cascade = CascadeType.ALL, mappedBy = "${fkAttr}")\n`;
      relationsAttributes += `    private Collection<${className}> ${collectionAttr};\n`;
      relationsAttributes += `    @JoinColumn(name = "${fkColumn}", referencedColumnName = "${refColumn}")\n`;
      relationsAttributes += `    @ManyToOne(optional = false)\n`;
      relationsAttributes += `    private ${className} ${fkAttr};\n\n`;

      relationsGettersSetters += `    public Collection<${className}> get${pascalCollectionAttr}() {\n`;
      relationsGettersSetters += `        return ${collectionAttr};\n    }\n\n`;
      relationsGettersSetters += `    public void set${pascalCollectionAttr}(Collection<${className}> ${collectionAttr}) {\n`;
      relationsGettersSetters += `        this.${collectionAttr} = ${collectionAttr};\n    }\n\n`;

      relationsGettersSetters += `    public ${className} get${pascalFkAttr}() {\n`;
      relationsGettersSetters += `        return ${fkAttr};\n    }\n\n`;
      relationsGettersSetters += `    public void set${pascalFkAttr}(${className} ${fkAttr}) {\n`;
      relationsGettersSetters += `        this.${fkAttr} = ${fkAttr};\n    }\n\n`;
    }
  }

  return { relationsAttributes, relationsGettersSetters };
}

function processEntityByIdiom(details, profile, imports) {
  const { attributesCode, gettersSettersCode, pkNameCamel, pkType, mandatoryFields } = buildBasicAttributes(details, profile, imports);
  const { relationsAttributes, relationsGettersSetters } = buildRelationships(details, profile, imports);

  return {
    attributes: attributesCode + relationsAttributes,
    gettersSetters: gettersSettersCode + relationsGettersSetters,
    pkNameCamel,
    pkType,
    mandatoryFields
  };
}

/**
 * Genera el código Java de la Entidad principal
 */
export function generateJavaEntity(entityName, profile, xmlInput) {
  const entityType = resolveEntityType(profile);
  const details = typeof xmlInput === 'object' && xmlInput.tableName ? xmlInput : getEntityDetails(xmlInput, entityName);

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

  if (!isCompositePk) {
    imports.add('import jakarta.persistence.Id;');
  }

  const result = processEntityByIdiom(details, profile, imports);

  // NamedQueries
  let namedQueriesStr = `@NamedQuery(name = "${className}.findAll", query = "SELECT p FROM ${className} p")`;
  if (isCompositePk) {
    const pkCols = columns.filter(c => c.isPk || primaryKeys.includes(c.name));
    const pkQueries = pkCols.map(c => {
      const attr = toCamelCase(c.name);
      return `@NamedQuery(name = "${className}.findBy${toPascalCase(attr)}", query = "SELECT p FROM ${className} p WHERE p.${pkVarName}.${attr} = :${attr}")`;
    });
    namedQueriesStr += `,\n    ` + pkQueries.join(`,\n    `);
  } else {
    columns.forEach(col => {
      const attr = toCamelCase(col.name);
      const pascalAttr = toPascalCase(attr);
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

    if (result.mandatoryFields && result.mandatoryFields.length > 1) {
      const allMandatoryParams = result.mandatoryFields.map(f => `${f.javaType} ${f.name}`).join(', ');
      const assignments = result.mandatoryFields.map(f => `        this.${f.name} = ${f.name};`).join('\n');
      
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

  return `package ibridge;

${sortedImports}

@Entity
@Table(name = "${tableName}")
@NamedQueries({
    ${namedQueriesStr}
})
public class ${className} implements Serializable {

    private static final long serialVersionUID = 1L;

    //
    //
    //seccion atributos a variables y relaciones (${entityType})
    //
    //
${result.attributes}${constructorsStr}

    //
    //
    //seccion metodos getters y seters
    //
    //
${result.gettersSetters}${equalsHashCodeStr}
}`;
}

/**
 * Recorre todas las entidades procesando cada una según su Idiom y XML.
 */
export function generateAllEntities(fullEntitiesData, xmlInput) {
  return fullEntitiesData.map(({ entityName, details, profile }) => {
    const targetName = entityName || (details && details.tableName);
    if (!targetName) return '';

    const entityDetails = details || getEntityDetails(xmlInput, targetName);
    const className = toPascalCase(targetName);

    let outputFiles = '';

    if (entityDetails && entityDetails.isCompositePk) {
      const pkClassName = `${className}PK`;
      const pkJavaCode = generateJavaEntityPK(entityDetails);

      outputFiles += `// ========================================================\n` +
                     `// FILE: ${pkClassName}.java\n` +
                     `// ========================================================\n\n` +
                     `${pkJavaCode}\n\n`;
    }

    const mainJavaCode = generateJavaEntity(targetName, profile, entityDetails || xmlInput);

    outputFiles += `// ========================================================\n` +
                   `// FILE: ${className}.java\n` +
                   `// ========================================================\n\n` +
                   mainJavaCode;

    return outputFiles;
  }).join('\n\n');
}