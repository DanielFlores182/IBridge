export const toPascalCase = (str) => {
  if (!str) return '';
  return str.split('_').map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()).join('');
};

export const toCamelCase = (str) => {
  if (!str) return '';
  const pascal = toPascalCase(str);
  return pascal.charAt(0).toLowerCase() + pascal.slice(1);
};

export const mapSqlTypeToJava = (sqlType) => {
  if (!sqlType) return 'String';
  const type = sqlType.toUpperCase();
  if (type.includes('INT')) return 'Integer';
  if (type.includes('BINARY') || type.includes('BLOB') || type.includes('BYTEA') || type.includes('RAW')) return 'byte[]';
  if (type.includes('VARCHAR') || type.includes('TEXT') || type.includes('CHAR') || type.includes('CLOB')) return 'String';
  if (type.includes('DATE') || type.includes('TIME') || type.includes('TIMESTAMP')) return 'Date';
  if (type.includes('DECIMAL') || type.includes('NUMERIC') || type.includes('DOUBLE') || type.includes('FLOAT')) return 'Double';
  if (type.includes('BOOL') || type.includes('BIT')) return 'Boolean';
  return 'String';
};